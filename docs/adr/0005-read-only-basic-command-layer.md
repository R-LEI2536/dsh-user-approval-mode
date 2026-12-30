# Read-only basic commands are a separate strict layer, not an extension of the git parser

Status: accepted.

`pwd`, `ls`, `find`, `wc`, `grep`, and `head` are read-only in their plain forms, but they still
belong to the shell family: `request` and `auto-edit` prompted on every one of
them, and `smart` paid an LLM round-trip. The existing read-only git fast-path
(`src/read-only-git.ts`, ADR 0003) already solved the same friction for git,
but its parser is git-specific: it rejects quoted arguments and has no notion
of `find`'s positional expression grammar. We added a **second, independent
read-only command layer** (`src/read-only-commands.ts`) that matches a whole
command text only when every link is a strictly parsed `pwd` / `ls` / `find` /
`wc` / `grep` / `head` invocation (or an `echo` decoration line). The git layer's parser, switch, and
log tag are unchanged. The new layer has its own switch, `readOnlyCommands`
(default on), and its own log tag.

## Considered options

1. **Extend `read-only-git.ts` with a `pwd` / `ls` / `find` / `wc` / `grep` / `head` branch.** Rejected:
   the git parser's safety argument depends on rejecting quotes in git
   segments (a quoted flag name hides from the flag checks), while the basic
   layer needs quote-aware tokenization so `ls "dir name"`,
   `find . -name "*.md"`, `grep -n "needle" file`, `head -n 5 "dir name/file"`,
   and `wc -l "dir name/file"` can match. Sharing one parser would either reopen the
   git quote rule or force the basic layer to reject common read-only forms.
   Separate modules also keep the two switches and decision-log tags
   independent, and leave the existing git tests untouched. (The git layer
   later gained `head` and then `pwd` only as links in a chain that also
   contains a git invocation, under its no-quotes rule; standalone `head` /
   `pwd` and the other basic commands remain here. See ADR 0003 revisions 3
   and 4.)
2. **A regex allowlist, mirroring the danger list.** Rejected for the same
   reason as ADR 0003: the danger list is a blocklist where a loose pattern
   only costs an extra prompt; an allowlist has the opposite failure polarity,
   and no regex expresses `find`'s positional rules (`-name "-delete"` is an
   operand, `"-delete"` alone is an action).
