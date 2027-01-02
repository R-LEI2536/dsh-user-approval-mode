# dsh-approval-policy-bundle

User approval bundle for DeepSeek Harness. The root shell (`dsh-approval-policy-bundle`) registers no host event or client surface; its `cordis.patch.yml` inserts two independently switchable component rows: **Approval modes** (`dsh-user-approval-mode`) and **Reject policy** (`dsh-user-approval-reject`). The approval-mode component sits at `tools/pre-execute` and returns `{ kind: 'ask' }` when the active mode and the tool's family together demand approval; the reject-policy component listens to rejections at `tools/post-execute` and decides whether to rewrite the denial text and stop the next `agent/pre-step`.

## Packages

**Bundle shell (`dsh-approval-policy-bundle`)**:
Repository root. `src/index.ts` is an empty entry (`export {}`). Owns the bundle identity: `dsh.bundle.patch` (`./cordis.patch.yml`), localized bundle title/description with `meta.detail: "docs/DETAIL.md"`, `icon.svg`, `docs/DETAIL.md`, `docs/preview.svg`, and workspace dependencies `dsh-user-approval-mode` + `dsh-user-approval-reject`. Its `files` whitelist carries `lib/`, `cordis.patch.yml`, `locale/*.json`, `icon.svg`, and `docs`. The patch inserts row id `dsh-user-approval-mode` (name `dsh-user-approval-mode`) and row id `reject-policy` (name `dsh-user-approval-reject`).
_Avoid_: calling the shell "approval-mode plugin", and never name it `dsh-user-approval` (that basename collides with the official `@deepseek-ai/dsh-user-approval` package).

**Approval modes component (`dsh-user-approval-mode`)**:
Workspace package at `packages/dsh-user-approval-mode`. Carries the approval-mode host gate, settings UI, composer **Approval** chip (slot id `approval-mode`), command `/approval-mode`, session mode storage, smart classifier, and the bundled `dsh-approval-shell-style` skill. It no longer owns the bundle patch or bundle meta.

**Reject policy component (`dsh-user-approval-reject`)**:
Workspace package at `packages/dsh-user-approval-reject`. Host half listens at `tools/post-execute` for structured rejection and at `agent/pre-step` to stop the turn. Client half registers the Plugins-page row configuration card (`plugins.row.config`, key `dsh-approval-policy-bundle#reject-policy`) and the composer **Reject policy** chip (`conversation.input.left`, id `reject-policy`, order 20, after the approval chip). Retains the English/Chinese labels 「拒绝策略」/ "Reject policy" and the existing chip style.

**Reject policy settings namespace `reject-policy`**:
Namespace shared by the reject component's composer chip, Plugins config card, host Config, and profile patch row id `reject-policy`. The Plugins row config key is `dsh-approval-policy-bundle#reject-policy` (`<shell package>#<row id>`). Runtime edits are profile-wide and write the profile `cordis.patch.yml`; invalid writes are refused by the component's Config schema.

**On reject** (`onReject`):
The profile-wide reject behavior setting, type `'stop' | 'continue'`, default `'stop'`. `'stop'` rewrites any configured denial text and blocks the next agent step with `{ kind: 'reject' }`; `'continue'` only rewrites the denial text and lets the model continue. The composer chip toggles `stop` ↔ `continue` in place; the Plugins card carries the same field and Save / Discard. The volatile Config fields are `onReject`, `stopOnRejectTools`, and `messages`; `defaultMessage` remains plain config. `stopOnRejectTools` empty means every tool; `messages` keys override per tool and `defaultMessage` supports `{tool}` / `{name}` substitution.

**Reject detection**:
Inspection is structured-identity only: a result is a rejection only when `error.info.name === 'ApprovalError'` and `error.info.code === 'APPROVAL_REJECTED'`. `APPROVAL_CANCELLED` and `APPROVAL_UNAVAILABLE` never trigger rewriting or turn stop; denials without `error.info` (pre-`0.2.2-rc.3` hosts) are unsupported. The drift check `packages/dsh-user-approval-reject/scripts/check-official-template.ts` pins the two upstream constants and runs inside the reject package `test` script and workspace `pnpm test`.
_Avoid_: message-text matching as a fallback; upstream wording is not a contract.

