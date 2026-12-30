# Read-only git commands are auto-allowed by a strict parser, not by a configurable list

Status: accepted (revised — see "Revision history").

The agent spends a large share of its shell calls on `git status`, `git log`,
`git diff` and friends, which are read-only but still landed in the shell
family — so `request` and `auto-edit` prompted on every one of them, and
`smart` paid an LLM round-trip for them. We added a **read-only command
fast-path**: when the command text is a chain of strictly-parsed read-only
invocations (a `git status` / `git log` link, an `echo` decoration line, or a
`head` / `pwd` link in a chain that also contains a git link), the gate allows it
without prompting (request / auto-edit / smart) and the smart-mode evaluator
skips session memory and the classifier. The rules are code
(`src/read-only-git.ts`), not configuration; the only knob is the
`readOnlyGitCommands` switch (default on).

## Considered options

1. **Do nothing.** `read/glob/grep` already cover file browsing and the
   `askReason` copy tells the model to prefer them. Rejected: git state is not
   file browsing — there is no dedicated tool for "what changed on this
   branch" — so the prompts are pure friction, and the friction is exactly
   where the agent's loop is hottest.
2. **A regex allowlist, mirroring the danger list's shape.** Rejected, and
   this is the decision worth remembering: the danger list is a *blocklist*,
   where a pattern written too loosely costs one extra prompt, so prose-shaped
   regexes are the right tool there. An allowlist has the opposite failure
   polarity — a pattern written too loosely is a silent grant — and no regex
   can express "`git tag` counts only when it carries no positional argument".
   The two mechanisms are deliberately asymmetric, so the fast-path parses.
3. **A deployer-configurable subcommand list.** Rejected: a flat list of
   names cannot carry the per-subcommand argument rules (`branch`, `tag`,
   `stash`, `remote` are read-only bare and write with a positional), and
   letting a deployer name `push` in it would convert a read-only allowlist
   into an arbitrary-command one.
4. **A settings-page field (user-editable).** Rejected: ADR 0001/0002 drew the
   line at the safety floor — the deployer owns it, the end user does not get
   to widen what runs unprompted (`smartDangerPatterns` and the classifier
   prompt are likewise deployer-only).
5. **Skip the fast-path in smart mode** (keep it request/auto-edit only).
   Rejected: the same command class is the same friction there, and paying an
   LLM call for `git status` is the worst of both worlds.

## Why

- **A strict parser is auditable in a way a regex is not.** Everything that
  redirects, substitutes, quotes a git argument, prefixes a wrapper (`sudo`,
  `env`, `sh -c`), or passes a config/exec/path global option (`-c`,
  `--exec-path`, `--git-dir`, …) fails to match and keeps asking, and a chain
  is accepted only link by link. So does every subcommand whose read-only form
  is bare-only, and `--output*` / `--ext-diff` / `--textconv`. The bias is
  deliberately one-sided: `undefined` means "ask".
- **Composition adds no capability, so long as every link is vetted.** The
  shell only sequences processes: `git status && git log` is exactly those two
  allowed commands, and an `echo "=== x ==="` between them writes to stdout and
  nothing else. So the parser splits on `;` `&` `|` and newline and requires
  EVERY segment to pass the same table — one bad link (`git status && rm -rf /`,
  `git log | cat`) drops the whole chain back to "ask". Redirection is still
  rejected for the entire text before the split, which is the only way `echo`
could write a file (`echo x > f`), and quotes are still banned in non-echo
segments (`head` and `pwd` included) because a quoted flag name hides itself
from the flag checks (`git diff "--output=/tmp/x"`, `git status && pwd "x"`);
echo arguments may be quoted because they are inert text.
- **This does not re-open ADR 0002's rejected "pure-rule auto-approve".**
  That option replaced the classifier for *all* shell commands and was
  rejected for not scaling. This is a short-circuit for the single
  highest-frequency class of read-only command; the LLM still owns the long
  tail.
- **The ordering preserves "the danger list is a hard floor".** The fast-path
  is checked after the danger list (inside the evaluator, not in the gate), so
  even a deployer-added `smartExtraDangerPatterns` entry that matches a
  `git status` wins and the call still asks. Putting it in the gate would have
  made that invariant quietly false for configured patterns.
- **The sandbox-escalation guard stays first.** In smart mode a call carrying
  `sandbox_permissions` is intercepted before the evaluator runs, so a
  read-only command cannot smuggle a widening request past the user.

## Consequences

- `readOnlyGitCommands` is one of the settings namespace's volatile fields, so
  it defaults to `true` and is exposed as a switch on the settings page
  (`Tool classification` card). Existing deployments (including
  `cordis.patch.yml` files that never mention it) get the new behaviour on
  upgrade and must turn the switch off to keep "shell always asks" in request
  and auto-edit. A deployer can still pin a `base` in `cordis.yml`; a user
  override wins over that base, and the row's Reset falls back to it.
