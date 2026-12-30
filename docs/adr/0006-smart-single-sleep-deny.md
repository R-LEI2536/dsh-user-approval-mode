# Smart mode denies a single standalone `sleep` at the gate

Status: accepted.

Under `smart` mode a shell call that is just a single `sleep` (`sleep`,
`sleep 5`, `sleep 0.5`, …) still paid the full five-step pipeline or, more
often, asked for approval / waited on the classifier solely to pause for a
moment. A model that wants to wait should use `job_output` (background job)
or `wait_agent` (subagent) instead of `sleep`, and no approval choice makes a
standalone `sleep` useful. We therefore added a deterministic, gate-level
hard denial for that one shape: `smartDenySleep` (default on, volatile,
settings-page switch 「拒绝单独的 sleep 命令」 / "Block standalone sleep
command"). The matcher lives in `src/smart-sleep-deny.ts` and exports
`isSingleSleepCommand(command: string | undefined): boolean`.

## Decision

- **Gate-level hard denial.** In `tools/pre-execute`, inside the smart mode +
  shell-family branch, before the sandbox-escalation check and before the
  five-step pipeline (`createSmartShellEvaluator`), the gate calls
  `commandFromArguments(exec.arguments)` and then `isSingleSleepCommand`. A
  hit logs `[dsh-user-approval[smart]] decision=deny detail=single-sleep`
  and returns `{ kind: 'deny', reason: 'Standalone sleep commands are denied.
  Use job_output to wait for a background job, wait_agent to wait for
  subagents, or continue with other work.' }`.
- **Only a single standalone `sleep`.** The rule inspects only the trimmed
  text: it must start with the literal command word `sleep` followed by
  whitespace or end of text, and contain none of `;` `&` `|` `<` `>` `$`
  backtick `(` `)` `{` `}` `\`, newline, CR, or NUL (these count even inside
  quotes). Arguments are unrestricted and may be quoted. No loop, prefix, or
  nested-shell parsing is attempted; anything not provably this shape
  returns `false` and keeps the normal flow. This fails closed.
- **Plain deny, no structured identity.** The returned decision carries no
  `info`, `ApprovalError`, or `APPROVAL_REJECTED`; the reject policy
  (structured-identity detection, AGENTS hard constraint 6) therefore does
  not rewrite it or stop the turn. The deny is final for that call, but the
  model continues.
- **Switch.** `smartDenySleep` is a volatile Config field (after
  `runCodePureExpressions`), default `true`, exposed as a settings-page
  switch. The gate reads the live value via `cfgThunk()`; turning it off
  restores the normal smart pipeline for a standalone sleep.
- **Ordering.** The check is before the sandbox-escalation guard, so a
  standalone `sleep` cannot become an escalation ask; before the danger
  list, so a configured danger pattern (even `sleep` itself) cannot turn it
  into an ask; and before session memory / the LLM, so it never calls the
  model or reads/writes memory. The five-step pipeline and the classifier
  module are unchanged.
- **PTC split.** A top-level `run_code` program text is not checked (the
  program is the transport and its code-structure gate owns it); a `bash`
  sub-call inside the program re-enters the same gate and is denied like a
  native shell call.
- **Other modes unchanged.** `request` / `auto-edit` still ask, `yolo` /
  `off` still allow; the check lives only in the smart shell branch.

## Considered options

1. **Add a `deny` verdict to the smart classifier / `SmartShellDecision`.**
   Rejected: the classifier is a fallback chain returning allow/ask, and the
   deny would sit after the danger list, read-only fast paths, and session
   memory. A remembered approval or a danger hit could then mask it, and the
   classifier module would grow a fourth outcome with no other consumer.
   Keeping it in the gate makes the hard denial independent of pipeline
   state.
2. **Deny every command that contains `sleep`.** Rejected: `sleep 5 && echo
   done`, `sudo sleep 5`, wrappers, loops, pipes, and redirections are
   normal shell flows whose real intent is not "just wait". Blocking the
   whole class would break legitimate scripts and require parsing shell
   syntax to distinguish them. The narrow whole-command shape is the one
   case that is unambiguously a wait, and everything else fails closed back
   to the existing pipeline.
3. **Return an `APPROVAL_REJECTED` / `ApprovalError` denial so the reject
   policy stops the turn.** Rejected: a standalone sleep is a wasted call,
   not a dangerous action; stopping the turn would end a session in which
   the model can choose a better wait tool. The plain deny tells the model
   what to do instead (`job_output` / `wait_agent`) and lets it continue.
   It also keeps the structured identity reserved for actual approval
   rejections (AGENTS hard constraint 6).
4. **Add `sleep` to the danger list / `smartExtraDangerPatterns`.** Rejected:
   the danger list produces an approval prompt (`ask` with the danger
   prefix), not a denial, so the model would still ask the user and still
   pay the pipeline; and a regex match on `sleep` cannot distinguish a
   standalone command from a chain or wrapper. The gate check is an exact
   textual shape, not a blocklist pattern, and it is switchable.

## Consequences

- A standalone `sleep` under `smart` is denied with no prompt, no LLM call,
  no session-memory read/write, and no reject-policy turn stop.
- `sleep` inside a chain, wrapper, loop, pipe, redirection, substitution, or
  any other command keeps the existing flow; so does a top-level `run_code`
  program text.
- The settings page has a fourth switch in the tool-classification section
  (「拒绝单独的 sleep 命令」 / "Block standalone sleep command"). The client
  fallback and `readValue` mirror the schema default, and the locale page
  carries the label and description.
- Tests: `test/smart-sleep-deny.test.ts` covers the matcher table and the
  volatile default; `test/gate-smart-sleep.test.ts` drives the gate for the
  deny shape, log, switch, other modes, non-matching forms, danger-list
  ordering, and the PTC top-level / sub-call split.
- Docs: `CONTEXT.md` (Smart mode, pipeline, **Smart sleep denial**, settings
  namespace), both READMEs, `CHANGELOG.md` Unreleased, the bundled
  `dsh-approval-shell-style` skill, and AGENTS hard constraint 7 were
  updated; `lib/` was rebuilt with the compiled `smart-sleep-deny` module.
