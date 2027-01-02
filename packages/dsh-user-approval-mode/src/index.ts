/**
 * approval-modes — 自定义审批模式插件（request / auto-edit / yolo / off）。
 *
 * 本插件位于自有空间，不进入官方 packages/。它在
 * `tools/pre-execute` waterfall 上按工具族裁决每个工具调用：需要审批时返回
 * `{ kind: 'ask' }`，由既有审批链（ctx.approval → web 审批弹窗）处理。
 *
 * 四个模式：
 * - `request`  编辑族 + shell 族 + 未分类工具都要审批；只读工具免审。
 * - `auto-edit` 编辑族免审；shell 族 + 未分类工具要审批；只读工具免审。
 * - `yolo`     全部放行（不发起审批），sandbox 联动到配置默认（workspace-write）。
 * - `off`      关闭模式系统，恢复官方原版行为（闸不拦截任何调用）。
 *
 * 只读 git 命令快路径（`readOnlyGitCommands`，默认开）：在 request /
 * auto-edit / smart 下，严格解析后的只读 git 命令链（可带 `echo`、`head`、
 * `pwd` 环节；含 `head` 或 `pwd` 时至少包含一个 git 调用）免审；纯 `pwd`
 * 链仍归基础命令层。解析规则与已知天花板见 src/read-only-git.ts 与
 * docs/adr/0003-read-only-command-fast-path.md。该规则同时以打包 skill
 * `skills/dsh-approval-shell-style/SKILL.md` 的形式提供给会话（见
 * src/approval-skill.ts）。
 *
 * 只读基础命令快路径（`readOnlyCommands`，默认开）：在 request / auto-edit /
 * smart 下，严格解析后的 `pwd` / `ls` / `find` / `wc` / `grep` / `head`
 * （以及链中的 `echo` 段）免审。
 * 它与只读 git 层独立；含 git 环节与 `head` / `pwd` 的链归 git 层，其余
 * 混合链两层都不匹配；规则见 src/read-only-commands.ts 与
 * docs/adr/0005-read-only-basic-command-layer.md。
 *
 * smart 单条 sleep 硬拒绝（`smartDenySleep`，默认开）：在 smart 模式的 shell
 * 分支里、sandbox 提权检查与五步流水线之前，整条命令只有一条独立 `sleep`
 * 时直接返回 `{ kind: 'deny' }`（不弹审批、不调模型、不读写会话记忆、不带
 * 结构化拒绝身份）。识别规则见 src/smart-sleep-deny.ts 与
 * docs/adr/0006-smart-single-sleep-deny.md。
 *
 * 切换模式（`/approval-mode <mode>`）时联动写入 `sandbox/mode`：
 * request/auto-edit/yolo → 配置默认（默认 workspace-write）；off → 组合默认。
 * 三个旋钮（approval/mode、sandbox/mode、approval/policy）互相独立、last-write-wins。
 *
 * **会话兼容性**：本插件使用内存存储方案（WeakMap），确保会话在 DSH 重启后可以正常加载。
 * 审批模式在 DSH 重启后会恢复为默认值。详见 README.md 的 "Known Limitations" 部分。
 *
 * @module dsh-user-approval
 */

import type { Context, Volatile } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import type { Session, SessionEvent, SessionStore } from '@deepseek-ai/dsh-session'
import type { SessionPersistence } from '@deepseek-ai/dsh-session-persistence'
import type { SandboxPolicyService } from '@deepseek-ai/dsh-sandbox-policy'
import { setSandboxMode } from '@deepseek-ai/dsh-sandbox-policy'
import type { SandboxMode } from '@deepseek-ai/dsh-sandbox'
import type { PermissionPresetService } from '@deepseek-ai/dsh-permission-presets'
// DSH 0.1.7 起 `ctx.settings.installSection` 已删除：settings 迁入 profile 插件
// Config —— 设置页可编辑的字段在 schema 上声明 `.volatile()`，值持久化到 profile
// 的 `cordis.patch.yml` user 层并 live 生效；apply 内用 `settings.configure` 声明
// 本插件的 settings 呈现。`ctx.settings` 由 cordis 的 `declare module` 推断，这里
// 只保留 `import type {}` 占位以拉取相关类型增广。
import type {} from '@deepseek-ai/dsh-settings'
import type {} from '@deepseek-ai/dsh-tools'
import type {} from '@deepseek-ai/dsh-commands'
import {
  commandFromArguments,
  compileSmartDangerPatterns,
  createSmartSessionMemory,
  createSmartShellEvaluator,
  type CompiledSmartDangerPattern,
  type SmartEvaluatorConfig,
  type SmartLlmService,
  type SmartDefaultModelService,
  type SmartSessionMemory,
} from './smart-classifier.js'
import { matchReadOnlyGitCommand } from './read-only-git.js'
import { matchReadOnlyCommand } from './read-only-commands.js'
import { isSingleSleepCommand } from './smart-sleep-deny.js'
import { registerApprovalShellSkill } from './approval-skill.js'
import { DEFAULT_SMART_CLASSIFIER_PROMPT } from './smart-prompt.js'
import {
  runCodeGateAllows,
  runCodeGateVerdict,
  runCodeProgramFromArguments,
  runCodePreview,
} from './run-code-gate.js'
import {
  findAskPresetForSandbox,
} from './permission-presets-helper.js'
import {
  getSandboxEscalation,
  currentSandboxFor,
  isSandboxEscalation,
} from './sandbox-escalation.js'
import { createApprovalModeStore } from './mode-store.js'

// 扩展 Context 类型声明（仅声明 shell，因为 sandboxPolicy 和 sessions 已在其他包中声明）
declare module '@deepseek-ai/cordis' {
  interface Context {
    shell?: {
      sandboxMode?: SandboxMode
    }
    /** Optional default-model selection service exposed by some hosts. The
     *  smart classifier falls back to its `currentSelection()` when the user
     *  left the provider/model fields blank in the settings page. */
    agentDefaultModel?: SmartDefaultModelService
  }
}

export const name = 'dsh-user-approval'

/** 审批模式闭值。`ask` 留给 approval policy，这里不用。 */
export type ApprovalMode = 'request' | 'auto-edit' | 'smart' | 'yolo' | 'off'
/** 每个可切换的 ApprovalMode，用于校验与广告。 */
export const APPROVAL_MODES: readonly ApprovalMode[] = ['request', 'auto-edit', 'smart', 'yolo', 'off']

/** 工具族分类：编辑、shell、只读、未分类。 */
type ToolFamily = 'edit' | 'shell' | 'readonly' | 'other'

/**
 * 默认审批文案（en）。弹窗卡片自身已带「等待审批」状态条与允许/拒绝按钮，
 * 标题只需回答「谁、为何触发弹窗」：工具名、工具族、当前模式。短格式也把
 * smart/PTC 追加后缀（`[smart: …]` / `[args: …]`）对标题区的挤压降到最低。
 */
