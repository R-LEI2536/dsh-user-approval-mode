# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.22.0] - 2027-01-02

### Changed

- **Version bumped to 0.22.0** across the shell and both component packages.

- **Timeline tools ship auto-allowed.** The five tools of the experimental
  Timeline plugin (`timeline_tree`, `timeline_tasks`, `timeline_pull`,
  `timeline_read`, `timeline_reply`), formerly unclassified and therefore
  prompting under `request`, `auto-edit`, and `smart`, are now in the default
  `autoAllowTools` list. Added to the schema default, `cordis.patch.yml`, and
  the settings-page fallback; the default-list test pins them in
  `autoAllowTools` only. Installs that already save an `autoAllowTools` value
  keep it until the list is edited or reset. Hosts without the plugin are
  unaffected. CONTEXT, both READMEs, and the rebuilt `lib/` are included.

### Verified

- `pnpm build`, `pnpm test` (273 approval-mode tests plus the reject-policy
  test and drift check), and `pnpm typecheck` pass.

## [0.21.0] - 2026-12-30

### Added

- **Smart mode denies a standalone `sleep`.** Under `smart`, a shell command
  whose whole text is a single standalone `sleep` (`sleep`, `sleep 5`,
  `sleep 0.5`, `sleep "2"`, with optional surrounding whitespace) is denied
  at the gate before the sandbox-escalation check and the five-step pipeline,
  with `{ kind: 'deny', reason: 'Standalone sleep commands are denied. Use
  job_output to wait for a background job, wait_agent to wait for subagents,
  or continue with other work.' }` — no `info`, `ApprovalError`, or
  `APPROVAL_REJECTED`, so the reject policy does not stop the turn. It never
  prompts, calls the classifier, reads or writes session memory, or enters
  the danger list, and logs `[dsh-user-approval[smart]] decision=deny
  detail=single-sleep`. Chains, wrappers (`sudo`, `bash -c`), loops, pipes,
  redirections, substitutions, and other commands keep the normal flow; a
  top-level `run_code` program text is not checked, while its `bash`
  sub-calls enter the same gate. The new volatile `smartDenySleep` setting
  (default on) adds a settings-page switch 「拒绝单独的 sleep 命令」 /
  "Block standalone sleep command"; other modes are unchanged.
  `src/smart-sleep-deny.ts` holds the matcher; `test/smart-sleep-deny.test.ts`
  and `test/gate-smart-sleep.test.ts` pin the matcher, schema default, gate
  wiring, ordering, and PTC behaviour. CONTEXT, both READMEs, ADR 0006, the
  bundled skill, and rebuilt `lib/` are included.

### Changed

- **Version bumped to 0.21.0** across the shell and both component packages.

- **`apply_patch` is now in the default edit family.** DSH 0.4 resolves
  `applyPatch` from `edit` (on by default), so a default install registers
  `apply_patch`. The shipped list had omitted it since 0.11.0, when the tool
  was off; the tool therefore fell through to `unclassified: ask` and prompted
  under `auto-edit` while `write` and `edit` were auto-approved. Added to the
  schema default, `cordis.patch.yml`, and the settings page fallback; the
  default-list test pins it in `editTools` only. Installs that already save an
  `editTools` value keep it until the list is edited or reset. Both READMEs and
  the rebuilt `lib/` are updated.

- **`pwd` joins read-only git chains.** A chain that combines a read-only
  git command with `pwd` (`git status && pwd`, `pwd && git log`,
  `git status && pwd -P`) now follows `readOnlyGitCommands` and logs
  `[read-only-git]` with labels such as `status + pwd`. A pwd-only chain
  (`pwd`, `pwd && ls`, `pwd && head`) stays with the basic layer and
  `readOnlyCommands`. Quoted `pwd` arguments in a git chain
  (`git status && pwd "x"`), `/bin/pwd`, redirection, and wrappers still ask.
  The settings text, ADRs, READMEs, CONTEXT, bundled shell-style skill, and
  tests were updated; `lib/` is rebuilt.

### Verified

- `pnpm build`, `pnpm test` (272 approval-mode tests plus the reject-policy
  test and drift check), and `pnpm typecheck` pass.

## [0.20.1] - 2026-12-27

### Added

- **`head` joins read-only git chains.** A chain that pipes a read-only git
  command into `head` (`git status --porcelain=v1 -uall | head -50`,
  `git log | head`) or sequences `head` with a git command (`git status &&
  head -1`) now follows `readOnlyGitCommands`; a chain containing `head` must
  contain at least one git invocation, so `head`-only chains (`head -n 5
  README.md`, `ls | head`) stay with the basic layer and `readOnlyCommands`.
  Quoted `head` arguments in a git chain (`git status | head "file name"`), other non-git
  consumers (`git log | cat`), cross-layer chains (`git status && pwd`,
  `git status | grep`), redirection, and wrappers still ask. The settings text,
  ADRs, READMEs, CONTEXT, bundled shell-style skill, and tests were updated.
  `lib/` is rebuilt.

- **Dangerous-command warning in smart approval prompts.** In `smart` mode,
  a shell call caught by the danger list — including a top-level `run_code`
  program — now starts the approval dialog title with `⚠ Dangerous command — `
  (English) or `⚠ 危险命令 — ` (Chinese), followed by the normal title. The
  displayed copy hides the matched `[smart: pattern=…]` regex while the
  session log keeps it. A custom `askReason` template keeps its body and, on a
  danger hit, also generates `displayReason` so the prefix follows the UI
  language. Smart evaluator danger asks carry `danger: true`; LLM asks,
  fail-safe outcomes, sandbox escalation, and other asks are unchanged.
- Tests cover the danger marker, bilingual prefixes, hidden pattern, custom
  template prefix, and unchanged non-danger asks.

### Changed

- **Aligns with DSH `0.4.0-rc.1`.** All `@deepseek-ai/dsh-*` devDependencies are
  pinned exactly to `0.4.0-rc.1` (19 in the shell, 17 in
  `dsh-user-approval-mode`, 11 in `dsh-user-approval-reject`);
  `@deepseek-ai/cordis` and `@deepseek-ai/schemastery` dev pins follow the host
  to `4.3.0` / `3.21.0`. The 17 DSH peers of the shell and the approval-mode
  package become `^0.3.0-rc.2 || ^0.4.0-rc.1`; the 11 reject-policy peers become
  `^0.2.2-rc.3 || ^0.3.0-rc.2 || ^0.4.0-rc.1`. No `engines.dsh` is added. The
  `@rh854lkjd/dsh-tool-list-dir` dependency stays `>=0.2.7` and its lockfile
  resolution stays `0.3.3`.
- No plugin source changes are needed for `0.4.0-rc.1`. The one `kind: 'plugin'`
  LLM classification request is transient and never enters Session
  persistence. All three packages are bumped to `0.20.1`.
- `CONTEXT.md`, both READMEs, the settings hint, and rebuilt `lib/` describe
  and ship the dangerous-command warning.

### Verified

- After adding `head` to git chains, `pnpm typecheck`, 255 tests, and
  `pnpm build` pass; `lib/` was regenerated.
- `pnpm typecheck`, `pnpm test`, and `pnpm build` pass in the feature worktree.
- `pnpm install`, `pnpm run build`, `pnpm run typecheck`, and `pnpm run test`
  pass: 255 approval-mode tests plus the reject-policy test with its drift
  guard. The compatibility gate, evaluated with the real
  `evaluatePluginCompatibility` from `@deepseek-ai/dsh-app-boot@0.4.0-rc.1`,
  accepts all three shipped manifests at runtime `0.4.0-rc.1` and `0.3.0-rc.4`
  and rejects `0.5.0`. A live `0.4.0-rc.1` host install, cold start, and UI
  pass remain to be measured.

## [0.20.0] - 2026-12-21

### Added

- **Three-package workspace layout.** The repository is now the
  `dsh-approval-policy-bundle` shell plus two component packages:
  `packages/dsh-user-approval-mode` (the existing approval-mode host, UI,
  settings page, storage, smart classifier, and bundled skill) and
  `packages/dsh-user-approval-reject` (migrated reject policy host, composer
  chip, and Plugins row config card). The root `dsh-approval-policy-bundle` entry is
  empty and registers no host event or client surface; its `cordis.patch.yml`
  inserts the `dsh-user-approval-mode` and `reject-policy` rows.
- **Reject policy component.** Migrates the old `dsh-reject-policy` client and
  card into the bundle. The `mode` config value is replaced by `onReject`
  (`'stop' | 'continue'`, default `'stop'`); `stopOnRejectTools`, `messages`,
  and `defaultMessage` are retained. Composer chip, labels, and styles keep
  the Approval / Reject policy pair. The Plugins row config key is now
  `dsh-approval-policy-bundle#reject-policy`. The root package was renamed
  from `dsh-user-approval` to make it easy to distinguish from the official
  `@deepseek-ai/dsh-user-approval` core package.
- **Bundle assets.** Shell locale files carry `meta.title`,
  `meta.description`, and `meta.detail`; `docs/DETAIL.md` embeds
  `docs/preview.svg`. Each component package ships its own `icon.svg` and
  localized `locale/en.json` + `locale/zh.json`.
- **Migrated verification.** The old reject policy tests (8 cases, 27
  assertions) run under `packages/dsh-user-approval-reject/test/` with the
  `onReject` values, and the `ApprovalError` / `APPROVAL_REJECTED` drift guard
  runs in `pnpm test`.

### Changed

- Version bumped to `0.20.0` across the shell and both component packages.
- `README.md`, `README.zh.md`, `CONTEXT.md`, and this changelog describe the
  three-package workspace, bundle detail page, reject policy settings, and
  composer layout.
- Workspace build, test, and typecheck scripts orchestrate the components and
  shell; `pnpm-workspace.yaml` includes `packages/*`.
- The root bundle depends on both component packages with `file:packages/...`
  and packs their runtime files through its `files` whitelist. `workspace:*`
  ranges are left untouched in a git-hosted pnpm tarball and fail profile
  installs with `ERR_PNPM_WORKSPACE_PKG_NOT_FOUND`; relative `file:`
  dependencies resolve inside the packed bundle instead.

### Verified

- `pnpm test`, `pnpm typecheck`, and `pnpm build` pass in the feature
  worktree; the migrated reject test reports 8 cases / 27 assertions and the
  drift check passes.

## [0.19.0] - 2026-12-21

### Added

- **Plugin icon.** Ships `icon.svg` as the `./icon` export and includes it in
  the published files, replacing the default artwork in DSH Plugin Manager.

- **Plain-language settings hints.** The `autoAllowTools`,
  `readOnlyGitCommands`, and `runCodePureExpressions` descriptions are
  rewritten in both locales as short lines without code syntax or internal
  terms.

- **`grep` and `head` join the read-only basic command fast-path.** Both
  commands now match the same `readOnlyCommands` switch and decision-log tag
  as `pwd` / `ls` / `find` / `wc`. Their options and file paths are accepted
  because they only read files or standard input and print to standard output;
  redirection, substitution, wrappers, and any unsupported or cross-layer chain
  still ask. The settings page description, schema hint, README settings table,
  detailed docs, bundled shell-style skill, and tests were updated. `lib/` is
  rebuilt.

