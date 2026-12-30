/**
 * Read-only basic command fast-path.
 *
 * One deterministic question: is this shell command text a CHAIN of strictly
 * parsed `pwd` / `ls` / `find` / `wc` / `grep` / `head` invocations (plus
 * harmless `echo` lines), where
 * every link can be established as non-writing, non-executing and
 * non-network? A hit lets the gate skip approval in the modes that otherwise
 * prompt for the shell family (`request` / `auto-edit`), and lets the
 * smart-mode evaluator skip its LLM call.
 *
 * This is a separate layer from `read-only-git.ts`: the git parser's rules,
 * switch and log tag stay unchanged, and the two matchers do not cross-match
 * except for the chain-dependent `head` / `pwd` links owned by the git layer
 * when the chain also contains a git link. A mixed chain such as
 * `git status && wc -l README.md` fails BOTH layers and keeps asking, while a
 * pwd-only chain (`pwd`, `pwd && ls`) stays here and follows
 * `readOnlyCommands`.
 *
 * Why a strict parse and not a regex: same reason as the git fast-path. An
 * allowlist's failure polarity is "too loose = silent privilege escalation",
 * so every rule below is "when in doubt, do not match" — the caller treats
 * `undefined` as "keep asking".
 *
 * Rules, in order. Any failure returns undefined:
 *
 *   1. Non-empty string, free of the shell syntax we refuse to re-parse:
 *      redirection `>` `<`, substitution `$` backtick, subshells and blocks
 *      `(` `)` `{` `}`, line continuation `\`, CR, NUL. The forbidden set and
 *      the separator split mirror `read-only-git.ts`.
 *   2. Split on the command separators `;` `&` `|` and newline (collapsed
 *      runs, so `&&` / `||` / `|&` are one separator). Splitting is NOT
 *      quote-aware: a separator hidden inside quotes costs a false rejection,
 *      never a silent grant. Every segment must pass and a whitespace-only
 *      segment aborts.
 *   3. The segment's first word must be a literal `echo` / `pwd` / `ls` /
 *      `find` / `wc` / `grep` / `head` followed by whitespace or end.
 *      `sudo ls`, `/bin/ls`, `"ls" -la` and `ec"ho" x` fail here.
 *   4. Each segment is then tokenized with shell quoting rules: single and
 *      double quotes group characters and are removed, adjacent quoted and
 *      unquoted fragments concatenate into one argument, and an unclosed
 *      quote aborts. `$`, backticks and backslashes are already forbidden by
 *      rule 1, so only literal quoting remains.
 *   5. `echo`, `pwd`, `ls`, `wc`, `grep` and `head` accept any arguments
 *      after that tokenization. None of them has an option that writes a
 *      file, executes a program, or reaches the network: `grep` and `head`
 *      read files or standard input and print to standard output, and `wc`
 *      only reads input and prints counts (so options and paths, including
 *      `--files0-from`, are all inert). `find` is checked position by
 *      position against a whitelist:
 *      leading `-H` / `-L` / `-P`, then starting paths until the first token
 *      that starts with `-`, `!` or `,`, then the expression. Every
 *      expression token must be a known zero-argument predicate/operator, a
 *      known one-argument predicate (with its operand consumed), or a
 *      `-newerXY` form. Unknown predicates, abbreviations and write/exec
 *      actions (`-delete`, `-exec`, `-fprint`, `-files0-from`, …) fail.
 *
 * Deliberately NOT covered:
 *   - Any command not in the table (`cat`, `sed`, `awk`, `tee`, …).
 *   - `find` actions that write or execute (`-delete`, `-exec`, `-execdir`,
 *     `-ok`, `-okdir`, `-fprint*`, `-fls`, `-D`, `-O`, `-files0-from`).
 *   - Parentheses grouping and backslash escapes: the whole text forbids
 *     both, so `find . \( -name x \)` and `find . -printf "%p\n"` ask.
 *   - Separators inside quotes: `find . -name "a;b"` is split at the `;` and
 *     asks (fail-closed, same as the git layer).
 *
 * Dependency-free on purpose: pure text in, label or undefined out, so the
 * rules are unit-testable without a host.
 */
/** Shell syntax we refuse to re-parse, tested against the WHOLE command text
 *  before it is split. Mirrors `read-only-git.ts` (quotes are handled per
 *  segment by the tokenizer). */