## Language

**ApprovalMode**:
The strategic stance a session runs under. Drives the gate at `tools/pre-execute`.
_Avoid_: "permission mode", "policy mode"

**Request mode**:
Strictest. Edit family, shell family, and unclassified tools all require approval; read-only family exempt, and a read-only command chain is exempt via the read-only git and basic-command fast-paths.

**Auto-edit mode**:
Edit family auto-approved; shell family and unclassified require approval; read-only family exempt, and a read-only command chain is exempt via the read-only git and basic-command fast-paths.

**Smart mode**:
The shell upgrade of auto-edit. Edit family auto-approved; read-only family exempt; `other` family follows `unclassified`. Shell family is routed through a five-step pipeline (danger list → read-only git / basic-command fast-path → session memory → LLM classifier → fail-safe) — dangerous commands are forwarded to manual review; approved calls are auto-allowed and remembered for the session's TTL; timeout / protocol errors / non-approve verdicts always fall back to manual review. Before that pipeline, a gate-level hard denial (`smartDenySleep`, default on) rejects a shell call whose whole command is a single standalone `sleep` (see **Smart sleep denial**); the five-step order itself is unchanged.

**Yolo mode**:
No approvals required; every tool executes without prompt.

**Off mode**:
Plugin gate disengages entirely; DSH's default approval behavior is restored.

**Mode storage**:
The plugin-owned durable record of a session's selected ApprovalMode, kept in
the optional `user_approval_mode` storage domain keyed by session id. The
in-memory WeakMap is the live cache and the fallback when the storage service
is absent or cannot open; a storage record determines the mode only when the
process has no live value for that session. Mode storage never writes to the
session log.

**Stale mode cleanup**:
The one-shot background pass at plugin activation that deletes stored mode
records whose session id appears in neither `sessionPersistence.list()`
(`header.id`) nor `sessions.list()` (`id`). The stored keys are snapshotted
before listing sessions. Archived sessions and workspace-removed sessions
whose logs still exist are kept; `session/disposed` is never a deletion signal
because it only releases an in-memory session. Missing `sessionPersistence` or
`sessions` services, a failed `sessionPersistence.list()`, or an unopened
storage domain skip deletion entirely; a delete failure is logged and does not
block startup.

**ToolFamily**:
A tool's classification, combined with the active mode to decide approval. Four values: `edit`, `shell`, `readonly`, `other`.
_Avoid_: "tool group", "tool category"

**Edit family**:
Tools that modify file or goal state (`write` / `edit` / `str_replace_editor` / `update_goal` / `create_worktree` / `office_convert` / `office_recalculate` by default). `create_worktree` ships edit: it creates a new branch and checkout under the session's existing write policy, then changes the session directory. `office_convert` and `office_recalculate` ship edit: they produce a new output file in the Office kit output store, which the model copies with the shell.

**Shell family**:
Tools that execute commands (`bash` / `pwsh` by default).

**Read-only family**:
Tools that only read state — exempt from approval in every mode (`read` / `glob` / `grep` / `read_image` / `list_directory` / `todo_write` / `list_subagent_models` / `schedule_list` / `schedule_view` / `working_directory` / `list_agents` / `job_list` / `get_goal` / `office_render` by default). `working_directory` ships read-only as a deliberate call: the sandbox permission roots stay fixed, only relative-path resolution follows the new directory. `office_render` ships read-only as a deliberate call: it returns images only and writes no file. The retired `reme_search` name was removed. `autoAllowTools` is checked before the family check, so `readOnly` is a fall-through exemption while `autoAllow` is an explicit one.