export const DEFAULT_ASK_REASON = '[{family}] Tool: {tool} | Mode: {mode}'

/**
 * 默认审批文案的 zh 展示版。经宿主 `displayReason` 通道按 UI 语言选用
 * （0.2.1-rc.2 起支持，即本插件 peerDependencies 下限），会话日志仍记英文
 * `reason`。自定义 `askReason` 平时单语原样展示；smart 危险清单命中时也生成
 * 双语展示版，让危险前缀跟随界面语言。
 */
export const DEFAULT_ASK_REASON_ZH = '[{family}] 工具: {tool} | 模式: {mode}'

/**
 * smart 模式命中危险清单时，弹窗标题最前面的双语前缀。展示版不包含命中的
 * 正则原文；具体 `pattern=…` 只留在会话日志的 `reason` 里。
 */
const DANGER_PREFIX_EN = '⚠ Dangerous command — '
const DANGER_PREFIX_ZH = '⚠ 危险命令 — '

/**
 * 填充审批文案模板的 `{tool}` / `{mode}` / `{family}` 占位符。
 * `replaceAll`：模板中重复出现的占位符保持一致。
 */
export function fillAskTemplate(template: string, tool: string, mode: string, family: string): string {
  return template
    .replaceAll('{tool}', tool)
    .replaceAll('{mode}', mode)
    .replaceAll('{family}', family)
}

// 使用 WeakMap 存储会话审批模式（内存方案）
// DSH 重启后审批模式会恢复为默认值，但会话可以正常加载
const sessionModes = new WeakMap<Session, ApprovalMode>()

/** 插件配置。全部带默认值，部署方可在 cordis.yml 覆盖。 */
export interface Config {
  /** 新会话的默认模式；`approval/mode` 事件缺席时即此值。默认 `off`。 */
  default?: ApprovalMode
  /** 编辑族工具名（默认 write/edit/str_replace_editor/update_goal/create_worktree/office_convert/office_recalculate）。 */
  editTools?: string[]
  /** shell 族工具名（默认 bash/pwsh 及原始变体）。 */
  shellTools?: string[]
  /** 只读工具名（默认 read/glob/grep/read_image/list_directory/todo_write + list_subagent_models/schedule_list/schedule_view/working_directory/list_agents/job_list/get_goal/office_render）；任何模式下免审。 */
  readOnlyTools?: string[]
  /** 永远免审的控制/编排工具（默认 ask_user_question/exit_plan_mode + job_output/skill/subagent/subagent_fork/present/wait_agent/send_message/job_kill + team_task 四件套 + run_code + timeline 插件的 5 个 timeline_* 工具 + dsh-mnemon 的 17 个 mnemon_* 工具）。注意 run_code 例外：PTC 顶层调用按程序代码结构分类（纯 tools.* 子调用放行，其余 ask），见 ADR 0004。 */
  autoAllowTools?: string[]
  /** 未分类工具的策略：`ask`（默认，fail-safe）或 `allow`。 */
  unclassified?: 'ask' | 'allow'
  /** 只读 git 命令免审快路径的开关（默认 true，设置页可改）。严格解析后的
   *  只读 git 调用或只读 git 链（链中可含 `echo`、`head` 或 `pwd` 环节）在
   *  request/auto-edit/smart 下免审；关闭则恢复「shell 一律弹窗」。纯 `pwd`
   *  链仍由 `readOnlyCommands` 控制。 */
  readOnlyGitCommands?: boolean
  /** 只读基础命令免审快路径的开关（默认 true，设置页可改）。严格解析后的
   *  `pwd` / `ls` / `find` / `wc` / `grep` / `head`（以及链中的 `echo` 段）在
   *  request/auto-edit/smart 下免审；与 git 层独立，关闭则恢复「shell 一律弹窗」。 */
  readOnlyCommands?: boolean
  /** PTC 顶层 run_code 宽语法开关（默认 true，设置页可改）：放行三类语句——
   *  无调用的纯表达式（算术/比较/模板拼接）、受识别的控制流（if/for/while/
   *  switch/try，体递归套用同一语法）、白名单内建方法（map/slice/sort/
   *  JSON.parse 等，回调体同样递归检查）。关闭则恢复严格语法——只有
   *  tools.* 调用、接结果变量与受信值 return 免弹。对应 run-code-gate 的
   *  tools-and-pure / pure 两类 verdict。 */
  runCodePureExpressions?: boolean
  /** smart 模式下拦截单条独立 `sleep` 命令的开关（默认 true，设置页可改）。
   *  命中时闸门在 sandbox 提权与五步流水线之前直接返回 deny，不弹审批、
   *  不调模型；只检查整条命令只有一条 sleep 的形态，链、包装、循环仍走原流程。 */
  smartDenySleep?: boolean
  /** 切到各模式时联动写入的 sandbox 默认；`off` 写组合默认。 */
  sandboxDefaults?: Partial<Record<'request' | 'auto-edit' | 'smart' | 'yolo', 'read-only' | 'workspace-write' | 'danger-full-access'>>
  /** 审批 ask 的 reason 模板，支持 {tool}/{mode}/{family} 插值。缺省走内置双语模板：zh UI 显示中文版，日志记英文。 */
  askReason?: string
  /** Smart 分类器使用的 LLM provider。null = 继承 host 默认。 */
  smartProvider?: string | null
  /** Smart 分类器使用的 LLM model。null = 继承 host 默认。 */
  smartModel?: string | null
  /** Smart 分类器调用的 reasoning 档位。null = 不传该选项，由模型自身默认档位决定。 */
  smartReasoningEffort?: string | null
  /** 追加到内置 13 条危险清单之后的正则；命中直接转人工。 */
  smartExtraDangerPatterns?: string[]
  /** 整组替换内置 13 条危险清单。`null`（默认）保留内置；非 null 数组完全替换。 */
  smartDangerPatterns?: string[] | null
  /** 是否启用会话记忆（同 session 内同命令 TTL 内自动放行）。 */
  smartSessionMemory?: boolean
  /** 会话记忆 TTL（毫秒），默认 30 分钟。 */
  smartSessionMemoryTtlMs?: number
  /** 单次 LLM 分类调用的超时（毫秒），默认 15 秒。 */
  smartTimeoutMs?: number
  /** 分类器系统提示词；非空字符串覆盖内置 prompt。 */
  smartClassifierPrompt?: string
}

/**
 * 运行时 Config：12 个设置页可编辑字段包在 `Volatile<T>` 引用里（live，随 profile
 * user 层更新），其余 8 个部署方-only 字段为启动时定值的普通值。类型镜像
 * `Config` schema（含 `.volatile()` 链）的校验输出，apply 按此形状读配置。
 */
