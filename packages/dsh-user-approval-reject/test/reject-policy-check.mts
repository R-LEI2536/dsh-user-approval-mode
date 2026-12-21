/**
 * reject-policy-check — 拒绝策略组件的最小冒烟测试。
 *
 * 不依赖真实 approval / agent-loop：用 cordis Context + 假 ctx.plugin mount，
 * 然后调用 ctx.waterfall('tools/post-execute', ...) 与 ctx.waterfall('agent/pre-step', ...)
 * 模拟一次拒绝结果 + 下一轮 pre-step，断言本插件产出与预期一致。
 *
 * `onReject` / `stopOnRejectTools` 是插件 Config 的 volatile 字段，运行时改动走
 * 「写 volatile 引用」路径——这正是 Loader `_commitVolatile`
 * （loader/volatile-update）在生产环境做的事。测试用 cosmokit 的内部写协议
 * （`Symbol.for('cosmokit.volatile.write')`）把解析后 Config 上的引用原地更新，
 * 插件的事件时 `.get()` 随即读到新值，无需任何订阅。
 *
 * 覆盖 27 条断言：
 *   1. onReject='continue' + 无文案配置 → 结果透传（无 flag、无文案改写）。
 *   2. onReject 默认 'stop' + messages.bash → 文案改写 + flag。
 *   3. onReject='stop' + messages.bash → 文案改写 + flag 置位 + pre-step 返回 reject。
 *   4. onReject='stop' + stopOnRejectTools=['read'] → bash 被拒不触发停（无 flag）。
 *   5. onReject='stop' + defaultMessage='permission denied for {tool}' → 模板替换。
 *   6. 运行时改 volatile onReject='continue' → 后续拒绝回到"仅改文案"。
 *   7. resolveMessage 纯函数单测。
 *   8. 结构化身份：error.info 是唯一检测信号（文案漂移仍命中、透传 info、
 *      APPROVAL_CANCELLED / APPROVAL_UNAVAILABLE 不算拒绝、无 info 的老宿主
 *      一律不触发）。
 */

import { Context } from '@deepseek-ai/cordis'
import type { Config as RejectConfig } from '../src/index.ts'

const mod = await import('../src/index.ts')

