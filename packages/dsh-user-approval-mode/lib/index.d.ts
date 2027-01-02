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
import type { Context, Volatile } from '@deepseek-ai/cordis';
import Schema from '@deepseek-ai/schemastery';
import type { Session } from '@deepseek-ai/dsh-session';
import type { SandboxMode } from '@deepseek-ai/dsh-sandbox';
import { type SmartDefaultModelService } from './smart-classifier.js';
declare module '@deepseek-ai/cordis' {
    interface Context {
        shell?: {
            sandboxMode?: SandboxMode;
        };
        /** Optional default-model selection service exposed by some hosts. The
         *  smart classifier falls back to its `currentSelection()` when the user
         *  left the provider/model fields blank in the settings page. */
        agentDefaultModel?: SmartDefaultModelService;
    }
}
export declare const name = "dsh-user-approval";
/** 审批模式闭值。`ask` 留给 approval policy，这里不用。 */
export type ApprovalMode = 'request' | 'auto-edit' | 'smart' | 'yolo' | 'off';
/** 每个可切换的 ApprovalMode，用于校验与广告。 */
export declare const APPROVAL_MODES: readonly ApprovalMode[];
/**
 * 默认审批文案（en）。弹窗卡片自身已带「等待审批」状态条与允许/拒绝按钮，
 * 标题只需回答「谁、为何触发弹窗」：工具名、工具族、当前模式。短格式也把
 * smart/PTC 追加后缀（`[smart: …]` / `[args: …]`）对标题区的挤压降到最低。
 */
export declare const DEFAULT_ASK_REASON = "[{family}] Tool: {tool} | Mode: {mode}";
/**
 * 默认审批文案的 zh 展示版。经宿主 `displayReason` 通道按 UI 语言选用
 * （0.2.1-rc.2 起支持，即本插件 peerDependencies 下限），会话日志仍记英文
 * `reason`。自定义 `askReason` 平时单语原样展示；smart 危险清单命中时也生成
 * 双语展示版，让危险前缀跟随界面语言。
 */
export declare const DEFAULT_ASK_REASON_ZH = "[{family}] \u5DE5\u5177: {tool} | \u6A21\u5F0F: {mode}";
/**
 * 填充审批文案模板的 `{tool}` / `{mode}` / `{family}` 占位符。
 * `replaceAll`：模板中重复出现的占位符保持一致。
 */
export declare function fillAskTemplate(template: string, tool: string, mode: string, family: string): string;
/** 插件配置。全部带默认值，部署方可在 cordis.yml 覆盖。 */
export interface Config {
    /** 新会话的默认模式；`approval/mode` 事件缺席时即此值。默认 `off`。 */
    default?: ApprovalMode;
    /** 编辑族工具名（默认 write/edit/str_replace_editor/update_goal/create_worktree/office_convert/office_recalculate）。 */
    editTools?: string[];
    /** shell 族工具名（默认 bash/pwsh 及原始变体）。 */
    shellTools?: string[];
    /** 只读工具名（默认 read/glob/grep/read_image/list_directory/todo_write + list_subagent_models/schedule_list/schedule_view/working_directory/list_agents/job_list/get_goal/office_render）；任何模式下免审。 */
    readOnlyTools?: string[];
    /** 永远免审的控制/编排工具（默认 ask_user_question/exit_plan_mode + job_output/skill/subagent/subagent_fork/present/wait_agent/send_message/job_kill + team_task 四件套 + run_code + timeline 插件的 5 个 timeline_* 工具 + dsh-mnemon 的 17 个 mnemon_* 工具）。注意 run_code 例外：PTC 顶层调用按程序代码结构分类（纯 tools.* 子调用放行，其余 ask），见 ADR 0004。 */
    autoAllowTools?: string[];
    /** 未分类工具的策略：`ask`（默认，fail-safe）或 `allow`。 */
    unclassified?: 'ask' | 'allow';
    /** 只读 git 命令免审快路径的开关（默认 true，设置页可改）。严格解析后的
     *  只读 git 调用或只读 git 链（链中可含 `echo`、`head` 或 `pwd` 环节）在
     *  request/auto-edit/smart 下免审；关闭则恢复「shell 一律弹窗」。纯 `pwd`
     *  链仍由 `readOnlyCommands` 控制。 */
    readOnlyGitCommands?: boolean;
    /** 只读基础命令免审快路径的开关（默认 true，设置页可改）。严格解析后的
     *  `pwd` / `ls` / `find` / `wc` / `grep` / `head`（以及链中的 `echo` 段）在
     *  request/auto-edit/smart 下免审；与 git 层独立，关闭则恢复「shell 一律弹窗」。 */
    readOnlyCommands?: boolean;
    /** PTC 顶层 run_code 宽语法开关（默认 true，设置页可改）：放行三类语句——
     *  无调用的纯表达式（算术/比较/模板拼接）、受识别的控制流（if/for/while/
     *  switch/try，体递归套用同一语法）、白名单内建方法（map/slice/sort/
     *  JSON.parse 等，回调体同样递归检查）。关闭则恢复严格语法——只有
     *  tools.* 调用、接结果变量与受信值 return 免弹。对应 run-code-gate 的
     *  tools-and-pure / pure 两类 verdict。 */
    runCodePureExpressions?: boolean;
    /** smart 模式下拦截单条独立 `sleep` 命令的开关（默认 true，设置页可改）。
     *  命中时闸门在 sandbox 提权与五步流水线之前直接返回 deny，不弹审批、
     *  不调模型；只检查整条命令只有一条 sleep 的形态，链、包装、循环仍走原流程。 */
    smartDenySleep?: boolean;
    /** 切到各模式时联动写入的 sandbox 默认；`off` 写组合默认。 */
    sandboxDefaults?: Partial<Record<'request' | 'auto-edit' | 'smart' | 'yolo', 'read-only' | 'workspace-write' | 'danger-full-access'>>;
    /** 审批 ask 的 reason 模板，支持 {tool}/{mode}/{family} 插值。缺省走内置双语模板：zh UI 显示中文版，日志记英文。 */
    askReason?: string;
    /** Smart 分类器使用的 LLM provider。null = 继承 host 默认。 */
    smartProvider?: string | null;
    /** Smart 分类器使用的 LLM model。null = 继承 host 默认。 */
    smartModel?: string | null;
    /** Smart 分类器调用的 reasoning 档位。null = 不传该选项，由模型自身默认档位决定。 */
    smartReasoningEffort?: string | null;
    /** 追加到内置 13 条危险清单之后的正则；命中直接转人工。 */
    smartExtraDangerPatterns?: string[];
    /** 整组替换内置 13 条危险清单。`null`（默认）保留内置；非 null 数组完全替换。 */
    smartDangerPatterns?: string[] | null;
    /** 是否启用会话记忆（同 session 内同命令 TTL 内自动放行）。 */
    smartSessionMemory?: boolean;
    /** 会话记忆 TTL（毫秒），默认 30 分钟。 */
    smartSessionMemoryTtlMs?: number;
    /** 单次 LLM 分类调用的超时（毫秒），默认 15 秒。 */
    smartTimeoutMs?: number;
    /** 分类器系统提示词；非空字符串覆盖内置 prompt。 */
    smartClassifierPrompt?: string;
}
/**
 * 运行时 Config：12 个设置页可编辑字段包在 `Volatile<T>` 引用里（live，随 profile
 * user 层更新），其余 8 个部署方-only 字段为启动时定值的普通值。类型镜像
 * `Config` schema（含 `.volatile()` 链）的校验输出，apply 按此形状读配置。
 */