export interface VolatileConfig {
  default: ApprovalMode
  editTools: Volatile<string[]>
  shellTools: Volatile<string[]>
  readOnlyTools: Volatile<string[]>
  autoAllowTools: Volatile<string[]>
  unclassified: 'ask' | 'allow'
  readOnlyGitCommands: Volatile<boolean>
  readOnlyCommands: Volatile<boolean>
  runCodePureExpressions: Volatile<boolean>
  smartDenySleep: Volatile<boolean>
  sandboxDefaults: Volatile<Partial<Record<'request' | 'auto-edit' | 'smart' | 'yolo', 'read-only' | 'workspace-write' | 'danger-full-access'>>>
  askReason: Volatile<string>
  smartProvider: Volatile<string | null>
  smartModel: Volatile<string | null>
  smartReasoningEffort: Volatile<string | null>
  smartExtraDangerPatterns: string[]
  smartDangerPatterns: string[] | null
  smartSessionMemory: boolean
  smartSessionMemoryTtlMs: number
  smartTimeoutMs: number
  smartClassifierPrompt: string
}

export const Config: Schema<Config, VolatileConfig> = Schema.object({
  default: Schema.union([...APPROVAL_MODES] as ApprovalMode[])
    .default('off')
    .description('The approval mode assigned to new sessions. Each session can still be switched at runtime via the composer chip.'),
  editTools: Schema.array(Schema.string())
    .default(['write', 'edit', 'apply_patch', 'str_replace_editor', 'update_goal', 'create_worktree', 'office_convert', 'office_recalculate'])
    .description('Tools classified as the "edit" family — file modifications. Auto-approved under auto-edit mode. `create_worktree` ships edit: it creates a new branch and checkout under the session\'s existing write policy, then changes the session directory. `office_convert` and `office_recalculate` ship edit: they produce a new output file in the Office kit output store, which the model copies with the shell.')
    .volatile(),
  shellTools: Schema.array(Schema.string())
    .default(['bash', 'pwsh', 'tool:bash', 'tool:pwsh'])
    .description('Tools classified as the "shell" family — command execution. Always require approval under request and auto-edit modes.')
    .volatile(),
  readOnlyTools: Schema.array(Schema.string())
    .default(['read', 'glob', 'grep', 'read_image', 'list_directory', 'todo_write', 'list_subagent_models', 'schedule_list', 'schedule_view', 'working_directory', 'list_agents', 'job_list', 'get_goal', 'office_render'])
    .description('Tools classified as the "read-only" family. Always allowed regardless of mode. `working_directory` ships read-only: the sandbox permission roots stay fixed, only relative-path resolution follows the new directory. `office_render` ships read-only: it returns images only and writes no file.')
    .volatile(),
  autoAllowTools: Schema.array(Schema.string())
    .default(['ask_user_question', 'exit_plan_mode', 'job_output', 'skill', 'subagent', 'subagent_fork', 'present', 'wait_agent', 'send_message', 'job_kill', 'team_task_create', 'team_task_get', 'team_task_list', 'team_task_update', 'run_code', 'timeline_tree', 'timeline_tasks', 'timeline_pull', 'timeline_read', 'timeline_reply', 'mnemon_document_create', 'mnemon_document_manage', 'mnemon_document_search', 'mnemon_forget', 'mnemon_link', 'mnemon_memory_bodies', 'mnemon_memory_body_create', 'mnemon_memory_body_merge', 'mnemon_memory_body_update', 'mnemon_recall', 'mnemon_related', 'mnemon_remember', 'mnemon_runtime_memory', 'mnemon_status', 'mnemon_subagent_result', 'mnemon_view_action', 'mnemon_view_route'])
    .description('Tools that bypass approval entirely, regardless of family. Overlapping with any family list is harmless (redundant, not conflicting). `run_code` ships here because under the PTC agent preset it is the transport: its program\'s `tools.*` sub-calls still pass this same gate and are classified by their real tool name. Since the code-structure gate, a top-level `run_code` is itself classified first: a program of pure `tools.*` calls — and, per the runCodePureExpressions switch, recognized pure computation, control flow, and whitelisted builtin methods — is allowed through to the sub-call gate, any other JS asks (with a code summary in the prompt); smart routes the program through the five-step pipeline, with the same verdict as a fast-allow before the LLM. Remove it from the list to gate the transport itself (one prompt per program, no code inspection). The five `timeline_*` tools of the Timeline plugin (`timeline_tree`, `timeline_tasks`, `timeline_pull`, `timeline_read`, `timeline_reply`) also ship here so planning checkpoints never prompt; delete those names to gate them instead. All 17 `mnemon_*` tools (the dsh-mnemon plugin) also ship here so memory-enabled deployments never prompt for them; delete the mnemon_* names to gate them instead.')
    .volatile(),
  unclassified: Schema.union(['ask', 'allow'] as ('ask' | 'allow')[])
    .default('ask')
    .description('Strategy for tools that fall in no family: "ask" (fail-safe, default) or "allow" (permissive).'),
  readOnlyGitCommands: Schema.boolean()
    .default(true)
    .description('Auto-allow a strictly-parsed chain of read-only git commands (git status, git log, git diff, …) with optional echo, head, or pwd links, in the shell family instead of prompting; a head-only or pwd-only chain stays with readOnlyCommands. Turn it off to restore "shell always asks" under request and auto-edit. See docs/adr/0003-read-only-command-fast-path.md.')
    .volatile(),
  readOnlyCommands: Schema.boolean()
    .default(true)
    .description('Auto-allow a strictly-parsed chain of read-only basic commands in the shell family instead of prompting. Commands that write, execute, or use the network, and chains with redirection, substitution, or other commands still require approval. Turn it off to restore "shell always asks" under request and auto-edit. Independent of readOnlyGitCommands: a chain that combines head or pwd with a git link follows the git layer, while other mixed chains match neither. See docs/adr/0005-read-only-basic-command-layer.md.')
    .volatile(),
  runCodePureExpressions: Schema.boolean()
    .default(true)
    .description('Allow the widened grammar in a top-level run_code program without prompting, under request/auto-edit and as a fast-allow inside the smart pipeline (after the danger list, before the LLM): call-free pure expressions (arithmetic, comparisons, template assembly, literal-index reads), recognized control flow (if / for / while / switch / try with bodies recursively checked the same way), and a written-down list of pure builtin methods (Object.keys, .map/.slice/.sort, JSON.parse, …) whose callbacks are checked recursively — a gated tools.* call stays gated wherever it hides. Turn it off to restore the strict grammar: only tools.* calls, result variables, and returns of trusted values pass. Mirrors readOnlyGitCommands in shape. See docs/adr/0004-run-code-is-a-transport.md.')
    .volatile(),
  smartDenySleep: Schema.boolean()
    .default(true)
    .description('In smart mode, deny a shell command that is a single standalone sleep command without an approval prompt, before the sandbox-escalation check and the five-step pipeline. Commands that also do other things, run in a loop, use sudo, or run through another command still follow the normal flow. Turn it off to let a standalone sleep take the normal smart pipeline. See docs/adr/0006-smart-single-sleep-deny.md.')
    .volatile(),
  sandboxDefaults: Schema.dict(Schema.union(['read-only', 'workspace-write', 'danger-full-access'] as ('read-only' | 'workspace-write' | 'danger-full-access')[]))
    .default({
      request: 'workspace-write',
      'auto-edit': 'workspace-write',
      yolo: 'workspace-write',
    })
    .description('Sandbox policy the plugin writes when switching into each mode. The "off" mode restores the composition default instead.')
    .volatile(),
  askReason: Schema.string()
    .default(DEFAULT_ASK_REASON)
    .description('Template shown in the approval dialog. Placeholders: {tool} (tool name), {mode} (current approval mode), {family} (edit | shell | readonly | other). The default ships bilingual: a zh UI shows the zh variant through the host displayReason channel while the session log keeps the English reason; a custom template displays verbatim (single language), except a smart-mode danger-list hit, whose dialog adds a localized danger prefix and drops the matched pattern. For a PTC program\'s inner tool calls the plugin appends a short argument summary, because the host dialog cannot show those arguments.')
    .volatile(),
  smartProvider: Schema.union([Schema.string().min(1), Schema.const(null)]).default(null)
    .description('LLM provider route for the smart-mode shell classifier. Null inherits the host default-model selection.')
    .volatile(),
  smartModel: Schema.union([Schema.string().min(1), Schema.const(null)]).default(null)
    .description('LLM model id for the smart-mode shell classifier. Null inherits the host default-model selection.')
    .volatile(),
  smartReasoningEffort: Schema.union([Schema.string().min(1), Schema.const(null)]).default(null)
    .description('Reasoning effort for the smart-mode shell classifier call. Null (default) omits the option, so the model\'s own default effort applies. Only meaningful for models that advertise reasoning efforts; an effort the model does not accept fails the call, and the classifier falls back to manual review.')
    .volatile(),
  smartExtraDangerPatterns: Schema.array(Schema.string()).default([])
    .description('Append-only danger regex patterns the smart classifier checks before the LLM. Case-insensitive; compiled at startup.'),
  smartDangerPatterns: Schema.union([Schema.array(Schema.string()), Schema.const(null)]).default(null)
    .description('Replace the built-in 13 danger patterns entirely. Null (default) keeps the built-ins; a non-null array replaces them with the configured set. Use smartExtraDangerPatterns to APPEND without replacing. Deployer-only; not exposed in the settings page.'),
  smartSessionMemory: Schema.boolean().default(true)
    .description('Enable per-session memory that auto-approves a previously-classified shell call within the TTL window.'),
  smartSessionMemoryTtlMs: Schema.number().step(1).min(1).max(2_147_483_647).default(1_800_000)
    .description('TTL for a remembered shell approval, in milliseconds. Default 30 minutes.'),
  smartTimeoutMs: Schema.number().step(1).min(1).max(2_147_483_647).default(15_000)
    .description('Hard timeout for one classifier LLM call, in milliseconds. Any timeout falls back to manual review.'),
  smartClassifierPrompt: Schema.string().min(1).default(DEFAULT_SMART_CLASSIFIER_PROMPT)
    .description('System prompt for the smart classifier. Defaults to the built-in DEFAULT_SMART_CLASSIFIER_PROMPT (verbatim from dsh-auto-approve); any non-empty string overrides.'),
})