**Read-only git command fast-path**:
The git layer of the gate's command-level exemption: a strictly-parsed read-only command chain — one or more links joined by `;` `&` `|` or newline, where each link is a read-only git invocation (`git status`, `git log`, `git diff`, …), an `echo "…"` decoration line, or a `head` or `pwd` invocation, and a chain containing `head` or `pwd` also contains at least one git link — is allowed without prompting even though it belongs to the shell family. It applies under request, auto-edit, and smart. It is fail-closed — anything the parser cannot establish as non-writing, non-executing, non-network links keeps asking, and one bad link rejects the whole chain (redirection is refused for the entire text before it is split, and a quoted non-echo argument is refused because a quoted flag name hides from the flag checks, so `git status && pwd "x"` asks) — and it is the mirror image of the danger list: that one is a blocklist whose loose patterns only cost an extra prompt, this one is an allowlist where a loose match would be a silent grant, so it parses instead of pattern-matching. A head-only or pwd-only chain (`head -n 5 README.md`, `ls | head`, `pwd`, `pwd && ls`) is not a git-layer match; it stays with the basic layer below. Under smart mode it sits after the danger list and before session memory and the classifier, so a danger-pattern hit always wins. User-editable switch (settings page), also settable as the cordis `base`: `readOnlyGitCommands` (default on).
_Avoid_: "git allowlist", "safe command list", "白名单" — the mechanism is a parser, not a set of patterns, and calling it a list invites the assumption that it can be widened by adding a name.

**Read-only basic command fast-path**:
The independent second layer of the command-level exemption: a strictly-parsed chain of `pwd` / `ls` / `find` / `wc` / `grep` / `head` invocations (plus `echo` links) is allowed without prompting under request, auto-edit, and smart. It reuses the git layer's whole-text forbidden characters and separator split, but tokenizes each segment with shell quoting rules (single/double quotes group and are removed, adjacent fragments concatenate, unclosed quotes ask). `pwd`, `ls`, `wc`, `grep`, and `head` accept any tokenized arguments; `wc` only reads its input and prints counts (its options and file paths, including `--files0-from`, are all inert), while `grep` and `head` only read files or standard input and print to standard output (neither has a writing, executing, or network option). `find` is checked position by position against a whitelist: leading `-H` / `-L` / `-P`, starting paths, then zero-argument predicates/operators and one-argument predicates (including `-newerXY` forms); write/execute actions (`-delete`, `-exec`, `-fprint`, …), unknown predicates, abbreviations, missing operands, parentheses, and backslash escapes fail. The two layers do not cross-match except for the chain-dependent `head` and `pwd` links: a mixed chain such as `git status && wc -l README.md` fails both; a chain that contains `head` or `pwd` and a git link (`git log | head`, `git status && pwd`) is owned by the git layer and follows `readOnlyGitCommands`, while a head-only or pwd-only chain (`head -n 5 README.md`, `ls | head`, `pwd && ls`) stays here and follows `readOnlyCommands`. Under smart mode it sits after the git fast-path and before session memory / the LLM; the danger list still comes first. User-editable switch (settings page), also settable as the cordis `base`: `readOnlyCommands` (default on). Allowed calls log `[dsh-user-approval[read-only-commands]] decision=allow detail=<label>`.
_Avoid_: "basic command allowlist", "safe shell list" — the mechanism is a parser, and `find`'s predicate table is a positional whitelist, not a set of patterns.

**Bundled approval shell style skill**:
The packaged agent skill `dsh-approval-shell-style` (`skills/dsh-approval-shell-style/SKILL.md`) that states the gate's command contract from the agent's side: always-allowed tools, the read-only git and basic-command fast-path grammars, the calls that still prompt, and the post-rejection posture. `src/approval-skill.ts` registers it through the optional `skills` service (`ctx.inject(['skills'])` + `ctx.effect`) as a `bundled` provider with rank 600 whose `resourceBase` is the packaged skill directory; the body is read from the packaged file, and its frontmatter supplies the `description` the session catalog renders and the `whenToUse` the UI shows. The catalog line is `- \`name\`: description`, whitespace-collapsed and truncated with `...` past `catalogDescriptionMaxLength` (500 characters by default in `tool-skill`), so `description` is the skill's only trigger surface — a cue that lives only in `whenToUse` never reaches the model's decision. Every session in the profile sees it while the plugin is mounted, unloading or disabling the plugin unregisters it, and a project or user skill with the same name overrides it (ranks 100/200/400/500 all beat 600). A missing or malformed packaged file, or a host without a skills service, skips the contribution with a warning and never fails plugin startup. Its body also states the **PTC transport** contract: a `run_code` program passes its code-structure gate (tools-only or recognized pure computation; other JS prompts), every `tools.*` binding call passes the gate, and a rejected binding raises `ToolCallError` without a licence to route around it.
_Avoid_: "docs skill" (the agent loads it at runtime, it is not documentation), "remote doctor skill" (that bundled asset belongs to the DSH Remote plugin)

