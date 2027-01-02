# dsh-approval-policy-bundle

**Version 0.22.0** | [中文](./README.zh.md)

User approval bundle for DeepSeek Harness. One bundle (`dsh-approval-policy-bundle`) ships two components: **Approval modes** (`dsh-user-approval-mode`) controls when tools require confirmation, and **Reject policy** (`dsh-user-approval-reject`) controls what the model sees after you reject a tool call and whether that rejection also ends the current turn.

## Features

- **Five approval modes**: `request`, `auto-edit`, `smart`, `yolo`, and `off`.
- **Two independently switchable components in one bundle**: the Plugins page detail lists **Approval modes** and **Reject policy** under the `dsh-approval-policy-bundle` bundle, each with its own icon, localized title/description, and switched state.
- **Reject policy rewriting and turn stop**: the `onReject` setting (`'stop'` default, or `'continue'`) decides whether a rejected tool call ends the turn, while `messages` / `defaultMessage` rewrite the denial text and `stopOnRejectTools` scopes the behavior. The composer keeps both chips — **Approval** and **Reject policy** — and the Plugins page gives the reject row a configuration card.
- **Web UI selector and command**: switch modes from the chip under the composer or with `/approval-mode`.
- **Settings page**: edit tool family lists, sandbox policy, approval template, and the smart-classifier route without restarting DSH.
- **Smart shell classifier**: a five-step pipeline (danger list → read-only git and basic-command fast paths → session memory → LLM classifier → fail-safe) that auto-approves routine shell calls.
- **Read-only git fast path**: strictly parsed read-only git chains with optional `echo`, `head`, and `pwd` links (`head` and `pwd` only alongside a git link) are allowed without prompting in `request`, `auto-edit`, and `smart`.
- **Read-only basic command fast path**: strictly parsed `pwd` / `ls` / `find` / `wc` / `grep` / `head` chains and `echo` lines are allowed without prompting in `request`, `auto-edit`, and `smart`.
- **Smart single-sleep denial**: in `smart` mode, a shell command that is only a standalone `sleep` is denied outright without a prompt; chains, wrappers, loops, pipes, and redirections keep the normal flow (`smartDenySleep`, default on).
- **PTC preset support**: under the `ptc` preset, `run_code` programs are classified by code structure and each `tools.*` sub-call still passes the gate.
- **Bundled skill**: ships `dsh-approval-shell-style`, which shows the agent which commands are approval-friendly.
- **Sandbox integration**: switching modes writes the mode's configured sandbox policy.
- **Durable session state**: each session's mode is stored in the optional `user_approval_mode` storage domain and restored after DSH restart when the host mounts `storageDomain`; the in-memory map remains the live cache and fallback, and records left by sessions that no longer exist are pruned in the background on activation.
- **Drift guard**: the migrated rejection tests (8 cases, 27 assertions) and the `ApprovalError` / `APPROVAL_REJECTED` drift check run as part of the workspace `pnpm test`.

## Workspace Packages

| Package | Directory | Role |
|---------|-----------|------|
| `dsh-approval-policy-bundle` | repository root | Bundle shell: bundle title/description, icon, preview detail, and `cordis.patch.yml` inserting both component rows. Its entry exports nothing and registers no host or client behavior. |
| `dsh-user-approval-mode` | `packages/dsh-user-approval-mode` | Approval modes host gate, settings page, composer **Approval** chip, session mode storage, smart classifier, and the bundled shell-style skill. |
| `dsh-user-approval-reject` | `packages/dsh-user-approval-reject` | Reject policy host waterfall, composer **Reject policy** chip, and the Plugins-page row configuration card. |

All three packages live in the pnpm workspace (`pnpm-workspace.yaml`, `packages/*`) and are versioned together. The root manifest depends on both components with `file:packages/...` and lists their runtime files in its `files` whitelist, so the packed GitHub tarball carries both component packages; each package commits its built `lib/` output.

## Approval Modes

