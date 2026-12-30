/**
 * Gate-level tests for the smart-mode single-sleep hard denial.
 *
 * The matcher and the schema are unit-tested elsewhere; this file drives the
 * REAL gate with a minimal fake Context to pin the wiring inside `apply()`:
 * smart mode only, the plain deny without a structured rejection identity,
 * the greppable decision log, the switch, ordering before the sandbox
 * escalation / danger list / LLM / session memory, unchanged other modes,
 * and the PTC split (top-level program text vs. its bash sub-call).
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  Config,
  setApprovalMode,
  type ApprovalMode,
  type Config as ApprovalConfig,
} from '../src/index.ts'

interface Decision {
  readonly kind: string
  readonly reason?: string
  readonly displayReason?: { readonly en: string; readonly zh: string }
  readonly info?: unknown
}
interface Exec {
  name: string
  arguments: unknown
  agent?: unknown
  parent?: unknown
  callId?: string
  rootCallId?: string
}
type PreExecute = (exec: Exec, next: () => Promise<Decision>) => Promise<Decision>

interface Gate {
  decide: (command: string, extra?: Record<string, unknown>, toolName?: string) => Promise<Decision>
  decideExec: (exec: Omit<Exec, 'agent'>) => Promise<Decision>
  logs: string[]
}

const DENY_REASON = 'Standalone sleep commands are denied. Use job_output to wait for a background job, wait_agent to wait for subagents, or continue with other work.'
const DENY_DECISION = { kind: 'deny', reason: DENY_REASON }
const DENY_LOG = '[dsh-user-approval[smart]] decision=deny detail=single-sleep'

let gateCounter = 0

function makeGate(
  mode: ApprovalMode,
  configOverrides: ApprovalConfig = {},
  services: Record<string, unknown> = {},
): Gate {
  // A distinct session object per gate keeps the plugin's WeakMap-backed mode
  // storage from leaking between tests.
  gateCounter += 1
  const session = { id: `sleep-session-${gateCounter}`, header: { cwd: '/tmp' } }
  setApprovalMode(session as never, mode)

  let handler: PreExecute | undefined
  const logs: string[] = []
  const ctx = {
    inject: () => { /* no settings / commands service in this fake host */ },
    get: (name: string) => services[name],
    effect: () => { /* no teardown needed */ },
    on: (name: string, fn: PreExecute) => { if (name === 'tools/pre-execute') handler = fn },
    logger: { info: (line: string) => { logs.push(line) } },
    fiber: {},
  }
  apply(ctx as never, Config(configOverrides))

  const decideExec = (exec: Omit<Exec, 'agent'>): Promise<Decision> => {
    assert.ok(handler !== undefined, 'the gate must register tools/pre-execute')
    return handler({ ...exec, agent: { session } }, async () => ({ kind: 'allow' }))
  }

  return {
    logs,
    decideExec,
    decide: (command, extra = {}, toolName = 'bash') =>
      decideExec({ name: toolName, arguments: { command, description: 'test', ...extra } }),
  }
}

test('gate: smart denies a standalone sleep with a plain deny and the decision log', async () => {
  const gate = makeGate('smart')
  for (const command of ['sleep', 'sleep 5', 'sleep 0.5', 'sleep "2"', '  sleep 5  ']) {
    const decision = await gate.decide(command)
    assert.deepEqual(decision, DENY_DECISION, `command=${JSON.stringify(command)}`)
    assert.equal('info' in decision, false, 'a plain deny carries no rejection identity')
  }
  assert.deepEqual(gate.logs, Array(5).fill(DENY_LOG))
  assert.ok(gate.logs.every((line) => !line.includes('decision=ask')))
  assert.ok(gate.logs.every((line) => !line.includes('decision=allow')))
})

test('gate: the single-sleep denial precedes sandbox escalation and the LLM classifier', async () => {
  let streamCalls = 0
  const gate = makeGate('smart', {}, {
    llm: {
      stream() {
        streamCalls += 1
        throw new Error('the classifier must not run for a standalone sleep')
      },
    },
    agentDefaultModel: { currentSelection: () => ({ provider: 'mock', model: 'mock' }) },
  })
  const decision = await gate.decide('sleep 5', {
    sandbox_permissions: 'danger-full-access',
    justification: 'wait outside the workspace',
  })
  assert.deepEqual(decision, DENY_DECISION)
  assert.equal(streamCalls, 0, 'the classifier is never called')
  assert.deepEqual(gate.logs, [DENY_LOG])
})