- **Approval modes now persist across DSH restarts.** The per-session mode is
  stored in the optional `@deepseek-ai/dsh-storage-domain` service under a
  plugin-owned `user_approval_mode` domain (one record per session id), while
  the in-memory WeakMap remains the live cache and the fallback when the
  storage service is absent or fails to open. Switching a mode writes the
  record before the live mode and sandbox change; a failed write reports an
  error and leaves the current mode untouched. Mode records are not written to
  the session log, so sessions keep loading on hosts without custom-event
  support. The plugin's `zod` runtime dependency is pinned to `4.6.6` to match
  the storage-domain package. UI synchronization remains query-based: the chip
  queries `/approval-mode` on mount and updates after its own switch. `lib/` is
  rebuilt.

- **Stale approval-mode records are cleaned up on activation.** Once the
  `user_approval_mode` domain opens and the
  `@deepseek-ai/dsh-session-persistence` and `sessions` services are available,
  a background pass snapshots the stored mode keys, collects the union of
  `sessionPersistence.list()` header ids and `sessions.list()` ids, and
  deletes only keys absent from both. Archived sessions and workspace-removed
  sessions whose logs still exist are kept. Mode-key snapshotting happens
  before the session listings; a missing service, a failed persisted-session
  listing, or an unopened storage domain skips deletion entirely, and a delete
  failure is logged without blocking startup. `session/disposed` is not used
  as a deletion signal. `@deepseek-ai/dsh-session-persistence` joins as the
  seventeenth DSH peer (`^0.3.0-rc.2`). `lib/` is rebuilt.

### Verified

- After adding `grep` / `head`, `pnpm typecheck`, 249 tests, and `pnpm build`
  pass; `lib/` was regenerated.
- After merging into dev, `pnpm typecheck`, 247 tests, and `pnpm build` pass;
  a real `evaluatePluginCompatibility` run against
  `@deepseek-ai/dsh-app-boot@0.3.0-rc.4` passes at runtime `0.3.0-rc.4` and
  rejects `0.2.2-rc.3`. Live `0.3.0-rc.4` host verification (install gate,
  cold start, Web UI) remains pending.

## [0.18.0] - 2026-12-21

### Added

- **Read-only basic command fast-path.** A new independent layer
  (`src/read-only-commands.ts`) auto-allows strictly parsed `pwd`, `ls`, and
  `find` chains (plus `echo` links) under `request`, `auto-edit`, and `smart`.
  `find` is checked position by position against a whitelist of read-only
  predicates and operators; write/execute actions, unknown predicates,
  abbreviations, missing operands, parentheses, and backslash escapes keep
  asking. The existing read-only git layer is unchanged, and the two layers do
  not cross-match: a mixed chain such as `git status && pwd` still asks.
- **`wc` joins the read-only basic command fast-path.** `wc` invocations now
  match the same `readOnlyCommands` switch and decision-log tag as `pwd` /
  `ls` / `find`. Its options and file paths (including `--files0-from`) are
  accepted because it only reads input and prints line, word, and byte counts;
  `sudo wc`, `/usr/bin/wc`, `"wc" -l`, redirection, unclosed quotes,
  non-basic consumers (`wc -l file | head`), and mixed git/basic chains
  (`git status && wc -l README.md`) still ask. READMEs, CONTEXT.md, the
  bundled shell-style skill, and ADR 0005 were updated.
- **`readOnlyCommands` setting.** New volatile boolean (default `true`) on the
  settings page under "只读基础命令 / Read-only basic commands"; turning it off
  restores "shell always asks" for the basic commands. Allowed calls log
  `[dsh-user-approval[read-only-commands]] decision=allow detail=<label>`.
- Documentation: READMEs, CONTEXT, the bundled shell-style skill, and
  `docs/adr/0005-read-only-basic-command-layer.md`.

### Fixed

- **The Smart classifier model directory loads against DSH `0.3.0-rc.4`.**
  `src/client/model-directory.ts` now calls `ctx.remote.models.catalog()`
  instead of the removed `remote.session.modelCatalog()`, and its `load()`
  catches both synchronous throws and rejected promises, publishing
  `status: 'error'` while keeping existing groups instead of leaving the
  settings page stuck on "loading". `src/client/index.ts` injects
  `remote.models`; the Provider / Model / Reasoning pickers load again.
  Verified with `pnpm typecheck`, `pnpm test`, and `pnpm build`; live
  `0.3.0-rc.4` host verification remains pending.

### Verified

- `pnpm typecheck`, `pnpm test`, and `pnpm build` pass after the merge;
  `lib/` was regenerated.

## [0.17.1] - 2026-12-20

### Changed

- **The dependency line moves to DSH `0.3.0-rc.4`.** The fifteen
  `@deepseek-ai/dsh-*` devDependencies are pinned exactly to `0.3.0-rc.4`;
  the `@deepseek-ai/cordis` / `@deepseek-ai/schemastery` dev pins follow the
  host to `4.2.1` / `3.20.1`. The fifteen **peer ranges stay `^0.3.0-rc.2`**,
  so the install floor does not move: hosts from `0.3.0-rc.2` through
  `0.3.0-rc.4` (and later `0.3.0` releases) accept this version, while every
  `0.2.x` host remains rejected. No source change was needed for rc.2 → rc.4:
  the host-side changes that touch this plugin's surfaces are additive
  (`ui-approval`'s optional `rejectCountdown` field, `user-questions`
  deadlines) and are not consumed here.

- **CUA stays on the default `unclassified: ask` path when approval mode is
  on.** The host now enables `ui-cua` and offers the `computer-use` skill by
  default on macOS/Windows. `cua` and `cua_run_code` are still absent from
  `editTools` / `shellTools` / `readOnlyTools` / `autoAllowTools`, so in any
  non-`off` mode they keep asking through `unclassified`; the default `off`
  mode is unchanged, and this release does not add them to `autoAllowTools`.

### Verified

- `pnpm typecheck`, 201 tests, `pnpm build`, and a real
  `evaluatePluginCompatibility` run borrowed from
  `@deepseek-ai/dsh-app-boot@0.3.0-rc.4`: the shipped declaration passes at
  runtime `0.3.0-rc.4`, three controls that pin the old rc exactly are
  rejected, and the same manifest is rejected at `0.2.2-rc.3` and
  `0.4.0-rc.1`. The rebuilt `lib/client.js` differed only by the build
  directory's CSS-module hash and source-path comment, so the committed
  `lib/` bytes were kept. Live rc.4 host verification (install gate, cold
  start, Web UI) was not performed in this round. Details:
  [`docs/2026-12-20-dsh-v0-3-0-rc-4-compatibility-audit.md`](docs/2026-12-20-dsh-v0-3-0-rc-4-compatibility-audit.md).

## [0.17.0] - 2026-12-15

### Changed

- **The dependency line moves to DSH `0.3.0-rc.2`, and it is the only line this
  release supports.** The fifteen `@deepseek-ai/dsh-*` devDependencies are
  pinned exactly to `0.3.0-rc.2`; the `@deepseek-ai/cordis` /
  `@deepseek-ai/schemastery` dev pins follow the host to `4.2.0` / `3.20.0`;
  and the fifteen **peer ranges move to `^0.3.0-rc.2`**. A `^0.2.x` range cannot
  reach `0.3.0` (its upper bound is `<0.3.0-0`), and the `0.2.x` line is being
  retired, so the release does not carry a dual range. Everything from
  `0.15.0`–`0.16.1` (including the `acorn` runtime dependency) is kept.

- **React 19 is adopted.** The `react` peer becomes `^19.3.1`, `react-dom`
  joins the peer list at `^19.3.1`, and the dev pins move to `react ^19.3.1` /
  `react-dom ^19.3.1` / `@types/react ~19.3` / `@types/react-dom ~19.3`: the
  `0.3.0` shell supplies React 19.3 and no longer React 18. Component code is
  unchanged — `src/` uses none of the React 19 removals (`ReactDOM.render`,
  `findDOMNode`, `defaultProps`, `propTypes`, untyped `useRef`), and the bundle
  keeps `react`, `react-dom`, and `react/jsx-runtime` external.

- **The client packages now import from their `/client` subpaths.** `ui-slots`
  and `ui-primitives` became dynamic plugin packages whose package root is an
  empty Host entry: the components take `Menu` / `Switch` /
  `IconChevronDownOutlineRegular` from
  `@deepseek-ai/dsh-client-ui-primitives/client`, and the slot types plus the
  `LocaleNamespaceMap` augmentation come from
  `@deepseek-ai/dsh-client-ui-slots/client`. `tsdown.config.ts` externalizes
  both subpaths, and the rebuilt `lib/` is committed with the change.

- **`editTools` gains `create_worktree`.** The experimental worktree tool
  creates a new Git branch and checkout under the session's existing write
  policy, then changes the session directory. Because it writes a checkout, it
  joins the edit family rather than the read-only list: request mode still
  asks, while auto-edit and smart pass it through with the other edit tools.
  The schema, settings-page fallback, bundle patch, both READMEs, `CONTEXT.md`,
  and `test/tool-family-defaults.test.ts` carry the new default; `lib/` is
  rebuilt.

- **`editTools` gains `office_convert` and `office_recalculate`;
  `readOnlyTools` gains `office_render`.** The Office conversion and
  recalculation tools produce a new output file in the Office kit output store
  (the model copies it to its destination with the shell), so they are write
  actions and ship in the edit family. `office_render` returns images only and
  writes no file, so it ships read-only. The same default mirrors and the
  pinning test are updated; `lib/` is rebuilt.

### Verified

- `pnpm typecheck`, 201 tests, `pnpm build`, and a real
  `evaluatePluginCompatibility` run from `@deepseek-ai/dsh-app-boot@0.3.0-rc.2`:
  the shipped declaration passes at runtime `0.3.0-rc.2`, three controls that
  pin the old rc exactly are rejected, and the same manifest is rejected at
  `0.2.2-rc.3` because the floor moved. Host-side verification is deferred to
  the host-upgrade round — this machine's host is still `0.2.2-rc.3` and its
  Node (`24.18.0`) is below the `0.3.0` floor. Details:
  [`docs/2026-12-15-dsh-v0-3-0-rc-2-compatibility-audit.md`](docs/2026-12-15-dsh-v0-3-0-rc-2-compatibility-audit.md).

## [0.16.1] - 2026-12-01

### Fixed

- **The approval chip no longer paints over its neighbor when an external
  restyler reverses the tool row.** The Menu primitive's anchor wrapper (an
  unhashable `span` between the chip container and the trigger) carries an
  automatic `min-width` floor equal to the chip's full text width: when the
  tool row squeezes the chip container below that — observed under a skin
  that lays the row out reversed — the wrapper refuses to shrink and the
  pill paints past the container box, overlapping the chip next to it. The
  container now lets its wrapper shrink (`min-width: 0` on direct
  children), so the painted pill always equals its layout box and the
  spans' own ellipsis guard takes over.

## [0.16.0] - 2026-12-01

### Changed

