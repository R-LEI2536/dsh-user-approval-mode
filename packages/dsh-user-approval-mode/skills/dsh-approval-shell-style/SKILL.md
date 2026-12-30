---
name: dsh-approval-shell-style
description: Load before writing git inspection, pwd/ls/find/wc/grep/head, or commit-review commands in a session with dsh-user-approval, and whenever an approval prompt blocks shell work or a command was rejected. It gives the command shapes the read-only git and basic fast paths accept (read-only segments, echo, head/pwd in git chains, pipes within one layer; no redirects, other mixed chains, or cd) and the always-allowed read-only tools that cover inspection instead. Not for changing the plugin's code.
whenToUse: Before writing git status/log/diff/show, pwd/ls/find/wc/grep/head, or review commands under dsh-user-approval, after an approval prompt or a rejected command, or when another skill needs an approval-friendly command style.
---

# Approval-friendly shell style

This skill ships with the `dsh-user-approval` plugin. When the plugin is mounted, every tool call is classified by tool family: read-only tools are allowed in every mode; the shell family asks for approval in `request` and `auto-edit`; and two strict read-only fast paths (`readOnlyGitCommands` and `readOnlyCommands`, both on by default) skip that prompt.

## 1. Prefer the always-allowed tools

Use `read`, `glob`, `grep`, `list_directory`, `read_image`, and `todo_write` for inspection: they never prompt. `cat` and `tail` are shell-family commands and do prompt; plain `pwd` / `ls` / `find` / `wc` / `grep` / `head` segments may pass the basic fast path in section 3.

## 2. The read-only git fast path

A command skips approval only when every condition holds:

1. The text is a chain of segments joined by `&&`, `;`, `|`, or newlines, and every segment qualifies on its own — one bad link sends the whole chain back to approval.
2. Each segment is either `echo <any text>`, `head <any arguments>`, `pwd <any arguments>`, or `git <read-only invocation>`; a chain containing `head` or `pwd` must also contain at least one git segment.
3. The whole text contains none of: `<` `>` (redirection), `$`, a backtick, `(`, `)`, `{`, `}`, a backslash line continuation, CR, or NUL.
4. A non-echo segment (git, `head`, or `pwd`) contains no quotes (`'` or `"`). An echo segment may quote its text.
5. Only the global options `-C <path>`, `--no-pager`, and `-P` may precede the subcommand; any other global option (`-c`, `--git-dir`, `--exec-path`, `--work-tree`, …) disqualifies the segment.
6. The subcommand and its arguments match the table below, and no argument is `--ext-diff`, `--textconv`, or `--output*`.

| Kind | Subcommands | Constraint |
|---|---|---|
| Always read-only | `status` `log` `diff` `show` `rev-parse` `rev-list` `describe` `shortlog` `show-ref` `for-each-ref` `ls-files` `ls-tree` `blame` `name-rev` `merge-base` `count-objects` | Any arguments, subject to rules 3–6 |
| Listing only | `branch` | No positional argument (`git branch dev` creates a branch); `-a`, `-v`, `--show-current` are fine |
| Listing / verify | `tag` | No positional argument, or `-l` / `--list` / `-v` / `--verify` (`git tag -l v1*` works); `-a`, `-s`, `-d`, `-m` disqualify |
| Local read | `remote -v` / `remote get-url`, `stash list` / `stash show`, `worktree list`, `submodule status` / `submodule summary` | Only those sub-forms; bare `git stash` writes |

`head` and `pwd` are also accepted as non-git links, but only in a chain that also has a git segment (`git status | head -50`, `git log | head`, `git status && pwd`, `pwd && git log`, `git status && pwd -P`); their arguments are plain tokens with no quotes. A head-only or pwd-only chain (`head -n 5 README.md`, `ls | head`, `pwd && ls`) belongs to section 3.

**Common forms that drop back to approval:** `git log --format='%h %s'` (quotes), `git status 2>&1` (redirection), `git log | cat` (non-git consumer), `git status | grep` (cross-layer pipe), `git status | head "file name"` and `git status && pwd "x"` (quoted non-git link argument), `git status && /bin/pwd` (path), `cd repo && git status` (`cd`), `git -C "a b" status` (quoted path), `git grep` / `git check-ignore` / `git config` / `git cat-file` (not in the table), `git ls-remote` (network), and every writing subcommand.

## 3. The read-only basic-command fast path

A command skips approval only when every segment is a literal `pwd`, `ls`, `find`, `wc`, `grep`, or `head` invocation, or an `echo` line, and:

1. The whole text contains none of: `<` `>` (redirection), `$`, a backtick, `(`, `)`, `{`, `}`, a backslash, CR, or NUL. Splitting on `;` `&` `|` or newline is not quote-aware, and an empty segment rejects the chain.
2. `pwd`, `ls`, `wc`, `grep`, and `head` accept any tokenized arguments. Arguments may use single/double quotes (quotes group and are removed, adjacent fragments concatenate); an unclosed quote disqualifies the segment. `grep` and `head` only read files or standard input and print to standard output, and `wc` only reads input and prints counts; none of them has an option that writes a file, executes a program, or reaches the network (every `wc` option and path, including `--files0-from`, is accepted).
3. `find` accepts leading `-H` / `-L` / `-P`, starting paths, then only these expression tokens:
   - Zero-argument: `-true` `-false` `-empty` `-nouser` `-nogroup` `-readable` `-writable` `-executable` `-print` `-print0` `-ls` `-prune` `-quit`, and operators `!` `-not` `,` `-a` `-and` `-o` `-or`.
   - One-argument (the next token is the operand): `-name` `-iname` `-path` `-ipath` `-wholename` `-iwholename` `-regex` `-iregex` `-lname` `-ilname` `-type` `-xtype` `-size` `-mtime` `-mmin` `-atime` `-amin` `-ctime` `-cmin` `-newer` `-anewer` `-cnewer` `-user` `-group` `-uid` `-gid` `-perm` `-links` `-inum` `-samefile` `-fstype` `-maxdepth` `-mindepth` `-used` `-printf`, plus `-newerXY` forms such as `-newermt`.
4. `find` write/execute actions (`-delete` `-exec` `-execdir` `-ok` `-okdir` `-fprint*` `-fls` `-D` `-O` `-files0-from`), unknown predicates, abbreviations, missing operands, parentheses, and backslash escapes are rejected.
5. The two fast paths do not cross-match except for the chain-dependent `head` and `pwd` links: a chain that also has a git segment and a `head` or `pwd` link belongs to the git layer (`git log | head`, `git status && pwd`, `pwd && git log`), while a head-only or pwd-only chain (`head -n 5 README.md`, `ls | head`, `pwd && ls`) belongs here. A mixed chain such as `git status && wc -l README.md` matches neither and asks. `sudo ls`, `/bin/ls`, `"ls" -la`, `sudo wc`, `/usr/bin/wc`, `"wc" -l`, `sudo grep`, `/bin/grep`, `"grep" x`, `sudo head`, `/bin/head`, `"head" -1`, `/bin/pwd`, `cd / && ls`, `ls > out`, and `ls | cat` also ask.

Examples that pass: `pwd -P`, `pwd && ls`, `ls -la /tmp`, `ls "dir name"`, `wc -l README.md`, `wc -c -- README.md`, `wc --files0-from=list`, `wc -l "dir name/file"`, `grep -n needle README.md`, `head -n 20 README.md`, `find . -maxdepth 2 -type f -name "*.md"`, `find . -name "-delete"`, `find . -type f -name "*.ts" -print0`, `wc -l file | head`, `ls | head`, `pwd && wc -l src/index.ts`, `pwd && echo "=== x ===" && ls && find . -name "*.ts"`.

## 4. Recipes

```bash
# Workspace overview
git status --porcelain=v1 -uall && echo ---BRANCH--- && git branch --show-current && echo ---LOG--- && git log -n 3 --oneline

# Changed and untracked files
git diff --stat HEAD && echo ---UNTRACKED--- && git ls-files --others --exclude-standard

# Limit a long listing
git status --porcelain=v1 -uall | head -50

# A read-only git chain with pwd
git status --short && pwd

# Commit message style (sha + body, no quotes)
git log -n 4 --format=%h%n%B

# Per-commit review
git show --stat --oneline <sha1> <sha2>

# Another working tree (-C instead of cd)
git -C /path/to/repo status --short
```

- Prefer quote-free output options: `--oneline`, `--format=%h%n%B`, `--name-only`, `--stat`. Formats with spaces (`%h %s`) need quotes and therefore prompt.
- Put several read-only commands on separate lines instead of one long `&&` chain; both are free, and the newlines are easier to read.
- `git branch --list <pattern>` has a positional argument and prompts; list all branches and filter with the grep tool instead.

## 5. Prompts that are expected

`git add`, `git commit` (including heredocs), `git switch` / `checkout`, `git merge` / `rebase` / `reset`, `git push` / `fetch` / `pull` / `ls-remote`, `git apply`, `git check-ignore`, `git diff > file`, `node` / `pnpm` / `npm` / `python` scripts, and `cat` all prompt. Plain `pwd` / `ls` / `find` / `wc` / `grep` / `head` segments in basic-only chains may pass the basic fast path when they follow section 3's grammar; `git status && pwd` passes the git fast path when `readOnlyGitCommands` is on. Turning `readOnlyGitCommands` off makes `git status && pwd` prompt without affecting a pwd-only chain; turning `readOnlyCommands` off makes `pwd` prompt without affecting `git status && pwd`. Quoted `pwd` arguments in a git chain (`git status && pwd "x"`) and `/bin/pwd` still prompt. This is the gate working as designed: do not decompose a write into odd forms, pipe around it, or reach for `sandbox_permissions` just to avoid a prompt.

In `smart` mode, a shell command that is a single standalone `sleep` is denied outright without a prompt (`smartDenySleep`, default on) and returns "Standalone sleep commands are denied. Use job_output to wait for a background job, wait_agent to wait for subagents, or continue with other work." Do not wrap it in a chain, a wrapper, a loop, or quotes to try to get around the denial — use `job_output` or `wait_agent` instead.

