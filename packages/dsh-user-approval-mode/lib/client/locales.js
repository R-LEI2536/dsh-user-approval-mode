/**
 * Approval mode locales.
 *
 * Two namespaces:
 * - `approval` — chip copy (composer toolbar).
 * - `approval-page` — settings page copy (sidebar section + sub-sections +
 *   field labels + CSV-input placeholder + reset button).
 */
export const en = {
    'label': 'Approval',
    'mode.off': 'Off',
    'mode.request': 'Request',
    'mode.auto-edit': 'Auto-edit',
    'mode.smart': 'Smart',
    'mode.yolo': 'Yolo',
};
export const zh = {
    'label': '审批',
    'mode.off': '关闭',
    'mode.request': '请求授权',
    'mode.auto-edit': '自动编辑',
    'mode.smart': '智能',
    'mode.yolo': 'Yolo',
};
export const enPage = {
    // Sidebar nav label (settings.section slot)
    'nav.label': 'Approval Modes',
    // Page intro
    'intro': 'Configure tool classification, sandbox policy, the approval dialog template, and the smart-mode shell classifier. The default mode and unclassified strategy are set in cordis.yml.',
    // Refused-write alert (visible when the Host rejects a settings mutation)
    'save.conflict': 'Save failed: the configuration document was changed by another session. Your change was not saved.',
    // Sub-section headers
    'section.tools': 'Tool classification',
    'section.sandbox': 'Sandbox policy',
    'section.dialog': 'Approval prompt',
    'section.smartClassifier': 'Smart classifier',
    // Field labels
    'field.editTools': 'Edit tools',
    'field.shellTools': 'Shell tools',
    'field.readOnlyTools': 'Read-only tools',
    'field.autoAllowTools': 'Auto-allow tools',
    'field.readOnlyGitCommands': 'Read-only git commands',
    'field.readOnlyCommands': 'Read-only basic commands',
    'field.runCodePureExpressions': 'run_code pure expressions',
    'field.smartDenySleep': 'Block standalone sleep command',
    'field.sandboxRequest': 'Request mode sandbox',
    'field.sandboxAutoEdit': 'Auto-edit mode sandbox',
    'field.smartSandbox': 'Smart mode sandbox',
    'field.sandboxYolo': 'Yolo mode sandbox',
    'field.askReason': 'Approval prompt text',
    'field.smartProvider': 'Provider',
    'field.smartModel': 'Model',
    'field.smartReasoningEffort': 'Reasoning effort',
    // Field descriptions (rendered in ?-icon tooltips)
    'desc.editTools': 'Tools classified as the "edit" family — file modifications. Auto-approved under auto-edit mode.',
    'desc.shellTools': 'Tools classified as the "shell" family — command execution. Always require approval under request and auto-edit modes.',
    'desc.readOnlyTools': 'Tools classified as the "read-only" family. Always allowed regardless of mode.',
    'desc.autoAllowTools': 'Tools listed here run without an approval prompt, regardless of which tool family they belong to; listing a tool in two places does not conflict. run_code and the dsh-mnemon tools are included by default; see "run_code pure expressions" below for how run_code programs are judged.',
    'desc.readOnlyGitCommands': 'When on, git commands that inspect the repository (such as git status, git log, and git diff) run without approval, including several joined in a row or linked with head or pwd (such as git status && pwd). A pwd-only chain follows the basic-command switch; commands that change the repository or write files still need approval.',
    'desc.readOnlyCommands': 'Under request, auto-edit, and smart, strictly parsed read-only commands run without approval; commands that write, execute, or use the network, and chains with redirection, substitution, or other commands still need approval.',
    'desc.runCodePureExpressions': 'When on, code in run_code that does not call tools (computing, loops, text handling, and so on) runs without a separate approval; each tool call is still approved on its own, and that code cannot read or write files or use the network by itself. When off, only direct tool calls, receiving their results, and simple return values are allowed.',
    'desc.smartDenySleep': 'In smart mode, deny a shell command that is a single standalone sleep command without an approval prompt. Commands that also do other things, run in a loop, use sudo, or run through another command still follow the normal flow.',
    'desc.sandbox': 'Sandbox policy the plugin writes when switching into each mode. The "off" mode restores the composition default instead.',
    'desc.askReason': 'Template shown in the approval dialog. Placeholders: {tool} (tool name), {mode} (current approval mode), {family} (edit | shell | readonly | other). The default is bilingual: a zh UI shows the zh variant via the host displayReason channel while logs keep the English text; a custom template displays verbatim, except a dangerous-command prompt, which adds a localized warning prefix and drops the matched pattern. For a PTC program\'s inner tool calls the plugin appends a short argument summary, because the host dialog cannot show those arguments.',
    'desc.smartProvider': 'LLM provider for the smart-mode shell classifier, chosen from the models this host currently advertises. "Inherit host default" leaves the classifier on the host default-model selection.',
    'desc.smartModel': 'LLM model for the smart-mode shell classifier, limited to the selected provider\'s advertised models. A lighter model reduces per-shell-call cost.',
    'desc.smartReasoningEffort': 'Reasoning effort for the classifier call, offered only by models that advertise efforts. "Model default" leaves the option unset. A lighter effort lowers each call\'s latency and cost.',
    // Sandbox dropdown options (English form, same in en + zh — these are
    // technical identifiers that match the schema values).
    'sandbox.read-only': 'Read-only',
    'sandbox.workspace-write': 'Workspace write',
    'sandbox.danger-full-access': 'Danger full access',
    // CSV input placeholder (one per tool family). Set notation hints that
    // order is irrelevant and duplicates are folded on commit.
    'csv.placeholder': '{write, edit, str_replace_editor}',
    // Smart classifier pickers (inherit entry, catalog-outside annotation,
    // catalog load states). The trigger shows the short form; the menu item may
    // carry a longer label because the menu is wider than the trigger.
    'smartClassifier.inherit': 'Inherit host default',
    'smartClassifier.hostDefaultLabel': 'Host default',
    'smartClassifier.outOfCatalog': 'not in the current catalog',
    'smartClassifier.modelDefault': 'Model default',
    'smartClassifier.modelInherited': 'Inherited with the provider',
    'smartClassifier.loading': 'Loading model catalog…',
    'smartClassifier.loadError': 'Model catalog unavailable; the saved values are kept.',
    'smartClassifier.retry': 'Retry',
    // Reset button (always visible per field)
    'reset.label': 'Reset',
    // askReason help
    'askReason.placeholder': '[{family}] Tool: {tool} | Mode: {mode}',
};
export const zhPage = {
    // Sidebar nav label (settings.section slot)
    'nav.label': '审批模式',
    // Page intro
    'intro': '配置工具族分类、各模式 sandbox 策略、审批弹窗文案模板，以及 smart 模式 shell 分类器。默认模式与未分类策略写在 cordis.yml 里。',
    // Refused-write alert (visible when the Host rejects a settings mutation)
    'save.conflict': '保存失败：配置文档已被其他会话修改，本次修改未生效。',
    // Sub-section headers
    'section.tools': '工具族分类',
    'section.sandbox': 'Sandbox 策略',
    'section.dialog': '审批弹窗',
    'section.smartClassifier': 'Smart 分类器',
    // Field labels
    'field.editTools': '编辑族工具',
    'field.shellTools': 'Shell 族工具',
    'field.readOnlyTools': '只读族工具',
    'field.autoAllowTools': '自动放行工具',
    'field.readOnlyGitCommands': '只读 git 命令',
    'field.readOnlyCommands': '只读基础命令',
    'field.runCodePureExpressions': 'run_code 纯表达式',
    'field.smartDenySleep': '拒绝单独的 sleep 命令',
    'field.sandboxRequest': 'Request 模式的 sandbox',
    'field.sandboxAutoEdit': 'Auto-edit 模式的 sandbox',
    'field.smartSandbox': 'Smart 模式的 sandbox',
    'field.sandboxYolo': 'Yolo 模式的 sandbox',
    'field.askReason': '审批弹窗文案',
    'field.smartProvider': 'Provider',
    'field.smartModel': 'Model',
    'field.smartReasoningEffort': 'Reasoning 档位',
    // Field descriptions
    'desc.editTools': '归为「编辑族」的工具——文件修改类。在 auto-edit 模式下自动放行。',
    'desc.shellTools': '归为「shell 族」的工具——命令执行类。在 request 和 auto-edit 模式下都需要审批。',
    'desc.readOnlyTools': '归为「只读族」的工具。任何模式下都放行。',
    'desc.autoAllowTools': '这里列出的工具直接执行，不弹审批，跟它属于哪个工具族无关；和工具族名单重复也不冲突。默认包含 run_code 和 dsh-mnemon 的工具，run_code 的判断规则见下方「run_code 纯表达式」。',
    'desc.readOnlyGitCommands': '开启后，查看仓库的 git 命令（如 git status、git log、git diff）直接放行，连续执行多条或接 head、pwd 环节也算（如 git status && pwd）；纯 pwd 链跟随基础命令开关；会修改仓库或写文件的命令仍要审批。',
    'desc.readOnlyCommands': '在 request / auto-edit / smart 模式下，严格解析后的只读命令直接放行；会写入、执行或联网的命令，以及带有重定向、命令替换或混入其他命令的链仍要审批。',
    'desc.runCodePureExpressions': '开启后，run_code 里不调用工具的代码（如计算、循环、文本处理）可以直接运行，不用单独审批；代码里每次调用工具仍会逐个审批，这类代码本身不能读写文件或联网。关闭后只允许直接调用工具、接收结果并返回简单值。',
    'desc.smartDenySleep': '智能模式下，整条命令只有一条 sleep 命令时直接拒绝，不弹审批；和其它命令连用、循环、使用 sudo 或通过其他命令包装执行时，仍走原有流程。',
    'desc.sandbox': '切到每个模式时插件联动写入的 sandbox 策略。off 模式则恢复为组合默认 sandbox。',
    'desc.askReason': '审批弹窗里显示的文案模板。占位符：{tool}（工具名）、{mode}（当前审批模式）、{family}（edit | shell | readonly | other）。默认模板自带双语：中文 UI 经宿主 displayReason 通道显示中文版，日志仍记英文；自定义模板单语原样显示，但危险命令弹窗例外：会按界面语言加危险前缀，并去掉命中的规则。PTC 程序内的工具子调用会额外追加一段参数摘要，因为宿主弹窗无法显示这些参数。',
    'desc.smartProvider': 'smart 模式 shell 分类器使用的 LLM provider，从宿主当前公布的模型目录里选。选「继承宿主默认」则跟随宿主默认模型。',
    'desc.smartModel': 'smart 模式 shell 分类器使用的模型，只列所选 provider 公布的模型。选轻量模型可降低每次 shell 调用的成本。',
    'desc.smartReasoningEffort': '分类器调用使用的 reasoning 档位，仅模型公布档位时可选。选「模型默认」则不下传该选项。轻档位能降低单次调用的延迟与成本。',
    // Sandbox dropdown options — same English form as en, since these are
    // technical identifiers that match the schema values.
    'sandbox.read-only': 'Read-only',
    'sandbox.workspace-write': 'Workspace write',
    'sandbox.danger-full-access': 'Danger full access',
    // CSV input placeholder (same English form as en — set notation is
    // language-neutral).
    'csv.placeholder': '{write, edit, str_replace_editor}',
    // Smart classifier 选择器（继承项、目录外标注、目录加载状态）。触发器显示
    // 短文案，菜单项可以更长，因为菜单比触发器宽。
    'smartClassifier.inherit': '继承宿主默认',
    'smartClassifier.hostDefaultLabel': '宿主当前默认',
    'smartClassifier.outOfCatalog': '不在当前目录中',
    'smartClassifier.modelDefault': '模型默认',
    'smartClassifier.modelInherited': '随 provider 一起继承',
    'smartClassifier.loading': '正在加载模型目录…',
    'smartClassifier.loadError': '模型目录不可用；已保存的值保持不变。',
    'smartClassifier.retry': '重试',
    // Reset button
    'reset.label': '重置',
    // askReason help
    'askReason.placeholder': '[{family}] 工具: {tool} | 模式: {mode}',
};
//# sourceMappingURL=locales.js.map