- **Smart mode: a top-level `run_code` program reaches the LLM classifier
  split.** Under the `ptc` preset, a program that falls through the
  code-structure gate has its gated `tools.*` sub-calls replaced by
  `[gated sub-call]` markers before the classifier sees it
  (`src/run-code-strip.ts`): every sub-call already faces its own gate at
  execution time under its real tool name with its real argument values, so
  the classifier reviews the program's direct code — imports, direct calls,
  data assembly — instead of re-judging calls that have their own reviewer.
  The split is conservative and fails safe: a program that binds the name
  `tools`, references `eval` / `Function`, uses a dynamic `import()`,
  writes any member (including `globalThis`), or calls the object-reflection
  hijack surfaces (`Object.assign`, `Object.defineProperty`, `Reflect.set`,
  …) is handed to the classifier raw. The classifier evidence also stops
  re-sending the whole program through `toolArguments` (the program already
  is the `command`); the danger-list match text, the session-memory key, and
  the user-facing `[code: …]` summary keep the original source. Every strip
  or abort decision logs one greppable line:
  `[dsh-user-approval[run-code-strip]] decision=strip count=N` or
  `decision=abort reason=<why>`.

### Fixed

- **The approval chip no longer breaks into one character per line in a
  squeezed composer tool row.** CJK text can break between any two glyphs,
  so the chip's unguarded text spans had a one-glyph min-content: when the
  row ran out of width the chip shrank to vertical columns (审 / 批 and
  请 / 求 / 授 / 权) that overflowed the fixed-height pill. The chip
  container and trigger now carry `min-width: 0` / `max-width: 100%`, and
  the label and mode spans share the same guard as the host's
  PermissionSelect trigger label (`white-space: nowrap`, hidden overflow,
  ellipsis), so a squeezed chip degrades to a single-line ellipsis. The
  narrow-composer collapse at the 460px container cut is unchanged, and
  the new guards hold even in a host build without the composer row's
  inline-size container (`src/client/ApprovalModeChip.module.css`).

### Build

- The committed `lib/` at the previous head did not contain that head's
  src: the sub-call-split feature above shipped without
  `run-code-strip.js` and without the split wiring in `lib/index.js`, so
  a GitHub install at that commit ran the pre-split classifier path.
  This release's bundle is rebuilt from the current src, which completes
  the feature for GitHub installs.

## [0.15.0] - 2026-11-20

### Added

- **The smart-classifier provider/model rows are pickers, not free text, and
  gain a reasoning-effort row.** The three rows are dropdowns fed by the Host
  model catalogue (`remote.session.modelCatalog()`): provider lists what the
  Host advertises, model lists the selected provider's models, and effort
  lists the efforts that model publishes. `Inherit host default` (the `null`
  value) is a first-class entry that names the current host default, so
  inheritance is no longer a blind setting. A stored route the catalogue no
  longer advertises stays visible and is labelled as outside the catalogue
  instead of being silently rewritten. The catalogue is a Host fact: it loads
  lazily on the page's first render, reloads on `llm/adapters-updated` /
  `llm/models-updated`, and drops on `connection/reset`
  (`src/client/model-directory.ts`).
- **New `smartReasoningEffort` Config field** (user-editable,
  `string | null`, default `null`). When set, the classifier call carries
  `GenerateOptions.reasoningEffort`; `null` omits the option so the model's
  default effort applies. A model that rejects the effort fails the call and
  the verdict falls back to manual review, like every other classifier error.
  The resolved effort also rides the decision log line (`effort=…`) and the
  verdict's model selection.

- **PTC preset: the top-level `run_code` call is now classified by its
  program's code structure** (ADR 0004 revision). `run_code` stays in
  `autoAllowTools`, but before that allow takes effect the gate parses the
  program with the new `acorn` dependency and applies a two-width syntax
  gate (`src/run-code-gate.ts`): a program whose every statement is a
  `tools.*` call, a variable receiving one, or a `return` of trusted values
  is allowed through to the sub-call gate (each sub-call already re-enters
  the gate under its real tool name); the widened grammar — call-free pure
  expressions (arithmetic, comparisons, template assembly, literal-index
  reads), recognized control flow (`if` / `for` / `while` / `switch` /
  `try` with tests and bodies recursively checked, local assignment for
  loop counters), and a written-down list of pure builtin functions and
  methods (`Object.keys`, `Math.max`, `.map` / `.filter` / `.slice` /
  `.sort`, `JSON.parse`, …) whose callback bodies are checked the same way
  (`list.map(x => rmSync('./x'))` prompts) — passes too while the new
  `runCodePureExpressions` switch is on (default; the settings page
  restores the strict grammar). A `tools.*` sub-call stays gated wherever
  it hides, and a program that binds the name `tools` anywhere asks as a
  whole. Any other JS — imports, any call not on the written-down lists,
  `new`, dynamic member access, or unparseable code — prompts under
  request and auto-edit. This closes the silent-`rmSync` hole where a
  program with zero tool calls executed
  without any prompt. Every gate allow logs one greppable line,
  `[dsh-user-approval[run-code-gate]] decision=allow detail=<verdict>`.
- **Top-level `run_code` prompts carry a `[code: …]` summary.** The host
  approval dialog renders no command block for `run_code`, so a top-level
  ask appends the program text (whitespace-collapsed, capped at 200
  characters) after the usual ask copy, bilingual through the same
  `displayReason` channel as the default template.
- **Smart mode routes the program text through the five-step pipeline, with
  the same code-structure verdict as a fast-allow inside it.**
  `commandFromArguments` gains a `run_code` branch (the program's `code`
  string becomes the classifier's command and the session-memory key), and
  the verdict fast-allows positioned like the read-only git fast-path:
  after the danger list (a configured pattern can never be bypassed by the
  grammar), before memory and the LLM. A recognized program needs no LLM
  call and its source never leaves the machine; unrecognized programs fall
  through to memory / LLM / fail-safe unchanged.

### Changed

- Provider and model are coupled in the settings UI: choosing a concrete
  provider also selects a model it advertises, choosing `Inherit host default`
  clears provider, model, and effort together, and a configured effort
  survives a change only while the same model stays selected and still
  advertises it. The server-side schema keeps the three fields independent, so
  a deployer may still pin them separately in `cordis.yml`.
- The bundled `dsh-approval-shell-style` skill's PTC contract section now
  states the code-structure rule: a top-level program passes when it is
  pure `tools.*` calls or recognized pure computation, control flow, or
  whitelisted methods, and a direct
  `node:fs` / `node:child_process` import
  stops the program at a top-level prompt under the strict modes instead of
  running silently. The double prompt (top-level code ask plus per-sub-call
  asks for mixed programs) is documented as the accepted cost; merging the
  two prompts is future work.
- Removing `run_code` from `autoAllowTools` now restores "one blind prompt
  per program" with no code inspection (the classification branch requires
  the `autoAllowTools` entry); previously the entry's removal was the only
  way to prompt for a program at all.

- **The default approval prompt is restructured and ships bilingual.** The old
  default — `approval needed for {tool} under {mode} mode ({family}); read-only
  browsing should use read/glob/list_directory instead of shell` — carried a
  hint addressed to the model rather than the human approver, showed it in
  every family's dialog (edit-family and unclassified asks included, where it
  was off-topic), and crowded the card headline once the smart/PTC suffixes
  (`[smart: …]` / `[args: …]`) appended. The new default is short and
  structural — `[{family}] Tool: {tool} | Mode: {mode}` — because the host card
  already carries the "waiting for approval" strip and the Allow / Reject
  buttons; the headline only needs to answer who and why.

- **zh UIs now see the approval copy in Chinese.** The default template rides
  the host `displayReason` channel (added in DSH 0.2.1-rc.2, this plugin's
  peer floor): a zh UI displays `[{family}] 工具: {tool} | 模式: {mode}`, the
  session log keeps the English reason, and older-than-floor hosts ignore the
  field and fall back to English. The smart-mode sandbox-escalation ask
  becomes bilingual the same way (its logged reason switches from hardcoded
  Chinese to English). A custom `askReason` displays verbatim and never rides
  the channel — single language, as before.

- The two runtime fallback ask sites now share one `askDecision` builder with
  the schema default, closing a pre-existing inconsistency where hardcoded
  fallbacks would have shown a different (shorter) text than the configured
  default.

### Fixed

- The READMEs claimed multi-line `askReason` support, but the host dialog
  headline collapses newlines to spaces; the docs now say single-line and the
  shipped example no longer relies on `\n`.

### Tests

- `test/run-code-gate.test.ts` (new) pins the grammar boundary itself:
  the strict tools-only shapes, the widened pure-expression shapes, the
  shapes that ask (branching, imports, any non-`tools` call, dynamic member
  access, ambient `process` / `globalThis`, chaining off a tool call,
  unparseable code), the `runCodePureExpressions` switch semantics, and the
  `[code: …]` preview collapse/cap behavior.
- `test/gate-ptc.test.ts` covers both Unreleased features: the askReason
  matrix (new default format, bilingual `displayReason` carrying the same
  suffixes, custom template staying single-language) and the new top-level
  program matrix (tools-only and pure allows with their gate logs in every
  gated mode, the width switch restoring the strict grammar, non-grammar
  ask with `[code: …]`, yolo/off allow, smart danger-list and
  `llm-unavailable` fallbacks with the code as command), plus the
  double-prompt pin, the missing-code fail-safe, and preview capping.
- `test/smart-shell-evaluator.test.ts` pins the smart integration: the
  fast-allow before the LLM (streamCalls stays 0 for recognized programs),
  the danger list winning over the grammar, the width switch, and
  unrecognized programs falling through to the classifier.

## [0.14.0] - 2026-11-20

### Changed

- **The default tool-family lists are re-audited against the live `0.2.2-rc.3`
  host surface and adjusted.** Every unclassified tool in a shipped Web
  composition was traced to its origin package before classification: the
  twelve official DSH gaps plus the seventeen `mnemon_*` tools of the
  third-party `dsh-mnemon` plugin.

- **`readOnlyTools` drops the retired `reme_search`** (reMe is offline; the name
  has zero hits in the rc.3 host tree and had been inert for several releases)
  **and gains `list_subagent_models`, `schedule_list`, `schedule_view`, and
  `working_directory`** — official read-only discovery/state tools that
  previously fell to `unclassified: ask` and prompted on every call.
  `working_directory` ships read-only as a deliberate call: the sandbox
  permission roots stay fixed, only relative-path resolution follows the new
  directory. `list_directory` stays.

- **`autoAllowTools` gains `subagent_fork`, `job_kill`, `team_task_create`, and
  `team_task_get`.** `subagent_fork` is the same-package sibling of the already
  exempt `subagent` delegation tool; `job_kill` joins its exempt
  `job_output` / `job_list` family; the two team-board additions complete the
  four-tool `team_task_*` set whose other half already shipped here.

- **Already compatible with `dsh-mnemon`:** all seventeen `mnemon_*` tools ship
  in `autoAllowTools`, so memory-enabled sessions never prompt for them. Hosts
  without the plugin are unaffected — a list entry for an unregistered tool
  name never matches. Delete the `mnemon_*` names from the settings page or
  the cordis base to gate them instead.

- Deliberately left under `unclassified: ask`: `web_fetch` (external network
  reach), `create_goal` (the host already requires direct-human root
  authority), `schedule_create` / `schedule_edit` (persistent recurring
  prompts), `workflow` (multi-agent orchestration), and `plugin_manager`
  (profile-wide changes).