3. **Reuse the git layer's whitespace-only tokenization.** Rejected: `ls` and
   `find` routinely take quoted arguments with spaces or globs. The basic
   layer therefore tokenizes each segment with shell quoting rules, while the
   whole-text forbidden set (`<` `>` `$` backtick `(` `)` `{` `}` `\` CR NUL)
   is shared with the git layer. The git layer's quote rule stays as strict as
   before.
4. **Let a chain mix links from both layers.** Rejected: each layer's safety
   argument is "every link matches this grammar as a whole". A combined parser
   would need to prove the union safe, and the union is exactly where an
   accidental widening could hide. Keeping the layers separate makes
   `git status && wc -l README.md` fail both and fall through to the existing
   prompt / classifier path; the only cross-layer links are the chain-dependent
   `head` and `pwd` links owned by the git layer when a git link is present
   (ADR 0003 revisions 3 and 4). The cost is one extra prompt for a chain that
   could be statically allowed; that is the intended fail-closed direction.
5. **Accept `find` by blacklisting write/execute actions.** Rejected: the
   action list grows (`-delete`, `-exec`, `-execdir`, `-ok`, `-okdir`,
   `-fprint*`, `-fls`, `-D`, `-O`, `-files0-from`, …), and an unlisted action
   would be a silent grant. The whitelist names only the predicates the agent
   uses and rejects everything else, including abbreviations.

## Why

- **Independence preserves both parsers' guarantees.** The git layer keeps its
  no-quotes rule, its switch, and its log tag. The basic layer gets the quote
  handling its commands need, its own switch, and its own tag.
- **The same conservative shell-syntax gate runs first.** The whole text is
  rejected when it contains redirection, substitution, subshell/block
  characters, a backslash, CR, or NUL. Splitting on `;` `&` `|` and newline is
  deliberately not quote-aware, so a separator hidden inside quotes costs a
  false rejection (`find . -name "a;b"` asks), never a silent grant. Every
  segment must pass, and an empty/whitespace-only segment aborts.
- **The command word must be literal.** `sudo ls`, `/bin/ls`, `"ls" -la`,
  `sudo wc`, `/usr/bin/wc`, `"wc" -l`, `sudo grep`, `/bin/grep`, `"grep" x`,
  `sudo head`, `/bin/head`, `"head" -1`, `ec"ho" x`, and `cd / && ls` fail the
  "literal `echo` / `pwd` / `ls` / `find` / `wc` / `grep` / `head` followed by
  whitespace or end" rule. Arguments are then tokenized
  with single/double quote grouping and concatenation; an unclosed quote
  fails.
- **`echo`, `pwd`, `ls`, `wc`, `grep`, and `head` are stdout-only once
  redirection is excluded.** `echo`, `pwd`, and `ls` arguments are inert, so
  any tokenized arguments are accepted. `wc` reads standard input or file
  contents, but it prints only line, word, and byte counts and has no write or
  execute option, so every tokenized argument (options and paths, including
  `--files0-from`) is accepted as well. `grep` and `head` likewise read files
  or standard input and print only to standard output; neither has an option
  that writes a file, executes a program, or reaches the network, so every
  tokenized argument is accepted. `echo`
  remains the one non-basic command allowed inside a basic chain.
- **`find` is checked by position against a whitelist.** Leading `-H` / `-L` /
  `-P`, then starting paths until the first token starting with `-`, `!`, or
  `,`, then the expression. Zero-argument predicates/operators and
  one-argument predicates (including `-newerXY` forms such as `-newermt`) are
  the only accepted expression tokens. A one-argument predicate consumes the
  next token even if it looks like an action, so `find . -name "-delete"`
  passes; `find . "-delete"` and `find . -name x -delete` fail. Unknown
  predicates, abbreviations, missing operands, and every write/execute action
  fail. Bare `find` and `find -H` (no path and no expression) fail as well.
- **Ordering keeps the danger list as the hard floor.** In smart mode the
  evaluator checks the danger list first, then the git layer, then the basic
  layer, then session memory and the LLM. The gate's sandbox-escalation guard
  still runs before the evaluator. A top-level `run_code` call is excluded
  from the basic layer and stays owned by the code-structure gate.

## Consequences

- `readOnlyCommands` is a volatile Config field (default `true`), exposed as a
  settings-page switch under "只读基础命令 / Read-only basic commands". Existing
  deployments get the new behaviour on upgrade and can turn it off to restore
  "shell always asks" for `pwd` / `ls` / `find` / `wc` / `grep` / `head` under
  `request` and `auto-edit` (and remove the shortcut from `smart`). The client `FALLBACK`,
  `readValue`, and locale entries were extended alongside the schema.
- Allowed calls log
  `[dsh-user-approval[read-only-commands]] decision=allow detail=<label>`,
  where the label is `pwd` / `ls` / `find` / `wc` / `grep` / `head` / `echo` or
  the chain links joined with ` + `. The git tag and the smart decision tag are
  unchanged.
- A mixed chain does not cross layers: `git status && wc -l README.md` asks
  under `request` / `auto-edit` and falls through to session memory / the
  classifier under `smart`.
- `head` and `pwd` are the links whose layer depends on the chain: a chain
  that contains a `head` or `pwd` link and at least one git invocation
  (`git log | head`, `head -1 file && git status`, `git status && pwd`,
  `pwd && git log`) is handled by the git layer and follows
  `readOnlyGitCommands`; without a git link, `head` and `pwd` stay with the
  basic layer and follow `readOnlyCommands`.
- Request and auto-edit mode contracts narrow again: "shell family requires
  approval" now has both a read-only git exception and a read-only basic
  command exception. CONTEXT.md states the new layer separately.
- **Accepted boundaries (fail-closed):** parentheses grouping and backslash
  escapes are rejected for the whole text, so `find . \( -name x \)` and
  `find . -printf "%p\n"` ask. Separators inside quotes ask because splitting
  is not quote-aware (`find . -name "a;b"`). `find` abbreviations are not
  accepted (`-nam`, `-maxdep` ask). Starting paths may be zero when an
  expression is present (`find -name "*.md"`), and a path-only expression
  (`find .`) is allowed; bare `find` / `find -H` are not.
- Tests live in `test/read-only-commands.test.ts`,
  `test/gate-read-only-commands.test.ts`, and the smart evaluator test file;
  the READMEs, CONTEXT.md, and the bundled shell-style skill document the new
  grammar and switch.