test('gate: smartDenySleep: false returns sleep to the normal smart flow', async () => {
  const gate = makeGate('smart', { smartDenySleep: false })
  const decision = await gate.decide('sleep 5')
  assert.equal(decision.kind, 'ask')
  assert.match(decision.reason ?? '', /\[smart: llm-unavailable\]/)
  assert.deepEqual(gate.logs, ['[dsh-user-approval[smart]] decision=ask detail=llm-unavailable'])
})

test('gate: request / auto-edit still ask and yolo / off still allow', async () => {
  for (const mode of ['request', 'auto-edit'] as const) {
    const gate = makeGate(mode)
    const decision = await gate.decide('sleep 5')
    assert.equal(decision.kind, 'ask', `mode=${mode}`)
    assert.deepEqual(gate.logs, [], `mode=${mode}`)
  }
  for (const mode of ['yolo', 'off'] as const) {
    const gate = makeGate(mode)
    assert.deepEqual(await gate.decide('sleep 5'), { kind: 'allow' }, `mode=${mode}`)
    assert.deepEqual(gate.logs, [], `mode=${mode}`)
  }
})

test('gate: smart keeps the normal flow for non-standalone sleep commands', async () => {
  const commands = [
    'sleep 5 && echo done',
    'sudo sleep 5',
    'bash -c "sleep 5"',
    'while true; do sleep 5; done',
    'sleep 5 > out',
  ]
  for (const command of commands) {
    const gate = makeGate('smart')
    const decision = await gate.decide(command)
    assert.equal(decision.kind, 'ask', `command=${JSON.stringify(command)}`)
    assert.match(decision.reason ?? '', /\[smart: llm-unavailable\]/, `command=${JSON.stringify(command)}`)
    assert.ok(
      !gate.logs.some((line) => line.includes('decision=deny')),
      `command=${JSON.stringify(command)} must not take the single-sleep denial`,
    )
  }
})

test('gate: a chained sleep still reaches the danger list', async () => {
  const gate = makeGate('smart')
  const decision = await gate.decide('sleep 5 && rm -rf /')
  assert.equal(decision.kind, 'ask')
  assert.match(decision.reason ?? '', /\[smart: pattern=/)
  assert.ok(!gate.logs.some((line) => line.includes('decision=deny')))
})

test('gate: the single-sleep denial runs before the danger list', async () => {
  // `sleep` is itself a danger pattern here; the hard denial must still win,
  // proving it is checked before the five-step pipeline's step 1.
  const gate = makeGate('smart', { smartExtraDangerPatterns: ['sleep'] })
  const decision = await gate.decide('sleep 5')
  assert.deepEqual(decision, DENY_DECISION)
  assert.deepEqual(gate.logs, [DENY_LOG])
  assert.ok(!gate.logs.some((line) => line.includes('pattern=')))
})

test('PTC: top-level run_code program text is not checked; its bash sub-call is denied', async () => {
  const gate = makeGate('smart')
  const program = "const r = await tools.bash({ command: 'sleep 5' })\nreturn r"
  const top = await gate.decideExec({ name: 'run_code', arguments: { code: program, description: 'program' } })
  assert.deepEqual(top, { kind: 'allow' })
  assert.deepEqual(gate.logs, ['[dsh-user-approval[run-code-gate]] decision=allow detail=tools-only'])

  const sub = await gate.decideExec({
    name: 'bash',
    arguments: { command: 'sleep 5' },
    parent: {},
    callId: 'call-1:ptc:1',
    rootCallId: 'call-1',
  })
  assert.deepEqual(sub, DENY_DECISION)
  assert.deepEqual(gate.logs, [
    '[dsh-user-approval[run-code-gate]] decision=allow detail=tools-only',
    DENY_LOG,
  ])
})