**Other (family)**:
Tools that fall in no configured family; behavior controlled by the `unclassified` strategy.

**Family list**:
One of `editTools`, `shellTools`, `readOnlyTools`. The three lists are mutually exclusive — a tool name belongs to at most one of them. UI shows a soft warning text reminding the user not to overlap; runtime fallback priority when overlap exists is `edit > shell > readonly > other`.
_Avoid_: "classification set", "category list"

**autoAllowTools**:
Tool names that bypass approval regardless of family classification (`ask_user_question` / `exit_plan_mode` plus the control-and-orchestration tools `job_output` / `skill` / `subagent` / `subagent_fork` / `present` / `wait_agent` / `send_message` / `job_kill` / the four `team_task_*` board tools / `run_code` / the five `timeline_*` tools of the experimental Timeline plugin (`timeline_tree` / `timeline_tasks` / `timeline_pull` / `timeline_read` / `timeline_reply`) and the 17 `mnemon_*` tools of the dsh-mnemon plugin by default). Checked BEFORE family lookup, so overlap with any family list is harmless (redundant, not conflicting). These four lists are the plugin's schema defaults (`src/index.ts`), pinned by `test/tool-family-defaults.test.ts`. `run_code` is listed here as the PTC transport, not as an orchestration tool — see **PTC transport**. The mnemon_* names are a deployment-compatibility default: dsh-mnemon sessions never prompt, and hosts without the plugin are unaffected because an unregistered name never matches. The five `timeline_*` names follow the same compatibility-default pattern: sessions with the Timeline plugin never prompt for a planning checkpoint, and hosts without it never match the names.

**PTC transport** (`run_code`):
The one tool a `ptc` agent-preset session exposes to the model. The plugin treats it as a transport, not an action: it ships in `autoAllowTools`, and a top-level call is classified by the program's **code structure** before that allow takes effect — `runCodeGateVerdict` (`src/run-code-gate.ts`, parsed with `acorn`) returns `tools-only` (pure `tools.*` calls plus result variables and `return` — always allowed), `pure` / `tools-and-pure` (the widened grammar: call-free pure expressions, recognized control flow with recursively checked bodies and local assignment, whitelisted builtin methods with recursively checked callbacks — allowed while `runCodePureExpressions` is on, default, a settings-page switch), or `ask` (anything else). Request / auto-edit allow the first three and prompt with a **PTC code summary** otherwise; smart fast-allows the recognized verdicts inside the five-step classifier pipeline, ordered after the danger list and before memory / the LLM (recognized programs make no LLM call and never exfiltrate the source; everything else rides the pipeline with the program text as its command); yolo / off skip the check. Every gate allow logs `[dsh-user-approval[run-code-gate]] decision=allow detail=<verdict>`. The real actions are still the program's **PTC sub-calls**. Removing `run_code` from the configured list (settings page or cordis base) is the escape hatch that restores one blind prompt per program with no code inspection; the host approval panel cannot show the program either way, because it renders only a top-level tool node's shell command. A model-direct call to a collapsed native tool is rejected by the host before the gate, so the plugin neither allows nor intercepts it.
_Avoid_: "run_code tool family", "program tool" — it is a transport and belongs to no family; putting it in one changes nothing because `autoAllowTools` is checked first.

**PTC sub-call**:
One `tools.*` binding dispatch inside a `run_code` program. It carries `parent`, the outer `rootCallId`, a `<runCallId>:ptc:<n>` call id, the calling agent, and its real tool name, and it re-enters the same `tools/pre-execute` waterfall — so the tool-family table applies unchanged (`write` asks under request, `bash` goes through the smart pipeline, `read` is exempt). It never carries the program-level transport identity. A denied or cancelled sub-call only raises `ToolCallError` for that binding: the program may catch it, retry, or take another route, and every retry passes the gate again. Tool-level gating cannot stop a program's direct `import('node:fs')` / `node:child_process` effects, so under PTC the sandbox mode is the only write boundary.