export interface VolatileConfig {
    default: ApprovalMode;
    editTools: Volatile<string[]>;
    shellTools: Volatile<string[]>;
    readOnlyTools: Volatile<string[]>;
    autoAllowTools: Volatile<string[]>;
    unclassified: 'ask' | 'allow';
    readOnlyGitCommands: Volatile<boolean>;
    readOnlyCommands: Volatile<boolean>;
    runCodePureExpressions: Volatile<boolean>;
    smartDenySleep: Volatile<boolean>;
    sandboxDefaults: Volatile<Partial<Record<'request' | 'auto-edit' | 'smart' | 'yolo', 'read-only' | 'workspace-write' | 'danger-full-access'>>>;
    askReason: Volatile<string>;
    smartProvider: Volatile<string | null>;
    smartModel: Volatile<string | null>;
    smartReasoningEffort: Volatile<string | null>;
    smartExtraDangerPatterns: string[];
    smartDangerPatterns: string[] | null;
    smartSessionMemory: boolean;
    smartSessionMemoryTtlMs: number;
    smartTimeoutMs: number;
    smartClassifierPrompt: string;
}
export declare const Config: Schema<Config, VolatileConfig>;
/**
 * Get the approval mode for a session from the live in-memory cache.
 * @param session - The session to query.
 * @param defaultMode - The default mode to return if the session never switched.
 * @returns The session's mode, or defaultMode if not set.
 */
export declare function getApprovalMode(session: Session, defaultMode: ApprovalMode): ApprovalMode;
/**
 * Set the approval mode for a session in the live in-memory cache.
 * @param session - The session to update.
 * @param mode - The mode to set.
 */
export declare function setApprovalMode(session: Session, mode: ApprovalMode): void;
/** The subset of a tool execution the PTC argument preview reads. */
export interface PtcPreviewExecution {
    readonly name: string;
    readonly arguments: unknown;
    /** Set only on a `run_code` program's inner tool dispatch (PTC sub-call). */
    readonly parent?: unknown;
}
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
export declare function ptcArgumentPreview(exec: PtcPreviewExecution): string | undefined;
/**
 * Append a PTC sub-call's argument preview to an ask reason.
 * @param reason - the reason the gate already built.
 * @param exec - the pending execution.
 * @returns The same reason for native calls; the annotated reason for PTC sub-calls.
 */
export declare function withPtcArgumentPreview(reason: string, exec: PtcPreviewExecution): string;
export { runCodeGateAllows, runCodeGateVerdict, runCodeProgramFromArguments, runCodePreview, RUN_CODE_PREVIEW_MAX_CHARS, type RunCodeGateVerdict, } from './run-code-gate.js';
export declare function apply(ctx: Context, config: VolatileConfig): void;
//# sourceMappingURL=index.d.ts.map