/**
 * Get the approval mode for a session from the live in-memory cache.
 * @param session - The session to query.
 * @param defaultMode - The default mode to return if the session never switched.
 * @returns The session's mode, or defaultMode if not set.
 */
export function getApprovalMode(session: Session, defaultMode: ApprovalMode): ApprovalMode {
  return sessionModes.get(session) ?? defaultMode
}

/**
 * Set the approval mode for a session in the live in-memory cache.
 * @param session - The session to update.
 * @param mode - The mode to set.
 */
export function setApprovalMode(session: Session, mode: ApprovalMode): void {
  sessionModes.set(session, mode)
}

/** The subset of a tool execution the PTC argument preview reads. */
export interface PtcPreviewExecution {
  readonly name: string
  readonly arguments: unknown
  /** Set only on a `run_code` program's inner tool dispatch (PTC sub-call). */
  readonly parent?: unknown
}

/** Longest argument summary appended to one PTC sub-call's ask reason. */
const PTC_ARGUMENT_PREVIEW_MAX_CHARS = 200
/** Argument keys whose string value reads better than the whole JSON body. */
const PTC_ARGUMENT_PREVIEW_KEYS = ['command', 'path', 'file_path', 'filePath', 'file'] as const

/**
 * Build the one-line argument summary appended to a PTC sub-call's ask reason.
 *
 * Under the PTC agent preset the host approval dialog cannot show a
 * program's inner-tool arguments: the client detail slot resolves only a
 * top-level tool node's `command` (`ui-chat/.../ApprovalCommand.tsx`), while an
 * inner call is nested in the `run_code` node's sub-calls. A human asked to
 * approve `bash` or `write` therefore needs the command/path in the reason
 * itself. Native calls are untouched: the dialog already shows their arguments,
 * so this returns `undefined` when `exec.parent` is absent.
 *
 * Never adds an exposure surface: the same arguments are already durable in
 * the `tool/ptc-dispatch-start` session event.
 *
 * @param exec - the pending execution (only `name`, `arguments`, `parent` are read).
 * @returns A whitespace-collapsed, length-capped summary, or `undefined` for a native call.
 */
export function ptcArgumentPreview(exec: PtcPreviewExecution): string | undefined {
  if (exec.parent === undefined) return undefined
  const args = exec.arguments
  let text: string | undefined
  if (args !== null && typeof args === 'object' && !Array.isArray(args)) {
    for (const key of PTC_ARGUMENT_PREVIEW_KEYS) {
      const candidate = (args as Record<string, unknown>)[key]
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        text = candidate
        break
      }
    }
  }
  if (text === undefined) {
    try {
      text = JSON.stringify(args)
    } catch {
      text = String(args)
    }
  }
  if (text === undefined) return undefined
  const oneLine = text.replace(/\s+/gu, ' ').trim()
  if (oneLine.length === 0) return undefined
  return oneLine.length <= PTC_ARGUMENT_PREVIEW_MAX_CHARS
    ? oneLine
    : `${oneLine.slice(0, PTC_ARGUMENT_PREVIEW_MAX_CHARS)}…`
}

/**
 * Append a PTC sub-call's argument preview to an ask reason.
 * @param reason - the reason the gate already built.
 * @param exec - the pending execution.
 * @returns The same reason for native calls; the annotated reason for PTC sub-calls.
 */
export function withPtcArgumentPreview(reason: string, exec: PtcPreviewExecution): string {
  const preview = ptcArgumentPreview(exec)
  return preview === undefined ? reason : `${reason} [args: ${preview}]`
}