let failures = 0
const expect = (label: string, ok: boolean, detail = ''): void => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}${detail ? `  (${detail})` : ''}`)
  if (!ok) failures++
}

type OnReject = 'stop' | 'continue'
type VolatilePatch = { onReject?: OnReject; stopOnRejectTools?: string[] }
type PluginConfig = Parameters<typeof mod.apply>[1]

/** 模拟 Loader `_commitVolatile`：把新值写进运行的 volatile 引用（cosmokit 内写协议，
 *  与 `updateVolatile` 落的是同一个 `Symbol.for('cosmokit.volatile.write')`）。 */
function writeVolatile(ref: object, value: unknown): void {
  const writable = ref as { [key: symbol]: (value: unknown) => void }
  writable[Symbol.for('cosmokit.volatile.write')](value)
}
// ── 共用工厂：构造一个 session 形状与 tool exec 形状 ─────────────────────────
const session: { __id: symbol } = { __id: Symbol('session') }
import type { Session } from '@deepseek-ai/dsh-session'
const fakeSession = session as unknown as Session

const makeExec = (name: string) => ({
  name,
  arguments: {},
  callId: `call-${name}`,
  agent: { session: fakeSession },
  signal: new AbortController().signal,
  token: Symbol('token'),
})

/** 0.2.2-rc.3+ 拒绝结果携带的结构化身份（info-only 检测的唯一信号）。 */
const APPROVAL_INFO = { name: 'ApprovalError', code: 'APPROVAL_REJECTED' } as const

const makeRejectionResult = (
  toolName: string,
  extra: { message?: string; info?: { name: string; code: string } | null } = {},
) => {
  const info = extra.info === undefined ? APPROVAL_INFO : extra.info
  const message = extra.message ?? `the user rejected tool "${toolName}"`
  return {
    isError: true as const,
    error: { message, ...(info === null ? {} : { info }) },
    content: [{ type: 'text' as const, text: `Error: ${message}` }],
  }
}

// ── 工具：装载插件 + 返回 ctx/setConfig ─────────────────────────────────
async function mount(config: Partial<RejectConfig>): Promise<{
  ctx: Context
  setConfig: (patch: VolatilePatch) => void
}> {
  const ctx = new Context()
  const fiber = await ctx.plugin(mod, config as unknown as PluginConfig)
  const resolved = fiber.effectiveConfig as PluginConfig
  return {
    ctx,
    setConfig: (patch) => {
      if (patch.onReject !== undefined) writeVolatile(resolved.onReject, patch.onReject)
      if (patch.stopOnRejectTools !== undefined) writeVolatile(resolved.stopOnRejectTools, patch.stopOnRejectTools)
    },
  }
}

// ── 工具：模拟一次工具拒绝 → 走 post-execute waterfall ─────────────────────
async function runRejection(
  ctx: Context,
  toolName: string,
  result: ReturnType<typeof makeRejectionResult> = makeRejectionResult(toolName),
): Promise<{
  errorMessage: string | undefined
  flagged: boolean
  info: { name: string; code: string } | undefined
}> {
  const exec = makeExec(toolName)
  const decision = await (ctx as any).waterfall(
    ctx, 'tools/post-execute', exec, result,
    () => Promise.resolve({ kind: 'accept' as const }),
  )
  const errorMessage = decision.kind === 'block'
    ? decision.feedback.find((b: { type: string }) => b.type === 'text')?.text
    : result.error.message
  return {
    errorMessage,
    flagged: mod.isStopPending(fakeSession),
    info: decision.kind === 'block' ? decision.info : undefined,
  }
}

// ── 工具：模拟一次 agent/pre-step 推进 ─────────────────────────────────────
async function runPreStep(ctx: Context): Promise<{ kind: 'enter' | 'reject' }> {
  const decision = await (ctx as any).waterfall(
    ctx, 'agent/pre-step', { agent: { session: fakeSession } },
    () => Promise.resolve({ kind: 'enter' as const, messages: [] }),
  )
  return { kind: decision.kind }
}

// ── 1) onReject='continue' + 无文案配置 → 透传 ─────────────────────────────
{
  const { ctx, setConfig } = await mount({ stopOnRejectTools: [], messages: {} })
  setConfig({ onReject: 'continue' })
  const r = await runRejection(ctx, 'bash')
  expect('continue+无配置 透传官方原文', r.errorMessage === 'the user rejected tool "bash"', `got=${r.errorMessage}`)
  expect('continue+无配置 不置 flag', r.flagged === false)
}

// ── 2) onReject 默认 'stop' + messages.bash → 改文案 + 置 flag ─────────────
{
  const { ctx } = await mount({
    stopOnRejectTools: [],
    messages: { bash: 'permission denied by user' },
  })
  expect('默认 stop: 改写文案', (await runRejection(ctx, 'bash')).errorMessage === 'permission denied by user')
  expect('默认 stop: 置 flag', (await runRejection(ctx, 'bash')).flagged === true)
}

// ── 3) onReject='stop' + messages.bash → 改文案 + flag + pre-step reject ────
{
  const { ctx } = await mount({ onReject: 'stop', stopOnRejectTools: [], messages: { bash: 'permission denied by user' } })
  const r1 = await runRejection(ctx, 'bash')
  expect('stop+messages.bash 改写文案', r1.errorMessage === 'permission denied by user', `got=${r1.errorMessage}`)
  expect('stop+messages.bash 置 flag', r1.flagged === true)
  const r2 = await runPreStep(ctx)
  expect('flag 置位 → pre-step 返回 reject', r2.kind === 'reject', `got=${r2.kind}`)
  const r3 = await runPreStep(ctx)
  expect('flag 用完即清 → 第二次 pre-step enter', r3.kind === 'enter', `got=${r3.kind}`)
}

// ── 4) onReject='stop' + stopOnRejectTools=['read'] → bash 不触发停 ─────────
{
  const { ctx, setConfig } = await mount({ onReject: 'stop', stopOnRejectTools: ['read'] })
  setConfig({ onReject: 'stop', stopOnRejectTools: ['read'] })
  mod.clearStopPending(fakeSession)
  const r = await runRejection(ctx, 'bash')
  expect('stopOnRejectTools=[read] bash 被拒不触发停（无 flag）', r.flagged === false)
  const r2 = await runRejection(ctx, 'read')
  expect('stopOnRejectTools=[read] read 被拒触发停', r2.flagged === true)
}

// ── 5) onReject='stop' + defaultMessage 模板 ────────────────────────────────
{
  const { ctx } = await mount({
    onReject: 'stop',
    stopOnRejectTools: [],
    defaultMessage: 'permission denied for {tool}',
  })
  const r = await runRejection(ctx, 'write')
  expect('defaultMessage 模板替换', r.errorMessage === 'permission denied for write', `got=${r.errorMessage}`)
  expect('defaultMessage 触发停', r.flagged === true)
}

// ── 6) 运行时改 volatile onReject='continue' → 后续拒绝仅改文案 ─────────────
{
  const { ctx, setConfig } = await mount({
    stopOnRejectTools: [],
    messages: { bash: 'permission denied by user' },
  })
  setConfig({ onReject: 'continue' })
  mod.clearStopPending(fakeSession)
  const r = await runRejection(ctx, 'bash')
  expect('运行时 onReject=continue：改文案', r.errorMessage === 'permission denied by user', `got=${r.errorMessage}`)
  expect('运行时 onReject=continue：不置 flag', r.flagged === false)
  setConfig({ onReject: 'stop' })
  mod.clearStopPending(fakeSession)
  const r2 = await runRejection(ctx, 'bash')
  expect('运行时切回 onReject=stop：又置 flag', r2.flagged === true)
}

// ── 7) 辅助函数单元测试 ─────────────────────────────────────────────────────
{
  expect(
    'resolveMessage: messages[name] 优先',
    mod.resolveMessage({ messages: { bash: 'A' } }, 'bash') === 'A',
  )
  expect(
    'resolveMessage: defaultMessage 模板替换',
    mod.resolveMessage({ defaultMessage: 'denied for {tool}' }, 'write') === 'denied for write',
  )
  expect(
    'resolveMessage: 全空 → undefined',
    mod.resolveMessage({}, 'bash') === undefined,
  )
}

// ── 8) 结构化身份：error.info 是唯一检测信号 ───────────────────────────────
{
  const { ctx } = await mount({ stopOnRejectTools: [], messages: { bash: 'permission denied by user' } })

  mod.clearStopPending(fakeSession)
  const drifted = makeRejectionResult('bash', {
    message: 'The user denied the "bash" call.',
    info: { name: 'ApprovalError', code: 'APPROVAL_REJECTED' },
  })
  const r1 = await runRejection(ctx, 'bash', drifted)
  expect('info 命中：上游改文案仍改写', r1.errorMessage === 'permission denied by user', `got=${r1.errorMessage}`)
  expect(
    'info 命中：block 决策透传结构化身份',
    r1.info?.name === 'ApprovalError' && r1.info.code === 'APPROVAL_REJECTED',
    `got=${JSON.stringify(r1.info)}`,
  )
  expect('info 命中：仍置 flag', r1.flagged === true)

  mod.clearStopPending(fakeSession)
  const cancelled = makeRejectionResult('bash', {
    message: 'approval for tool "bash" was cancelled',
    info: { name: 'ApprovalError', code: 'APPROVAL_CANCELLED' },
  })
  const r2 = await runRejection(ctx, 'bash', cancelled)
  expect('CANCELLED 不算拒绝：不改写文案', r2.errorMessage === 'approval for tool "bash" was cancelled', `got=${r2.errorMessage}`)
  expect('CANCELLED 不算拒绝：不置 flag', r2.flagged === false)

  mod.clearStopPending(fakeSession)
  const unavailable = makeRejectionResult('bash', {
    message: 'tool "bash" requires approval, but no approval channel is available',
    info: { name: 'ApprovalError', code: 'APPROVAL_UNAVAILABLE' },
  })
  const r3 = await runRejection(ctx, 'bash', unavailable)
  expect(
    'UNAVAILABLE 不算拒绝：不改写也不置 flag',
    r3.errorMessage === 'tool "bash" requires approval, but no approval channel is available' && r3.flagged === false,
  )

  mod.clearStopPending(fakeSession)
  const noInfoDrifted = makeRejectionResult('bash', { message: 'The user denied the "bash" call.', info: null })
  const r4 = await runRejection(ctx, 'bash', noInfoDrifted)
  expect(
    '无 info：不触发（老宿主不支持）',
    r4.errorMessage === 'The user denied the "bash" call.' && r4.flagged === false,
  )

  mod.clearStopPending(fakeSession)
  const noInfoOfficial = makeRejectionResult('bash', { info: null })
  const r5 = await runRejection(ctx, 'bash', noInfoOfficial)
  expect('无 info + 官方原文：不改写', r5.errorMessage === 'the user rejected tool "bash"', `got=${r5.errorMessage}`)
  expect('无 info + 官方原文：不置 flag', r5.flagged === false)
}

if (failures > 0) {
  console.error(`\n${failures} CHECK(S) FAILED`)
  process.exitCode = 1
} else {
  console.log('\nALL CHECKS PASSED')
}
