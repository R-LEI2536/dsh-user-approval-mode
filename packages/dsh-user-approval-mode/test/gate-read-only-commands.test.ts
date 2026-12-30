/**
 * Gate-level tests for the read-only basic-command fast-path.
 *
 * `read-only-commands.ts` and the smart evaluator are unit-tested elsewhere;
 * this file drives the REAL gate with a minimal fake Context to pin the
 * wiring inside `apply()`: family check, mode dispatch, kill switch, decision
 * log tag, mixed-chain behavior, and the ordering against the smart danger
 * list and the sandbox-escalation guard.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { apply, Config, setApprovalMode, type ApprovalMode, type Config as ApprovalConfig } from '../src/index.ts'

interface Decision { readonly kind: string; readonly reason?: string }
type PreExecute = (
  exec: { name: string; arguments: unknown; agent?: unknown },
  next: () => Promise<Decision>,
) => Promise<Decision>

interface Gate {
  decide: (command: string, extra?: Record<string, unknown>, toolName?: string) => Promise<Decision>
  logs: string[]
}

let gateCounter = 0

function makeGate(mode: ApprovalMode, configOverrides: ApprovalConfig = {}): Gate {
  // A distinct session object per gate keeps the plugin's WeakMap-backed mode
  // storage from leaking between tests.
  gateCounter += 1
  const session = { id: `session-${gateCounter}`, header: { cwd: '/tmp' } }
  setApprovalMode(session as never, mode)

  let handler: PreExecute | undefined
  const logs: string[] = []
  const ctx = {
    inject: () => { /* no settings / commands service in this fake host */ },
    get: () => undefined,
    effect: () => { /* no teardown needed */ },
    on: (name: string, fn: PreExecute) => { if (name === 'tools/pre-execute') handler = fn },
    logger: { info: (line: string) => { logs.push(line) } },
    fiber: {},
  }
  apply(ctx as never, Config(configOverrides))

  return {
    logs,
    decide: (command, extra = {}, toolName = 'bash') => {
      assert.ok(handler !== undefined, 'the gate must register tools/pre-execute')
      return handler(
        { name: toolName, arguments: { command, description: 'test', ...extra }, agent: { session } },
        async () => ({ kind: 'allow' }),
      )
    },
  }
}

const GIT_LOG = '[dsh-user-approval[read-only-git]] decision=allow detail='
const BASIC_LOG = '[dsh-user-approval[read-only-commands]] decision=allow detail='

