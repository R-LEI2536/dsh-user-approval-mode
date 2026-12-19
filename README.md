# dsh-user-approval-mode

**Version 0.11.0**

[中文](./README.zh.md)

User approval modes plugin for DeepSeek Harness. Provides five approval modes to control when tools require user confirmation before execution.

用户审批模式插件，为 DeepSeek Harness 提供五种审批模式，控制工具执行前是否需要用户确认。

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for release notes.

## Demo

![Approval Mode Selector Demo](./assets/example.webp)


## Features

- **Five Approval Modes**: `request`, `auto-edit`, `smart` (NEW), `yolo`, `off`
- **Web UI Mode Selector**: Quick-switch chip under the input box for changing approval modes without commands
- **Settings Page**: Configure approval-mode options (tool family lists, per-mode sandbox policy, approval prompt template, and smart-classifier provider/model) in `Settings → Approval Modes`. The default mode, the unclassified strategy, and most smart-mode internals remain deployer-only (set in `cordis.yml`).
- **LLM Provider Reuse**: The Smart classifier reuses DSH's configured LLM provider and model; this plugin does not configure an endpoint, API key, or OpenAI-compatible protocol separately.
- **Smart-mode shell classifier**: A five-step pipeline (danger list → read-only git fast-path → session memory → LLM classifier → fail-safe) auto-approves routine shell commands while keeping dangerous or unclear ones in front of the user.
- **Read-only git fast-path**: A chain of strictly-parsed read-only links (`git status`, `git log`, `git diff`, …) joined with `&&` `;` `|` or a newline, plus `echo "…"` decoration lines, is exempt from approval in request, auto-edit, and smart, so the agent's highest-frequency shell calls stop prompting. Switch it on the settings page (`readOnlyGitCommands`), or pin it in `cordis.yml`.
- **Bundled shell-style skill**: The package ships `dsh-approval-shell-style`, a skill the agent can load to write approval-friendly commands (fast-path grammar, expected prompts, post-rejection posture). It appears in the skill catalog of every session while the plugin is mounted and disappears with the plugin.
- **Tool Family Classification**: Automatically categorizes tools into edit, shell, readonly, and other families
- **PTC preset compatibility**: Under the `ptc` agent preset the model can call only `run_code`; the plugin classifies the top-level call by the program's code structure (pure `tools.*` programs, recognized pure computation, and recognized control flow / whitelisted methods pass to the sub-call gate, any other JS prompts under request/auto-edit, smart fast-allows recognized programs before the classifier and sends the rest), while every `tools.*` sub-call still passes the gate under its real tool name, with command/path/code summaries appended to the approval prompts
- **Sandbox Integration**: Automatically adjusts sandbox policy when switching modes
- **Session-Scoped**: Each session maintains its own approval mode
- **Durable Session State**: Per-session mode stored in the optional `user_approval_mode` storage domain and restored after DSH restart when the host mounts `storageDomain`; falls back to the in-memory map when that service is absent or cannot open. Records left by sessions that no longer exist are pruned in the background on activation
- **Slash Command**: Switch modes via `/approval-mode` command

## Approval Modes

