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
export declare function matchReadOnlyCommand(command: string | undefined): string | undefined;
//# sourceMappingURL=read-only-commands.d.ts.map