### Tests

- `test/tool-family-defaults.test.ts` pins every new name, adds a dedicated
  guard that `reme_search` cannot silently return to any list, and adds a
  test that all seventeen mnemon tools ship auto-allowed and disjoint from the
  three family lists. `test/tool-list.test.ts` drops the dead name from its
  round-trip sample.

### Documentation

- Both READMEs, `CONTEXT.md`, the settings-page FALLBACK mirror
  (`src/client/ApprovalModeSettings.tsx`), the schema descriptions, and the
  verbatim `cordis.patch.yml` bundle patch carry the new defaults; the READMEs
  and the settings-page descriptions state the dsh-mnemon compatibility
  sentence. `lib/` is rebuilt.

## [0.13.0] - 2026-11-14

### Changed

- **The DSH dependency line is verified against `0.2.2-rc.3`.** The fifteen
  `@deepseek-ai/dsh-*` **devDependencies** are pinned exactly to `0.2.2-rc.3`
  (was `0.2.2-rc.1`) and `pnpm-lock.yaml` is regenerated; the
  `@deepseek-ai/cordis` / `@deepseek-ai/schemastery` dev pins stay at the
  host's `4.1.0` / `3.19.0`, which rc.3 ships unchanged. The fifteen **peer
  ranges stay `^0.2.1-rc.2`**: the install floor does not move, and the
  compatibility gate — unchanged byte-for-byte between the rc.1 and rc.3
  source trees — admits every `0.2.x` host from `0.2.1-rc.2` onward, the
  `0.2.2` prerelease line included. The gate was measured with the host's own
  `evaluatePluginCompatibility`: the shipped peers pass at `0.2.2-rc.3`, and a
  control manifest that pins only `@deepseek-ai/dsh-tools` to `0.2.2-rc.1` is
  rejected at `0.2.2-rc.3` — the gate is not vacuous.

- **No source change, and no `lib/` diff.** A rebuild against the rc.3 types
  (`tsc && tsdown`) reproduces the committed bundle byte-for-byte, so the
  artifact that already served `0.2.1-rc.5` / `0.2.2-rc.1` hosts serves this
  release too. `pnpm typecheck` is clean and 137 tests pass against the rc.3
  types; `pnpm install --frozen-lockfile` is up to date and the lockfile holds
  no `0.2.2-rc.1` entry.

- **The rc.3 contract surface was re-checked, and the plugin is outside every
  breaking change.** The removed client exports (`useAnchoredPosition`,
  `AnchoredPositionOptions`) are not imported here — both menus use the inline
  `anchor` element — the `Menu` `portal` prop the composer chip already passes
  is still supported, the new `slots` `hoc` kind is an addition, and the
  deleted/renamed APIs the rc.3 guide lists (`spawn_teammate`, `agent_id`,
  `listBundles`, `SandboxUnsupportedPolicyError`, `LlmErrorCode`, …) do not
  appear in `src/`. rc.3's structured `ApprovalError` codes do not apply to
  this plugin: it decides requests in `tools/pre-execute` and never inspects a
  stored rejection result.

- **Two known stale leftovers stay deferred.** `reme_search` is still listed in
  the `readOnlyTools` defaults (the tool was retired with reMe; the name is
  inert) and the old `@deepseek-ai/dsh-client-runtime` entry is still in the
  `neverBundle` external lists (renamed upstream long ago, never imported).
  The rc.3 guide lists both as optional cleanups; neither changes behaviour,
  so neither was folded into this release. The measurements and the deferred
  checklist are in
  [`docs/2026-11-14-dsh-v0-2-2-rc-3-compatibility-audit.md`](docs/2026-11-14-dsh-v0-2-2-rc-3-compatibility-audit.md).

### Documentation

- Both READMEs gain the `0.13.0` compatibility entry and `CONTEXT.md` moves the
  verified line to `0.2.2-rc.3`; the audit page records the install, gate
  measurement, contract scan and the live-verification checklist deferred to
  the host-upgrade round.

- The pending `docs: add the run_code approval flow design page` commit, which
  was waiting unpushed on `main`, joins this release.

## [0.12.0] - 2026-11-05

### Added

- **PTC preset compatibility: the gate now treats `run_code` as a transport.**
  The `ptc` agent preset exposes only `run_code`, so the plugin used to classify
  one opaque tool while the actions happened inside the program's `tools.*`
  bindings. `run_code` now ships in `autoAllowTools`, so all five modes allow
  the transport without a prompt and its program source is never sent to the
  smart classifier; each sub-call re-enters `tools/pre-execute` under its real
  tool name and keeps the existing family verdict (`write` asks under request,
  `bash` runs the smart five-step pipeline, `read` is exempt). The transport is
  a config default, not a hardcoded exception, so removing it from
  `autoAllowTools` restores one prompt per program.

- **PTC sub-call approval prompts carry an argument summary.** The host approval
  panel resolves only a top-level tool node's `command`, so a nested PTC
  sub-call would prompt with no visible command. The gate appends `[args: …]`
  to the ask reason of a sub-call only (`exec.parent !== undefined`): the shell
  command, the write path, or another argument as JSON, collapsed to one line
  and capped at 200 characters. Native dialogs are unchanged. `test/gate-ptc.test.ts`
  covers the transport allow in every mode, per-family sub-call verdicts, the
  read-only git fast path, smart-mode danger-list and `llm-unavailable`
  fallback, the escape hatch, and the truncation.

### Changed

- `autoAllowTools` gains `run_code` in the schema defaults, the shipped
  `cordis.patch.yml`, and the client `FALLBACK`, so bundle installs, manual
  inserts and the settings page agree; a deployer who pins the list explicitly
  still gets the old behaviour deliberately. The default is pinned by
  `test/tool-family-defaults.test.ts` and documented as a tool-family
  exception in both READMEs and CONTEXT.md.

- Both READMEs gain a PTC section under Known Limitations: the transport never
  prompts, approval lands on sub-calls, direct `import('node:fs')` /
  `node:child_process` effects bypass the gate (sandbox is the only write
  boundary, so request mode under PTC is not per-write approval), a denied
  sub-call is a catchable `ToolCallError` and every retry re-prompts, approval
  waits count against the `run_code` budget, and the settings escape hatch.
  The bundled `dsh-approval-shell-style` skill gains the agent-side PTC
  contract (same gated sub-calls, read the `[args: …]` summary, do not route
  around a rejection with direct Node imports).

### Documentation

- **ADR 0004 — "`run_code` is the PTC transport: allow the program, gate every
  sub-call".** Records why the transport must be allowed rather than gated (the
  host rejects collapsed model-direct calls before the policy pipeline), why the
  five rejected alternatives lost (blind per-program prompt, `run_code` in
  `shellTools` sending the program to the classifier, a new single-member family,
  a hardcoded gate exception, duplicate classification), and the accepted
  boundaries: direct Node effects, catchable sub-call denials, the run-budget
  interaction, and the host-side dialog gap the summary compensates for.

## [0.11.0] - 2026-11-05

### Added

- **The package ships the `dsh-approval-shell-style` agent skill.** It states
  the gate's command contract from the agent's side — always-allowed tools, the
  read-only git fast-path grammar, the calls that still prompt, and the
  post-rejection posture. `src/approval-skill.ts` registers it through the
  optional `skills` service while the plugin is mounted, so it appears in every
  session of the profile that installs the plugin, and unloading or disabling
  the plugin unregisters it with no leftover files. Project and user skills
  with the same name override it (the packaged provider ranks 600). `skills/`
  joins the `files` whitelist; without it the plugin still loads but logs a
  warning and contributes no skill.

### Changed

- **The bundled skill's catalog description now leads with its trigger.** The
  session catalog renders only `name: description` — whitespace collapsed, and
  truncated with `...` past 500 characters — while `whenToUse` is stored and
  shown in the UI but never reaches the model's decision. The description opens
  with the situations that should load the skill (before git inspection or
  commit-review commands under this plugin, an approval prompt, or a rejected
  command) instead of describing the skill first, and the skill's maintenance
  section records this trigger surface so later edits keep their cues in the
  field that actually fires.

- **The DSH dependency line is verified against `0.2.2-rc.1`.** The fifteen
  `@deepseek-ai/dsh-*` **devDependencies** are pinned exactly to `0.2.2-rc.1`
  (no `^`/`~`), the same discipline the previous corridor used for rc.5. A
  caret cannot reach a new rc at all: measured with the host's semver,
  `^0.2.1-rc.5` resolves to `0.2.1-rc.5` even when `0.2.2-rc.1` is published,
  because a prerelease outside the range's tuple never matches; the previous
  corridor also saw pnpm 11's release-age quarantine fall back to the previous
  rc. The exact pin is what makes the dev tree compile against the target
  runtime — devDependencies do not enter the compatibility gate. The fifteen
  **peer ranges stay `^0.2.1-rc.2`**, so one published artifact keeps installing
  on every `0.2.x` host from `0.2.1-rc.2` onward (verified at `0.2.1-rc.5` and
  `0.2.2-rc.1`; the same range also admits later `0.2.2`/`0.2.x` prereleases).
  The install floor did not move: `0.2.1-rc.1` and every `0.2.0-rc.*` host stay
  rejected.

  npm and pnpm apply the default prerelease rules, which do not admit a `0.2.2`
  prerelease from a `^0.2.1-rc.2` range, so installing on a `0.2.2-rc.1` host
  can print unmet-peer warnings for the fifteen peers. The judge is the host's
  compatibility gate, which evaluates with `includePrerelease: true` and passes;
  those warnings are expected, not a rejection.

  The compatibility gate was computed with the host's own
  `evaluatePluginCompatibility` rather than inferred: with the shipped peer set
  it passes at runtime `0.2.2-rc.1` **and** at `0.2.1-rc.5`, while a control
  manifest that pins only `@deepseek-ai/dsh-tools` (one peer, no others) to the
  old `0.2.1-rc.5` is **rejected** at `0.2.2-rc.1` — the gate is not vacuous.
  One measured result contradicts the corridor guide's derived table: at runtime
  `0.2.2-rc.1`, a `^0.2.1` peer (no prerelease) **passes**, because the host
  evaluates ranges with `includePrerelease: true` and `0.2.2-rc.1 > 0.2.1`. Do
  not repeat the guide's "`^0.2.1` is rejected" row without measuring; the audit
  doc records the inputs and outputs.

- **`@deepseek-ai/cordis` and `@deepseek-ai/schemastery` devDependencies match
  the rc.1 host (4.1.0 / 3.19.0).** Across the fifteen `0.2.2-rc.1` packages this
  plugin consumes, every one declares `@deepseek-ai/cordis: ~4.1.0`, and
  `@deepseek-ai/schemastery: ~3.19.0` appears where a package declares it at all
  (dsh-settings). Leaving the dev tree on `4.0.5` / `3.18.5` (the previous
  resolved versions) produced unmet-peer warnings and a type surface that is not
  the host's. The **peer ranges stay `>=4.0.5` / `>=3.18.5`**, so a `0.2.1-rc.x`
  host still satisfies them; the exact pins live only in devDependencies.

