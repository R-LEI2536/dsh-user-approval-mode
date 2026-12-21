/**
 * dsh-user-approval-reject — reject policy component of the dsh-approval-policy-bundle.
 *
 * 在插件 Config 的 volatile `onReject` 字段下，覆盖官方 serviceAsk 的 reject
 * 文本与 turn 收尾：
 *
 * - `onReject='continue'`：改写错误文本（若配置了 messages / defaultMessage），
 *   但**不**置停 turn（模型继续，行为是 DSH 原版）。
 * - `onReject='stop'`（默认）：改写错误文本，并置停 turn 标记；下一轮
 *   `agent/pre-step` 返回 `kind: 'reject'`，turn 以 `turn/end { kind: 'blocked' }`
 *   关闭，LLM 不再被调用。
 *
 * 文案覆盖永远生效（onReject 与文案无关）。`messages[name]` 优先；否则用
 * `defaultMessage`（支持 `{tool}` / `{name}` 占位）；都没有则保留官方原文。
 *
 * `stopOnRejectTools` 控制哪些被拒 tool 触发本插件行为；空数组表示全部。
 *
 * `onReject` 与 `stopOnRejectTools` 是 Config 的 volatile 字段——表单写入 profile
 * patch（`configForms` / configEditor），Loader 经 `_commitVolatile` 原地更新
 * volatile 引用并发出 `loader/volatile-update`（不重挂）。本插件的两个 listener
 * 都在事件时读 `config.onReject.get()` / `config.stopOnRejectTools.get()`，
 * 因此无需订阅 `loader/volatile-update` 即可看到最新值。
 * `messages` / `defaultMessage` 保持非 volatile（一次性交付的文案，不是 live rule）。
 *
 * @module dsh-user-approval-reject
 */
import z from '@deepseek-ai/schemastery';
import { ON_REJECT_VALUES, REJECT_POLICY_BUNDLE_NAME, REJECT_POLICY_PACKAGE_NAME, REJECT_POLICY_ROW_CONFIG_KEY, REJECT_POLICY_SETTINGS_NAMESPACE, } from './shared.js';
export { ON_REJECT_VALUES, REJECT_POLICY_BUNDLE_NAME, REJECT_POLICY_PACKAGE_NAME, REJECT_POLICY_ROW_CONFIG_KEY, REJECT_POLICY_SETTINGS_NAMESPACE, };
export const name = 'reject-policy';
/**
 * schemastery schema：cordis.yml 装载阶段校验。volatile 字段 = 运行时可编辑面。
 */
export const Config = z.object({
    onReject: z.union([...ON_REJECT_VALUES]).default('stop').volatile(),
    stopOnRejectTools: z.array(z.string()).default([]).volatile(),
    messages: z.dict(z.string()).default({}),
    defaultMessage: z.string().required(false),
});
/**
 * 审批拒绝结果的结构化身份（0.2.2-rc.3+）。上游不 re-export 这两个字符串
 * （`error-codes.ts` 的注释是「the values are persisted contract … consumers
 * compare the recorded strings」），所以按持久化契约值本地复刻，不 import；
 * 漂移检查（`scripts/check-official-template.ts`，已接入 `pnpm test`）对这两个
 * 字符串各持一条断言，是本地复刻与上游保持同步的守护。
 */
const APPROVAL_ERROR_NAME = 'ApprovalError';
const APPROVAL_REJECTED = 'APPROVAL_REJECTED';
/**
 * 解析一个 tool 的最终拒因：messages[name] → defaultMessage（带占位替换）→ undefined。
 * @param cfg - 已 normalize 的 cordis.yml 配置（messages / defaultMessage）。
 * @param toolName - 被拒的 tool 名。
 * @returns 替换文本；undefined 表示沿用官方原文。
 */