// PTC 顶层 run_code 的代码结构闸门（详见 src/run-code-gate.ts 与 ADR 0004）：
// 严格语法（纯 tools.* 程序）总是放行交给子调用；宽语法（无调用的纯表达式）
// 由 runCodePureExpressions 开关控制；其余 ask 并附 [code: …] 摘要。
export {
  runCodeGateAllows,
  runCodeGateVerdict,
  runCodeProgramFromArguments,
  runCodePreview,
  RUN_CODE_PREVIEW_MAX_CHARS,
  type RunCodeGateVerdict,
} from './run-code-gate.js'

export function apply(ctx: Context, config: VolatileConfig): void {
  // 打包的 shell 写法 skill：注册进会话 skill 目录，随插件卸载/停用反注册。
  // 内容与注册逻辑见 src/approval-skill.ts；注册失败只跳过，不影响插件启动。
  registerApprovalShellSkill(ctx)

  // 本插件自带 settings.section 页面（见 src/client），`auto: false` 抑制 settings
  // 服务为 volatile Config 自动生成页面（rc.2 官方范式，ui-chat/ui-theme 同款）。
  ctx.inject(['settings'], (child) => { child.effect(() => child.settings.configure({ auto: false }, ctx.fiber)) })

  // Live settings thunk：volatile 引用由运行时随 profile user 层更新，每次调用
  // 从 `config.<field>.get()` 装配一张纯快照，让设置页编辑在下一次
  // `tools/pre-execute` 就生效（无需重启）。数组/对象字段展开拷贝，剥离
  // `VolatileSnapshot` 的 readonly 包装；下游调用点读到的仍是普通 Config。
  const cfgThunk = (): Config => ({
    default: config.default,
    editTools: [...config.editTools.get()],
    shellTools: [...config.shellTools.get()],
    readOnlyTools: [...config.readOnlyTools.get()],
    autoAllowTools: [...config.autoAllowTools.get()],
    unclassified: config.unclassified,
    readOnlyGitCommands: config.readOnlyGitCommands.get(),
    readOnlyCommands: config.readOnlyCommands.get(),
    runCodePureExpressions: config.runCodePureExpressions.get(),
    smartDenySleep: config.smartDenySleep.get(),
    sandboxDefaults: { ...config.sandboxDefaults.get() },
    askReason: config.askReason.get(),
    smartProvider: config.smartProvider.get(),
    smartModel: config.smartModel.get(),
    smartReasoningEffort: config.smartReasoningEffort.get(),
    smartExtraDangerPatterns: config.smartExtraDangerPatterns,
    smartDangerPatterns: config.smartDangerPatterns,
    smartSessionMemory: config.smartSessionMemory,
    smartSessionMemoryTtlMs: config.smartSessionMemoryTtlMs,
    smartTimeoutMs: config.smartTimeoutMs,
    smartClassifierPrompt: config.smartClassifierPrompt,
  })

  // 组合默认 sandbox：无 session 覆盖时沙箱旋钮应落回的值（off 联动写回它）。
  // 使用 ctx.get() 而不是 inject 声明，避免fiber启动依赖
  //
  // DSH 0.1.2-alpha.3 起 `effectiveSandboxMode(events)` 从
  // `@deepseek-ai/dsh-sandbox-policy` 导出中移除（迁到 session-projection 单元）；
  // "session 最后一个 sandbox/mode" 现在走 `ctx.sandboxPolicy.overrideOf(session)`，
  // 语义等价：取该 session 日志里最后一个 `sandbox/mode` 事件，没有则 undefined。
  // 0.1.5 起 `SandboxPolicyService` 在 `@deepseek-ai/dsh-sandbox-policy` 顶层导出，
  // 这里直接用正式类型，不再 `as` cast —— 签名漂移会在 typecheck 阶段被捕获。
  const sandboxPolicy: SandboxPolicyService | undefined = ctx.get('sandboxPolicy')
  const shell = ctx.get('shell') as { sandboxMode?: string } | undefined
  const compositionDefaultSandbox = sandboxPolicy?.defaultMode ?? shell?.sandboxMode ?? 'workspace-write'

  // Durable per-session mode lives in an optional storage domain; the
  // in-memory WeakMap remains the live override. A stored record is the
  // fallback for a session this process has not switched yet (e.g. after a
  // DSH restart), and an unknown stored value falls back to the default.
  const modeStore = createApprovalModeStore(ctx)
  const storedModeOf = (session: Session): ApprovalMode | undefined => {
    const raw = modeStore.read(session.id)
    if (raw === undefined) return undefined
    return (APPROVAL_MODES as readonly string[]).includes(raw) ? raw as ApprovalMode : undefined
  }
  const effectiveMode = (session: Session): ApprovalMode =>
    getApprovalMode(session, storedModeOf(session) ?? cfgThunk().default ?? 'off')

  // One-shot cleanup for mode records whose session no longer exists in
  // either the durable session store or the live session list. The mode keys
  // are snapshotted before listing sessions so a mode written for a session
  // created during the listing is never mistaken for stale.
  let cleanupStarted = false
  const pruneStaleModes = async (persistence: SessionPersistence, sessionStore: SessionStore): Promise<void> => {
    const stored = await modeStore.keys()
    if (stored.length === 0) return
    let liveIds: Set<string>
    try {
      const persisted = await persistence.list()
      const active = sessionStore.list()
      liveIds = new Set<string>()
      for (const snapshot of persisted) liveIds.add(snapshot.header.id)
      for (const session of active) liveIds.add(session.id)
    } catch (error) {
      ctx.logger.warn(`dsh-user-approval-mode: skipping stale mode cleanup; failed to list sessions: ${String(error)}`)
      return
    }
    const stale = stored.filter((sessionId) => !liveIds.has(sessionId))
    if (stale.length === 0) return
    try {
      await modeStore.deleteMany(stale)
    } catch (error) {
      ctx.logger.warn(`dsh-user-approval-mode: failed to prune stale mode records: ${String(error)}`)
    }
  }

  // Wait for all three services, open the mode domain, then run the cleanup
  // in a child fiber. The promise is owned by that fiber, so plugin apply and
  // the tool gate are never blocked by the background scan.
  ctx.inject(['storageDomain', 'sessionPersistence', 'sessions'], async (scope) => {
    if (cleanupStarted) return
    cleanupStarted = true
    const persistence = scope.get('sessionPersistence')
    const sessionStore = scope.get('sessions')
    if (persistence === undefined || sessionStore === undefined) return
    await pruneStaleModes(persistence, sessionStore)
  })

  const familyOf = (toolName: string): ToolFamily => {
    const cfg = cfgThunk()
    if (cfg.editTools?.includes(toolName)) return 'edit'
    if (cfg.shellTools?.includes(toolName)) return 'shell'
    if (cfg.readOnlyTools?.includes(toolName)) return 'readonly'
    return 'other'
  }

  const needsAsk = (mode: ApprovalMode, family: ToolFamily): boolean => {
    const unclassified = cfgThunk().unclassified ?? 'ask'
    if (mode === 'request') return family === 'edit' || family === 'shell' || (family === 'other' && unclassified === 'ask')
    if (mode === 'auto-edit') return family === 'shell' || (family === 'other' && unclassified === 'ask')
    if (mode === 'smart') return family === 'other' && unclassified === 'ask'
    return false // off / yolo：全放行
  }

  // 组装 ask 决定。默认模板双语：en 版进日志与英文 UI，zh 版只作弹窗展示
  // （宿主 displayReason 通道，0.2.1-rc.2 起支持；更旧宿主忽略该字段、退回英文
  // reason）。自定义模板平时单语原样展示；smart 危险清单命中时也生成中英展示版，
  // 让危险前缀跟随界面语言，并去掉 `[smart: pattern=…]` 正则原文（日志 reason
  // 仍保留）。`[args: …]` / `[code: …]` 后缀对两个语言版本同样生效。
  const askDecision = (
    exec: PtcPreviewExecution,
    mode: ApprovalMode,
    family: ToolFamily,
    smartDetail?: string,
    programPreview?: string,
    danger = false,
  ): { kind: 'ask'; reason: string; displayReason?: { en: string; zh: string } } => {
    const smartSuffix = smartDetail === undefined ? '' : ` [smart: ${smartDetail}]`
    const programSuffix = programPreview === undefined ? '' : ` [code: ${programPreview}]`
    const suffix = smartSuffix + programSuffix
    const displaySuffix = (danger ? '' : smartSuffix) + programSuffix
    const prefixEn = danger ? DANGER_PREFIX_EN : ''
    const prefixZh = danger ? DANGER_PREFIX_ZH : ''
    const custom = cfgThunk().askReason
    if (custom !== undefined && custom !== DEFAULT_ASK_REASON) {
      const title = fillAskTemplate(custom, exec.name, mode, family)
      const reason = withPtcArgumentPreview(title + suffix, exec)
      if (!danger) return { kind: 'ask', reason }
      return {
        kind: 'ask',
        reason,
        displayReason: {
          en: withPtcArgumentPreview(prefixEn + title + displaySuffix, exec),
          zh: withPtcArgumentPreview(prefixZh + title + displaySuffix, exec),
        },
      }
    }
    const enTitle = fillAskTemplate(DEFAULT_ASK_REASON, exec.name, mode, family)
    const reason = withPtcArgumentPreview(enTitle + suffix, exec)
    return {
      kind: 'ask',
      reason,
      displayReason: {
        en: withPtcArgumentPreview(prefixEn + enTitle + displaySuffix, exec),
        zh: withPtcArgumentPreview(prefixZh + fillAskTemplate(DEFAULT_ASK_REASON_ZH, exec.name, mode, family) + displaySuffix, exec),
      },
    }
  }

  // Logger helper for smart-mode decisions. Wrapped in try/catch because a
  // broken logger must never change an approval outcome (mirrors the
  // safety posture of `dsh-auto-approve`'s `logDecision`). The plugin tag
  // and `ask|allow|deny` vocabulary match the gate's public decision kinds so
  // deployers can grep the dsh log for every prompt the smart classifier
  // produced.
  const logSmartDecision = (decision: 'ask' | 'allow' | 'deny', detail: string): void => {
    try {
      ctx.logger.info(`[dsh-user-approval[smart]] decision=${decision} ${detail}`)
    } catch {
      // Swallow logger failures; the decision has already been computed.
    }
  }

  // Model suffix appended to a classification decision line when the LLM
  // classifier actually ran. The selection rides the evaluator verdict, so
  // each classification produces exactly one log line with the effective
  // model id (including host-default inheritance).
  const modelSuffix = (selection?: { provider: string; model: string; reasoningEffort?: string }): string =>
    selection === undefined
      ? ''
      : ` model=${selection.model} provider=${selection.provider}`
        + (selection.reasoningEffort === undefined ? '' : ` effort=${selection.reasoningEffort}`)

  // Logger for the read-only command fast-path. Same posture as
  // `logSmartDecision` (a broken logger must never change an outcome), but a
  // distinct tag so it is greppable on its own and does not disturb the
  // existing `[dsh-user-approval[smart]]` decision lines.
  const logReadOnlyGitAllow = (label: string): void => {
    try {
      ctx.logger.info(`[dsh-user-approval[read-only-git]] decision=allow detail=${label}`)
    } catch {
      // Swallow logger failures; the decision has already been computed.
    }
  }

  // Logger for the read-only basic-command fast-path. Same posture and
  // greppability convention as the git fast-path logger.
  const logReadOnlyCommandAllow = (label: string): void => {
    try {
      ctx.logger.info(`[dsh-user-approval[read-only-commands]] decision=allow detail=${label}`)
    } catch {
      // Swallow logger failures; the decision has already been computed.
    }
  }

  // Logger for the run_code evidence splitter (smart mode, LLM evidence
  // only): one greppable line per strip / abort decision, same posture
  // and convention as the fast-path loggers it mirrors.
  const logRunCodeStrip = (message: string): void => {
    try {
      ctx.logger.info(message)
    } catch {
      // Swallow logger failures; the split has already happened.
    }
  }

  // Logger for the run_code code-structure gate's allow path (request /
  // auto-edit verdict allows and the smart fast-allow). Same posture and
  // greppability convention as the read-only git fast-path it mirrors.
  const logRunCodeAllow = (detail: string): void => {
    try {
      ctx.logger.info(`[dsh-user-approval[run-code-gate]] decision=allow detail=${detail}`)
    } catch {
      // Swallow logger failures; the decision has already been computed.
    }
  }

  // ── Smart-mode evaluator lifecycle ────────────────────────────────────────
  // The classifier is only useful when smart mode is in play, but the
  // evaluator state (compiled patterns, session memory, AbortController)
  // is cheap to keep alive regardless. Plugin unload aborts in-flight
  // LLM calls via `lifetimeSignal` and drains the active set.
  const lifetimeController = new AbortController()
  const lifetimeSignal = lifetimeController.signal
  const smartMemory: SmartSessionMemory = createSmartSessionMemory(1_800_000)
  const activeEvaluations = new Set<Promise<unknown>>()

  const smartEvaluator = (exec: { name: string; arguments: unknown }, session: Session) => {
    const cfg = cfgThunk()
    const smartCfg: SmartEvaluatorConfig = {
      smartExtraDangerPatterns: cfg.smartExtraDangerPatterns ?? [],
      smartDangerPatterns: cfg.smartDangerPatterns ?? null,
      smartSessionMemory: cfg.smartSessionMemory ?? true,
      smartSessionMemoryTtlMs: cfg.smartSessionMemoryTtlMs ?? 1_800_000,
      smartTimeoutMs: cfg.smartTimeoutMs ?? 15_000,
      smartClassifierPrompt: cfg.smartClassifierPrompt ?? DEFAULT_SMART_CLASSIFIER_PROMPT,
      smartProvider: cfg.smartProvider ?? null,
      smartModel: cfg.smartModel ?? null,
      smartReasoningEffort: cfg.smartReasoningEffort ?? null,
      readOnlyGitCommands: cfg.readOnlyGitCommands ?? true,
      readOnlyCommands: cfg.readOnlyCommands ?? true,
      runCodePureExpressions: cfg.runCodePureExpressions ?? true,
    }
    const patterns = compileSmartDangerPatterns(smartCfg.smartDangerPatterns, smartCfg.smartExtraDangerPatterns)
    // Cast to our narrower `SmartLlmService` — the host's LlmRuntime.stream
    // signature is structurally compatible, but TypeScript's `messages` is
    // mutable there and `readonly` here. We never mutate downstream.
    const llm = ctx.get('llm') as SmartLlmService | undefined
    const defaultModel = ctx.get('agentDefaultModel')
    const task = createSmartShellEvaluator({
      config: smartCfg,
      patterns,
      llm,
      defaultModel,
      memory: smartMemory,
      lifetimeSignal,
      log: logRunCodeStrip,
    })(exec, session)
    const tracked = Promise.resolve().then(() => task).finally(() => activeEvaluations.delete(tracked))
    activeEvaluations.add(tracked)
    return tracked
  }

  ctx.effect(() => {
    return async () => {
      // Plugin unload: stop new classifications, wait for in-flight ones,
      // then drop the per-session memory. After this returns the resolver
      // sees `lifetimeSignal.aborted === true` and short-circuits to ask.
      lifetimeController.abort(new Error('dsh-user-approval-mode[smart]: plugin unloaded'))
      await Promise.allSettled([...activeEvaluations])
    }
  }, 'dsh-user-approval-mode[smart]: drain in-flight classifiers')

  // ── 闸：每个工具调用分发前裁决 ─────────────────────────────────────────
  // 先 next() 取下游裁决再决定：下游 deny/ask 保持，只有下游 allow 且本模式
  // 要求弹时才升级为 ask；off/yolo 原样放行（= 官方原版）。
  // Smart 模式下 shell 族在闸里额外走 5 步裁决（详见 smart-classifier.ts）。
  ctx.on('tools/pre-execute', async (exec, next) => {
    const decision = await next()
    if (decision.kind !== 'allow') return decision
    const agent = exec.agent
    if (agent === undefined) return decision
    // A restored session's stored mode must be visible before the decision.
    await modeStore.ready
    // 在裁决点重新读取最新 settings，而不是 apply() 启动时的快照。
    const cfg = cfgThunk()
    const mode = effectiveMode(agent.session)

    // ── PTC 顶层 run_code：按代码结构分类，不看身份 ──────────────────────
    // run_code 仍在 autoAllowTools；分类插在「自动放行」返回之前，所以只
    // 影响顶层调用（子调用带 parent，不进这里）。把它从名单删掉则本分支
    // 失效，退回「每个程序弹一次」的逃生舱（family=other）。
    if (exec.name === 'run_code' && exec.parent === undefined && cfg.autoAllowTools?.includes('run_code')) {
      const code = runCodeProgramFromArguments(exec.arguments)
      const preview = code === undefined ? undefined : runCodePreview(code)
      if (mode === 'smart') {
        // 五步流水线，code 作为 command（危险清单 → 代码结构快放 → 只读 git /
        // 基础命令快路径 → 会话记忆 → LLM → 兜底），与 shell 同构；危险清单先于快放，
        // 部署方 pattern 不可被白名单绕过；smart 不是硬边界。
        const verdict = await smartEvaluator(exec, agent.session)
        if (verdict.kind === 'allow') {
          if (verdict.source === 'read-only-git') {
            logReadOnlyGitAllow(verdict.label)
            return { kind: 'allow' }
          }
          if (verdict.source === 'read-only-commands') {
            logReadOnlyCommandAllow(verdict.label)
            return { kind: 'allow' }
          }
          if (verdict.source === 'run-code-gate') {
            logRunCodeAllow(verdict.label)
            return { kind: 'allow' }
          }
          logSmartDecision('allow', `detail=${verdict.source}${modelSuffix(verdict.selection)}`)
          return { kind: 'allow' }
        }
        logSmartDecision('ask', `detail=${verdict.detail}${modelSuffix(verdict.selection)}`)
        return askDecision(exec, mode, familyOf(exec.name), verdict.detail, preview, verdict.danger === true)
      }
      if (mode === 'request' || mode === 'auto-edit') {
        // 语法闸门：严格语法（纯 tools.* 程序）放行交给子调用闸门；宽语法
        // （纯表达式 + 受识别控制流 + 白名单方法，回调递归检查）由
        // runCodePureExpressions 开关控制；其余（含解析失败、不可读的 code）
        // 一律 ask，弹窗带 [code: …] 单行摘要。
        if (code !== undefined) {
          const verdict = runCodeGateVerdict(code)
          if (runCodeGateAllows(verdict, cfg.runCodePureExpressions !== false)) {
            logRunCodeAllow(verdict)
            return decision
          }
        }
        return askDecision(exec, mode, familyOf(exec.name), undefined, preview)
      }
      // yolo / off：不查，原样放行。
      return decision
    }
    if (cfg.autoAllowTools?.includes(exec.name)) return decision
    const family = familyOf(exec.name)
    if (family === 'readonly') return decision

    // 只读命令快路径（git 层与基础命令层；含用 && / ; / | 串起来的链与 echo
    // 装饰行）：只在 shell 族本来会被拦的两个模式下有意义。
    // off / yolo 必须原样返回下游 decision（不重建对象、不写日志）；
    // smart 在 evaluator 内自行处理（见 docs/adr/0003 与 0005）。
    const shellWouldAsk = mode === 'request' || mode === 'auto-edit'
    const commandText = shellWouldAsk && family === 'shell'
      ? commandFromArguments(exec.arguments)
      : undefined
    const gitLabel = shellWouldAsk && family === 'shell' && cfg.readOnlyGitCommands !== false
      ? matchReadOnlyGitCommand(commandText)
      : undefined
    const basicLabel = shellWouldAsk && family === 'shell' && cfg.readOnlyCommands !== false
      ? matchReadOnlyCommand(commandText)
      : undefined

    // Smart 模式 + shell 族：先做提权拦截，再走裁决流水线（危险清单
    // → 只读 git / 基础命令快路径 → 会话记忆 → LLM 分类器 → fail-safe）。提权强制
    // ask，分类器与快路径都不会代决 sandbox 升级——即使下游 preset 配成
    // auto-allow。
    if (mode === 'smart' && family === 'shell') {
      // 单条独立 sleep 的硬拒绝（smartDenySleep，默认开）：排在提权检查与
      // 五步流水线之前，因此也不会进入危险清单、快路径、会话记忆或 LLM；
      // 返回普通 deny（不带 info / ApprovalError / APPROVAL_REJECTED），
      // 不触发拒绝策略停轮。链、包装、循环等形态不命中，继续走下面流程。
      if (cfg.smartDenySleep !== false && isSingleSleepCommand(commandFromArguments(exec.arguments))) {
        logSmartDecision('deny', 'detail=single-sleep')
        return {
          kind: 'deny',
          reason: 'Standalone sleep commands are denied. Use job_output to wait for a background job, wait_agent to wait for subagents, or continue with other work.',
        }
      }
      const escalation = getSandboxEscalation(exec.arguments)
      if (escalation !== undefined) {
        const effective = currentSandboxFor(
          sandboxPolicy?.overrideOf(agent.session),
          compositionDefaultSandbox as SandboxMode | undefined,
        )
        if (isSandboxEscalation(escalation.requested, effective)) {
          logSmartDecision('ask', `detail=sandbox-escalation ${effective}->${escalation.requested}`)
          // 提权文案同样双语：en 进日志，zh 仅作弹窗展示（与 askDecision 同一通道）。
          const escalationReason = withPtcArgumentPreview(
            `sandbox escalation ${effective} → ${escalation.requested} needs user confirmation (${escalation.justification})`,
            exec,
          )
          return {
            kind: 'ask',
            reason: escalationReason,
            displayReason: {
              en: escalationReason,
              zh: withPtcArgumentPreview(
                `sandbox 升级 ${effective} → ${escalation.requested}，需用户确认（${escalation.justification}）`,
                exec,
              ),
            },
          }
        }
      }
      const verdict = await smartEvaluator(exec, agent.session)
      if (verdict.kind === 'allow') {
        if (verdict.source === 'read-only-git') {
          logReadOnlyGitAllow(verdict.label)
          return { kind: 'allow' }
        }
        if (verdict.source === 'read-only-commands') {
          logReadOnlyCommandAllow(verdict.label)
          return { kind: 'allow' }
        }
        if (verdict.source === 'run-code-gate') {
          // 防御分支：shell 族调用不会返回该 source（快放只对 run_code 生效），
          // 但类型联合要求穷尽；万一上游改动语义，行为与 read-only-git 一致。
          logRunCodeAllow(verdict.label)
          return { kind: 'allow' }
        }
        logSmartDecision('allow', `detail=${verdict.source}${modelSuffix(verdict.selection)}`)
        return { kind: 'allow' }
      }
      logSmartDecision('ask', `detail=${verdict.detail}${modelSuffix(verdict.selection)}`)
      return askDecision(exec, mode, family, verdict.detail, undefined, verdict.danger === true)
    }

    if (gitLabel !== undefined) {
      logReadOnlyGitAllow(gitLabel)
      return { kind: 'allow' }
    }

    if (basicLabel !== undefined) {
      logReadOnlyCommandAllow(basicLabel)
      return { kind: 'allow' }
    }

    if (!needsAsk(mode, family)) return decision
    return askDecision(exec, mode, family)
  })

  // ── 切换：写 mode + 联动写 sandbox ───────────────────────────────────────
  // Permission-presets (sibling @deepseek-ai/dsh-* package) bundles
  // (sandbox, approval-policy) into named presets. When mounted, a
  // manual preset pick (e.g. user picked `danger-full-access`) leaves an
  // `approval/policy: never` in the session log; switching our approval
  // mode rewrites the sandbox to `workspace-write`, leaving the pair
  // mismatched → permission-presets' derive falls back to `custom`.
  //
  // For non-off modes we delegate the bundle write to permission-presets
  // when a matching preset exists; the off mode keeps direct sandbox
  // writes (no preset bundle — off is "I don't care about presets").
  //
  // The service handle is resolved LAZILY at every applyMode call,
  // not captured at apply() time: cordis does not guarantee that
  // dsh-permission-presets has finished mounting before our plugin's
  // `apply()` runs, and a top-level `ctx.get()` would freeze `undefined`
  // for the rest of this plugin's lifetime.
  const applyModeSandboxChange = (session: Session, mode: ApprovalMode, sandbox: SandboxMode): void => {
    if (mode === 'off') {
      setSandboxMode(session, sandbox)
      return
    }
    // 0.1.5 起 `PermissionPresetService` 在 `@deepseek-ai/dsh-permission-presets`
    // 顶层导出（`packages/interaction/permission-presets/src/index.ts:162`），
    // 用正式类型替换本地结构接口；签名漂移会被 typecheck 捕获，运行时不再裸调。
    const permissionPresets: PermissionPresetService | undefined = ctx.get('permissionPresets')
    const presetName = findAskPresetForSandbox(permissionPresets, sandbox)
    if (presetName !== undefined && permissionPresets !== undefined) {
      permissionPresets.set(session, presetName)
      return
    }
    // No matching preset (permission-presets missing or sandbox doesn't
    // pair with `ask` in any preset — e.g. user customized
    // sandboxDefaults.smart to `read-only`). Fall back to writing
    // sandbox alone; the approval-policy may then be in any state the
    // user left it. The orphan state is the deployer's call.
    setSandboxMode(session, sandbox)
  }

  const applyMode = async (session: Session, mode: ApprovalMode): Promise<{ previous: ApprovalMode; sandboxChanged: boolean }> => {
    const previous = effectiveMode(session)
    // Persist before mutating live state: a failed write leaves the mode and
    // sandbox untouched, and the command reports the failure.
    await modeStore.write(session.id, mode)
    setApprovalMode(session, mode)
    const sandboxDefaults = cfgThunk().sandboxDefaults ?? { request: 'workspace-write', 'auto-edit': 'workspace-write', smart: 'workspace-write', yolo: 'workspace-write' }
    const sandbox = mode === 'off'
      ? compositionDefaultSandbox
      : (sandboxDefaults[mode as 'request' | 'auto-edit' | 'smart' | 'yolo'] ?? 'workspace-write')
    const sandboxChanged = sandboxPolicy?.overrideOf(session) !== sandbox
    if (sandboxChanged) applyModeSandboxChange(session, mode, sandbox as SandboxMode)
    return { previous, sandboxChanged }
  }

  ctx.inject(['commands'], (commandCtx) => {
    commandCtx.commands.register({
      name: 'approval-mode',
      description: 'Switch the approval mode (request | auto-edit | smart | yolo | off)',
      input: { hint: '<mode>' },
      handler: async ({ agent, rawInput }) => {
        await modeStore.ready
        const trimmed = rawInput.trim()
        if (trimmed === '') {
          return { kind: 'success', text: `current approval mode: ${effectiveMode(agent.session)} (available: ${APPROVAL_MODES.join(', ')})` }
        }
        const mode = trimmed as ApprovalMode
        if (!APPROVAL_MODES.includes(mode)) {
          return { kind: 'error', text: `unknown approval mode "${mode}" (available: ${APPROVAL_MODES.join(', ')})` }
        }
        try {
          await applyMode(agent.session, mode)
        } catch (error) {
          ctx.logger.warn(`dsh-user-approval-mode: failed to switch approval mode: ${String(error)}`)
          return { kind: 'error', text: `failed to switch approval mode to ${mode}: ${error instanceof Error ? error.message : String(error)}` }
        }
        return { kind: 'success', text: `approval mode switched to ${mode}` }
      }
    })
  })
}