- **`pnpm-workspace.yaml` exempts the corridor's base libraries from the
  release-age quarantine.** `minimumReleaseAge: 1440` rejected the first install
  outright (`ERR_PNPM_NO_MATURE_MATCHING_VERSION`, five versions:
  `cordis-plugin-group@1.1.0`, `cordis-plugin-include@1.1.0`,
  `cordis-plugin-loader@1.1.0`, `cosmokit@1.9.0`, `schemastery@3.19.0` — all
  published inside the window). The exemption list now names
  `@deepseek-ai/cordis*`, `@deepseek-ai/cosmokit`, `@deepseek-ai/schemastery`
  next to the existing `@deepseek-ai/dsh-*` glob, with the window still stated
  explicitly. The list is deliberately scoped to the names the corridor
  publishes.

- **`apply_patch` is deliberately not added to `editTools`.** The corridor
  guide leaves this conditional; in `0.2.2-rc.1` the tool is off: the base
  bundle sets `applyPatch: false`, the Web `standard` preset sets
  `applyPatch: false`, and `tool-fs`'s schema default is `false`. The check was
  run against the published rc.1 tarballs (`@deepseek-ai/dsh-base`,
  `@deepseek-ai/dsh-web-app`, `@deepseek-ai/dsh-tool-fs`), not only the source
  snapshot. Adding the name would be a behaviour change for nobody. A deployer
  who turns `applyPatch: true` on must add `apply_patch` to `editTools`,
  otherwise the tool falls through to `unclassified: ask`; that sentence is now
  in the README compatibility section.

- **No deprecated or renamed API is used — measured, not assumed.** The scan
  covers `tool-subagent-control/list-agents`, `modelSelectionSettings`,
  `list_subagent_models`, `MenuTarget` / `useMenuTarget` / `ctx.menus`,
  `maxParallelSubCalls`, `CodeRunFailedError`, `jsonSchemaToTs`,
  `renderToolsSdk`, `defineContentToolFixture`, `assembly.tools`,
  `dsh-invariants`, `dsh-client-ui-deepseek-model-label-1017`,
  `send_button_click`, and the client-contract renames this plugin could have
  touched (`PropsRenderFactories`, `ApprovalComposerProps`, `ChatViewInjected`,
  `DraftFileUpload`, `SubmitAttempt`, `entry.write`, `applyEntryPatches`,
  `SessionProjectionStateMap`, `conversation.composer`): zero hits in `src/`.
  It is not a hit surface by construction — the plugin registers no tools, no
  client composition rows and no bundle presets, reads no `system-prompt/assemble`
  payload, and occupies only `conversation.input.left` and `settings.section`,
  both of which kept their contracts.

### Fixed

- **The approval-mode menu portals to the document body.** The composer chip's
  `Menu` is now rendered with `portal`. DSH `0.2.2` states the rule on the
  `conversation.input.left` slot contract itself: fixed overlays in a composer
  slot must portal to the document body because the docked composer clips them.
  The prop already exists in `0.2.1-rc.5`'s `Menu` (default `false`), so the
  same build keeps working on the earlier hosts; on implementations that do not
  read the prop it is simply ignored, which is the old behaviour.

### Documentation

- `CONTEXT.md` moves the verified line to `0.2.2-rc.1`, records the
  cordis/schemastery split (exact dev pins, wide peers), and keeps the install
  floor at `0.2.1-rc.2`.
- `README.md` / `README.zh.md` gain the `v0.11.0` compatibility section
  (install floor, verified line, `apply_patch` note, deferred live
  verification); the header version line, stale at `0.4.0` / `0.2.0`, now
  tracks the release.
- New audit doc
  `docs/2026-11-05-dsh-v0-2-2-rc-1-compatibility-audit.md` records the
  upstream diff check, the gate measurements, the zero-hit scan of the
  corridor's deprecated/renamed API list, and every item deferred to the
  host-upgrade round.

0.11.0 is verified statically: `pnpm install` (15/15 `@deepseek-ai/dsh-*`
devDeps at `0.2.2-rc.1`, plus cordis 4.1.0 / schemastery 3.19.0),
`pnpm typecheck`, `pnpm test` (121 passed), `pnpm build`, and the
compatibility gate computed above. The `apply_patch` default was re-checked
against the published rc.1 tarballs. **Live verification (install gate, cold
start, Web UI portal behaviour) is deferred to the host-upgrade round** — the
local host still runs `0.2.1-rc.5`, so the checklist is in the new audit doc.

## [0.10.0] - 2026-11-01

### Changed

- **The DSH dependency line is verified against `0.2.1-rc.5`.** The fifteen
  `@deepseek-ai/dsh-*` **devDependencies** move from `^0.2.1-rc.2` to
  `^0.2.1-rc.5`; the fifteen **peer ranges stay `^0.2.1-rc.2`**, because that
  range already admits every `0.2.1-rc.*` host up to and including rc.5, and a
  narrower peer floor would reject the `0.2.1-rc.2` hosts this plugin still
  supports. **No source change was needed**: across the rc.2 → rc.5 corridor
  every package this plugin consumes is either unchanged or changed
  additively — the host-side packages (`dsh-session`, `dsh-sandbox`,
  `dsh-sandbox-policy`, `dsh-permission-presets`, `dsh-commands`,
  `dsh-settings`, `dsh-tools`, `dsh-api-remotes`, `shell`, `llm`,
  `agent-default-model`) changed only their `package.json` version, and the
  client-side changes (`ui-conversation` 12 files, `ui-primitives` 4 files) sit
  in surfaces this plugin does not use. The two slots it does occupy —
  `conversation.input.left` and `settings.section` — are byte-identical
  between rc.2 and rc.5.

  Consequences worth knowing before upgrading a harness:

  - **The install floor did not move.** `^0.2.1-rc.2` still excludes
    `0.2.1-rc.1` and every `0.2.0-rc.*` host, and the artifact published here
    installs on any `0.2.1-rc.2`+ host without re-shipping. Only the local
    typecheck surface moved, so `pnpm typecheck` now compiles against the rc.5
    types the plugin is declared to support. (The corridor guide's optional
    `^0.2.1-rc.1` widening was considered and rejected: it would admit a host
    line this plugin has never been verified against, and `CONTEXT.md` pins the
    verified floor.)
  - **The committed `lib/` is untouched.** A rebuild under rc.5 reproduces the
    committed bundle except for the CSS-module class-name hash and the
    `//#region` path comments, both derived from the build directory's
    absolute path; the CSS text and the JS are byte-identical. `src/` did not
    change, so by this repo's rule (`CONTEXT.md` §Distribution) `lib/` is not
    rebuilt. Per-hunk attribution is in the audit doc.
  - **One stale cohort stays in the lockfile, by design.**
    `@rh854lkjd/dsh-tool-list-dir@0.3.3` (declared `>=0.2.7`, unused by
    `src/`) still drags `dsh-fs@0.2.0-rc.2` and `dsh-invariants@0.2.0-rc.2`
    into the dev tree; that is a dev-only artifact of an unused dependency and
    plays no part in what the host loads. Accepted, not fixed, in this round.

## [0.9.0] - 2026-10-18

### Changed

- **The DSH dependency line moves to `0.2.1-rc.2`.** All fifteen
  `@deepseek-ai/dsh-*` peer ranges and their devDependency twins go from
  `^0.2.0-rc.1` to `^0.2.1-rc.2`; `@deepseek-ai/cordis` goes to `>=4.0.5` and
  `@deepseek-ai/schemastery` to `>=3.18.5`. **No source change was needed**:
  across the 0.2.0 → 0.2.1 corridor every package this plugin consumes is
  either unchanged or changed additively, and the fifteen DSH packages are the
  only dependency movement that reaches the published artifact.

  Two consequences are worth knowing before upgrading a harness:

  - `^0.2.1-rc.2` excludes `0.2.1-rc.1` and every `0.2.0-rc.*` host, so the
    host must move to `0.2.1-rc.2` in the same batch. That is stricter than
    the corridor guide's suggested `^0.2.1-rc.1`, and deliberate: pinning the
    exact line the plugin is verified against removes any dependence on
    resolver behaviour. (While doing the work, `^0.2.1-rc.1` resolved to
    `0.2.1-rc.1` rather than rc.2 — see the `pnpm-workspace.yaml` change
    below, which explains why and fixes the cause.)
  - `@deepseek-ai/dsh-invariants` and the whole-repo `./invariant` subpath
    export were removed upstream. This plugin never imported either; the
    only trace was the local (gitignored) tutorial chapter that taught them,
    which is now deleted.

- **`pnpm-workspace.yaml` exempts the DSH scope from pnpm's release
  quarantine.** pnpm 11 withholds any version published within
  `minimumReleaseAge` (1440 minutes = 1 day by default). `0.2.1-rc.2` was
  published hours before this change, so a fresh resolution silently fell back
  to `0.2.1-rc.1` — which would have left `pnpm typecheck` compiling against
  the wrong line. The window is now stated explicitly, `@deepseek-ai/dsh-*` is
  exempted by name, and the stale `dsh-invariants@0.1.2-rc.1` entry was
  dropped. That entry, and the rest of the per-version entries from the
  0.1.2/0.1.5 corridors, never did anything: the exclude list matches package
  **names**, not `name@version` specifiers.

  The committed `lib/` is untouched: a rebuild under this worktree changes
  only the CSS-module class-name hash (`lightningcss` derives it from the
  absolute file path), which is build-directory noise rather than a semantic
  change — see `docs/2026-10-18-dsh-v0-2-1-rc-2-compatibility-audit.md`.

### Added

- **Read-only command chains and `echo` decoration lines are auto-allowed** —
  the read-only fast-path no longer stops at a single invocation. The command
  text is split on `;` `&` `|` and newline (covering `&&` `||` `|&`) and
  **every** link must pass the same strict table, so
  `git status && echo "=== DIFF ===" && git diff --stat` is silent while
  `git status && rm -rf /` is not: one bad link rejects the whole chain.
  `echo` joined the table as its only non-git command — redirection, its only
  write path, is rejected for the whole text before the split.

### Changed

- Redirection stays refused wholesale, so `echo x > f`, `git status 2>&1` and
  `git log | head` keep asking. Quotes are now allowed in **echo** arguments
  (`echo "=== status ==="`) but stay banned in git arguments, where a quoted
  flag name slips past the flag checks (`git diff "--output=/tmp/x"`).
- The fast-path log label carries the whole chain:
  `[dsh-user-approval[read-only-git]] decision=allow detail=status + echo + diff`.
  Single-command labels are unchanged (`detail=status`).
- The `readOnlyGitCommands` settings-page description now describes chains
  instead of "a single command".
- **The built `lib/` is committed, and `prepare` is removed.** A GitHub install
  is a git checkout that pnpm fetches and packs, so the artifacts must be in the
  repository rather than generated on the user's machine. This also retires the
  fragile path the script implied: pnpm runs a git dependency's `prepare` inside
  the fetched checkout, which needs the full devDependency tree (including the
  native `lightningcss` binary), authorization for a dependency's build script,
  and a lockfile the user's registry accepts — the corridor the market reports as
  `git-prepare-not-allowed` / `git-prepare-failed`.

  Consequence for this repository: `pnpm install` no longer builds. Run
  `pnpm build` after cloning and after every `src/` change, and commit `lib/` in
  the same change. `.gitattributes` pins `lib/**` to `-text` so a Windows
  checkout with `core.autocrlf=true` cannot rewrite the committed bundle into a
  "modified" state.