The approval modes are inspired by [Qwen Code](https://github.com/QwenLM/Qwen-Code).

| Mode | Edit Tools | Shell Tools | Other Tools | Read-Only Tools | Use Case |
|------|-----------|-------------|-------------|----------------|----------|
| `request` | Ask | Ask ¹ | Ask | Allow | Maximum security, all modifications require approval |
| `auto-edit` | Allow | Ask ¹ | Ask | Allow | Balanced, automatic file editing with shell oversight |
| `smart` | Allow | Classifier (5-step pipeline) ¹ | Ask | Allow | Auto-approve routine shell; dangerous or unclear shell still asks |
| `yolo` | Allow | Allow | Allow | Allow | No approval needed, full automation |
| `off` | Allow | Allow | Allow | Allow | Disabled, restore default DSH behavior |

¹ Except a strictly-parsed read-only command chain (a `git status` / `git log` / `git diff` link, an `echo "…"` line, or those joined with `&&` `;` `|`), which is allowed without prompting in these three modes — see [Read-only git commands](#read-only-git-commands).

**The same table holds under the `ptc` agent preset.** That preset lets the model call only `run_code`; every other native tool is reachable only as a `tools.*` binding inside the program. The `run_code` call itself is classified first: a program of pure `tools.*` calls is allowed through to the sub-call gate, recognized pure computation, control flow, and whitelisted builtin methods pass too (per the `runCodePureExpressions` switch), any other JS prompts under request/auto-edit (smart fast-allows recognized programs before the classifier and sends the rest through it; yolo/off skip the check); each sub-call is then classified by this table — a `write` sub-call asks under request, a `bash` sub-call goes through the five-step pipeline under smart, and so on. Details and limits: "PTC preset" under Known Limitations.

### Mode Details

#### `request` - Maximum Security
- **Behavior**: All edit, shell, and unclassified tools require approval, except a read-only command chain (fast-path)
- **Sandbox**: Automatically switches to `workspace-write`
- **Use Case**: High-security environments, production systems, or when working with critical files

#### `auto-edit` - Balanced Mode
- **Behavior**: Edit tools auto-approve, shell and unclassified tools require approval, except a read-only command chain (fast-path)
- **Sandbox**: Automatically switches to `workspace-write`
- **Use Case**: Development environments where file modifications are trusted but shell commands need oversight

#### `smart` - Shell Classifier (NEW)
- **Behavior**: Edit tools auto-approve; shell tools go through the 5-step pipeline (danger list → read-only git fast-path → session memory → LLM classifier → fail-safe); unclassified tools still require approval; read-only exempt. Approved calls are remembered per session for `smartSessionMemoryTtlMs` (default 30 min).
- **Sandbox**: Automatically switches to `workspace-write`
- **Use Case**: Long-running setup loops where most shell commands are routine and approvals interrupt flow. Dangerous or unclear commands still surface to the user; the danger list is a hard floor that runs before any LLM call.
- **Risks**: The LLM may misclassify. The danger list cannot enumerate every destructive pattern. Plugin reload aborts in-flight classifications via `AbortController`. See "Smart Mode Risks" under Known Limitations.

#### `yolo` - Full Automation
- **Behavior**: No approval required for any tool
- **Sandbox**: Automatically switches to `workspace-write`
- **Use Case**: Trusted environments, rapid prototyping, or when you want full automation

#### `off` - Disabled
- **Behavior**: Plugin disabled, restore default DSH approval behavior
- **Sandbox**: Restores to composition default
- **Use Case**: Temporarily disable the plugin without uninstalling

**Note**: When switching approval modes, the sandbox mode is automatically adjusted to the configured default value. This will override any previous manual sandbox adjustments you made. If you wish to use a different sandbox mode with the new approval mode, you can manually adjust the sandbox again after switching.

**Permission-presets interaction** (when the host has `dsh-permission-presets`
mounted): switching to a non-off approval mode restores the matching
preset bundle so the sandbox + approval-policy combination stays on a
named preset instead of falling back to the orphan `custom` state. The
helper finds the preset whose `(sandbox, approval)` bundle pairs the
mode's `sandboxDefaults` value with `ask` and applies it; if no preset
matches (e.g. you customized `sandboxDefaults.smart = 'read-only'`), the
plugin falls back to writing `sandbox/mode` directly and the UI is
responsible for the orphan state. The off mode keeps the direct
`sandbox/mode` write (no preset bundle — off is "I don't care about
presets").

## Installation

### From GitHub

```bash
dsh plugin --profile web add github:R-LEI2536/dsh-user-approval-mode
```

The built bundle (`lib/`) is committed to this repository, so the install needs
no build step on your machine: DSH reads `lib/index.js` and `lib/client.js`
straight from the checkout.

### From Local Directory (Development)

```bash
pnpm install && pnpm build
dsh plugin --profile web add /path/to/dsh-user-approval
```

A local install points DSH straight at this directory and nothing builds it for
you, so `lib/` has to exist there: run `pnpm build` after cloning and after every
change under `src/` — the Web UI keeps serving the previous bundle until you do.

## Known Limitations

### Session Restart Behavior

The per-session approval mode is stored in the plugin-owned
`user_approval_mode` storage domain (one record per session id), not in the
session log. As a result:

- ✅ **Sessions load successfully** after DSH restart (no custom session event
  is written)
- ✅ **Approval mode is restored** after DSH restart when the host mounts the
  optional `storageDomain` service (the base bundle mounts it by default)
- ✅ **UI syncs from server** on browser refresh, reflecting the actual mode
- ✅ **Approval mode persists** during the current session
- ✅ **Stale records are cleaned up**: on activation the plugin snapshots the
  stored mode keys, compares them with the union of `sessionPersistence.list()`
  headers and `sessions.list()` ids, and deletes only keys absent from both.
  Archived sessions and workspace-removed sessions stay kept while their logs
  exist
- ⚠️ **Cleanup skips when unsure**: if `sessionPersistence` or `sessions` is
  not mounted, `sessionPersistence.list()` fails, or the storage domain is not
  open, no record is deleted; a deletion failure is logged and startup
  continues
- ⚠️ **Fallback without storage**: if the host does not mount `storageDomain`,
  or the domain cannot open, the plugin falls back to the in-memory WeakMap and
  the mode resets to the default on restart

**Why this design?**
- DSH does not support plugin-defined session event types; writing one would
  cause `SessionFormatUnsupportedError` after restart
- A storage domain is non-session, schema-validated, durable state, so it
  survives restarts without changing the session format
- The in-memory WeakMap remains the live cache and the fallback when the
  optional service is absent

**Notes**:
- Sessions created before this change have no stored record; they use the
  configured default until you switch modes
- A stored record naming a mode this release does not know is ignored; the
  configured default applies until the next switch
- Restoring a mode reads the stored record only; the plugin does not re-run the
  sandbox linkage on load. The sandbox mode written at switch time is part of
  the session log and is restored by DSH itself
- If storage is unavailable, use `/approval-mode` or the Web UI selector to
  switch modes after restart, as before
- Stale-mode cleanup runs once in the background after the mode domain opens
  and both session services are available. It does not block plugin startup or
  the tool gate, and it never treats `session/disposed` as a deletion signal:
  that event only releases a session from memory

### UI State Synchronization

The Web UI chip manages its own display and queries the server for the current
mode when it mounts:

- ✅ **UI updates immediately** when using the Web UI selector
- ✅ **UI syncs from server** on browser refresh (or when the chip mounts)
- ⚠️ **UI does not auto-update** when the `/approval-mode` command is used
  elsewhere
- ⚠️ **UI shows a stale value** if another window or the command changes the
  mode (until refresh or remount)

**Workaround**:
- Refresh the web page to sync the UI with the actual mode
- Or simply use the Web UI selector instead of the command

**Why this limitation?**
- The mode lives in a storage domain, not in the session event log;
  `domain/changed` is emitted only inside the host process and is not pushed to
  browsers
- The plugin does not register a custom session event and has no push channel
  for approval-mode changes, so a command or another window has no way to
  notify this chip
- Persistence and UI synchronization are separate concerns: the storage domain
  fixes the former, while the latter still needs a notification mechanism

**Future improvement**:
- Wait for DSH upstream to provide custom or ignorable session events, or a
  plugin push channel (for example the Remote/Typert path)
- Once available, the chip can subscribe and update without a refresh; the
  storage domain already handles persistence

For the historical analysis, see [`docs/2026-08-20-plugin-event-compatibility-issue.md`](docs/2026-08-20-plugin-event-compatibility-issue.md).

### DSH Version Compatibility

**v0.17.0+ requires DSH ≥ 0.3.0-rc.2**:

This is the first release on the `0.3.0` line, and the only one — the `0.2.x`
line is no longer admitted. The seventeen `@deepseek-ai/dsh-*` devDependencies
are pinned exactly to `0.3.0-rc.2`; the `@deepseek-ai/cordis` and
`@deepseek-ai/schemastery` dev pins follow the host to `4.2.0` / `3.20.0`; and
the seventeen **peer ranges are on `^0.3.0-rc.2`**. A `^0.2.x` range cannot
reach `0.3.0` (its upper bound is `<0.3.0-0`), and with the old line being
retired there is nothing left to keep it installable for. `react` and
`react-dom` follow the same decision and become **`^19.3.1`**: the `0.3.0`
shell supplies React 19.3 and no longer React 18. Three things are worth
knowing:

- **The client imports moved to the `/client` subpaths.** `ui-primitives` and
  `ui-slots` are dynamic plugin packages in `0.3.0`; their package root is an
  empty Host entry, and the values, types and module augmentation now come from
  `@deepseek-ai/dsh-client-ui-primitives/client` and
  `@deepseek-ai/dsh-client-ui-slots/client`. The built bundle requires the
  subpath, and `tsdown.config.ts` lists both subpaths as external.
- **Component code did not change.** `src/` uses none of the React 19 removals
  (`ReactDOM.render`, `findDOMNode`, `defaultProps`, `propTypes`, untyped
  `useRef`), and the bundle keeps `react`, `react-dom` and
  `react/jsx-runtime` external.
- **The gate was measured, not derived.** With the shipped declaration it
  passes at runtime `0.3.0-rc.2`; controls that pin the old rc exactly are
  rejected, and the same manifest is rejected at `0.2.2-rc.3` because the floor
  moved. It was computed with the real `evaluatePluginCompatibility` from
  `@deepseek-ai/dsh-app-boot@0.3.0-rc.2`.

The durable mode store adds a seventeenth DSH peer,
`@deepseek-ai/dsh-session-persistence` (peer `^0.3.0-rc.2`): its
`SessionPersistence` service supplies the durable session listing for
stale-mode cleanup, while `@deepseek-ai/dsh-storage-domain` remains the service
behind the optional `user_approval_mode` domain. Stale-record cleanup keeps
archived and workspace-removed sessions whose logs still exist, and skips
deletion when the services, the listing, or the storage domain are unavailable.
The plugin's `zod` runtime dependency is pinned to `4.6.6` to match the
storage-domain package.

0.17.0 keeps everything from 0.15.0–0.16.1 and is verified statically
(`pnpm typecheck`, 222 tests, `pnpm build`, and the gate) against the real
`0.3.0-rc.2` types. Live verification (install gate, cold start, Web UI, and
`/client` resolution in the real module loader) is **deferred to the
host-upgrade round** — the local host still runs `0.2.2-rc.3` and its Node
(`24.18.0`) is below the `0.3.0` floor (`^24.22.3 || >=26.13.1`); the checklist
is in
[`docs/2026-12-15-dsh-v0-3-0-rc-2-compatibility-audit.md`](docs/2026-12-15-dsh-v0-3-0-rc-2-compatibility-audit.md).

**v0.15.0+ requires DSH ≥ 0.2.1-rc.2 (verified against 0.2.2-rc.3)**:

Same dependency line as 0.14.0 — the peer floor, dev pins and the measured
compatibility gate are unchanged, so the 0.13.0 entry below still describes
the install surface, with one addition: `acorn` is now a runtime dependency
(the parser behind the `run_code` code-structure gate), installed with the
bundle. Three things move in 0.15.0:

- **The approval ask is restructured and bilingual.** The default template is
  `[{family}] Tool: {tool} | Mode: {mode}` and rides the host `displayReason`
  channel, which every host from the 0.2.1-rc.2 peer floor supports; a zh UI
  shows the built-in Chinese copy while the session log keeps English.
- **A top-level `run_code` program is classified by its code structure.**
  Tools-only and recognized pure programs pass to the sub-call gate, any other
  program asks under request/auto-edit with a `[code: …]` summary, and smart
  mode fast-allows the recognized verdicts after the danger list.
- **Smart mode's classifier route is picked from the host catalogue.**
  Provider/model/effort are pickers fed by `session.modelCatalog()`, and the
  new `smartReasoningEffort` field rides the classifier call.

Two caveats: the `0.2.2-rc.3` verification is inherited from 0.13.0 (the
dependency line is identical), and no typecheck, test or build run was executed
for 0.15.0. The changes themselves are recorded in the CHANGELOG, and the
code-structure boundary is pinned in `test/run-code-gate.test.ts`.

**v0.14.0+ requires DSH ≥ 0.2.1-rc.2 (verified against 0.2.2-rc.3)**:

Same dependency line as 0.13.0 — the peer floor, dev pins and the measured
compatibility gate are unchanged, so the 0.13.0 entry below (including the
expected unmet-peer warnings on a `0.2.2` prerelease host) still describes
this release's install surface. What moves in 0.14.0 is the default
tool-family data: the shipped lists are re-audited against the live
`0.2.2-rc.3` host surface (see the CHANGELOG). Verified statically
(`pnpm typecheck`, 139 tests, `pnpm build`) against the real `0.2.2-rc.3`
types.

**v0.13.0+ requires DSH ≥ 0.2.1-rc.2 (verified against 0.2.2-rc.3)**:

The fifteen `@deepseek-ai/dsh-*` devDependencies are pinned exactly to
`0.2.2-rc.3`; the `@deepseek-ai/cordis` and `@deepseek-ai/schemastery` dev pins
stay at the host's `4.1.0` / `3.19.0`. The fifteen **peer ranges stay
`^0.2.1-rc.2`** (and the `cordis` / `schemastery` peers stay `>=4.0.5` /
`>=3.18.5`), so the install floor does not move: every `0.2.x` host from
`0.2.1-rc.2` onward accepts this release — the whole `0.2.2` prerelease line
included — while `0.2.1-rc.1` and every `0.2.0-rc.*` host do not. Three things
are worth knowing:

- **Nothing in `src/` changed, and the bundle is unchanged.** A rebuild against
  the rc.3 types reproduces `lib/` byte-for-byte, so the same artifact runs on
  `0.2.1-rc.5`, `0.2.2-rc.1` and `0.2.2-rc.3` hosts.
- **The gate was measured, not derived.** With the shipped peers it passes at
  runtime `0.2.2-rc.3` (as well as `0.2.2-rc.1` and `0.2.1-rc.5`); a control
  manifest that pins only `@deepseek-ai/dsh-tools` to `0.2.2-rc.1` is rejected
  at `0.2.2-rc.3`, so the gate is not vacuous. The gate implementation is
  byte-identical to the rc.1 tree's.
- **Installing on a `0.2.2-rc.3` host can print unmet-peer warnings.** npm and
  pnpm apply the default prerelease rules, which do not admit a `0.2.2`
  prerelease from a `^0.2.1-rc.2` range. The judge is the host's compatibility
  gate, which evaluates with `includePrerelease: true` and passes — the
  warnings are expected, not a rejection.

0.13.0 is verified statically (`pnpm typecheck`, 137 tests, `pnpm build`, and
the gate computed with the host's own `evaluatePluginCompatibility`) against
the real `0.2.2-rc.3` types. Live verification (install gate, cold start, Web
UI) is **deferred to the host-upgrade round** — the local host still runs
`0.2.2-rc.1`; the checklist is in
[`docs/2026-11-14-dsh-v0-2-2-rc-3-compatibility-audit.md`](docs/2026-11-14-dsh-v0-2-2-rc-3-compatibility-audit.md).

**v0.11.0+ requires DSH ≥ 0.2.1-rc.2 (verified against 0.2.2-rc.1)**:

The fifteen `@deepseek-ai/dsh-*` devDependencies are pinned exactly to
`0.2.2-rc.1`; the `@deepseek-ai/cordis` and `@deepseek-ai/schemastery` dev pins
move to the host's `4.1.0` / `3.19.0`. The fifteen **peer ranges stay
`^0.2.1-rc.2`** (and the `cordis` / `schemastery` peers stay `>=4.0.5` /
`>=3.18.5`), so the install floor does not move: every `0.2.x` host from
`0.2.1-rc.2` onward accepts this release — `0.2.2-rc.1` and later `0.2.2`/`0.2.x`
prereleases included — while `0.2.1-rc.1` and every `0.2.0-rc.*` host do not.
Four things are worth knowing:

- **The mode menu now portals.** The composer chip's menu renders into
  `document.body`, as DSH `0.2.2`'s composer-slot contract requires — the docked
  composer clips fixed overlays otherwise. Hosts that ignore the prop keep the
  old in-place rendering.
- **`apply_patch` is not classified on purpose.** DSH `0.2.2-rc.1` ships the
  tool off (`applyPatch: false` in the base bundle and in the Web `standard`
  preset, verified in the published rc.1 tarballs). If you turn it on, add
  `apply_patch` to `editTools` (Settings → Approval Modes), otherwise it falls
  through to `unclassified: ask`.
- **The gate was measured, not derived.** With the shipped peers it passes at
  runtime `0.2.2-rc.1` and `0.2.1-rc.5`; a control manifest that pins only
  `@deepseek-ai/dsh-tools` (one peer) to `0.2.1-rc.5` is rejected at
  `0.2.2-rc.1`.
- **Installing on a `0.2.2-rc.1` host can print unmet-peer warnings.** npm and
  pnpm apply the default prerelease rules, which do not admit a `0.2.2`
  prerelease from a `^0.2.1-rc.2` range. The judge is the host's compatibility
  gate, which evaluates with `includePrerelease: true` and passes — the warnings
  are expected, not a rejection.

0.11.0 is verified statically (`pnpm typecheck`, 121 tests, `pnpm build`, and the
gate computed with the host's own `evaluatePluginCompatibility`) against the real
`0.2.2-rc.1` types. Live verification (install gate, cold start, Web UI portal
behaviour) is **deferred to the host-upgrade round** — the local host still runs
`0.2.1-rc.5`; the checklist is in
[`docs/2026-11-05-dsh-v0-2-2-rc-1-compatibility-audit.md`](docs/2026-11-05-dsh-v0-2-2-rc-1-compatibility-audit.md).

**v0.10.0+ requires DSH ≥ 0.2.1-rc.2 (verified against 0.2.1-rc.5)**:

The fifteen `@deepseek-ai/dsh-*` devDependencies move to `^0.2.1-rc.5`; the
fifteen **peer ranges stay `^0.2.1-rc.2`**, which already admits `0.2.1-rc.3`,
`0.2.1-rc.4` and `0.2.1-rc.5` (same `0.2.1` prerelease tuple) while keeping the
artifact installable on every `0.2.1-rc.2`+ host. No source change was needed:
in the rc.2 → rc.5 corridor every host package this plugin consumes changed
only its version, and the client-side changes (`ui-conversation`,
`ui-primitives`) do not touch the two slots this plugin occupies. Two things
are worth knowing:

- **The install floor did not move; the verified line did.** Hosts on
  `0.2.1-rc.2` through `0.2.1-rc.5` all accept this release, while
  `0.2.1-rc.1` and every `0.2.0-rc.*` host remain rejected.
- **`lib/` is not rebuilt.** No `src/` change, so the committed bundle stays.
  A rebuild under rc.5 differs only in the path-derived CSS class hash and
  `//#region` comments; the CSS text and JS are byte-identical.

0.10.0 is verified statically (`pnpm typecheck`, 115 tests, `pnpm build`)
against the real `0.2.1-rc.5` types, and the install gate is computed to pass
on `0.2.1-rc.2` … `0.2.1-rc.5`. Live verification (install gate, cold start,
Web UI) is **deferred to the host-upgrade round** — the checklist is in
[`docs/2026-11-01-dsh-v0-2-1-rc-5-compatibility-audit.md`](docs/2026-11-01-dsh-v0-2-1-rc-5-compatibility-audit.md).

**v0.9.0+ requires DSH ≥ 0.2.1-rc.2**:

Every `@deepseek-ai/dsh-*` peer range moves to `^0.2.1-rc.2` (and the
devDependencies move with it); `@deepseek-ai/cordis` goes to `>=4.0.5` and
`@deepseek-ai/schemastery` to `>=3.18.5`. No source change was needed:
between DSH `0.2.0-rc.2` and `0.2.1-rc.2` every package this plugin consumes
is either unchanged or changed additively. Three things are worth knowing
first:

- **The floor is `0.2.1-rc.2`, not `0.2.1-rc.1`.** `^0.2.1-rc.2` excludes
  both `0.2.1-rc.1` and every `0.2.0-rc.*` host. Deliberate: pinning the line
  this plugin is verified against removes any dependence on resolver
  behaviour. (`^0.2.1-rc.1` resolved to `0.2.1-rc.1`, not rc.2, because
  pnpm 11 quarantines versions published in the last day — `pnpm-workspace.yaml`
  now exempts the DSH scope and states the window explicitly.)
- **Ship it together with the host.** A host older than `0.2.1-rc.2` rejects
  this plugin's peers. Because the package is a bundle (`dsh.bundle.patch`),
  rejection skips the **whole bundle** (`dsh: skipping profile bundle
  "dsh-user-approval-mode"`) — the mode chip and the Approval Modes settings
  page disappear together, instead of a single row being disabled.
- **`@deepseek-ai/dsh-invariants` and `./invariant` are gone.** The official
  runtime-invariant mechanism was removed in this corridor. This plugin never
  used it; the only trace was a local tutorial chapter, now deleted.

0.9.0 is verified statically (`pnpm typecheck`, 115 tests, `pnpm build`) against
the real `0.2.1-rc.2` types. Live verification (install gate, cold start, Web UI)
is **deferred to the host-upgrade round** — the checklist is in
[`docs/2026-10-18-dsh-v0-2-1-rc-2-compatibility-audit.md`](docs/2026-10-18-dsh-v0-2-1-rc-2-compatibility-audit.md).

**v0.7.0+ requires DSH ≥ 0.2.0-rc.1**:

Every `@deepseek-ai/dsh-*` peer range moves to `^0.2.0-rc.1` (and the
devDependencies move with it). No source change was needed: between DSH
`0.1.7-rc.2` and `0.2.0-rc.2` every package this plugin consumes is either
unchanged or changed additively. Three things are worth knowing first:

- **This package is a bundle** (`dsh.bundle.patch`). If the host's plugin
  compatibility gate rejects its peers, the host skips the **whole bundle**
  (`dsh: skipping profile bundle "dsh-user-approval-mode"`) — the mode chip
  and the Approval Modes settings page disappear together, instead of a
  single row being disabled.
- **Ship it together with the host.** `^0.2.0-rc.1` excludes `0.1.7`, so a
  plugin published with this range is rejected by a 0.1.7 host. Stay on
  plugin `0.6.0` while the host is on the 0.1.7 line.
- **Do not write `^0.2.0` or `~0.2.0`** in your own manifests: those ranges
  exclude prereleases and are rejected right now, even though `0.2.0-rc.2`
  exists. `^0.2.0-rc.1` admits `0.2.0-rc.*` today and `0.2.0` / `0.2.x`
  later.

Live verification against a real 0.2.0-rc host (install gate, cold start,
Web UI) is deferred to that host-upgrade round; 0.7.0 is verified statically
(`pnpm typecheck`, 83 tests, `pnpm build`).

**v0.3.0+ requires DSH ≥ 0.1.2-alpha.3**:

The plugin v0.3.0 was migrated to the DSH 0.1.2-alpha.3 API surface and no longer works on earlier DSH lines:

- Removed/relocated exports in `@deepseek-ai/dsh-sandbox-policy` (`effectiveSandboxMode`), `@deepseek-ai/dsh-settings` (`installSettingsSection`, `settingsNamespace`), and the client packages (`@deepseek-ai/dsh-client-runtime` → `dsh-client-modules`)
- Peer dependencies raised from `>=0.1.0-rc.8` to `>=0.1.2-rc.1` for sixteen `@deepseek-ai/dsh-*` packages (the floor moved to `rc.1` in v0.3.2; see below)

If your harness still resolves to an older DSH release, stay on plugin `v0.2.0` and bump only when the harness itself moves to `0.1.2-alpha.3` or later.

**v0.3.2+ raises the floor to DSH ≥ 0.1.2-rc.1**:

Starting with v0.3.2 the peer floors move from `>=0.1.2-alpha.3` to `>=0.1.2-rc.1` (the version the harness itself now ships under). No source change is needed: every call site the v0.3.0 migration introduced — `ctx.sandboxPolicy.overrideOf(session)`, `setSandboxMode(session, mode)`, `ctx.settings.installSection(...)`, the `Context` / `SettingsScope` / `SessionId` import paths, and the `dsh-client-modules` boundary — kept the same shape across the upstream `alpha.4`, `alpha.5`, and `rc.1` releases. The only DSP-side breaking refactor in that range (`refactor(session)!: distinguish event seqs from log offsets`) only added brand separation between `SessionSeq` and `SessionLogOffset`; the plugin reads `session.events` as an array and never touches the numbered fields, so the new brand types do not affect any call site.

If your harness still resolves to `0.1.2-alpha.3` through `0.1.2-alpha.5`, stay on plugin `v0.3.1`.

**DSH 0.1.0-rc.7 API Breaking Change**:

DSH introduced a breaking change to the `ctx.remote.commands.execute()` API in version `0.1.0-rc.7`:

- **Old version** (≤0.1.0-rc.6): `execute(sessionId, line)` - 2 parameters
- **New version** (≥0.1.0-rc.7): `execute(sessionId, line, images)` - 3 parameters, added `images` array

**Impact**:
- ✅ This plugin has been adapted to the new API (v0.1.2+)
- ⚠️ Old plugin versions (≤0.1.1) do not work on DSH 0.1.0-rc.7+
- ⚠️ TypeScript type definitions are inconsistent with the actual API (claims third parameter is `AbortSignal`, but it's actually `images` array)

**Technical Details**:
- The third parameter `images` supports multimodal commands (user-uploaded images)
- For text-only commands (like `/approval-mode`), pass an empty array `[]`
- This plugin uses type assertions to bypass incorrect TypeScript type checking

See [`local-docs/lessons-learned/2026-08-20-commands-api-change.md`](local-docs/lessons-learned/2026-08-20-commands-api-change.md) for details.

## Usage

### Using the Web UI Mode Selector

The plugin provides a visual mode selector in DSH Web (displayed as a small button/chip under the input box):

**Location**: In the toolbar below the chat input box, you'll see a button showing the current mode (e.g., "Approval: Off")

This is the easiest way to switch modes, recommended for daily use.

### Switch Approval Mode via Command

Use the `/approval-mode` command in the DSH Web GUI:

```
/approval-mode              # Show current mode
/approval-mode request      # Switch to request mode
/approval-mode auto-edit    # Switch to auto-edit mode
/approval-mode smart        # Switch to smart mode (LLM shell classifier)
/approval-mode yolo         # Switch to yolo mode
/approval-mode off          # Disable (restore default)
```

### Example Workflow

```
# Start with maximum security
/approval-mode request

# Let the agent read files (auto-approved)
# Agent tries to edit a file → Approval dialog appears

# Switch to auto-edit for faster development
/approval-mode auto-edit

# Agent edits files automatically
# Agent runs bash command → Approval dialog appears

# Switch to yolo for full automation
/approval-mode yolo

# All tools execute without approval
```

## Known Limitations

### Composer Tool Row Layout

The approval mode chip is registered in the `conversation.input.left` slot of the
composer tool row, beside the access-mode (permission) chip. When plan mode is
active (`/plan`), the platform renders its orange plan-status chip in the
`conversation.input.plan` seat — a named single-occupant seat the harness places
immediately right of the access-mode control — so the plan chip appears between
the permission chip and the approval chip.

This order is fixed by the platform layout: `ui-conversation`'s `InputBar`
renders `conversation.input.plan` inside its "modes" cluster, before the
`conversation.input.left` entries. A plugin cannot move the plan seat without
re-rendering the entire plan control, and relocating it would require a
platform-level change to `ui-conversation`, which this plugin deliberately
avoids. Accepted as-is.

### Smart Mode Risks

Smart mode adds an LLM-driven auto-approval step on top of the existing
manual-approval modes. The classifier is a *best-effort* accelerator, not
a security boundary. Concretely:

- **LLM misclassification is possible.** The classifier can misread a
  dangerous command as routine and let it through. The 13-pattern danger
  list runs first as a hard floor (`rm -rf /`, `mkfs`, `curl|sh`, fork
  bomb, …) but cannot enumerate every destructive pattern. Use `smart`
  only on environments where the worst-case mistake is recoverable.
- **No user-visible "why was this approved?" affordance in the dialog.** When
  the classifier or the read-only git fast-path approves, the user sees no
  prompt; the reason lives only in the DSH log
  (`[dsh-user-approval[smart]] decision=allow …`,
  `[dsh-user-approval[read-only-git]] decision=allow …`) and in the LLM call's
  request payload for classifier approvals.
- **Leftover approvals live in process memory.** The session memory is
  an in-memory `Map` keyed by `sha256(toolName + rawArguments)`; DSH
  restart clears it. Restarting the harness forces the first call of
  every shell command to re-pay the LLM cost.
- **Cost is per unique shell call.** Untouched mode means each unique
  shell command costs one LLM call; repeats within the TTL are free.
  If the user left `smartProvider`/`smartModel` blank and the host
  defaults to the conversation's main model, those calls run on the
  same model as the conversation — pick a lighter model (and a lower
  reasoning effort, where the model offers a choice) to reduce cost.
- **Concurrency is bounded by `smartSessionMemory`.** The memory is
  per-session and FIFO at 200 entries; a long session will cycle out
  older approvals and re-pay the LLM cost for them.
- **Plugin reload drains in-flight classifications.** The plugin owns an
  `AbortController` whose signal threads into every active LLM call; on
  unload, all in-flight classifications are aborted and awaited via
  `Promise.allSettled` before the new plugin instance starts serving
  requests. A stalled request cannot survive a reload and pollute
  downstream decisions.
- **Both seams optional → ask fallback.** When `ctx.llm` or
  `ctx.agentDefaultModel` is absent on the host, every shell call in
  smart mode falls back to ask (`detail: 'llm-unavailable'` or
  `'no-default-model'`). The classifier never silently allows anything
  outside the danger-list + classifier-approve path.

### PTC preset (`run_code`)

Under the `ptc` agent preset the model can call only `run_code`; every other
native tool is reachable only as a `tools.*` binding inside the program. What
the plugin does, and where its reach ends:

- **The top-level call is classified by its code.** `run_code` ships in
  `autoAllowTools`, but before that allow takes effect the gate inspects the
  program. Two grammar widths, mirroring the read-only git fast-path's
  recognize-don't-guess posture:
  - **Strict** (always passes): every statement is a `tools.*` call, a
    variable receiving one, or a `return` of trusted values — the real
    actions are its sub-calls, each one carrying `parent` and its real tool
    name back into the same `tools/pre-execute` gate.
  - **Widened** (default, one settings switch to close): statements may
    additionally be call-free pure computation (arithmetic, comparisons,
    template assembly, literal-index reads), recognized control flow —
    `if` / `for` / `while` / `switch` / `try` whose tests and bodies are
    recursively checked against this same grammar (an `rmSync` hiding in a
    loop body still prompts), with local assignment to the program's own
    variables for loop counters — and a written-down list of pure builtin
    functions and methods (`Object.keys`, `Math.max`, `.map` / `.filter` /
    `.slice` / `.sort`, `JSON.parse`, …) on pure receivers, where callback
    bodies go through the same recursive check (`list.map(x => rmSync('./x'))`
    prompts). A `tools.*` sub-call stays a gated sub-call wherever it
    hides, so recognized code cannot read files, reach the network, or call
    anything unrecognized. Imports, `new`, dynamic member access, a binding
    that shadows the `tools` binding, any call not on the written-down lists,
    and unrecognized syntax still prompt under request and auto-edit
    (`runCodePureExpressions` restores the strict width).
  In smart mode the same verdict is a fast-allow inside the five-step
  pipeline, ordered after the danger list (a configured pattern always
  wins) and before the LLM — recognized programs never reach the classifier
  and their source never leaves the machine; everything else rides the
  pipeline, with the classifier's evidence split as the next bullet
  describes. Yolo and off inspect nothing. Every gate allow logs
  one greppable line,
  `[dsh-user-approval[run-code-gate]] decision=allow detail=<verdict>`.
- **The smart classifier sees the split program.** When an unrecognized
  program reaches the LLM under smart mode, its gated `tools.*` sub-calls
  are first replaced by `[gated sub-call]` markers
  (`src/run-code-strip.ts`): each sub-call already faces its own gate at
  execution time under its real tool name with its real argument values,
  so the classifier reviews the program's direct code — imports, direct
  calls, data assembly — instead of re-judging calls that have their own
  reviewer. The split is conservative and fails safe: a program that
  binds the name `tools`, references `eval` / `Function`, uses a dynamic
  `import()`, writes any member (including `globalThis`), or calls the
  object-reflection hijack surfaces (`Object.assign`,
  `Object.defineProperty`, `Reflect.set`, …) is NOT split — the classifier
  sees the raw program. The danger-list match text, the session-memory
  key, and the user-facing `[code: …]` summary all keep the original
  source, and the classifier evidence no longer re-sends the program
  through `toolArguments`. Every strip or abort logs one greppable line:
  `[dsh-user-approval[run-code-strip]] decision=strip count=N` or
  `decision=abort reason=<why>`.
- **The top-level prompt carries the code.** The host approval panel renders no
  command block for `run_code`, so a top-level ask appends a one-line
  `[code: …]` summary (whitespace-collapsed, capped at 200 characters) after
  the usual ask copy — bilingual through the same `displayReason` channel as
  the default template.
- **The sub-call prompt carries the arguments.** The host approval panel
  resolves only a top-level tool node's `command`; a PTC sub-call is nested
  under the `run_code` node, so the panel cannot show its arguments. The plugin
  therefore appends `[args: …]` to the sub-call's ask reason (the bash command,
  the write path, or otherwise JSON; one line, capped at 200 characters).
  Native calls are unchanged. Mixed programs may therefore prompt twice — the
  top-level code ask plus each gated sub-call — which is the accepted cost of
  closing the silent-`rmSync` hole; a future revision may merge the two.
- **Direct Node effects bypass the gate.** A program that calls
  `import('node:fs')` or `node:child_process` writes or spawns without a tool
  call, so the plugin never sees it. Under request/auto-edit such a program now
  prompts at the top level (the whitelist is syntax-only); under smart it rides
  the LLM classifier, which can be fooled. The only hard boundary is the
  sandbox mode the plugin writes when switching modes (`workspace-write` and
  friends; see the `sandboxDefaults` option in
  [Configuration Options](#configuration-options)). Under the PTC preset,
  request mode therefore does **not** mean "every write is approved".
- **Rejections and timeouts.** A rejected sub-call only raises `ToolCallError`
  for that binding; the program may catch it, retry, or take another route, and
  every retry passes the gate again. Approval waits count against the
  `run_code` run budget (default 120 s, capped at 600 s), so many prompts can
  end the program while it waits.
- **Escape hatch.** Remove `run_code` from `autoAllowTools` to restore "one
  blind prompt per program" with no code inspection (the prompt still cannot
  show the program, because the host approval panel renders shell commands
  only). A model-direct call to a collapsed native tool is rejected by the host
  before the gate — that call is neither allowed nor intercepted by the plugin.

A session that needs per-write approval should not use the PTC preset; if it
must, tighten the sandbox to `read-only` or accept the boundaries above.

## Customizing the Approval Prompt Text

The dialog shown when a tool requires approval uses the `askReason` template.
The default is short and structured — the card itself already carries the
"waiting for approval" strip and the Allow / Reject buttons, so the headline
only needs to answer *who* and *why it triggered*:

```
[{family}] Tool: {tool} | Mode: {mode}
```

The default ships **bilingual**: a zh UI shows `[{family}] 工具: {tool} | 模式: {mode}`
through the host `displayReason` channel (supported since DSH 0.2.1-rc.2, this
plugin's peer floor; older hosts ignore the field and fall back to English),
while the session log keeps the English text. Override `askReason` in your
`cordis.yml` for fully custom wording — a custom template always displays
verbatim (single language, no zh variant):

```yaml
- insert:
    - id: dsh-user-approval-mode
      name: dsh-user-approval-mode
      config:
        askReason: '⚠️ 工具 {tool} 需要您的批准（当前模式：{mode} | 工具类型：{family}）'
```

Available placeholders: `{tool}` (tool name), `{mode}` (current approval
mode), `{family}` (edit | shell | readonly | other).

A PTC program's inner tool call gets a `[args: …]` suffix appended after the
rendered template (the command or path, one line, capped at 200 characters),
because the host dialog cannot display a nested call's arguments. A top-level
`run_code` ask gets a `[code: …]` suffix instead (the program text, one line,
capped at 200 characters), because the dialog shows no command block for
`run_code` at all. Both suffixes apply to both language variants and are not
configurable; native calls never get one.

**Custom text stays manual**: the default's zh variant is built in, but a
custom `askReason` is one plain string — the server has no locale signal at
ask time (the language setting lives on the client), so a deployer needing a
non-English custom prompt sets it directly. The mode selector chip on the
composer toolbar is independently localized via DSH's locale service
(`src/client/locales.ts`).

**Inline color or markup inside `askReason` is not supported**: the upstream
approval dialog renders the reason as a plain string with no markup channel,
so styling or coloring parts of the template has no effect. Newlines do not
render as line breaks either — the dialog headline collapses them to spaces,
so keep the template on one line. The command detail block below the
headline has the same limitation: it is styled monospace but also collapses
newlines, so a multi-line bash command displays flattened to one line. This
is an upstream dialog rendering limitation (the host `ui-approval` CSS lacks
`white-space: pre-wrap`), not something the plugin can fix from its side;
this is also why the PTC `[args: …]` summary deliberately pre-collapses
whitespace.

## Settings Page

Open the Web UI sidebar → **Settings** → **Approval Modes** (last item, after
Plugins) to edit the ten user-facing Config fields. The page header has a
short title and an intro paragraph; the page body is divided into three
sub-sections:

1. **Tool family classification** — one comma-separated text input per
   family (`editTools`, `shellTools`, `readOnlyTools`, `autoAllowTools`),
   plus a switch for the read-only git fast-path (`readOnlyGitCommands`)
   and one for the `run_code` pure-expression width
   (`runCodePureExpressions`, see the PTC preset section). The values are
   treated as sets: order is irrelevant, duplicates are folded on commit.
2. **Sandbox policy** — one dropdown per mode (`request`, `auto-edit`,
   `yolo`). Dropdown labels display in English in both `en` and `zh`
   locales (the values are technical identifiers shared with the schema).
3. **Approval prompt** — single-line `askReason` template

The remaining Config fields — `default`, `unclassified`, and the six
`smart*` deployer knobs — are deliberately **deployer-only**: they live in
the deployer's cordis config and are not exposed in the settings page. The
runtime falls back to the cordis `base` for them.

Each field is rendered in the DSH settings-panel design language: the
label sits on a row with a small text **Reset** on the right, the control
below it, and a muted hint paragraph below that. Consecutive fields are
separated by a 1px hairline (no card chrome). All colours resolve through
`--dsw-alias-*` semantic tokens, so the page renders correctly in light
and dark themes.

- A text **Reset** on the right of the label row clears the user override
  for that field; the value falls back to whatever the deployer set in
  `cordis.yml` (the composition `base` layer).
- The hint paragraph below each control is sourced from the schemastery
  field description.
- Locale-aware labels and descriptions (`en` and `zh` shipped; add more by
  extending `src/client/locales.ts`).

### Layering model

The user-editable fields are declared as `.volatile()` on the plugin entry's
schema. The resolved value goes through three layers:

```
schema defaults  →  cordis `base` (deployer's cordis config)  →  user override
```

User overrides persist to the profile `cordis.patch.yml` user layer under the
entry id `dsh-user-approval-mode` and are applied live by the runtime. When
the user has not touched a field, the value is the deployer's cordis config.
When the user has edited a field, their value wins. Reset clears the user
override (so the deployer's base re-emerges).

### What the user can edit

| Field | Type | Notes |
|-------|------|-------|
| `editTools` | comma-separated text (set) | Auto-approved under auto-edit |
| `shellTools` | comma-separated text (set) | Always require approval under request and auto-edit |
| `readOnlyTools` | comma-separated text (set) | Always allowed (any mode) |
| `autoAllowTools` | comma-separated text (set) | Bypass approval regardless of family (ships with `run_code`; see PTC preset) |
| `readOnlyGitCommands` | switch | Allow a strictly-parsed read-only command — or a chain of them, plus `echo "…"` lines — without prompting (default on) |
| `runCodePureExpressions` | switch | Allow the widened grammar in a top-level `run_code` program (pure expressions, recognized control flow, whitelisted builtin methods with checked callbacks) without prompting; also a fast-allow before the smart classifier. Turn it off to restore the strict grammar (default on) |
| `sandboxDefaults` | per-mode dropdown | Sandbox policy when switching into each mode |
| `askReason` | textarea | Approval dialog template (placeholders: `{tool}` / `{mode}` / `{family}`) |
| `smartProvider` | dropdown | LLM provider for the smart classifier, chosen from the models this host advertises (`Inherit host default` leaves it on `agentDefaultModel`) |
| `smartModel` | dropdown | LLM model for the smart classifier, limited to the selected provider's advertised models |
| `smartReasoningEffort` | dropdown | Reasoning effort for the classifier call, offered only by models that advertise efforts (`Model default` leaves the option unset) |

Deployer-only (not shown in the page; set in `cordis.yml`):

- `default` — mode assigned to new sessions
- `unclassified` — `'ask'` / `'allow'` strategy for tools not in any family
- `smartExtraDangerPatterns` — append-only regex patterns the smart classifier checks before the LLM call
- `smartDangerPatterns` — replace the built-in 13 danger patterns entirely (`null` keeps built-ins; non-null array replaces them); deployer-only via cordis, not exposed in the settings page
- `smartSessionMemory` — toggle the per-session `sha256(toolName + args)` memory (default `true`)
- `smartSessionMemoryTtlMs` — TTL of a remembered approval in milliseconds (default `1_800_000` = 30 min)
- `smartTimeoutMs` — hard timeout for one classifier LLM call in milliseconds (default `15_000`)
- `smartClassifierPrompt` — system prompt override; defaults to `DEFAULT_SMART_CLASSIFIER_PROMPT`

### Effect timing

The ten user-editable fields are **live** — they take effect on the next
`tools/pre-execute` invocation, no DSH restart required. The runtime gate
re-reads the live volatile Config on every tool call.

The smart-classifier pickers read the host model catalogue
(`session/modelCatalog`) on the page's first render and reload it when the LLM
registry changes or the connection resets; a stored route the host no longer
advertises stays visible, labelled as outside the current catalogue, instead of
being silently rewritten. Provider and model are coupled: choosing a provider
selects a model it advertises, and `Inherit host default` clears all three
fields. An effort is kept only while the same model stays selected and still
advertises it.

### Overlap between family lists

`editTools`, `shellTools`, and `readOnlyTools` should be **mutually
exclusive** — a tool name should appear in at most one family list. The
UI shows a hint reminding you of this; if you accidentally put a tool in
two lists anyway, the runtime resolves it deterministically (priority:
`edit > shell > readonly`). `autoAllowTools` is exempt from this rule:
it is checked first, so overlap with any family list is harmless
(redundant, not conflicting).

## Configuration

### Basic Usage (with all defaults)

```yaml
- insert:
    - id: approval-modes
      name: dsh-user-approval-mode
```

These are the plugin's schema defaults (`src/index.ts`); the bundle patch this
package ships (`cordis.patch.yml`) repeats them verbatim, so a bundle install
and a manual insert behave identically:
- `default`: `off` (plugin disabled by default)
- `editTools`: `['write', 'edit', 'str_replace_editor', 'update_goal', 'create_worktree', 'office_convert', 'office_recalculate']`
- `shellTools`: `['bash', 'pwsh', 'tool:bash', 'tool:pwsh']`
- `readOnlyTools`: `['read', 'glob', 'grep', 'read_image', 'list_directory', 'todo_write', 'list_subagent_models', 'schedule_list', 'schedule_view', 'working_directory', 'list_agents', 'job_list', 'get_goal', 'office_render']`
- `autoAllowTools`: `['ask_user_question', 'exit_plan_mode', 'job_output', 'skill', 'subagent', 'subagent_fork', 'present', 'wait_agent', 'send_message', 'job_kill', 'team_task_create', 'team_task_get', 'team_task_list', 'team_task_update', 'run_code', 'mnemon_document_create', 'mnemon_document_manage', 'mnemon_document_search', 'mnemon_forget', 'mnemon_link', 'mnemon_memory_bodies', 'mnemon_memory_body_create', 'mnemon_memory_body_merge', 'mnemon_memory_body_update', 'mnemon_recall', 'mnemon_related', 'mnemon_remember', 'mnemon_runtime_memory', 'mnemon_status', 'mnemon_subagent_result', 'mnemon_view_action', 'mnemon_view_route']`
- `unclassified`: `ask`

A tool name no host registers is simply never matched, so carrying the newer
Agent Teams / dsh-mnemon names in the defaults is safe on older hosts. The four
lists are pinned by `test/tool-family-defaults.test.ts`.

Already compatible with the `dsh-mnemon` memory plugin: all 17 `mnemon_*` tools
ship auto-allowed, so memory-enabled sessions never prompt for them.

### Custom Configuration

You can customize the plugin behavior in your agent preset:

```yaml
- insert:
    - id: approval-modes
      name: dsh-user-approval-mode
      config:
        # Default mode for new sessions
        default: auto-edit
        
        # Custom tool classifications (these are the shipped defaults)
        editTools: ['write', 'edit', 'str_replace_editor', 'update_goal', 'create_worktree', 'office_convert', 'office_recalculate']
        shellTools: ['bash', 'pwsh', 'tool:bash', 'tool:pwsh']
        readOnlyTools: ['read', 'glob', 'grep', 'read_image', 'list_directory', 'todo_write', 'list_subagent_models', 'schedule_list', 'schedule_view', 'working_directory', 'list_agents', 'job_list', 'get_goal', 'office_render']
        autoAllowTools: ['ask_user_question', 'exit_plan_mode', 'job_output', 'skill', 'subagent', 'subagent_fork', 'present', 'wait_agent', 'send_message', 'job_kill', 'team_task_create', 'team_task_get', 'team_task_list', 'team_task_update', 'run_code', 'mnemon_document_create', 'mnemon_document_manage', 'mnemon_document_search', 'mnemon_forget', 'mnemon_link', 'mnemon_memory_bodies', 'mnemon_memory_body_create', 'mnemon_memory_body_merge', 'mnemon_memory_body_update', 'mnemon_recall', 'mnemon_related', 'mnemon_remember', 'mnemon_runtime_memory', 'mnemon_status', 'mnemon_subagent_result', 'mnemon_view_action', 'mnemon_view_route']
        
        # Strategy for unclassified tools: 'ask' (safer) or 'allow' (faster)
        unclassified: ask
        
        # Sandbox policy for each mode
        sandboxDefaults:
          request: workspace-write
          auto-edit: workspace-write
          yolo: workspace-write
        
        # Custom approval reason message (zh UIs show a built-in zh variant of the default)
        askReason: '[{family}] Tool: {tool} | Mode: {mode}'
```

### Disable the Plugin

```yaml
- id: approval-modes
  disabled: true
```

## Configuration Options

| Option | Type | Default | Description |
|--------|------|---------|-------------|
| `default` | string | `off` | Default approval mode for new sessions. Options: `request`, `auto-edit`, `smart`, `yolo`, `off` |
| `editTools` | string[] | `['write', 'edit', 'str_replace_editor', 'update_goal', 'create_worktree', 'office_convert', 'office_recalculate']` | Tools classified as "edit" family (file modifications). `create_worktree` ships edit: it creates a new branch and checkout under the session's existing write policy, then changes the session directory. `office_convert` and `office_recalculate` ship edit: they produce a new output file in the Office kit output store, which the model copies with the shell |
| `shellTools` | string[] | `['bash', 'pwsh', 'tool:bash', 'tool:pwsh']` | Tools classified as "shell" family (command execution) |
| `readOnlyTools` | string[] | `['read', 'glob', 'grep', 'read_image', 'list_directory', 'todo_write', 'list_subagent_models', 'schedule_list', 'schedule_view', 'working_directory', 'list_agents', 'job_list', 'get_goal', 'office_render']` | Tools classified as "readonly" family (always allowed). `working_directory` ships read-only: sandbox permission roots stay fixed, only relative-path resolution follows the new directory. `office_render` ships read-only: it returns images only and writes no file |
| `autoAllowTools` | string[] | `['ask_user_question', 'exit_plan_mode', 'job_output', 'skill', 'subagent', 'subagent_fork', 'present', 'wait_agent', 'send_message', 'job_kill', 'team_task_create', 'team_task_get', 'team_task_list', 'team_task_update', 'run_code', + 17 `mnemon_*` names]` | Tools that always bypass approval. `run_code` ships here because it is the PTC preset's transport: the top-level call is classified by the program's code structure first (pure `tools.*` programs pass to the sub-call gate, other JS prompts), and the sub-calls still pass the gate. Remove it to gate the transport itself (one blind prompt per program, no code inspection). All 17 `mnemon_*` tools (dsh-mnemon) also ship here — compatible with dsh-mnemon out of the box; delete the mnemon_* names to gate them |
| `unclassified` | string | `ask` | Strategy for unclassified tools: `ask` (require approval) or `allow` (auto-approve) |
| `readOnlyGitCommands` | boolean | `true` | Allow a strictly-parsed read-only command chain instead of prompting (see [Read-only git commands](#read-only-git-commands)). Also a switch on the settings page; user overrides layer over this base |
| `runCodePureExpressions` | boolean | `true` | Allow the widened grammar in a top-level `run_code` program without prompting — pure expressions, recognized control flow, whitelisted builtin methods with checked callbacks (see the PTC preset section; also a fast-allow before the smart classifier). Also a switch on the settings page; user overrides layer over this base |
| `sandboxDefaults` | object | `{request: 'workspace-write', auto-edit: 'workspace-write', smart: 'workspace-write', yolo: 'workspace-write'}` | Sandbox mode for each approval mode |
| `askReason` | string | `[{family}] Tool: {tool} \| Mode: {mode}` | Message template for approval requests. Supports `{tool}`, `{mode}`, `{family}` placeholders. The default ships bilingual (zh UIs show a built-in zh variant; logs keep English); a custom template displays verbatim |
| `smartProvider` | string \| null | `null` | LLM provider for the smart-mode classifier (null = inherit `agentDefaultModel`). The settings page offers the host's advertised providers; a deployer may still pin one here |
| `smartModel` | string \| null | `null` | LLM model for the smart-mode classifier (null = inherit `agentDefaultModel`). The settings page offers the selected provider's advertised models |
| `smartReasoningEffort` | string \| null | `null` | Reasoning effort for one classifier call (null = omit the option, so the model's default effort applies). An effort the model does not accept makes the call fail, and the classifier falls back to manual review |

The `Default` column lists the plugin's schema defaults (`src/index.ts`); the
shipped bundle patch repeats them verbatim, so a bundle install and a manual
insert behave identically.

### Default Ask Reason

```
[{family}] Tool: {tool} | Mode: {mode}
```

zh UIs display `[{family}] 工具: {tool} | 模式: {mode}` instead (host
`displayReason` channel); the session log keeps the English text.

## Tool Family Classification

The plugin automatically classifies tools into four families:

| Family | Default Tools | Behavior |
|--------|--------------|----------|
| **Edit** | `write`, `edit`, `str_replace_editor`, `update_goal`, `create_worktree`, `office_convert`, `office_recalculate` | File modification tools |
| **Shell** | `bash`, `pwsh`, `tool:bash`, `tool:pwsh` | Command execution tools |
| **Read-Only** | `read`, `glob`, `grep`, `read_image`, `list_directory`, `todo_write`, `list_subagent_models`, `schedule_list`, `schedule_view`, `working_directory`, `list_agents`, `job_list`, `get_goal`, `office_render` | Safe browsing tools (always allowed) |
| **Other** | *all other tools* | Unclassified tools, behavior depends on `unclassified` config |

`run_code` is the PTC preset's transport and is deliberately kept out of every
family: it ships in `autoAllowTools`, and the approval lands on the top-level
code inspection (see PTC preset above) plus each sub-call inside the program
(a sub-call carries its real tool name and is classified by the table above).
Adding it to a family list changes nothing — `autoAllowTools` is checked first
— and only removing it from `autoAllowTools` gates the program itself.

### Read-only git commands

The agent spends a large share of its shell calls on read-only git inspection
(`git status`, `git log`, `git diff`, …). Those calls belong to the shell
family, so request and auto-edit would prompt on every one of them and smart
would spend an LLM call on them. The **read-only command fast-path** exempts
them.

A command is exempt when it is a chain of *strictly parsed* read-only links.
Everything else keeps asking:

- **Allowed forms** — `git status`, `git log`, `git diff`, `git show`,
  `git rev-parse`, `git rev-list`, `git describe`, `git shortlog`,
  `git show-ref`, `git for-each-ref`, `git ls-files`, `git ls-tree`,
  `git blame`, `git name-rev`, `git merge-base`, `git count-objects`, plus
  the listing forms of `git branch`, `git tag`, `git remote` (`-v`,
  `get-url`), `git stash list|show`, `git worktree list`, and
  `git submodule status|summary`. `git -C <path>` / `--no-pager` prefixes are
  accepted.
- **Chains** — links joined by `;`, `&`, `|`, `&&`, `||` or a newline are
  exempt **only when every link is exempt on its own**, so
  `git status && echo "=== DIFF ===" && git diff --stat` is silent while
  `git status && rm -rf /` is not. `echo "…"` is the one non-git link in the
  table: its arguments are inert text, because redirection is its only way to
  write anything and redirection never matches.
- **Never exempt** — any redirection (`>`, `>>`, `<`, `2>&1`), any
  substitution (`$(…)`, backticks), any quoted **git** argument (a quoted flag
  name hides from the flag checks), a pipe into a non-git consumer
  (`git log | head`), anything wrapped (`sudo`, `env`, `sh -c`) or
  env-prefixed, `cd repo && git status`, any config/path global option (`-c`,
  `--config-env`, `--exec-path`, `--git-dir`, `--work-tree`), `--output*` /
  `--ext-diff` / `--textconv`, any writing form of the above subcommands
  (`git branch foo`, `git tag v1`, `git stash`, `git remote add …`), the
  excluded `config` / `symbolic-ref` / `grep` / `cat-file`, and every network
  command (`fetch`, `pull`, `clone`, `ls-remote`, `remote show`).
- **Kill switch** — turn the `readOnlyGitCommands` switch off on the settings
  page to restore "shell always asks" under request and auto-edit (and remove
  the shortcut from smart mode). The same field can be pinned as a
  deployer `base` in `cordis.yml`; a user override wins over that base, and
  Reset on the row falls back to it.
- **Logging** — every fast-path allowance writes
  `[dsh-user-approval[read-only-git]] decision=allow detail=<label>` to the
  DSH log, where the label is one link (`detail=status`) or the whole chain
  (`detail=status + echo + diff`).
- **Known ceiling** — `diff` / `log` / `show` / `blame` still execute a
  repository-configured textconv filter or external diff driver, because git
  itself does that and no command-text check can see it. Only the explicit
  `--ext-diff` / `--textconv` opt-ins are rejected. Rationale and the rejected
  alternatives are in
  [ADR 0003](docs/adr/0003-read-only-command-fast-path.md).

## Bundled Skill

The package ships one agent skill, `dsh-approval-shell-style`. It documents the
gate from the agent's side: which tools are always allowed, how to phrase a
read-only git chain so the fast path parses it, which calls still prompt, and
what to do after a rejection.

- **Where it appears** — the skill catalog (`<available_skills>`) of every
  session in the profile that mounts the plugin, plus the Web skill list;
  `skill({ name: "dsh-approval-shell-style" })` loads it on demand. It is not
  copied into `~/.dsh/skills` or the workspace.
- **Lifecycle** — the plugin registers the skill through the optional `skills`
  service while it is mounted and unregisters it on unload, so disabling or
  uninstalling the plugin removes the skill with no leftover files. Existing
  sessions keep only their historical catalog messages.
- **Override** — project (`.dsh/skills`, `.agents/skills`) and user
  (`~/.dsh/skills`, `~/.agents/skills`) skills rank above a packaged one
  (rank 600), so a same-named local skill deliberately replaces it.
- **Packaging** — `skills/` is part of the `files` whitelist. Dropping it ships
  a plugin that still loads but logs a warning and contributes no skill: the
  same class of install-path defect as a missing `cordis.patch.yml`.
- **PTC contract** — the skill also states the PTC-preset rules: a top-level
  `run_code` program passes when it is pure `tools.*` calls, recognized pure
  computation, or recognized control flow / whitelisted methods (other JS
  asks; a settings switch can close the widened width),
  every `tools.*` binding call passes the gate, and a rejected binding raises
  `ToolCallError` without a licence to route around it.

## How It Works

1. **Tool Execution Interception**: The plugin listens to `tools/pre-execute` events
2. **PTC code inspection**: A top-level `run_code` is classified by its program's code first — pure `tools.*` programs and (per the `runCodePureExpressions` switch) recognized pure computation, control flow, and whitelisted builtin methods pass to the sub-call gate, any other JS asks under request/auto-edit (with a `[code: …]` summary); in smart the same verdict fast-allows after the danger list, before the classifier; the program's sub-calls return to step 1 under their real tool names
3. **Family Classification**: Determines which family the tool belongs to
4. **Read-Only Fast-Path**: A shell call whose every link is a strictly-parsed read-only command is allowed without approval
5. **Mode Check**: Evaluates current approval mode
6. **Decision**: Returns `{ kind: 'ask' }` for tools requiring approval, or allows execution. A PTC sub-call's ask reason carries an argument summary; a top-level `run_code` ask carries a code summary
7. **Sandbox Sync**: Automatically adjusts sandbox policy when switching modes
8. **State Storage**: Approval mode stored in the optional `user_approval_mode`
   storage domain (WeakMap as live cache and fallback); restored on DSH restart
   when `storageDomain` is mounted. On activation, stale records whose session
   is absent from both `sessionPersistence.list()` and `sessions.list()` are
   pruned in the background
9. **UI Synchronization**: Web UI chip queries the server on mount and updates
   after its own switch; changes made elsewhere require a refresh

## Dependencies

- `@deepseek-ai/cordis`: Plugin framework
- `@deepseek-ai/dsh-tools`: Tool definition utilities
- `@deepseek-ai/dsh-sandbox`: Sandbox mode types
- `@deepseek-ai/dsh-sandbox-policy`: Sandbox policy management
- `@deepseek-ai/dsh-session`: Session management
- `@deepseek-ai/dsh-session-persistence`: Durable session listing for stale-mode cleanup
- `@deepseek-ai/dsh-settings`: Settings integration
- `@deepseek-ai/dsh-storage-domain`: Durable storage domain for per-session approval modes
- `@deepseek-ai/dsh-commands`: Command registration
- `@deepseek-ai/dsh-permission-presets`: Permission preset integration
- `@deepseek-ai/dsh-api-remotes`: Client RPC
- `@deepseek-ai/dsh-client-locale`: Locale registry
- `@deepseek-ai/dsh-client-ui-conversation`: Composer slot (`conversation.input.left`)
- `@deepseek-ai/dsh-client-ui-renderer`: Client renderer type augmentation
- `@deepseek-ai/dsh-client-ui-session`: Client session type augmentation
- `@deepseek-ai/dsh-client-ui-settings`: Settings slot (`settings.section`) + configuration forms (`configForms`)
- `@deepseek-ai/dsh-client-ui-primitives`: Button / Input / Menu primitives
- `@deepseek-ai/dsh-client-ui-slots`: Slot registry
- `@deepseek-ai/schemastery`: Configuration schema validation
- `acorn`: JavaScript parser backing the PTC `run_code` code-structure gate
- `zod`: Schema validation for the approval-mode storage domain
- `react` / `react-dom`: UI rendering
- `dsh-tool-list-dir`: Recommended read-only directory browsing tool

## Related Projects

- [dsh-tool-list-dir](https://github.com/R-LEI2536/dsh-tool-list-dir) - Read-only directory listing tool, recommended for use with this plugin

## License

MIT
