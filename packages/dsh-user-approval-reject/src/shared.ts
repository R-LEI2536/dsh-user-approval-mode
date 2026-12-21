/**
 * shared — type / constant surface consumed by BOTH the host half
 * (`src/index.ts`) and the client half (`src/client/`).
 *
 * ZERO runtime imports: no `@deepseek-ai/schemastery`, no `@deepseek-ai/cordis`,
 * no anything with side effects. This file is safe to import from the client
 * bundle; tsdown will follow the import and inline only what `shared.ts`
 * actually pulls in. Keep everything the client needs here instead of
 * reaching into `src/index.ts`.
 */

/** 拒绝策略的 onReject 闭值。'stop' = 改文案 + 停 turn；'continue' = 仅改文案（若配置）。 */
export type OnReject = 'stop' | 'continue'

/** 列出可广告的 onReject 值，给设置 UI / 命令校验用。 */
export const ON_REJECT_VALUES: readonly OnReject[] = ['stop', 'continue']

/** 配置段：onReject + 触发 tool 列表。运行时经 volatile Config 可改。 */
export interface RejectPolicySettings {
  /** 'stop' = 改文案 + 停 turn；'continue' = 仅改文案（若配置）。 */
  onReject: OnReject
  /** 触发本插件行为的 tool 名列表；空 = 全部。 */
  stopOnRejectTools: string[]
}

/** 外壳 bundle 包名；`plugins.row.config` key 的前缀。 */
export const REJECT_POLICY_BUNDLE_NAME = 'dsh-approval-policy-bundle' as const

/** 组件包名。 */
export const REJECT_POLICY_PACKAGE_NAME = 'dsh-user-approval-reject' as const

/** settings 命名空间 / profile patch 行 id / configForms entry id；三者共用。 */
export const REJECT_POLICY_SETTINGS_NAMESPACE = 'reject-policy' as const

/**
 * `plugins.row.config` 注册 key：`<外壳包名>#<行 id>`（行 id 即 patch 声明的
 * `id: reject-policy`）。Plugins 页据此给该行渲染 Configure 控件。
 */
export const REJECT_POLICY_ROW_CONFIG_KEY =
  `${REJECT_POLICY_BUNDLE_NAME}#${REJECT_POLICY_SETTINGS_NAMESPACE}` as const