- **The client bundle builds reproducibly.** The CSS-module class map was
  emitted in lightningcss's own export order, which is a Rust `HashMap`'s
  per-process iteration order: same keys, same values, different sequence on
  every run, so two builds of the same source never produced the same bytes.
  Committing `lib/` makes that fatal rather than cosmetic — every rebuild would
  show a diff that mentions nothing real, and "rebuild and check `git diff
  --exit-code lib/`" could never be a usable guard. The map's keys are now
  sorted before serialization (the map is a lookup table, so order carries no
  meaning); two consecutive `pnpm build` runs are now byte-identical.

### Fixed

- **A GitHub install mounted nothing, and it shipped no bundle to mount.** Two
  independent defects on the install path — neither visible anywhere in `src/`:

  - `files` listed only `lib/`, so npm/pnpm packing dropped `cordis.patch.yml`
    from the package. DSH treats a bundle's patch file as required:
    `loadOverlayPatches` throws when it cannot be read, `loadProfileDirectory`
    catches that and records the bundle in `skippedBundles`, and the only trace
    is a single `dsh: skipping profile bundle …` line on stderr. The bundle was
    skipped whole, so the composer's approval-mode chip and the settings section
    did not exist at all. `files` now lists `cordis.patch.yml` beside `lib/`.

  - `lib/` was gitignored and produced by the `prepare` script, so a fresh
    checkout held no bundle: `main` (`lib/index.js`) and `exports["./client"]`
    (`lib/client.js`) both point into a directory that a `git clone` never
    creates. DSH reads those files from disk and never builds them, so anyone
    installing from GitHub got a plugin that could not load — on Windows or
    anywhere else. The same was true of a `link:` development install, which
    packs nothing at all.

## [0.8.0] - 2026-10-08

### Added

- **Read-only git commands are auto-allowed in every gated mode** — the agent
  spends a large share of its shell calls on `git status` / `git log` /
  `git diff` and friends, which are read-only but belong to the shell family,
  so `request` and `auto-edit` prompted on every one of them and `smart` paid
  an LLM call for them. A new **read-only command fast-path**
  (`src/read-only-git.ts`) allows a *single strictly-parsed* read-only git
  invocation without prompting, and the smart pipeline skips session memory
  and the classifier for it. Ordering is deliberate: in smart mode the
  fast-path runs after the danger list but before memory and the LLM call
  (inside the evaluator, not the gate), so a deployer-configured
  `smartExtraDangerPatterns` entry still wins, and the sandbox-escalation
  guard still intercepts a widening `sandbox_permissions` request first.

  Everything else keeps asking: composed/redirected/quoted commands, wrapper
  prefixes (`sudo`, `env`, `sh -c`), config and path global options (`-c`,
  `--git-dir`, `--exec-path`, `--work-tree`), `--output*` / `--ext-diff` /
  `--textconv`, the writing forms of `branch` / `tag` / `stash` / `remote`,
  and the excluded `config` / `symbolic-ref` / `grep` / `cat-file` / network
  commands.

  A new **Read-only git commands** switch (`readOnlyGitCommands`, default on)
  on the settings page turns the fast-path off, which restores "shell always
  asks" under request and auto-edit; a deployer can also pin it as a `base` in
  `cordis.yml`, and a user override wins over that base. Each allowance is
  logged as
  `[dsh-user-approval[read-only-git]] decision=allow detail=<subcommand>`;
  the existing `[smart]` decision lines are unchanged. Rationale, the rejected
  alternatives (regex allowlist, configurable list) and
  the accepted textconv/`--ext-diff` ceiling are in
  `docs/adr/0003-read-only-command-fast-path.md`.

  Because the field defaults to `true`, an existing deployment that never
  mentions it gets the new behaviour on upgrade. Since request mode's
  documented contract ("the shell family requires approval") now narrows, a
  deployment that wants the old strictness must turn the switch off or pin
  `readOnlyGitCommands: false` in its own `cordis.yml`.

### Changed

- **The common DSH tool surface is now the shipped default** — the four
  tool-family lists defaulted to a narrow 0.1.x-era set, so every deployment
  had to spell out the tools it actually uses. The schema defaults
  (`src/index.ts`) now carry the common set, and `cordis.patch.yml` repeats it
  verbatim, so a bundle install and a manual insert behave identically and the
  settings page's `Reset` returns to it:
  - `editTools`: `write`, `edit`, `str_replace_editor`, `update_goal`
  - `shellTools`: `bash`, `pwsh`, `tool:bash`, `tool:pwsh` (unchanged)
  - `readOnlyTools`: also `reme_search`, `list_agents`, `job_list`, `get_goal`
  - `autoAllowTools`: also `job_output`, `skill`, `subagent`, `present`,
    `wait_agent`, `send_message`, `team_task_update`, `team_task_list`

  Tool names a host does not register are simply never matched, so the wider
  lists are safe on hosts without the Agent Teams / ReMe tools. This
  supersedes the 0.7.0 decision to keep the schema layer deliberately narrow
  for patch-less inserts: the two layers now carry one list and can no longer
  drift. Because the
  `autoAllowTools` widening means those tools no longer prompt in an
  unconfigured deployment, a deployment that wants the old behaviour should
  pin the previous lists in its own `cordis.yml`. The lists are pinned by
  `test/tool-family-defaults.test.ts`; the settings page fallback in
  `src/client/ApprovalModeSettings.tsx` mirrors them.

## [0.7.2] - 2026-10-03

### Fixed

- **Tool-family fields wrap instead of scrolling on one line** — the four
  tool lists on the approval settings page were single-line inputs, so a
  long list (the shipped profile carries ten entries in `readOnlyTools`
  and ten in `autoAllowTools`) could only be read by scrolling inside the
  box. They are now capped auto-growing textareas using the host's own
  `field-sizing: content` pattern (as in ui-schedule's instruction box and
  ui-message-feedback's detail field): the value wraps, the control grows
  to six lines (134px) and then scrolls internally. The CSV wire format,
  the blur-only commit, the trim/dedup pass, `Reset` and the refused-write
  alert are all unchanged.

## [0.7.1] - 2026-10-03

### Changed

- **Bump `@rh854lkjd/dsh-tool-list-dir` floor to `>=0.2.7` and drop the
  `dsh-system-prompt: 0.1.1-rc.2` override** — closes the dependency
  residue tracked in the 0.2.0-rc.2 audit (`docs/2026-10-02-dsh-v0-2-0-rc-2-compatibility-audit.md`
  §六/§九): list-dir 0.2.7 raises its own peers to the DSH 0.2.0-rc line
  (`dsh-fs`/`dsh-tools`/`dsh-system-prompt ^0.2.0-rc.1`, `cordis ~4.0.4`,
  `schemastery ~3.18.4`), so `pnpm-lock.yaml` now links all of them to the
  `0.2.0-rc.2` tree with no `0.1.1-rc.2` residue and no `overrides:` block;
  the workspace override's 0.1.x-era rationale is obsolete. Caveat: while
  list-dir's `dsh-fs ^0.2.0-rc.1` peer is satisfied in the tree, pnpm 11.7
  still links its auto-installed peer instance to the old `dsh-fs@0.0.1-rc.1`
  cohort (same value as the accepted 0.2.6 residue — re-confirmed after
  `--force` and a from-scratch reinstall); `pnpm peers check` flags it as
  unmet, but install, typecheck, test and build all pass and the DSH
  compatibility gate only reads this plugin's own `@deepseek-ai/dsh-*`
  peers, which are all `^0.2.0-rc.1` and satisfied.

## [0.7.0] - 2026-10-02

### Changed

- **Adapt to DSH 0.2.0-rc.1+** — every `@deepseek-ai/dsh-*` peer and
  devDependency range moves from `^0.1.7-rc.1` to `^0.2.0-rc.1` (15 + 15
  entries) and `pnpm-lock.yaml` is re-resolved onto the `0.2.0-rc.2`
  packages. **No source change was needed**: between `dsh-v0.1.7-rc.2` and
  `dsh-v0.2.0-rc.2` every consumed package is either byte-identical in
  `src/**` (`settings`, `commands`, `tools`, `permission-presets`,
  `ui-slots`, `ui-settings`, `ui-session`, `locale`, `llm`, `agent`,
  `agent-default-model`, `shell`, `system-prompt`, `fs`) or changed
  additively / by relaxing types only (`ui-primitives` turns `Input` into a
  `forwardRef` with unchanged props, `ui-conversation` and `api/remotes` and
  `core/session` only add exports, `ui-renderer` fixes one hook order).
  `cordis` (`>=4.0.4`) and `schemastery` (`>=3.18.4`) are deliberately left
  alone: the compatibility gate skips any name outside `@deepseek-ai/dsh*`,
  and both libraries are unchanged across the corridor.
  The range is deliberately `^0.2.0-rc.1` and not `^0.2.0` / `~0.2.0`:
  those ranges exclude prereleases and are rejected **today**, while
  `^0.2.0-rc.1` also accepts the eventual `0.2.0` and later patches.
  Two consequences worth knowing: this package is a **bundle**
  (`dsh.bundle.patch`), so a host whose gate rejects the peers skips the
  whole bundle (`dsh: skipping profile bundle "dsh-user-approval-mode"`)
  rather than a single row; and `^0.2.0-rc.1` does not admit `0.1.7`, so
  publishing this plugin and moving the host to 0.2.0 must happen in the
  same batch (stay on 0.6.0 for a 0.1.7 host).
  Live verification against a real 0.2.0-rc.2 host (install gate, cold
  start, Web UI, settings round-trip) is deferred to that host-upgrade
  round; 0.7.0 is verified statically instead — `pnpm typecheck`,
  `pnpm test` (83 passing) and `pnpm build`, plus an artifact comparison
  against a build made with the 0.1.7 dependencies: 42 of the 43 files in
  `lib/` are byte-identical, and the sole difference is the client bundle's
  CSS-module class map, whose `[hash]` prefix tracks the build directory
  path and whose key order is unstable between runs — neither depends on
  the DSH version.

- **Widen the bundled default tool lists** — the plugin's bundle patch
  (`cordis.patch.yml`) now defaults `readOnlyTools` to
  `['read', 'glob', 'grep', 'read_image', 'list_directory', 'todo_write', 'reme_search', 'list_agents']`
  (adds `reme_search`, `list_agents`) and `autoAllowTools` to
  `['ask_user_question', 'exit_plan_mode', 'job_output', 'skill', 'subagent']`
  (adds `job_output`, `skill`, `subagent`), so read-only browsing and
  control-plane tools stop raising approval prompts under the shipped
  deployment. The **schema defaults in `src/index.ts` are deliberately left
  unchanged**: they remain the narrower fallback for a deployment that
  inserts the plugin without the bundle patch, so the two layers differ by
  design rather than by accident (contrast the drift fixed in 0.2.0).
  README.md and README.zh.md now attribute the lists to the bundle layer and
  spell out which layer a manual `insert` resolves to.

- **Bump `@rh854lkjd/dsh-tool-list-dir` floor to `>=0.2.6`** — 0.2.6
  tightens its peerDependencies to the DSH 0.1.7 era (`cordis ~4.0.4`,
  `dsh-fs`/`dsh-tools`/`dsh-system-prompt ^0.1.7-rc.1`, `schemastery
  ~3.18.4`), matching this plugin's 0.1.7-rc.* peers and clearing the
  old `dsh-fs@0.0.1-rc.1` transitive peer warning noted in 0.5.0. The
  peer bump also normalizes the tree's schemastery to 3.18.4, the
  version this repo always declared (`>=3.18.4`), which surfaced the
  annotation fix below.

### Fixed

- **Annotate the plugin Config schema as `Schema<Config, VolatileConfig>`**
  — under schemastery 3.18.4 the schema's inferred type carries
  `Volatile<T>` through `meta.default`, so the previous
  `Schema<Config>` annotation stopped compiling (input side still
  matches `Config`; the volatile chain makes the validated output
  `VolatileConfig`). Emitted `lib/index.d.ts` stays portable — it no
  longer needs to reference the undeclared `cosmokit` types.

## [0.6.0] - 2026-09-28

### Changed

- **Adapt to DSH 0.1.7-rc.1** — bump every `@deepseek-ai/dsh-*`
  peer/devDep range from `^0.1.5-rc.1` to `^0.1.7-rc.1`, cordis to
  `>=4.0.4`, schemastery to `>=3.18.4` (`.volatile()` ships in 3.18.4,
  the `Volatile` type in cordis 4.0.4).

- **Settings move into the profile plugin Config (DSH 0.1.7-J1-04)** —
  `ctx.settings.installSection` is gone. The plugin entry now declares
  the eight user-editable fields (`editTools` / `shellTools` /
  `readOnlyTools` / `autoAllowTools` / `sandboxDefaults` / `askReason` /
  `smartProvider` / `smartModel`) as `.volatile()` schema fields; user
  edits persist to the profile `cordis.patch.yml` user layer and apply
  live. The remaining eight fields (`default`, `unclassified`, the five
  `smart*` deployer knobs, `smartClassifierPrompt`) stay deployer-only
  plain values. `apply(ctx, config: VolatileConfig)` reads live
  `Volatile<T>` references through a per-call thunk (every decision call
  site unchanged) and declares its own settings presentation via
  `ctx.settings.configure({ auto: false })`. The new settings namespace
  is the profile entry id `dsh-user-approval-mode`; the settings-page
  slot id stays `approval-mode`.

- **Client settings transport renamed `settingsScope` → `configForms`
  (DSH 0.1.7-J1-27)** — `src/client/index.ts` injects `configForms`
  (dropping `settingsScope`/`settingsSchema`) and binds
  `ctx.configForms.get<Config>('dsh-user-approval-mode')`. The page
  component consumes `ConfigForm<Config>` (`set`/`unset` now return
  `Promise<boolean>`, same call shape).

- **Icon rename (DSH 0.1.7-J1-26)** — `IconChevronDownOutline14` →
  `IconChevronDownOutlineRegular` in both the composer chip
  (`ApprovalModeChip.tsx`) and the settings page
  (`ApprovalModeSettings.tsx`).

### Notes for next upgrade

- **Real-host verification still manual** — this checkout validates with
  typecheck / test / build against the 0.1.7-rc.* packages. Cold start on
  the actual host (its checkout is still 0.1.5-rc.2) and a settings save
  landing in the profile `cordis.patch.yml` user layer remain to be
  verified live.

## [0.5.0] - 2026-09-11

### Changed

- **Adapt to DSH 0.1.5-rc.1** — bump every `@deepseek-ai/dsh-*`
  peer/devDep range from `>=0.1.2-rc.1` to `^0.1.5-rc.1`. Add
  `@deepseek-ai/dsh-permission-presets@^0.1.5-rc.1` to peer and dev.
  `pnpm install` auto-extends `pnpm-workspace.yaml`'s
  `minimumReleaseAgeExclude` to cover the 0.1.5-rc.1 prerelease
  packages so the new pnpm 11 release-age gate does not block the
  install.

- **Tighten two `as` casts in `src/index.ts` to formal DSH types** —
  `sandboxPolicy` now imports `SandboxPolicyService` from
  `@deepseek-ai/dsh-sandbox-policy`; `permissionPresets` now imports
  `PermissionPresetService` from the new
  `@deepseek-ai/dsh-permission-presets`. Both `ctx.get()` call sites
  drop the structural cast; a future upstream signature drift will be
  caught at `pnpm typecheck` rather than at runtime. Per
  `DSH-0.1.5-UPGRADE-AUDIT.md` §3.4 and
  `docs/2026-09-09-dsh-v0-1-5-alpha-1-compatibility-audit.md` §3.2.

- **`src/permission-presets-helper.ts` re-shaped** — the helper now
  consumes `PermissionPresetService` directly. The local
  `PermissionPresetsServiceLike` interface and the `ApprovalPolicy`
  re-export are removed (no remaining call sites). `findAskPresetForSandbox`'s
  pure logic (loop, ASK_PRESET_APPROVAL match) is unchanged.

### Test changes

- **`test/permission-presets-helper.test.ts`** updated to mock the
  real `PermissionPresetService` shape (structural stub plus
  `as unknown as` cast at the boundary). All 80 tests still pass.

### Notes for next upgrade

- **Live verification deferred** — smart mode's six end-to-end
  scenarios (echo / repeated echo / `rm -rf` / `curl|sh` /
  `git push --force` / silent allow) need to run on a real DSH
  0.1.5-rc.1 server. Out of scope for this release; tracked
  separately.

- **`@rh854lkjd/dsh-tool-list-dir@0.2.4` transitive peer warning** —
  the package pulls `@deepseek-ai/dsh-fs@0.0.1-rc.1`, whose
  `^0.0.1-rc.1` peer range no longer matches
  `dsh-brand`/`dsh-invariants`/`dsh-llm`/`dsh-sandbox` at 0.1.5.
  Pre-existing latent issue (also present at 0.1.2-rc.1 — only
  surfaced now because `pnpm peers check` was new in the install).
  `dsh-tool-list-dir` is recommended from `README` only and is not
  `import`ed anywhere in `src/`; no functional impact. Tracked
  upstream at `R-LEI2536/dsh-tool-list-dir`.

## [0.4.0] - 2026-09-08

### Added

- **Smart mode** — a fifth approval mode that routes shell-family tool calls
  through a four-step classifier pipeline (danger list → session memory →
  LLM classifier → fail-safe) instead of always asking. Dangerous commands
  are forwarded to human review via the danger list; routine ones are
  auto-approved by the LLM and remembered for the session's TTL window;
  every unexpected outcome (timeout, protocol error, missing seam,
  non-`approve` verdict) falls back to manual review. Edit / readonly /
  `other` families are unchanged, so smart mode is functionally
  `auto-edit` with a shell upgrade.
- **Smart classifier pipeline** — `src/smart-classifier.ts` plus the
  verbatim-ported `src/smart-danger-patterns.ts` (13 built-in regex
  sources) and `src/smart-prompt.ts` (the safety contract prompt). The
  classifier integrates at `tools/pre-execute` and reads
  `exec.arguments` directly (no session-events lookup needed for this
  plugin's waterfall).
- **Settings page: Smart classifier sub-section** — new sub-section for
  two user-editable fields (`smartProvider`, `smartModel`) plus a new
  dropdown in the existing Sandbox sub-section for `sandboxDefaults.smart`.
  Five other smart fields (`smartExtraDangerPatterns`,
  `smartSessionMemory`, `smartSessionMemoryTtlMs`, `smartTimeoutMs`,
  `smartClassifierPrompt`) stay deployer-only in `cordis.yml`.
- **cordis.patch.yml** declares `sandboxDefaults.smart: workspace-write`
  by default; the other five smart fields are omitted so deployers
  inherit schema defaults.
- **Plugin lifetime signal** — `ctx.effect()` registers an
  `AbortController` whose signal threads into every in-flight LLM
  classification. Plugin reload aborts pending calls and awaits them
  via `Promise.allSettled` before tearing down.
- **Unit tests** — `test/` directory with five `node --test` files
  (`tsx` loader, no extra peer deps). 47 tests cover the danger
  patterns, classifier verdict parsing, streaming aggregator, session
  memory, and the full smart-shell evaluator with a mocked LLM seam.
  Run with `pnpm test`.
- **ADR-0002** — `docs/adr/0002-smart-mode-shell-classifier.md` records
  the pipeline design, the deployer/user field split, and the verbatim
  port from `dsh-auto-approve`.
- **`smartDangerPatterns` deployer-only field** — `string[] | null` (default
  `null`). When non-null, REPLACES the built-in 13 danger patterns entirely
  before `smartExtraDangerPatterns` is appended on top. Mirrors the
  `dangerPatterns` switch on `dsh-auto-approve`. Cordis-only; not exposed in
  the settings page. Deployment example:

  ```yaml
  - id: dsh-user-approval-mode
    config:
      smartDangerPatterns:
        - '\bkubectl\s+delete\b'
        - '\bdsh\s+plugin\s+add\b'
      smartExtraDangerPatterns: []
  ```
- **Smart-gate decision logger** — every smart-mode shell verdict now
  emits one line via `ctx.logger.info`, format
  `[dsh-user-approval[smart]] decision=<ask|allow> <detail>`. Logger
  failures are swallowed so a broken logger never changes an approval
  outcome. The vocabulary matches the gate's public `ask|allow` kinds
  so deployers can `grep "decision=ask"` to surface every classifier
  escalation.

### Changed

- **Approval modes: four → five.** `ApprovalMode` and `APPROVAL_MODES`
  gain `'smart'` between `'auto-edit'` and `'yolo'`. The settings page,
  the chip menu, and the `/approval-mode` slash command all pick up the
  new value automatically.
- **`sandboxDefaults` key set widens** from `'request' | 'auto-edit' | 'yolo'`
  to `'request' | 'auto-edit' | 'smart' | 'yolo'`. Off-mode still
  restores the composition default.
- **Dependencies** — added `tsx` devDep (loader for `node --test`) and
  `@types/node` (for `node:crypto` in `smart-classifier.ts`). No new
  peer / runtime deps.
- **`latestUserMessage` overflow short-circuits in smart mode** — when the
  newest genuine user message exceeds the 2000-character budget, the
  classifier pipeline now skips the LLM call and routes directly to
  manual review with `detail=latest-user-message-too-long`. The guard sits
  AFTER the session-memory lookup (so a remembered grant still wins)
  and BEFORE the LLM call (so we never invoke the model on truncated
  trusted context). Mirrors `dsh-auto-approve`'s posture exactly.

### Fixed

- **Documentation claimed a `'human'` source memory path that was never
  wired** — `CONTEXT.md` (`Smart session memory` section) and the
  `smartSessionMemory` schema description both stated entries could be
  written when "the human granting an escalated ask", but the smart gate
  sits at `tools/pre-execute` and never observes the downstream approval
  dialog outcome. The `'human'` source type stays in the memory API
  surface as a reserved slot, but no code path writes it today. Both
  spots now describe the classifier-only reality; a future DSH event
  could backfill the human source without API churn.
- **Sandbox reset leaves orphan `custom` preset state** — when a user
  manually picked a non-workspace-write permission preset (e.g.
  `danger-full-access`) and then ran `/approval-mode <mode>`, the
  plugin wrote `sandbox/mode: workspace-write` but left the prior
  `approval/policy: never` in place. The resulting
  `workspace-write + never` combination matches no preset, so
  `dsh-permission-presets`' UI chip rendered `custom`. The fix
  delegates the sandbox-mode change to `permissionPresets.set()`
  when a preset matching `(sandbox, ask)` exists, restoring the named
  preset in one shot. The `off` mode keeps the direct `sandbox/mode`
  write (no preset bundle — off is "I don't care about presets"). Falls
  back to direct `sandbox/mode` write when `permission-presets` isn't
  mounted or no preset matches (e.g. deployer customized
  `sandboxDefaults` to `read-only`).
  - New helper module `src/permission-presets-helper.ts` and 8-case test
    `test/permission-presets-helper.test.ts` cover the preset-pick logic.
- **Session-memory cache keyed on the shell command, not the wrapper
  blob** — `smartMemoryKey` previously hashed the entire `args` JSON,
  so any tool-wrapper metadata (agent-supplied `description`, DSH-injected
  fields, `cwd`, …) made the cache miss for what was semantically the
  same shell call. Live-verified: two `echo hello` calls with different
  `description` values both reached `decision=allow detail=classifier`
  on the first invocation but never hit `detail=remembered` on the
  repeat — the memory write succeeded, the lookup key just never matched.
  Now keys on `args.command` (the same projection used to build
  classifier evidence), so `remembered` lookups succeed on identical
  commands. Mirrors the events-based lookup in
  `ref_codes/dsh-auto-approve-main/index.js`, which sees only the
  canonical `tool/call` arguments and not the wrapper extras.

### Documentation

- `CONTEXT.md` adds glossary entries for **Smart mode**, **Smart
  classifier pipeline**, **Danger list**, **Smart session memory**,
  **Smart classifier prompt**, **Smart LLM seam**, **Smart lifetime
  signal**. The Settings namespace entry is updated to enumerate the
  new user-editable and deployer-only fields.
- `README.md` adds the Smart mode row to the Approval Modes table, the
  new "Smart Mode (NEW)" detail section, the three new user-editable
  fields in the Configuration table, and a "Smart Mode Risks"
  subsection under Known Limitations.
- New `pnpm test` script; existing `pnpm build` script unchanged.

## [0.3.2] - 2026-09-03

### Changed

- **DSH floor raised to `>=0.1.2-rc.1`** — sixteen `@deepseek-ai/dsh-*` peer+dev deps now require `>=0.1.2-rc.1` (was `>=0.1.2-alpha.3`). The harness itself ships under `0.1.2-rc.1` now, so the bump keeps the auto-tracking promise from v0.3.1 honest. The `pnpm-workspace.yaml` `minimumReleaseAgeExclude` list is also moved to the `0.1.2-rc.1` line; `dsh-system-prompt` stays under-pinned at `0.1.1-rc.2` (unchanged — the alpha line moved past it and `rc.1` is still rc-line for `dsh-system-prompt`).
- **No source change** — every API surface this plugin depends on (`ctx.sandboxPolicy.overrideOf(session)`, `setSandboxMode(session, mode)`, `ctx.settings.installSection(...)`, the `Context` / `SettingsScope` / `SessionId` / `SessionEvent` import paths, and the `dsh-client-modules` boundary) kept the same shape across the upstream `alpha.4`, `alpha.5`, and `rc.1` releases. The only breaking refactor in that range (`refactor(session)!: distinguish event seqs from log offsets`) only added brand separation between `SessionSeq` and `SessionLogOffset`; the plugin reads `session.events` as an array and never touches the numbered fields, so the new brands do not surface at any call site.

## [0.3.1] - 2026-09-01

### Changed

- **Peer dependencies widened to `>=`** — all 16 `@deepseek-ai/dsh-*` peer+dev deps, `@deepseek-ai/cordis`, and `@deepseek-ai/schemastery` are now pinned `>=X.Y.Z` (no upper bound) instead of `^X.Y.Z`. The plugin auto-tracks every new upstream release from `>=0.1.2-alpha.3` onward, including future majors. Trade-off: breaking changes from a DSH major bump (e.g. `0.2.0` API redesign) land automatically; we accept this and rely on test/build catching the regression before release.
- **`pnpm-workspace.yaml` overrides trimmed** — the 17 `0.1.2-alpha.3` overrides (which pinned the entire DSH transitive tree to a single version) are removed because they defeat the auto-update strategy above. `dsh-system-prompt` stays pinned to `0.1.1-rc.2` (intentional under-pin — the alpha line moved on and 0.1.1-rc.2 is the last known-stable point for it).
- **Dropped unused peer dep** — `@deepseek-ai/dsh-session-projection` had a `import type {}` placeholder but no actual `ctx.sessionProjections` call site anywhere; removed from `package.json`, `pnpm-workspace.yaml`, and `src/index.ts`.

## [0.3.0] - 2026-09-01

### Fixed

- **Plugin rename** — `package.json` `name` and `cordis.patch.yml` id/name changed from `dsh-user-approval` to `dsh-user-approval-mode`. Aligns the plugin identifier with the existing internal names (`approval-mode` settings namespace, `/approval-mode` command, `dsh-user-approval-mode*` locale namespaces) and disambiguates from the official `@deepseek-ai/dsh-user-approval` package (the `ask`/`never` policy primitive). The on-disk directory stays at `dsh-user-approval/` to keep the workspace path stable for the harness loader.
- **DSH 0.1.2-alpha.3 compatibility** — `@deepseek-ai/dsh-sandbox-policy` removed the `effectiveSandboxMode(events)` export (now folded into a session-projection unit on `ctx.sandboxPolicy`). Replaced the import and the one call site in `applyMode` with `ctx.sandboxPolicy.overrideOf(session)`, semantics preserved (last logged `sandbox/mode` for the session, or `undefined`). The cast on `ctx.get('sandboxPolicy')` now also types `overrideOf` so the new call site compiles. Off-mode semantics unchanged: when the session's current override already equals the composition default, no redundant `sandbox/mode` event is written.
- **DSH 0.1.2-alpha.3 client migration** — `@deepseek-ai/dsh-client-runtime` was renamed to `dsh-client-modules` and is being deprecated. Moved `ClientContext` (now aliased `Context` from `@deepseek-ai/cordis`), `SessionId` (now from `@deepseek-ai/dsh-session/types`), and `SettingsScope` (now from `@deepseek-ai/dsh-client-ui-settings/client`) to the new locations. Dropped `dsh-client-runtime` from peer/dev deps; runtime/type behavior is unchanged because the old names were type-only.
- **Locale namespace rename** — the chip + settings page dictionaries were registered under `approval` / `approval-page`, which collides with the official `@deepseek-ai/dsh-client-ui-approval` (harness-loaded) on locale registration (`locale namespace "approval" already has locale "zh"`). Renamed to `dsh-user-approval-mode` / `dsh-user-approval-mode-page` to keep the plugin namespaced. Settings namespace `approval-mode` is unchanged (no collision there).

## [0.2.0] - 2026-08-26

### Added

- **Web UI Settings page** — new "Approval Modes" entry in the sidebar (after Plugins) lets users edit six Config fields: the four tool family lists, the sandbox defaults per mode, and the approval prompt template. User values layer over the deployer's cordis config (the settings `base`); pressing Reset on a field clears the user override and re-inherits the base. The `default` mode and the `unclassified` strategy are deliberately deployer-only — they live in `cordis.yml` entry config.
- **New peer dependency** — `@deepseek-ai/dsh-client-ui-settings` (>= 0.1.0-rc.8) hosts the `settings.section` slot and the `ctx.settingsScope` service the page consumes.

### Changed

- **`cfg` is settings-driven** — the previously frozen cordis config is now a thunk that reads the resolved settings section on every `tools/pre-execute`, so edits to `editTools` / `shellTools` / `readOnlyTools` / `autoAllowTools` / `sandboxDefaults` / `askReason` all take effect on the next tool call without a restart. The deployer-only `default` and `unclassified` fields still layer over the cordis `base` via the same scope; their values flow through `cfgThunk()` with `??` fallbacks.
- **`installSettingsSection` schema** is the full `Config` (previously narrowed to `{ default }`); the previous user override on `default` remains valid under the broader shape.
- **Schema descriptions** are now attached to every Config field via `schemastery .description(...)`; the client page renders them as the hint paragraph under each field's control.
- **Tool family widgets** are compact comma-separated text inputs (`CsvInput`) instead of row lists — one input per family, set semantics (trim each token, drop empties, deduplicate on commit). The placeholder `{write, edit, str_replace_editor}` uses set notation to signal that order is irrelevant. Commits defer to blur so the caret stays where the user puts it.
- **Sandbox dropdown labels** display in English (`Read-only` / `Workspace write` / `Danger full access`) in both `en` and `zh` locales — these are technical identifiers shared with the schema values.
- **Settings page no longer exposes `default` / `unclassified`** — those two are deployer-only. Page renders three sub-sections (Tool classification, Sandbox policy, Approval prompt) instead of four.
- **`readOnlyTools` schema default aligned with `cordis.patch.yml`** — was `['read', 'glob', 'grep', 'read_image', 'list_dir']`, now `['read', 'glob', 'grep', 'read_image', 'list_directory', 'todo_write']`. Fixes a pre-existing drift where the schema default and the runtime cordis bundle differed. The settings page and the runtime gate both pick up the new default immediately. The `askReason` template default mirrors the change (`list_dir` → `list_directory`) so the dialog advice matches the runtime's safe list.
- **Settings page restyled to the DSH settings-panel design language** — page title + intro at the top, sub-sections rendered as cards (`--dsw-alias-border-l2`, `border-radius:10px`, `--dsw-alias-bg-base`) with fields inside, dropdown triggers carry a chevron that rotates 180° when open. All colours resolve through `--dsw-alias-*` semantic tokens so light and dark themes both render correctly. Tool family inputs and the approval-prompt textarea fill the card's content width (no more empty column on the right).

### Documentation

- `docs/adr/0001-all-config-fields-as-user-settings.md` records the boundary shift between deployer config and user preferences (six user-editable + two deployer-only), with a revision note documenting the UX-driven reduction from the original all-eight plan.
- README's "Settings Page" section documents the new page, its controls, the CsvInput widget, and the Reset semantics.

## [0.1.3] - 2026-08-26

### Added

- **Client-side per-session mode cache** — revisiting a previously-opened session now shows the cached mode on the first frame (no `'off'` flicker) and skips the `/approval-mode` roundtrip. Chip state changes (open/close menu, switch modes) no longer trigger redundant queries either.

### Changed

- **`pnpm-workspace.yaml` override** pins `dsh-system-prompt` to `0.1.1-rc.2`; the previously locked `0.1.0-rc.7` is no longer published, so fresh installs needed a fix.

### Removed

- **`dsh-commands` type workaround** for the upstream `0.1.0-rc.8` line; `execute`'s third parameter is correctly typed as `readonly EncodedImageAttachment[]`.