## 6. After a rejection

- Do not retry the same command, and do not rerun the same work under another form.
- Try a grammar fix first: drop quotes, pipes, redirection, or `cd`, and switch to quote-free flags. A read-only git or basic-command chain that now parses goes back through the fast path.
- When the call really needs to write, reach the network, or escalate, say so and let the user decide.
- `sandbox_permissions` is only valid together with `justification`; omit both when approvals are disabled.
- If a command did not run, report that it was not verified — never invent its output.

## 7. PTC preset sessions

In a session on the `ptc` agent preset the model can call only `run_code`; the other tools are reachable only as `tools.*` bindings inside the program. The gate applies at both levels:

- A top-level `run_code` passes without a prompt when the program is pure `tools.*` calls plus the variables and `return` that receive their results, or — while the `runCodePureExpressions` switch is on (default) — recognized computation: call-free pure expressions (arithmetic, comparisons, template assembly, literal-index reads), control flow (`if` / `for` / `while` / `switch` / `try`, bodies checked the same way), and whitelisted builtin methods (`.map` / `.slice` / `.sort` / `Object.keys` / `JSON.parse` / …) whose callbacks are checked the same way. A `tools.*` call stays gated wherever it hides; anything else — imports, any call not on the whitelist, `new`, dynamic member access, or a binding that shadows `tools` — makes the whole program prompt under request and auto-edit; smart mode fast-allows the recognized shapes before the classifier and sends the rest through it. A top-level prompt carries a `[code: …]` summary of the program.
- Every `tools.write` / `tools.bash` / `tools.read` sub-call passes exactly the gate described above, under its real tool name. So the same rules apply: prefer `tools.read` / `tools.glob` / `tools.grep` over `tools.bash`, and keep `tools.bash` command text inside the read-only fast-path grammar.
- A PTC sub-call's approval prompt adds a `[args: …]` summary (the command or path, one line, up to 200 characters) because the host dialog cannot render a nested call's arguments. Read it before approving. A mixed program that prompted at the top level prompts again per gated sub-call; that double prompt is by design, not a bug to code around.
- A rejected sub-call raises `ToolCallError` for that binding only. Catch it, do not retry the same call in another shape, and report what was not verified.
- Approval prompts wait inside the `run_code` run budget (default 120 s, capped at 600 s). Batch a program's gated calls instead of queueing many prompts, or the run can end while it waits.
- A direct `import('node:fs')` / `node:child_process` inside the program skips the sub-call gate and is bounded only by the sandbox. Under request / auto-edit it now stops the whole program at a top-level prompt instead of running silently — do not use it to route around a prompt.

## 8. Self-check

- Is every segment a read-only `git` subcommand, a `pwd` / `ls` / `find` / `wc` / `grep` / `head` invocation, or an `echo`?
- For `find`: only whitelisted predicates and operators, no write/execute actions, no parentheses or backslash escapes?
- Is any chain with a git segment limited to `echo`, `head`, or `pwd` as its non-git links, and does any chain with `head` or `pwd` also contain a git segment? A mixed chain with another basic command (`git status && wc -l README.md` or `git status | grep`) asks.
- Any quotes inside a git, head, or pwd segment? Any redirection, `$`, backtick, or parentheses anywhere?
- Is every pipe consumer allowed by the same layer? `head` is allowed inside a git chain and in basic-only chains; `pwd` is allowed as a link in a git chain and in basic-only chains; a cross-layer pipe such as `git status | grep` asks; `cat`, `sed`, and `awk` ask.
- Any `cd`, `sudo`, `env`, `sh -c`, `-c`, `--git-dir`, or `/bin/pwd` in a git chain?
- In `smart` mode, is a wait written as a single `sleep`? That is denied outright — use `job_output` or `wait_agent`, and do not route around the denial with a chain, wrapper, loop, or quotes.
- Are writes and network calls expected to prompt, rather than something to work around?

## Maintenance

The behaviour sources are this plugin's `src/read-only-git.ts` and `src/read-only-commands.ts`; their rationale and accepted boundaries are in `docs/adr/0003-read-only-command-fast-path.md` and `docs/adr/0005-read-only-basic-command-layer.md`. PTC-preset behaviour and its limits are in `docs/adr/0004-run-code-is-a-transport.md`. The smart-mode single-sleep hard denial is `src/smart-sleep-deny.ts` (`docs/adr/0006-smart-single-sleep-deny.md`). Keep this skill in sync when either parser or the sleep matcher changes. An approved chain is logged as `[dsh-user-approval[read-only-git]] decision=allow detail=<label>` or `[dsh-user-approval[read-only-commands]] decision=allow detail=<label>`.

`description` is the only trigger surface. The session catalog renders `- \`name\`: description` and nothing else: whitespace is collapsed, and the text is truncated with `...` past `catalogDescriptionMaxLength` (500 characters by default in `tool-skill`). `whenToUse` is stored and shown in the UI, but it never reaches the model's decision, so a cue that lives only there is a cue that never fires. Keep the situation that should make an agent load this skill in the first clause of `description`, and keep the whole line under 500 characters.