export function resolveMessage(cfg, toolName) {
    const fromMap = cfg.messages?.[toolName];
    if (typeof fromMap === 'string' && fromMap.length > 0)
        return fromMap;
    const template = cfg.defaultMessage;
    if (typeof template === 'string' && template.length > 0) {
        return template.replaceAll('{tool}', toolName).replaceAll('{name}', toolName);
    }
    return undefined;
}
/** 每个 session 的"待停"标记。WeakMap：session 销毁时自动回收。 */
const stopPending = new WeakMap();
/** 测试 / 外部观察用：判断某 session 是否已置停。 */
export function isStopPending(session) { return stopPending.get(session) === true; }
/** 测试 / 外部观察用：显式清除某 session 的待停标记。 */
export function clearStopPending(session) { stopPending.delete(session); }
/**
 * 判断检测：result 是官方审批拒绝生成的拒绝结果。
 * 只认 0.2.2-rc.3+ 写入并**持久化**的结构化身份
 * `error.info = { name: 'ApprovalError', code: 'APPROVAL_REJECTED' }`。
 * 只认 `APPROVAL_REJECTED`——`APPROVAL_CANCELLED` 与 `APPROVAL_UNAVAILABLE`
 * 都不是「用户拒绝」。无 `info` 的老宿主结果也不触发。
 */
function isRejectionResult(result) {
    if (!result.isError)
        return false;
    const info = result.error?.info;
    return info?.name === APPROVAL_ERROR_NAME && info.code === APPROVAL_REJECTED;
}
/** apply — 插件装载入口。注册 post-execute 改写与 pre-step 置停两个 waterfall。 */
export function apply(ctx, config) {
    // 一次性提示：检测只认 0.2.2-rc.3+ 持久化的结构化 ApprovalError /
    // APPROVAL_REJECTED 身份（老宿主的审批拒绝不带 info，明确不支持）。
    console.warn('[dsh-user-approval-reject] detection relies solely on the structured ApprovalError/APPROVAL_REJECTED ' +
        'identity (DSH 0.2.2-rc.3+; hosts whose approval denial carries no error.info are not supported). ' +
        'If overrides silently stop working, run the reject policy drift check to verify upstream has not drifted.');
    // 非 volatile 文案配置：patch 变更走 Loader 整行重挂，apply 会重新捕获，
    // 因此这里快照一次即可；volatile 字段经 `.get()` 事件时读。
    const cfg = {
        messages: config.messages ?? {},
        ...(config.defaultMessage !== undefined ? { defaultMessage: config.defaultMessage } : {}),
    };
    /** 当前 onReject 值：volatile Config，事件时读最新值（loader/volatile-update 原地更新）。 */
    const currentOnReject = () => config.onReject.get();
    /** 工具是否在本插件的触发范围内（与 onReject 解耦：onReject 只决定是否置停）。 */
    const inScope = (toolName) => {
        const list = config.stopOnRejectTools.get();
        return list.length === 0 || list.includes(toolName);
    };
    // ── tools/post-execute：命中拒绝结果 → 改文案 + 可选置停 ─────────────
    ctx.on('tools/post-execute', async (exec, result, next) => {
        if (exec.agent === undefined)
            return await next();
        if (!inScope(exec.name))
            return await next();
        if (!isRejectionResult(result))
            return await next();
        const overridden = resolveMessage(cfg, exec.name);
        const text = overridden ?? result.error.message;
        const onReject = currentOnReject();
        if (onReject === 'stop')
            stopPending.set(exec.agent.session, true);
        const info = result.error?.info;
        return {
            kind: 'block',
            feedback: [{ type: 'text', text }],
            ...(info === undefined ? {} : { info }),
        };
    });
    // ── agent/pre-step：检测待停标记 → 返回 reject ─────────────────────────
    ctx.on('agent/pre-step', async (payload, next) => {
        const session = payload.agent.session;
        if (!isStopPending(session))
            return await next();
        stopPending.delete(session);
        return { kind: 'reject' };
    });
    // ── settings：注册自定义页面策略，禁止为 reject 组件自动生成表单 ────
    // 本组件的配置页面是 Plugins 页的 `plugins.row.config`（见 src/client/）。
    ctx.inject(['settings'], (child) => { child.effect(() => child.settings.configure({ auto: false }, ctx.fiber)); });
}
//# sourceMappingURL=index.js.map