**PTC argument summary**:
The `[args: …]` suffix the gate appends to a PTC sub-call's ask reason. The host approval panel resolves only a top-level tool node's `command`, while a sub-call is nested under the `run_code` node, so without the suffix the user would approve an invisible command. The summary prefers `command` (shell), then `path` / `file_path` / `filePath` / `file`, else the JSON body; it is whitespace-collapsed and capped at 200 characters. Native calls never get it — their dialog already shows the arguments. It adds no exposure surface: the same arguments are already durable in the `tool/ptc-dispatch-start` session event.

**PTC code summary**:
The `[code: …]` suffix the gate appends to a top-level `run_code` ask reason. The host approval panel renders no command block for `run_code` at all, so without the suffix the top-level prompt would be blind. The summary is the program text, whitespace-collapsed and capped at 200 characters (`runCodePreview`), and it rides the bilingual `displayReason` channel like the ask copy itself. The full program is already durable in the session log's tool-call event, and the whitelist boundary is pinned in `test/run-code-gate.test.ts`.

**Smart classifier pipeline** (smart mode, shell family only):
The five ordered steps the smart-mode shell classifier runs on every shell call: (1) **danger list** — a deterministic regex set; any match hands off to manual review before the LLM is consulted. (2) **read-only command fast-paths** — the git layer and the independent basic-command layer (`pwd` / `ls` / `find` / `wc` / `grep` / `head`, plus `echo`) auto-approve a strictly-parsed chain here, without consulting session memory or the LLM; both are ordered after the danger list so a configured pattern can never be bypassed by them, and a mixed chain matches neither except that a `head` or `pwd` link in a chain that also contains a git link belongs to the git layer. (3) **session memory** — a per-session `sha256(toolName + rawArguments)` map; a hit auto-approves without re-running the classifier. (4) **LLM classifier** — one-shot chat call to a configurable LLM returning `{"verdict":"approve"}` or `{"verdict":"ask"}`; only `approve` auto-allows. (5) **fail-safe fallback** — every unexpected outcome (timeout, protocol violation, missing seam, exception, non-approve verdict) routes to manual review. One additional guard sits after step 3 and before step 4: when the newest genuine user message exceeds the 2000-character budget, the gate short-circuits with `detail=latest-user-message-too-long` and skips the LLM call — session memory still wins because the guard is positioned AFTER the memory lookup, mirroring `dsh-auto-approve`. A separate gate-level check (not a pipeline step) runs before step 1: when `smartDenySleep` is on, a shell call whose whole command is a single standalone `sleep` is denied outright; it never reaches the danger list, fast paths, memory, or the LLM. A top-level `run_code` program text is not checked there; its `bash` sub-calls enter the same gate.