- Request mode's documented contract narrows: "shell family requires
  approval" now has a read-only git exception. CONTEXT.md states it in the
  mode definitions rather than leaving it to the mode table.
- Decision logging uses a dedicated tag,
  `[dsh-user-approval[read-only-git]] decision=allow detail=<label>`, in every
  gated mode, where the label is either the single link (`detail=status`) or
  the chain (`detail=status + echo + diff`). The existing
  `[dsh-user-approval[smart]]` lines are unchanged, so existing greps keep
  working.
- The client settings component needed a `FALLBACK` entry and `readValue` line
  for the new field (`Required<Config>` in `src/client/ApprovalModeSettings.tsx`)
  plus the switch row; the client bundle must be rebuilt alongside the server
  one.
- **Accepted ceiling (not closed):** `diff` / `log` / `show` / `blame` still
  execute a repository-configured textconv filter or external diff driver,
  because git does that itself and no command-text check can see it. We only
  reject the explicit `--ext-diff` / `--textconv` opt-ins. Closing it would
  need forcing `--no-textconv`/`--no-ext-diff` onto every diff-family
  invocation, which changes the output the user asked to see.
- **Accepted boundary:** quoted arguments in a non-echo segment do not match,
  so `git log --format='%h %s'`, `git -C "a b" status`,
  `git status | head "file name"`, `git status && pwd "x"`, and git's
  `%(atom)` format syntax (`(` is rejected) keep asking — fail-closed beats a
  quote-aware tokenizer. Echo arguments may be quoted (`echo "=== x ==="`).
- **Accepted boundary:** a pipe into any other non-git consumer
  (`git log | cat`, `git log | tee out`), every redirection
  (`git status 2>&1`, `git log > f`), and `cd repo && git status` keep asking.
  `head` and `pwd` are the allowed non-git links, and only inside a chain that
  still contains a git link; a head-only or pwd-only chain (`head -n 5
  README.md`, `ls | head`, `pwd && ls`) stays with the basic layer
  (`readOnlyCommands`). A broader viewer/filter table would need a write-flag
  audit per command (`sort -o`, `sed -i`, `tee`, `awk`), which is not worth
  one saved prompt; `cd` changes what the following links read.

## Revision history

- **Revision 4**: `pwd` is now accepted as a non-git link in a git chain,
  following the same rule as `head`: the chain must also contain at least one
  git link, and the non-echo no-quotes rule still applies. `git status && pwd`,
  `pwd && git log`, and `git status && pwd -P` follow `readOnlyGitCommands`
  and log labels such as `status + pwd` and `pwd + log`; pwd-only chains
  (`pwd`, `pwd && ls`, `pwd && head`) stay with the basic layer and
  `readOnlyCommands`. `git status && pwd "x"`, `git status && /bin/pwd`,
  redirection, and wrappers still ask. The pwd branch sits after the quote
  check and is not in `STDOUT_COMMANDS`, so pure pwd is not intercepted by the
  git layer.
- **Revision 3**: `head` is now accepted as a link in a git chain. `head` has
  no option that writes a file, executes a program, or reaches the network, so
  it is safe to allow. It is accepted only when the chain also contains at
  least one git invocation: a head-only chain (`head -n 5 README.md`,
  `ls | head`) remains the basic layer's, so its switch (`readOnlyCommands`),
  log tag (`read-only-commands`), and standalone behaviour are unchanged. The
  git layer's non-echo no-quotes rule still applies, so
  `git status | head "file name"` asks. `git log | head` moved from the
  accepted-boundary list to the allowed examples; `git status | grep` and
  `git log | cat` still ask.
- **Revision 2**: chains and `echo` lines were added after the fast-path had
  shipped and been verified live. Composition is safe under the same rule that
  made a single command safe — every link is vetted — so the change was
  splitting the text and moving the checks into a per-segment function, not a
  new mechanism. Two alternatives were rejected: allowing quotes globally
  (re-opens the `--output` bypass in a git segment) and a viewer whitelist
  (`head`, `cat`, `sort`) that would need a write-flag audit per command.
  `printf` was left out because the agent does not use it; adding a stdout-only
  name is one entry in `STDOUT_COMMANDS`.
- **Revision 1** (initial): `readOnlyGitCommands` was deployer-only (considered
  option 4 above rejected the settings-page control on the ADR 0001/0002
  boundary that keeps safety-floor knobs with the deployer). Revised after the
  code shipped and was verified live: the plugin's owner asked for the switch in
  the Web UI, so the field became `.volatile()` and gained a row on the settings
  page. The trade-off is small — the switch only moves between "every shell call
  asks" and "a strictly-parsed read-only git call does not" — and a deployer can
  still pin the strict `base`.