The modes are inspired by [Qwen Code](https://github.com/QwenLM/Qwen-Code).

| Mode | Edit Tools | Shell Tools | Other Tools | Read-Only Tools | Use Case |
|------|-----------|-------------|-------------|----------------|----------|
| `request` | Ask | Ask ¹ | Ask | Allow | Maximum security; all modifications require approval |
| `auto-edit` | Allow | Ask ¹ | Ask | Allow | Automatic file editing with shell oversight |
| `smart` | Allow | Classifier (5-step pipeline) ¹ | Ask | Allow | Auto-approve routine shell; dangerous or unclear calls still ask |
| `yolo` | Allow | Allow | Allow | Allow | No approval; full automation |
| `off` | Allow | Allow | Allow | Allow | Disabled; restore default DSH behavior |

¹ Except a strictly parsed read-only command chain (read-only git commands, `pwd` / `ls` / `find` / `wc` / `grep` / `head`, an `echo "…"` line, or those joined with `&&` `;` `|`), which is allowed without prompting in these three modes — see [Read-only git commands](#read-only-git-commands) and [Read-only basic commands](#read-only-basic-commands).

Under `smart`, a single standalone `sleep` is also denied before the five-step pipeline — see [Smart sleep denial](#smart-sleep-denial).

**The same table holds under the `ptc` agent preset.** That preset lets the model call only `run_code` directly; every other native tool is reachable only as a `tools.*` binding inside the program. The `run_code` call is classified first, then each sub-call passes the gate under its real tool name. Details and limits: [PTC preset](#ptc-preset-run_code).

**Mode switching also changes the sandbox.** Switching to a non-`off` mode writes the mode's `sandboxDefaults` value (default `workspace-write`), overriding any manual sandbox adjustment; `off` restores the composition default.

**Permission-presets interaction** (when the host mounts `dsh-permission-presets`): switching to a non-`off` mode restores the matching named preset (sandbox + `ask`) when one matches the mode's `sandboxDefaults`; otherwise it falls back to writing `sandbox/mode` directly. `off` always writes `sandbox/mode`.

## Installation

### From GitHub

```bash
dsh plugin --profile web add github:R-LEI2536/dsh-user-approval-mode
```

The built outputs (`lib/`) of the shell and both component packages are committed, and the root tarball packs both `packages/` components through its `file:` dependencies, so a GitHub install needs no build step: DSH reads each package's `lib/index.js` and (for components) `lib/client.js` from the installed bundle.

### From Local Directory (Development)

```bash
pnpm install && pnpm build
dsh plugin --profile web add /path/to/dsh-user-approval
```

The repository is the `dsh-approval-policy-bundle` shell; the two components are workspace packages under `packages/`. Run `pnpm build` after cloning and after every change under any package's `src/`; otherwise the Web UI keeps serving the previous bundle. Tests and typechecks run across all three packages:

```bash
pnpm test        # approval-mode tests + reject-policy tests and drift guard
pnpm typecheck   # both component test configs + shell
pnpm build       # both components + shell
```

Requires **DSH `^0.3.0-rc.2 || ^0.4.0-rc.1`** (0.3.x from rc.2, or 0.4.x from rc.1). Release history is in [CHANGELOG.md](./CHANGELOG.md); version-specific audits are in [`docs/`](./docs/).

## Usage

### Using the Web UI Mode Selector

The mode selector is the chip under the chat input box in DSH Web. It shows the current mode (for example, "Approval: Off") and is the recommended way to switch modes.

### Switching via Command

```
/approval-mode              # Show current mode
/approval-mode request      # Switch to request mode
/approval-mode auto-edit    # Switch to auto-edit mode
/approval-mode smart        # Switch to smart mode (LLM shell classifier)
/approval-mode yolo         # Switch to yolo mode
/approval-mode off          # Disable (restore default)
```

## Settings

Open **Settings → Approval Modes**. The page exposes the tool family lists, the `readOnlyGitCommands`, `readOnlyCommands`, `runCodePureExpressions`, and `smartDenySleep` switches, `sandboxDefaults` for each non-`off` mode, the approval prompt template, and the smart-classifier provider/model/effort pickers. Editable fields are **live** — they apply on the next tool call, with no restart — and **Reset** removes the user override.

The reject policy component is configured from the **Reject policy** row on the **Plugins** page (the row's Configure control opens its card) or live from the **Reject policy** composer chip. Its settings namespace is `reject-policy` and its Plugins row config key is `dsh-approval-policy-bundle#reject-policy`.

Values resolve in three layers:

```
schema defaults → cordis base (deployer config) → user override
```

User overrides are stored in the profile `cordis.patch.yml`. Deployer-only fields (`default`, `unclassified`, and the smart internals such as danger patterns, session memory, and prompt overrides) stay in `cordis.yml`.

The smart pickers read the host model catalogue. A saved route the host no longer advertises stays visible, labelled as outside the current catalogue; provider and model are coupled, and `Inherit host default` clears all three smart fields.

`editTools`, `shellTools`, and `readOnlyTools` should be disjoint. If they overlap, priority is `edit > shell > readonly`. `autoAllowTools` is checked first, so overlap with it is harmless.

## Configuration

Basic use (all defaults):

```yaml
- insert:
    - id: dsh-user-approval-mode
      name: dsh-user-approval-mode
    - id: reject-policy
      name: dsh-user-approval-reject
```

Custom example:

```yaml
- insert:
    - id: dsh-user-approval-mode
      name: dsh-user-approval-mode
      config:
        default: auto-edit
        unclassified: ask
        sandboxDefaults:
          request: workspace-write
          auto-edit: workspace-write
          smart: workspace-write
          yolo: workspace-write
        askReason: '[{family}] Tool: {tool} | Mode: {mode}'
```

Disable the plugin:

```yaml
- id: dsh-user-approval-mode
  disabled: true
```

The schema defaults live in `packages/dsh-user-approval-mode/src/index.ts`; the shipped bundle patch [`cordis.patch.yml`](./cordis.patch.yml) repeats them and inserts the reject row with its defaults.

### Tool Families and Defaults

| Family | Default tools | Behavior |
|--------|---------------|----------|
| **Edit** | `write`, `edit`, `apply_patch`, `str_replace_editor`, `update_goal`, `create_worktree`, `office_convert`, `office_recalculate` | File modifications; auto-approved under `auto-edit` |
| **Shell** | `bash`, `pwsh`, `tool:bash`, `tool:pwsh` | Command execution; prompts unless the fast path allows it |
| **Read-only** | `read`, `glob`, `grep`, `read_image`, `list_directory`, `todo_write`, `list_subagent_models`, `schedule_list`, `schedule_view`, `working_directory`, `list_agents`, `job_list`, `get_goal`, `office_render` | Always allowed |
| **Auto-allow** | `ask_user_question`, `exit_plan_mode`, `job_output`, `skill`, `subagent`, `subagent_fork`, `present`, `wait_agent`, `send_message`, `job_kill`, `team_task_create`, `team_task_get`, `team_task_list`, `team_task_update`, `run_code`, `timeline_tree`, `timeline_tasks`, `timeline_pull`, `timeline_read`, `timeline_reply`, plus all 17 `mnemon_*` tools | Always bypass approval; checked before families |
| **Other** | *all other tools* | Follows `unclassified` (`ask` by default) |

`run_code` is the `ptc` preset's transport and is deliberately outside every family: it ships in `autoAllowTools`, and approval lands on the top-level code inspection plus each sub-call. Adding it to a family list changes nothing; only removing it from `autoAllowTools` gates the program itself.

All 17 `mnemon_*` tools from `dsh-mnemon` ship auto-allowed; tool names a host does not register are never matched.

All five `timeline_*` tools from the experimental Timeline plugin (`timeline_tree`, `timeline_tasks`, `timeline_pull`, `timeline_read`, `timeline_reply`) ship auto-allowed; a host that does not register them never matches the names.

`apply_patch` is in the default edit list. DSH 0.4 resolves `applyPatch` from `edit` (on by default), so it is registered alongside `write` and `edit`. Older hosts, or a host with `applyPatch: false`, never register it, and the name is inert there.

The four lists are pinned by `packages/dsh-user-approval-mode/test/tool-family-defaults.test.ts`.

### Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `default` | string | `off` | Mode for new sessions: `request`, `auto-edit`, `smart`, `yolo`, or `off` |
| `editTools` | string[] | see table above | Tools in the edit family |
| `shellTools` | string[] | see table above | Tools in the shell family |
| `readOnlyTools` | string[] | see table above | Tools in the read-only family |
| `autoAllowTools` | string[] | see table above | Tools that always bypass approval, regardless of family |
| `unclassified` | string | `ask` | Strategy for unclassified tools: `ask` or `allow` |
| `readOnlyGitCommands` | boolean | `true` | Allow strictly parsed read-only command chains (see [Read-only git commands](#read-only-git-commands)) |
| `readOnlyCommands` | boolean | `true` | Allow strictly parsed read-only basic-command chains (see [Read-only basic commands](#read-only-basic-commands)) |
| `runCodePureExpressions` | boolean | `true` | Allow the widened top-level `run_code` grammar; `false` restores the strict grammar (see [PTC preset](#ptc-preset-run_code)) |
| `smartDenySleep` | boolean | `true` | Deny a shell call that is a single standalone `sleep` under `smart` mode without a prompt; `false` sends it back through the normal smart pipeline (see [Smart sleep denial](#smart-sleep-denial)) |
| `sandboxDefaults` | object | all non-`off` modes `workspace-write` | Sandbox policy written when switching into each mode; `off` restores the composition default |
| `askReason` | string | `[{family}] Tool: {tool} \| Mode: {mode}` | Approval dialog template. Placeholders: `{tool}`, `{mode}`, `{family}` |
| `smartProvider` | string \| null | `null` | Classifier LLM provider; `null` inherits the host default model |
| `smartModel` | string \| null | `null` | Classifier LLM model; `null` inherits the host default model |
| `smartReasoningEffort` | string \| null | `null` | Reasoning effort for the classifier call; `null` uses the model default |
| `smartExtraDangerPatterns` | string[] | `[]` | Additional danger regexes checked before the LLM call |
| `smartDangerPatterns` | string[] \| null | `null` | Replace the built-in 13 danger patterns; `null` keeps them |
| `smartSessionMemory` | boolean | `true` | Remember approved shell calls per session |
| `smartSessionMemoryTtlMs` | number | `1800000` | TTL of a remembered approval (30 minutes) |
| `smartTimeoutMs` | number | `15000` | Timeout for one classifier call |
| `smartClassifierPrompt` | string | built-in | Override the classifier system prompt |

### Approval Prompt

The default approval reason is:

```
[{family}] Tool: {tool} | Mode: {mode}
```

It ships **bilingual**: a zh UI shows `[{family}] 工具: {tool} | 模式: {mode}` through the host `displayReason` channel, while the session log keeps the English text. Override it with a single-line template:

```yaml
config:
  askReason: 'Tool {tool} needs approval (mode {mode}, family {family})'
```

A custom template is displayed verbatim (single language). Placeholders: `{tool}`, `{mode}`, `{family}` (`edit` | `shell` | `readonly` | `other`). Inline markup and newlines are not supported by the upstream approval dialog, so keep the template on one line. On a dangerous-command prompt the template body is kept, but the dialog also gets the localized warning prefix described below and hides the matched pattern.

In `smart` mode, a shell call caught by the danger list — including a top-level `run_code` program — starts the approval dialog title with `⚠ Dangerous command — ` (English) or `⚠ 危险命令 — ` (Chinese), followed by the normal title. The dialog hides the matched `[smart: pattern=…]` regex; the session log keeps it. LLM asks, fail-safe outcomes, sandbox escalation, and all other asks keep their existing copy.

PTC calls get an automatic suffix: a top-level `run_code` ask appends a `[code: …]` summary, and a sub-call appends `[args: …]` (command or path). Both are one line, capped at 200 characters, and apply to both language variants.

### Read-only git commands

A shell command is exempt only when every link is a strictly parsed read-only link:

- **Allowed**: `git status`, `log`, `diff`, `show`, `rev-parse`, `rev-list`, `describe`, `shortlog`, `show-ref`, `for-each-ref`, `ls-files`, `ls-tree`, `blame`, `name-rev`, `merge-base`, `count-objects`; the listing forms of `git branch`, `tag`, `remote` (`-v`, `get-url`), `stash list|show`, `worktree list`, and `submodule status|summary`; `git -C <path>` and `--no-pager` prefixes.
- **Chains**: links joined by `;`, `&`, `|`, `&&`, `||`, or a newline are exempt only if every link is exempt. `echo "…"`, `head …`, and `pwd …` are the allowed non-git links, but a chain containing `head` or `pwd` must also contain at least one git link (`git status | head -50`, `git log | head`, `git status && head -1`, `git status && pwd`, `pwd && git log`). A head-only or pwd-only chain (`head -n 5 README.md`, `ls | head`, `pwd`, `pwd && ls`) stays with the basic layer.
- **Never exempt**: redirection (`>`, `>>`, `<`, `2>&1`), substitution, quoted arguments in a non-echo segment (`git log --format='%h %s'`, `head "file name"`, `git status && pwd "x"`), pipes to other non-git consumers (`git log | cat`, `git status | grep`), wrappers or env prefixes or paths (`git status && /bin/pwd`), `cd repo && git status`, config/path global options, `--output*` / `--ext-diff` / `--textconv`, writing forms, `config` / `symbolic-ref` / `grep` / `cat-file`, and every network command (`fetch`, `pull`, `clone`, `ls-remote`, `remote show`).
- **Switch**: turn `readOnlyGitCommands` off to make git chains (including a `pwd` link in them) ask under `request` and `auto-edit` (and remove the shortcut from `smart`); a pwd-only chain and standalone `head` still follow `readOnlyCommands`. Allowed calls log `[dsh-user-approval[read-only-git]] decision=allow detail=<label>`.
- **Known ceiling**: `diff` / `log` / `show` / `blame` can still run a repository-configured textconv filter or external diff driver; only explicit `--ext-diff` / `--textconv` are rejected. See [ADR 0003](docs/adr/0003-read-only-command-fast-path.md).

### Read-only basic commands

A shell command is exempt only when every link is a strictly parsed `pwd`, `ls`, `find`, `wc`, `grep`, or `head` invocation, or an `echo` line:

- **Allowed**: `pwd`, `ls`, `wc`, `grep`, and `head` with any arguments. `grep` and `head` only read files or standard input and print to standard output; neither has a writing, executing, or network option. `wc` accepts both options and file paths, including `--files0-from`; it only reads its input and prints counts, so it has no writing or executing option. `find` accepts leading `-H` / `-L` / `-P`, starting paths, and an expression built only from the whitelisted predicates below. `echo "…"` may join the chain.
- **Chains**: links joined by `;`, `&`, `|`, `&&`, `||`, or a newline are exempt only if every link is one of these commands or `echo`. A basic-only pipe such as `ls | head` or `wc -l file | head` is exempt. A chain containing an unsupported command (`wc -l file | cat`) or a mixed git/basic chain such as `git status && wc -l README.md` keeps asking; apart from `head` and `pwd`, the two fast-path layers never cross-match. A chain that combines `head` or `pwd` with a git segment (`git log | head`, `head -1 file && git status`, `git status && pwd`, `pwd && git log`) is handled by the git layer and follows `readOnlyGitCommands`; head-only or pwd-only chains (`head -n 5 README.md`, `ls | head`, `pwd && ls`) follow `readOnlyCommands`.
- **`find` allowlist**: zero-argument predicates and operators `-true`, `-false`, `-empty`, `-nouser`, `-nogroup`, `-readable`, `-writable`, `-executable`, `-print`, `-print0`, `-ls`, `-prune`, `-quit`, `!`, `-not`, `,`, `-a`, `-and`, `-o`, `-or`; one-argument predicates `-name`, `-iname`, `-path`, `-ipath`, `-wholename`, `-iwholename`, `-regex`, `-iregex`, `-lname`, `-ilname`, `-type`, `-xtype`, `-size`, `-mtime`, `-mmin`, `-atime`, `-amin`, `-ctime`, `-cmin`, `-newer`, `-anewer`, `-cnewer`, `-user`, `-group`, `-uid`, `-gid`, `-perm`, `-links`, `-inum`, `-samefile`, `-fstype`, `-maxdepth`, `-mindepth`, `-used`, `-printf`, and the `-newerXY` forms such as `-newermt`. Arguments are consumed by position, so `find . -name "-delete"` passes while `find . "-delete"` and `find . -name x -delete` ask.
- **Never exempt**: `find` write/execute actions (`-delete`, `-exec`, `-execdir`, `-ok`, `-okdir`, `-fprint`, `-fprint0`, `-fprintf`, `-fls`, `-D`, `-O`, `-files0-from`), unlisted predicates and abbreviations, missing predicate operands, parentheses grouping, backslash escapes, redirection, substitution, quoted separators, wrappers or paths (`sudo ls`, `/bin/ls`, `"ls" -la`, `sudo wc`, `/usr/bin/wc`, `"wc" -l`, `sudo grep`, `/bin/grep`, `"grep" x`, `sudo head`, `/bin/head`, `"head" -1`, `/bin/pwd`, `cd / && ls`), and any mixed chain with a git segment and a basic command other than `head` or `pwd` (`git status && wc -l README.md` matches neither layer; `git log | head` and `git status && pwd` are owned by the git layer).
- **Quotes**: arguments are tokenized with shell quoting rules (single/double quotes group and are removed, adjacent fragments concatenate); an unclosed quote asks. `$`, backticks, and backslashes are rejected for the whole text.
- **Switch**: turn `readOnlyCommands` off to make basic-only chains (including `pwd`) ask under `request` and `auto-edit` (and remove that shortcut from `smart`); `git status && pwd` still follows `readOnlyGitCommands` and stays allowed while that switch is on. Allowed calls log `[dsh-user-approval[read-only-commands]] decision=allow detail=<label>`.
- **Boundaries**: the same conservative ceilings as the git layer apply — `find . -name "a;b"` asks because splitting is not quote-aware, and `find . -printf "%p\n"` asks because backslashes are rejected. See [ADR 0005](docs/adr/0005-read-only-basic-command-layer.md).

### Smart sleep denial

Under `smart` mode, before the five-step pipeline, the gate denies a shell call whose whole command is a single standalone `sleep` (`smartDenySleep`, default on). The matching forms are `sleep`, `sleep 5`, `sleep 0.5`, `sleep "2"`, and the same forms with surrounding whitespace. The denial is `{ kind: 'deny', reason: 'Standalone sleep commands are denied. Use job_output to wait for a background job, wait_agent to wait for subagents, or continue with other work.' }` — with no `info`, `ApprovalError`, or `APPROVAL_REJECTED`, so the reject policy does not stop the turn. It does not prompt, call the classifier, read or write session memory, or enter the danger list, and it logs `[dsh-user-approval[smart]] decision=deny detail=single-sleep`.

Only a standalone `sleep` is denied. Commands that also do other things (`sleep 5 && echo done`), wrappers (`sudo sleep 5`, `bash -c "sleep 5"`), loops, pipes, redirections, substitutions, and other commands keep the normal smart flow. A top-level `run_code` program text is not checked; its `bash` sub-calls still enter the same gate. Other modes are unchanged: `request` and `auto-edit` still ask, and `yolo` and `off` still allow. Turn `smartDenySleep` off to let a standalone sleep take the normal smart pipeline. See [ADR 0006](docs/adr/0006-smart-single-sleep-deny.md).

## Reject Policy

The `dsh-user-approval-reject` component listens to approval rejections and can rewrite the denial message and end the turn.

| `onReject` | What happens after a rejected tool call |
|---|---|
| `'stop'` (default) | The plugin rewrites the denial text when configured and blocks the next agent step, ending the turn. |
| `'continue'` | The plugin rewrites the denial text when configured and lets the model continue. |

Configuration fields:

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `onReject` | `'stop' \| 'continue'` | `'stop'` | Profile-wide runtime setting: end the current turn or continue after a rejection. |
| `stopOnRejectTools` | string[] | `[]` | Tool names whose rejections trigger this component; an empty list matches every tool. |
| `messages` | Record<string, string> | see `cordis.patch.yml` | Per-tool denial text; supports `{tool}` / `{name}` placeholders. |
| `defaultMessage` | string | see `cordis.patch.yml` | Denial template for tools not listed in `messages`. Leave empty to keep the upstream message. |

Detection is structured, not textual: the component reacts only when `error.info.name === 'ApprovalError'` and `error.info.code === 'APPROVAL_REJECTED'`. Cancelled and unavailable approvals are ignored. The drift check `pnpm --dir packages/dsh-user-approval-reject ci:drift` verifies those upstream identities against the installed `@deepseek-ai/dsh-tools`.

Runtime editing is profile-wide. The composer **Reject policy** chip toggles `stop` ↔ `continue` in place; the Plugins page **Reject policy** row opens the configuration card with the `onReject` selector and Save / Discard. The host API uses the same settings form:

```ts
import { REJECT_POLICY_SETTINGS_NAMESPACE } from 'dsh-user-approval-reject'

await ctx.settings.update(REJECT_POLICY_SETTINGS_NAMESPACE, { onReject: 'continue' })
```

The component's settings namespace/row id is `reject-policy`; the config card slot key is `dsh-approval-policy-bundle#reject-policy`.

## Known Limitations

### Session State and UI Sync

Each session's mode is stored in the optional `user_approval_mode` storage domain (one record per session id), not in the session log, so sessions load without custom-event support and the mode is restored after DSH restart when the host mounts `storageDomain`. The in-memory map remains the live cache and the fallback when that service is absent or cannot open; without storage, the mode resets to the configured default on restart. A stored mode unknown to this release is ignored and the default applies until the next switch.

On activation, once the mode domain is open and both `sessionPersistence` and `sessions` are available, a one-shot background pass deletes records whose session id is absent from both session lists. Archived sessions and workspace-removed sessions whose logs still exist are kept; missing services, a failed listing, or an unopened domain skip deletion, and a delete failure is logged without blocking startup. `session/disposed` is not a deletion signal.

The Web UI chip queries the server for the current mode when it mounts and updates after its own switch; switching with `/approval-mode` or from another window leaves the chip stale until a refresh or remount. Technical background: [plugin event compatibility](docs/2026-08-20-plugin-event-compatibility-issue.md).

### Smart Mode Risks

The classifier is a *best-effort* accelerator, not a security boundary.

- **LLM misclassification is possible.** The built-in 13-pattern danger list (`rm -rf /`, `mkfs`, `curl|sh`, fork bomb, …) runs first as a hard floor but cannot enumerate every destructive pattern. Use `smart` only where the worst-case mistake is recoverable.
- **Automatic approvals are silent.** Classifier and fast-path allowances produce no prompt; the reason is in the DSH log.
- **Session memory is in-process.** It is a per-session FIFO `Map` keyed by `sha256(toolName + rawArguments)` (200 entries) and is cleared by a restart. Every unique shell call costs one LLM call; repeats within the TTL are free. A lighter model or lower reasoning effort reduces cost.
- **Missing LLM seams fall back to ask.** If `ctx.llm` or `ctx.agentDefaultModel` is absent, smart-mode shell calls ask for approval.

### PTC preset (`run_code`)

Under the `ptc` preset the model can directly call only `run_code`. A top-level program is classified by its code structure before `autoAllowTools` applies:

- Pure `tools.*` programs, and (with `runCodePureExpressions`) recognized pure expressions, control flow, and whitelisted builtin methods, pass to the sub-call gate; other JS prompts under `request`/`auto-edit`. Under `smart`, recognized programs are fast-allowed after the danger list and before the classifier.
- Every `tools.*` sub-call still passes the gate under its real tool name. Top-level asks append a `[code: …]` summary; sub-call asks append `[args: …]`.
- Direct Node effects (`import('node:fs')`, `child_process`) do not use a tool call and bypass the gate, so `request` under `ptc` does not mean "every write is approved"; the sandbox is the hard boundary.
- A rejected sub-call raises `ToolCallError` for that binding; the program may catch it and retry, and every retry passes the gate again. Approval waits count against the `run_code` budget.
- Remove `run_code` from `autoAllowTools` to restore one blind prompt per program with no code inspection.

Details: [run_code approval flow](docs/2026-11-07-run-code-approval-flow.html), [strip flow](docs/2026-11-21-run-code-strip-flow.html).

### Composer Tool Row Layout

The **Approval** chip and the **Reject policy** chip both sit in `conversation.input.left` beside the permission chip. Under `/plan`, the platform renders the plan chip in `conversation.input.plan` between them; this order is fixed by `ui-conversation`.

## Bundled Skill

The package ships one agent skill, `dsh-approval-shell-style`. It appears in every session's skill catalogue while the plugin is mounted and is loaded with `skill({ name: "dsh-approval-shell-style" })`. It is not copied to `~/.dsh/skills` or the workspace; a project or user skill with the same name overrides it. It documents the fast-path command grammar, which calls still prompt, post-rejection handling, and the PTC rules.

## Dependencies

Dependencies and peer ranges are declared in [package.json](./package.json) and the two component manifests under `packages/`. The notable runtime pieces are `acorn` (the PTC code-gate parser), the workspace components, and the host's `@deepseek-ai/dsh-*` packages.

## Related Projects

- [dsh-tool-list-dir](https://github.com/R-LEI2536/dsh-tool-list-dir) — read-only directory listing tool, recommended for use with this plugin.

## License

MIT