const SHELL_SYNTAX = /[<>$`(){}\x5c\r\u0000]/;
/** Command separators, collapsed: `;`, `&`, `|` and newline. Runs collapse so
 *  `&&` / `||` / `|&` count as one separator; a leading/trailing separator
 *  still leaves an empty segment and aborts. */
const COMMAND_SEPARATOR = /[;&|\n]+/;
/** The literal command word must be followed by whitespace or end. */
const BASIC_COMMAND = /^(echo|pwd|ls|find|wc|grep|head)(?=\s|$)/;
/** `find` global options accepted only at the very front. */
const FIND_LEADING_OPTIONS = new Set(['-H', '-L', '-P']);
/** `find` expression tokens that take no operand. */
const FIND_ZERO_ARG = new Set([
    '-true', '-false', '-empty', '-nouser', '-nogroup',
    '-readable', '-writable', '-executable',
    '-print', '-print0', '-ls', '-prune', '-quit',
    '!', '-not', ',', '-a', '-and', '-o', '-or',
]);
/** `find` expression tokens that consume exactly the next token. */
const FIND_ONE_ARG = new Set([
    '-name', '-iname', '-path', '-ipath', '-wholename', '-iwholename',
    '-regex', '-iregex', '-lname', '-ilname', '-type', '-xtype',
    '-size', '-mtime', '-mmin', '-atime', '-amin', '-ctime', '-cmin',
    '-newer', '-anewer', '-cnewer', '-user', '-group', '-uid', '-gid',
    '-perm', '-links', '-inum', '-samefile', '-fstype', '-maxdepth',
    '-mindepth', '-used', '-printf',
]);
/** `-newerXY` (e.g. `-newermt`) takes one operand like `-newer`. X is one of
 *  `a` / `B` / `c` / `m`; Y is one of those plus `t` (find's own letters). */
const FIND_NEWER_XY = /^-newer[aBcm][aBcmt]$/;
/** Split one segment into shell words. Returns undefined on an unclosed
 *  quote. Backslash, `$` and backticks never reach here (rule 1). */
function tokenize(segment) {
    const tokens = [];
    let current = '';
    let inToken = false;
    let quote;
    for (let index = 0; index < segment.length; index += 1) {
        const character = segment[index];
        if (quote !== undefined) {
            if (character === quote) {
                quote = undefined;
            }
            else {
                current += character;
            }
            inToken = true;
            continue;
        }
        if (character === '"' || character === "'") {
            quote = character;
            inToken = true;
            continue;
        }
        if (/\s/.test(character)) {
            if (inToken) {
                tokens.push(current);
                current = '';
                inToken = false;
            }
            continue;
        }
        current += character;
        inToken = true;
    }
    if (quote !== undefined)
        return undefined;
    if (inToken)
        tokens.push(current);
    return tokens;
}
/** Check the arguments after the literal `find` word. */
function matchFind(args) {
    let index = 0;
    while (index < args.length && FIND_LEADING_OPTIONS.has(args[index]))
        index += 1;
    // Starting paths run until the first token that starts with `-`, `!` or `,`.
    let paths = 0;
    while (index < args.length) {
        const token = args[index];
        if (token.startsWith('-') || token.startsWith('!') || token.startsWith(','))
            break;
        paths += 1;
        index += 1;
    }
    // The expression is consumed strictly by position: a one-argument predicate
    // eats the next token even if that token looks like an action. This is what
    // lets `find . -name "-delete"` pass while `find . "-delete"` fails.
    const expressionStart = index;
    while (index < args.length) {
        const token = args[index];
        if (FIND_ZERO_ARG.has(token)) {
            index += 1;
            continue;
        }
        if (FIND_ONE_ARG.has(token) || FIND_NEWER_XY.test(token)) {
            if (index + 1 >= args.length)
                return false; // missing operand
            index += 2;
            continue;
        }
        return false;
    }
    // Bare `find` and `find -H` have nothing to list; require at least one path
    // or one expression token after the leading options.
    return paths > 0 || expressionStart < args.length;
}
/** One segment: literal command word, quote-aware tokenization, then the
 *  per-command rule. The caller guarantees the whole text is free of
 *  `SHELL_SYNTAX` and non-empty. */
function matchSegment(segment) {
    const trimmed = segment.trim();
    if (trimmed.length === 0)
        return undefined;
    const head = BASIC_COMMAND.exec(trimmed);
    if (head === null)
        return undefined;
    const command = head[1];
    const tokens = tokenize(trimmed);
    if (tokens === undefined)
        return undefined;
    // Rule 3 guarantees the raw first word is the literal command; keep the
    // token check so a malformed token stream can never slip past.
    if (tokens[0] !== command)
        return undefined;
    if (command !== 'find')
        return command;
    return matchFind(tokens.slice(1)) ? 'find' : undefined;
}
/**
 * Match a shell command against the read-only basic-command fast-path.
 *
 * @param command - The raw `bash` / `pwsh` command text (may be undefined
 *   when the tool arguments carry no `command` string).
 * @returns A short label for the matched command — `'pwd'`, `'ls'`, `'find'`,
 *   `'wc'`, `'grep'`, `'head'`, `'echo'`, or the links of a chain joined with
 *   `' + '` (`'pwd + echo + ls + find + wc'`) — for the decision log, or
 *   undefined when the command must keep asking for approval.
 */
export function matchReadOnlyCommand(command) {
    if (typeof command !== 'string')
        return undefined;
    const trimmed = command.trim();
    if (trimmed.length === 0)
        return undefined;
    if (SHELL_SYNTAX.test(trimmed))
        return undefined;
    const labels = [];
    for (const segment of trimmed.split(COMMAND_SEPARATOR)) {
        const label = matchSegment(segment);
        if (label === undefined)
            return undefined;
        labels.push(label);
    }
    return labels.join(' + ');
}
//# sourceMappingURL=read-only-commands.js.map