test('gate: request mode allows read-only basic commands and logs the new tag', async () => {
  const gate = makeGate('request')
  assert.deepEqual(await gate.decide('pwd -P'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('ls -la /tmp'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('pwd && echo "=== x ===" && ls && find . -name "*.ts"'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('wc -l README.md'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('wc --files0-from=list'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('pwd && wc -l src/index.ts && echo done'), { kind: 'allow' })
  assert.deepEqual(gate.logs, [
    `${BASIC_LOG}pwd`,
    `${BASIC_LOG}ls`,
    `${BASIC_LOG}pwd + echo + ls + find`,
    `${BASIC_LOG}wc`,
    `${BASIC_LOG}wc`,
    `${BASIC_LOG}pwd + wc + echo`,
  ])
})

test('gate: auto-edit mode allows the read-only basic forms too', async () => {
  const gate = makeGate('auto-edit')
  assert.deepEqual(await gate.decide('find . -maxdepth 2 -type f -name "*.md"'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('wc -l README.md'), { kind: 'allow' })
  assert.equal((await gate.decide('npm install')).kind, 'ask')
  assert.deepEqual(gate.logs, [`${BASIC_LOG}find`, `${BASIC_LOG}wc`])
})

test('gate: request mode allows grep, head, and basic-only pipes', async () => {
  const gate = makeGate('request')
  assert.deepEqual(await gate.decide('grep -n "needle" src/index.ts'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('head -n 5 README.md'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('ls | head'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('wc -l file | head'), { kind: 'allow' })
  assert.equal((await gate.decide('grep x file | cat')).kind, 'ask')
  assert.deepEqual(gate.logs, [
    `${BASIC_LOG}grep`,
    `${BASIC_LOG}head`,
    `${BASIC_LOG}ls + head`,
    `${BASIC_LOG}wc + head`,
  ])
})

test('gate: the readOnlyCommands kill switch restores "shell always asks"', async () => {
  const gate = makeGate('request', { readOnlyCommands: false })
  assert.equal((await gate.decide('pwd')).kind, 'ask')
  assert.equal((await gate.decide('pwd && echo "=== x ===" && ls')).kind, 'ask')
  assert.equal((await gate.decide('wc -l README.md')).kind, 'ask')
  assert.equal((await gate.decide('grep x file')).kind, 'ask')
  assert.equal((await gate.decide('head -1 file')).kind, 'ask')
  assert.deepEqual(gate.logs, [])
})

test('gate: a mixed git/basic chain asks under request', async () => {
  const gate = makeGate('request')
  assert.equal((await gate.decide('git status && wc -l README.md')).kind, 'ask')
  assert.equal((await gate.decide('wc -l README.md && git status')).kind, 'ask')
  assert.equal((await gate.decide('git status && grep x file')).kind, 'ask')
  assert.deepEqual(gate.logs, [])
})

test('gate: head in a chain with a git link follows the git layer', async () => {
  const gate = makeGate('request')
  assert.deepEqual(await gate.decide('git log | head'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('head -1 file && git status'), { kind: 'allow' })
  assert.deepEqual(gate.logs, [`${GIT_LOG}log + head`, `${GIT_LOG}head + status`])
})

test('gate: pwd in a chain with a git link follows the git layer', async () => {
  const gate = makeGate('request')
  assert.deepEqual(await gate.decide('git status && pwd'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('pwd && git log'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('git status && pwd -P'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('pwd -P'), { kind: 'allow' })
  assert.deepEqual(gate.logs, [
    `${GIT_LOG}status + pwd`,
    `${GIT_LOG}pwd + log`,
    `${GIT_LOG}status + pwd`,
    `${BASIC_LOG}pwd`,
  ])
})

test('gate: find actions such as -delete keep asking', async () => {
  const gate = makeGate('request')
  assert.equal((await gate.decide('find . -delete')).kind, 'ask')
  assert.equal((await gate.decide('find . -name x -delete')).kind, 'ask')
  assert.deepEqual(gate.logs, [])
})

test('gate: smart mode takes the basic fast-path without an LLM seam', async () => {
  // `ctx.get('llm')` is undefined in this fake host: the fast-path must not
  // need it, and must not report the smart fail-safe `llm-unavailable`.
  const gate = makeGate('smart')
  assert.deepEqual(await gate.decide('pwd'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('ls -la /tmp'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('wc -l README.md'), { kind: 'allow' })
  assert.deepEqual(gate.logs, [`${BASIC_LOG}pwd`, `${BASIC_LOG}ls`, `${BASIC_LOG}wc`])
  assert.ok(
    gate.logs.every((line) => !line.includes('[smart]')),
    'the fast-path uses its own tag, not the smart decision tag',
  )
})

test('gate: the smart danger list still wins over the basic fast-path', async () => {
  const gate = makeGate('smart', { smartExtraDangerPatterns: ['\\bpwd\\b'] })
  const decision = await gate.decide('pwd')
  assert.equal(decision.kind, 'ask')
  assert.match(decision.reason ?? '', /pattern=/)
  assert.ok(gate.logs.some((line) => line.includes('[smart]') && line.includes('decision=ask')))
  assert.ok(!gate.logs.some((line) => line.includes('[read-only-commands]')))
})

test('gate: smart mode still intercepts a sandbox escalation before the basic fast-path', async () => {
  const gate = makeGate('smart')
  const decision = await gate.decide('pwd', {
    sandbox_permissions: 'danger-full-access',
    justification: 'need to read outside the workspace',
  })
  assert.equal(decision.kind, 'ask')
  assert.match(decision.reason ?? '', /sandbox/)
  assert.ok(gate.logs.some((line) => line.includes('[smart]') && line.includes('decision=ask')))
  assert.ok(!gate.logs.some((line) => line.includes('[read-only-commands]')))
})

test('gate: off mode is untouched by the basic fast-path', async () => {
  const gate = makeGate('off')
  assert.deepEqual(await gate.decide('pwd'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('ls -la /tmp'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('wc -l README.md'), { kind: 'allow' })
  assert.deepEqual(gate.logs, [])
})

test('gate: yolo mode is untouched by the basic fast-path', async () => {
  const gate = makeGate('yolo')
  assert.deepEqual(await gate.decide('pwd'), { kind: 'allow' })
  assert.deepEqual(await gate.decide('wc -l README.md'), { kind: 'allow' })
  assert.deepEqual(gate.logs, [])
})

test('gate: a non-shell tool is unaffected by the basic fast-path', async () => {
  const gate = makeGate('request')
  assert.equal((await gate.decide('pwd', {}, 'write')).kind, 'ask')
  assert.deepEqual(gate.logs, [])
})

test('gate: the git and basic switches are independent', async () => {
  const basicOff = makeGate('request', { readOnlyCommands: false })
  assert.deepEqual(await basicOff.decide('git status'), { kind: 'allow' })
  assert.deepEqual(await basicOff.decide('git status | head -50'), { kind: 'allow' })
  assert.deepEqual(await basicOff.decide('git status && pwd'), { kind: 'allow' })
  assert.equal((await basicOff.decide('pwd')).kind, 'ask')
  assert.equal((await basicOff.decide('wc -l README.md')).kind, 'ask')
  assert.equal((await basicOff.decide('head -n 5 README.md')).kind, 'ask')
  assert.deepEqual(basicOff.logs, [
    `${GIT_LOG}status`,
    `${GIT_LOG}status + head`,
    `${GIT_LOG}status + pwd`,
  ])

  const gitOff = makeGate('request', { readOnlyGitCommands: false })
  assert.deepEqual(await gitOff.decide('pwd'), { kind: 'allow' })
  assert.deepEqual(await gitOff.decide('wc -l README.md'), { kind: 'allow' })
  assert.deepEqual(await gitOff.decide('head -n 5 README.md'), { kind: 'allow' })
  assert.equal((await gitOff.decide('git status')).kind, 'ask')
  assert.equal((await gitOff.decide('git status | head -50')).kind, 'ask')
  assert.equal((await gitOff.decide('git status && pwd')).kind, 'ask')
  assert.deepEqual(gitOff.logs, [`${BASIC_LOG}pwd`, `${BASIC_LOG}wc`, `${BASIC_LOG}head`])
})