**Smart sleep denial**:
The gate-level hard denial for a single standalone `sleep` command under smart mode, controlled by the volatile `smartDenySleep` switch (default on; settings page 「拒绝单独的 sleep 命令」 / "Block standalone sleep command"). Only a shell-family call whose whole command (trimmed) starts with the literal command word `sleep` followed by whitespace or the end, and contains none of `;` `&` `|` `<` `>` `$` backtick `(` `)` `{` `}` `\`, newline, CR, or NUL (these count even inside quotes), is denied. The match is text-only: arguments are unrestricted and may be quoted (`sleep`, `sleep 5`, `sleep 0.5`, `sleep "2"`), while chains, pipes, redirections, substitutions, loops, wrappers (`sudo sleep 5`, `bash -c "sleep 5"`), and absolute paths (`/bin/sleep`) keep the normal flow. The gate checks it before the sandbox-escalation check and before the five-step pipeline, so a hit skips the danger list, read-only fast paths, session memory, and the LLM. It returns `{ kind: 'deny', reason: 'Standalone sleep commands are denied. Use job_output to wait for a background job, wait_agent to wait for subagents, or continue with other work.' }` with no `info`, `ApprovalError`, or `APPROVAL_REJECTED`, so the reject policy does not stop the turn; it logs `[dsh-user-approval[smart]] decision=deny detail=single-sleep`. It reads and writes no session memory. Under PTC, top-level `run_code` program text is not checked, but a `bash` sub-call re-enters the same gate and is denied. Other modes are unchanged. Switch it off (`smartDenySleep: false`) to let a standalone sleep take the normal smart flow. Matcher: `src/smart-sleep-deny.ts`; decision record: ADR 0006.

**Danger list**:
The 13 built-in regex sources in `src/smart-danger-patterns.ts` (`rm -rf /`, `dd of=/dev/`, `mkfs`, force-push, `curl|sh`, drop database, `truncate`, `shutdown`/`reboot`/`halt`, `chmod -R 777 /`, fork bomb, `terraform`/`pulumi destroy`). Compiled case-insensitively at startup; the deployer may append `smartExtraDangerPatterns` via cordis, or replace the built-ins entirely via `smartDangerPatterns: string[] | null` (`null` keeps built-ins; non-null replaces). Both knobs are deployer-only and are not exposed in the settings page. A hit returns the smart evaluator's ask verdict with `danger: true`; the gate uses that marker to prepend a localized warning to the dialog title (`⚠ 危险命令 —` / `⚠ Dangerous command —`) and drop the matched `[smart: pattern=…]` regex from the displayed copy while the session log keeps the full detail. Only smart-mode shell calls, including top-level `run_code` programs, carry the marker; LLM asks, fail-safe outcomes, sandbox escalation, and other asks do not.

**Smart session memory**:
Per-session `Map<sha256(toolName + rawArguments), { source: 'classifier' | 'human'; at: number }>`. TTL defaults to 30 minutes (`smartSessionMemoryTtlMs`); each session is bounded at 200 entries FIFO. The `'classifier'` source is written when the LLM approves the call; the `'human'` source is reserved for a future `approval/decided` event subscription that the smart gate does not currently emit. Cross-session isolation is mandatory — a remember in session A is invisible to session B.

**Smart classifier prompt**:
The system prompt the LLM sees when asked to classify a shell call. Defaults to `DEFAULT_SMART_CLASSIFIER_PROMPT` (verbatim port of `dsh-auto-approve`'s `CLASSIFIER_SYSTEM_PROMPT`). Deployer-only override (`smartClassifierPrompt`); never exposed in the settings page — the safety contract lives behind the deployer's signature.

**Smart LLM seam**:
Two optional services the host may expose for the classifier: `ctx.llm` (the `LlmRuntime` stream API; cast at use site to a narrower `SmartLlmService`) and `ctx.agentDefaultModel` (`currentSelection(): { provider, model } | undefined`). When `smartProvider` / `smartModel` are non-null in the settings, they win over `agentDefaultModel.currentSelection()`. `smartReasoningEffort` rides the same call as `GenerateOptions.reasoningEffort`; `null` omits the option so the model's own default applies, and an effort the model rejects fails the call into the ordinary ask fallback. When both seams are absent, every shell call in smart mode falls back to ask (`detail: 'llm-unavailable'` or `'no-default-model'`).

**Smart model directory** (`src/client/model-directory.ts`):
The settings page's provider/model/effort pickers are fed by the Host catalogue (`remote.models.catalog()`), not by free text. The controller loads lazily (`ensure()` only acts while idle), keeps the newest response when a `refresh()` supersedes an in-flight one (generation guard), publishes `status: 'idle' | 'loading' | 'ready' | 'error'`, and is invalidated by `llm/adapters-updated`, `llm/models-updated`, and `connection/reset`. A stored route the catalogue no longer advertises stays selectable and is labelled as outside the catalogue. The catalogue is never written through `configForms` — it is a fact about the running Host, not a settings value.

**Smart lifetime signal**:
A plugin-owned `AbortController` whose signal is threaded into every in-flight LLM call. When the plugin unloads, the controller is aborted and all in-flight classifications are drained via `Promise.allSettled` before the plugin finishes tearing down — keeps reload from leaking pending requests that would later pollute downstream decisions.

**Unclassified strategy** (deployer-only):
The policy for tools in no family. Either `'ask'` (fail-safe) or `'allow'` (permissive). Configured in `cordis.yml` entry config; not exposed in the user settings page.

**Sandbox defaults**:
Map from each approval mode to the sandbox policy the plugin writes when switching into that mode. Four modes × three sandbox levels (`read-only` / `workspace-write` / `danger-full-access`).

**askReason**:
Template string for the approval dialog reason text. Supports `{tool}` / `{mode}` / `{family}` placeholders. The default (`[{family}] Tool: {tool} | Mode: {mode}`, see `DEFAULT_ASK_REASON` in `src/index.ts`) ships bilingual: the zh variant rides the host `displayReason` channel (supported since DSH 0.2.1-rc.2) while the session log keeps the English reason. A custom template is a single plain string — the server has no locale signal at render time, so custom non-English copy is set manually; it normally displays verbatim and rides no `displayReason`. The exception is a smart-mode danger-list hit: the gate builds `displayReason` for both the default and a custom template so the localized danger prefix (`⚠ 危险命令 —` / `⚠ Dangerous command —`) and the hidden matched pattern follow the UI language, while the template body stays as written and the session log reason keeps `[smart: pattern=…]`.

**Default mode** (deployer-only):
The approval mode assigned to a new session when no override exists. Configured in `cordis.yml` entry config (field `default`); not exposed in the user settings page.

**Settings namespace `dsh-user-approval-mode`**:
The profile entry id under which the user-editable fields live: the twelve
`Volatile`-wrapped Config fields (`editTools`, `shellTools`,
`readOnlyTools`, `autoAllowTools`, `readOnlyGitCommands`, `readOnlyCommands`, `smartDenySleep`, `sandboxDefaults`,
`askReason`, `smartProvider`, `smartModel`, `smartReasoningEffort`) plus the deployer-only plain
fields (`default`, `unclassified`,
`smartExtraDangerPatterns`, `smartDangerPatterns`, `smartSessionMemory`,
`smartSessionMemoryTtlMs`, `smartTimeoutMs`, `smartClassifierPrompt`). User edits persist to the
profile's `cordis.patch.yml` user layer and apply live (no restart).
Resolution order: schema defaults → cordis `base` (deployer's
cordis.yml/patch) → user layer. The client binds it via
`ctx.configForms.get`; the settings-page slot id is `approval-mode`
(distinct from the entry id).

**Tool classification order**:
The full priority chain at the gate: the top-level `run_code` code-structure branch first (PTC transport only — tools-only and pure programs pass, other JS asks or rides the smart pipeline), then `autoAllowTools`, then `editTools`, then `shellTools`, then `readOnlyTools`, then `unclassified` strategy. A shell-family call additionally passes the read-only git and basic-command fast-paths before the mode's verdict is applied. A PTC sub-call runs the family chain under its real tool name; a sub-call never enters the code-structure branch (it carries `parent`).

## Settings UI surface

**Settings section (slot)**:
The DSH slot `settings.section` is occupied by this plugin. The page slot id is `approval-mode`, displayed under the user's locale text "Approval Modes" / "审批模式". Lives in the sidebar between the General and Plugins sections. The page binds the entry's configuration form (`ctx.configForms.get<Config>('dsh-user-approval-mode')`) — DSH 0.1.7 replaced `settingsScope`/`installSection` with volatile Config fields plus `configForms`.

## DSH dependency line

Peer ranges accept two DSH lines: the 17 dsh peers of the root shell and `dsh-user-approval-mode` are `^0.3.0-rc.2 || ^0.4.0-rc.1`, while the 11 dsh peers of `dsh-user-approval-reject` are `^0.2.2-rc.3 || ^0.3.0-rc.2 || ^0.4.0-rc.1` (the reject policy predates the 0.3.0 line). DevDependencies track `0.4.0-rc.1` exactly (19 in the shell, 17 in mode, 11 in reject, as of `0.20.1`). The judge is `semver.satisfies(runtime, range, { includePrerelease: true })`; the peer set was measured with the real `evaluatePluginCompatibility` from `@deepseek-ai/dsh-app-boot@0.4.0-rc.1`: all three shipped manifests pass at runtime `0.4.0-rc.1`, the previous runtime `0.3.0-rc.4` still passes through the union, `0.5.0` is rejected, and the pinned controls are rejected. `react` and `react-dom` follow the same decision: peer `^19.3.1`, dev `^19.3.1` / `@types/react ~19.3` / `@types/react-dom ~19.3`, because the `0.4.0` Web shell still supplies React 19.3. `cordis` and `schemastery` are the one place where dev pins and peers diverge: devDependencies pin the host's versions exactly (`4.3.0` / `3.21.0`, because the consumed `0.4.0-rc.1` packages declare `@deepseek-ai/cordis: ~4.3.0` and `@deepseek-ai/schemastery: ~3.21.0`), while peer ranges stay `>=4.0.5` / `>=3.18.5` in the shell and mode package (and `^4.0.5` / `^3.18.5` in reject); the compatibility gate only judges names matching `@deepseek-ai/dsh*`. This package is a **bundle** (`dsh.bundle.patch`), so a gate rejection skips the entire bundle rather than one row. `0.6.0` is the last release for the DSH `0.1.7` line and `0.8.0` the last for `0.2.0-rc.1`; the `^0.3.0-rc.2` floor excludes every `0.2.x` host except the reject component's legacy `^0.2.2-rc.3` peer branch.

## Distribution

Published on GitHub only (`dsh plugin --profile web add github:R-LEI2536/dsh-user-approval-mode`), never on a registry. The root shell and both workspace component packages are versioned together, and their build outputs are committed under the root `lib/`, `packages/dsh-user-approval-mode/lib/`, and `packages/dsh-user-approval-reject/lib/`.

**Component dependencies must be `file:packages/...`, never `workspace:*`.** pnpm leaves a `workspace:*` range unchanged when it packs a git-hosted root package; the consuming profile's workspace contains only the profile package, so `pnpm add github:...` fails with `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND` for `dsh-user-approval-mode@workspace:*`. With `file:packages/dsh-user-approval-mode` and `file:packages/dsh-user-approval-reject`, pnpm resolves the relative packages inside the packed root archive and installs them under the bundle's own `node_modules`; DSH's profile resolver routes each bundle row name through the bundle manifest, so `dsh-user-approval-mode` and `dsh-user-approval-reject` rows still resolve. The root `files` whitelist must list every runtime file of both component packages (`package.json`, `lib`, `locale`, `icon.svg`, and `skills` for the mode package), because the root `files` filter governs what enters the GitHub tarball; omitting them makes the `file:` dependencies point at missing directories.

**The built `lib/` is committed in all three packages.** A git-hosted dependency is fetched and packed: whatever the checkout holds is what the user runs, and nothing builds it afterwards. `prepare` is therefore deliberately absent from `package.json` — pnpm runs a git dependency's `prepare` inside the fetched checkout, which would pull the whole devDependency tree (native `lightningcss` binary included), need authorization for a dependency build script, and hinge on the user's registry accepting this repo's lockfile: the market's `git-prepare-not-allowed` / `git-prepare-failed` corridor. Run `pnpm build` at the workspace root; it builds both components and then the shell, and the resulting `lib/` directories are committed and used as-is — so a `src/` edit in any package, a rebuild and the matching `lib/` commit belong to the same change. `.gitattributes` pins `lib/**` to `-text`, because a Windows checkout with `core.autocrlf=true` would otherwise rewrite the committed bytes into a "modified" state.

**`files` must list `cordis.patch.yml`.** DSH treats a bundle's patch file as required: `loadOverlayPatches` throws when it cannot be read, `loadProfileDirectory` catches that and records the bundle in `skippedBundles`, and the only trace is one `skipping profile bundle` line on stderr. A `files` whitelist holding just `lib/` drops the patch from the packed package, and the bundle then mounts nothing at all — no approval-mode chip, no reject chip, no settings section. Same symptom as a missing `lib/`, different cause; both are install-path defects that `src/` cannot show.

**`files` must list `skills/`.** The bundled skill is read from the approval-mode package when the provider registers. A whitelist that drops `skills/` still loads the plugin and keeps the gate working, but `registerApprovalShellSkill` logs `approval shell style skill unavailable` and contributes no skill — the same install-path class as the missing patch, and why `packages/dsh-user-approval-mode/test/approval-skill.test.ts` pins the whitelist entry instead of trusting the layout.

**Bundle detail page files.** The root shell's localized `meta.title` and `meta.description` come from `locale/en.json` and `locale/zh.json`; `meta.detail` points at `docs/DETAIL.md`, which is listed together with `docs` in the shell's `files` whitelist. `docs/DETAIL.md` embeds `docs/preview.svg`, a self-contained text-free 640×300 SVG using inline attributes only. Both component packages also ship `icon.svg` and `locale/en.json` + `locale/zh.json` with `meta.title` and `meta.description`.
