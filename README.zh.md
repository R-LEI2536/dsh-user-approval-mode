# dsh-approval-policy-bundle

**版本 0.22.0** | [English](./README.md)

DeepSeek Harness 的用户审批 bundle。一个 bundle（`dsh-approval-policy-bundle`）包含两个组件：**审批模式**（`dsh-user-approval-mode`）控制工具执行前是否需要确认，**拒绝策略**（`dsh-user-approval-reject`）控制拒绝工具调用后模型看到的文案以及是否结束本轮。

## 功能特性

- **五种审批模式**：`request`、`auto-edit`、`smart`、`yolo`、`off`。
- **一个 bundle 两个可独立开关的组件**：插件页详情在 `dsh-approval-policy-bundle` bundle 下列出**审批模式**与**拒绝策略**，各自带图标、本地化标题/描述与开关状态。
- **拒绝策略改写与结束本轮**：`onReject` 设置（默认 `'stop'`，可设 `'continue'`）决定被拒后是否结束本轮；`messages` / `defaultMessage` 改写拒绝文案，`stopOnRejectTools` 限定触发的工具。输入框保留「审批」与「拒绝策略」两个芯片，插件页为拒绝策略行提供配置卡。
- **Web UI 选择器与命令**：用输入框下方的芯片或 `/approval-mode` 命令切换模式。
- **设置页面**：无需重启 DSH 即可编辑工具族名单、沙箱策略、审批文案模板与 smart 分类器路由。
- **Smart shell 分类器**：五步流水线（危险清单 → 只读 git / 基础命令快路径 → 会话记忆 → LLM 分类器 → fail-safe）自动放行例行 shell 调用。
- **只读 git 快路径**：严格解析的只读 git 命令链（可带 `echo`、`head`、`pwd` 环节；`head` 与 `pwd` 只在链里同时有 git 环节时放行）在 `request`、`auto-edit`、`smart` 下免审。
- **只读基础命令快路径**：严格解析的 `pwd` / `ls` / `find` / `wc` / `grep` / `head` 命令链与 `echo` 行在 `request`、`auto-edit`、`smart` 下免审。
- **Smart 单条 sleep 拒绝**：`smart` 模式下，整条命令只有一条独立 `sleep` 时直接拒绝，不弹审批；和其它命令连用、包装、循环、管道或重定向仍走原有流程（`smartDenySleep`，默认开启）。
- **PTC preset 支持**：`ptc` 下 `run_code` 程序按代码结构裁决，程序内每个 `tools.*` 子调用仍逐个过闸。
- **自带 skill**：随包提供 `dsh-approval-shell-style`，告诉代理哪些命令对审批更友好。
- **沙箱集成**：切换模式时写入该模式配置的沙箱策略。
- **会话级持久化状态**：每个会话的模式存入可选的 `user_approval_mode` 存储域，宿主挂载 `storageDomain` 时 DSH 重启后恢复；内存映射作为实时缓存与回退，激活后在后台清理已不存在会话的记录。
- **防漂移校验**：迁移的拒绝策略测试（8 个用例、27 条断言）与 `ApprovalError` / `APPROVAL_REJECTED` 防漂移检查随工作区 `pnpm test` 运行。

## 工作区包

| 包 | 目录 | 职责 |
|----|------|------|
| `dsh-approval-policy-bundle` | 仓库根目录 | Bundle 外壳：bundle 标题/描述、图标、预览详情，以及插入两条组件行的 `cordis.patch.yml`。入口不导出任何逻辑，不注册宿主事件或客户端界面。 |
| `dsh-user-approval-mode` | `packages/dsh-user-approval-mode` | 审批模式宿主闸门、设置页、输入框「审批」芯片、会话模式存储、smart 分类器与自带 shell 风格 skill。 |
| `dsh-user-approval-reject` | `packages/dsh-user-approval-reject` | 拒绝策略宿主 waterfall、输入框「拒绝策略」芯片与插件页行配置卡。 |

三个包同属 pnpm 工作区（`pnpm-workspace.yaml` 的 `packages/*`）并统一发版。根清单用 `file:packages/...` 依赖两个组件，并在 `files` 白名单里带上它们的运行时文件，因此 GitHub 打包会同时携带两个组件包；各包均提交自己的构建产物 `lib/`。

## 审批模式

审批模式灵感来源于 [Qwen Code](https://github.com/QwenLM/Qwen-Code)。

| 模式 | 编辑工具 | Shell 工具 | 其他工具 | 只读工具 | 使用场景 |
|------|---------|-----------|---------|---------|----------|
| `request` | 需审批 | 需审批 ¹ | 需审批 | 允许 | 最高安全性，所有修改都需要审批 |
| `auto-edit` | 允许 | 需审批 ¹ | 需审批 | 允许 | 自动编辑文件，同时监督 shell |
| `smart` | 允许 | 分类器（5 步流水线）¹ | 需审批 | 允许 | 例行 shell 自动放行，危险或不确定仍转人工 |
| `yolo` | 允许 | 允许 | 允许 | 允许 | 无需审批，完全自动化 |
| `off` | 允许 | 允许 | 允许 | 允许 | 禁用，恢复 DSH 默认行为 |

¹ 例外：严格解析后的只读命令链（只读 git 命令、`pwd` / `ls` / `find` / `wc` / `grep` / `head`、`echo "…"` 行，或用 `&&` `;` `|` 串起来的组合）在这三个模式下免审——见[只读 git 命令](#只读-git-命令)与[只读基础命令](#只读基础命令)。

`smart` 模式下，单条独立 `sleep` 还会在五步流水线之前被直接拒绝——见 [Smart 单条 sleep 拒绝](#smart-单条-sleep-拒绝)。

**PTC agent preset 下这张表同样成立。** `ptc` 下模型只能直接调用 `run_code`；顶层程序先按代码结构裁决，程序内每个 `tools.*` 子调用仍按真实工具名逐个过闸。细节与限制见下文「PTC preset」一节。

**切换模式也会改变沙箱。** 切到非 `off` 模式会写入该模式的 `sandboxDefaults` 值（默认 `workspace-write`），覆盖手动调整；`off` 恢复组合默认。

**与权限预设的联动**（宿主挂载了 `dsh-permission-presets` 时）：切到非 `off` 模式时，如果存在与该模式 `sandboxDefaults` 匹配的命名预设（sandbox + `ask`），则恢复该预设；否则回退为直接写 `sandbox/mode`。`off` 始终直接写 `sandbox/mode`。

## 安装

### 从 GitHub 安装

```bash
dsh plugin --profile web add github:R-LEI2536/dsh-user-approval-mode
```

外壳与两个组件包的构建产物 `lib/` 都已随仓库提交，且根包通过 `file:` 依赖把两个 `packages/` 组件打进同一个 tarball，所以 GitHub 安装不需要构建：DSH 直接从已安装的 bundle 读取各包的 `lib/index.js` 与组件包的 `lib/client.js`。

### 从本地目录安装（开发模式）

```bash
pnpm install && pnpm build
dsh plugin --profile web add /path/to/dsh-user-approval
```

仓库根就是 `dsh-approval-policy-bundle` shell，两个组件位于 `packages/` 工作区。克隆后以及每次改动任一包的 `src/` 后都要跑 `pnpm build`，否则 Web UI 会继续提供上一版产物。测试与类型检查覆盖三个包：

```bash
pnpm test        # 审批模式测试 + 拒绝策略测试与漂移校验
pnpm typecheck   # 两个组件的测试配置 + 外壳
pnpm build       # 两个组件 + 外壳
```

要求 **DSH `^0.3.0-rc.2 || ^0.4.0-rc.1`**（0.3.x 自 rc.2 起，或 0.4.x 自 rc.1 起）。发布历史见 [CHANGELOG.md](./CHANGELOG.md)，各版本的审计记录见 [`docs/`](./docs/)。

## 使用方法

### 使用 Web UI 模式选择器

模式选择器是 DSH Web 聊天输入框下方的芯片，显示当前模式（例如「审批：关闭」），是推荐的切换方式。

### 通过命令切换

```
/approval-mode              # 显示当前模式
/approval-mode request      # 切换到 request 模式
/approval-mode auto-edit    # 切换到 auto-edit 模式
/approval-mode smart        # 切换到 smart 模式（LLM shell 分类器）
/approval-mode yolo         # 切换到 yolo 模式
/approval-mode off          # 禁用（恢复默认）
```

## 设置

打开 **设置 → 审批模式**。页面提供工具族名单、`readOnlyGitCommands`、`readOnlyCommands`、`runCodePureExpressions` 与 `smartDenySleep` 四个开关、每个非 `off` 模式的 `sandboxDefaults`、审批文案模板，以及 smart 分类器的 provider / model / effort 选择器。可编辑字段都是 **live** 的——下一次工具调用即生效，无需重启；**重置** 会清除用户覆盖。

拒绝策略组件在 **插件** 页的 **拒绝策略** 行配置（该行的「配置」打开配置卡），也可在输入框下方的 **拒绝策略** 芯片上即时切换。它的设置命名空间是 `reject-policy`，插件页行配置 key 是 `dsh-approval-policy-bundle#reject-policy`。

值按三层解析：

```
schema 默认 → cordis base（部署方配置） → 用户覆盖
```

用户覆盖保存在 profile 的 `cordis.patch.yml`。仅部署方可配的字段（`default`、`unclassified`，以及危险规则、会话记忆、提示词覆盖等 smart 内部项）留在 `cordis.yml`。

Smart 选择器读取宿主模型目录。宿主不再公布的已保存路由会保留并标注为「不在当前目录中」；provider 与 model 是耦合的，选择「继承宿主默认」会清空三个 smart 字段。

`editTools`、`shellTools`、`readOnlyTools` 应互不相交；若有重叠，优先级为 `edit > shell > readonly`。`autoAllowTools` 先于族分类检查，因此与它重叠没有副作用。

## 配置

基本使用（全部默认值）：

```yaml
- insert:
    - id: dsh-user-approval-mode
      name: dsh-user-approval-mode
    - id: reject-policy
      name: dsh-user-approval-reject
```

自定义示例：

```yaml
- insert:
    - id: dsh-user-approval-mode
      name: dsh-user-approval-mode
      config:
        default: auto-edit
        unclassified: ask
        sandboxDefaults:
          request: workspace-write
          auto-edit: workspace-write
          smart: workspace-write
          yolo: workspace-write
        askReason: '[{family}] Tool: {tool} | Mode: {mode}'
```

禁用插件：

```yaml
- id: dsh-user-approval-mode
  disabled: true
```

schema 默认值在 `packages/dsh-user-approval-mode/src/index.ts`；随包的 [`cordis.patch.yml`](./cordis.patch.yml) 逐字重复它们，并插入带默认值的拒绝策略行。

### 工具族与默认名单

| 族 | 默认工具 | 行为 |
|----|---------|------|
| **编辑** | `write`, `edit`, `apply_patch`, `str_replace_editor`, `update_goal`, `create_worktree`, `office_convert`, `office_recalculate` | 文件修改；`auto-edit` 下自动放行 |
| **Shell** | `bash`, `pwsh`, `tool:bash`, `tool:pwsh` | 命令执行；快路径未放行时弹窗 |
| **只读** | `read`, `glob`, `grep`, `read_image`, `list_directory`, `todo_write`, `list_subagent_models`, `schedule_list`, `schedule_view`, `working_directory`, `list_agents`, `job_list`, `get_goal`, `office_render` | 始终允许 |
| **自动放行** | `ask_user_question`, `exit_plan_mode`, `job_output`, `skill`, `subagent`, `subagent_fork`, `present`, `wait_agent`, `send_message`, `job_kill`, `team_task_create`, `team_task_get`, `team_task_list`, `team_task_update`, `run_code`, `timeline_tree`, `timeline_tasks`, `timeline_pull`, `timeline_read`, `timeline_reply`，外加全部 17 个 `mnemon_*` 工具 | 始终绕过审批；先于族分类检查 |
| **其他** | *所有其他工具* | 遵循 `unclassified`（默认 `ask`） |

`run_code` 是 `ptc` preset 的传输层，刻意不放进任何族：它默认在 `autoAllowTools` 里，审批落在顶层代码检查与每个子调用上。把它加进族名单没有作用；只有从 `autoAllowTools` 删掉它才会拦程序本体。

`dsh-mnemon` 的全部 17 个 `mnemon_*` 工具默认自动放行；宿主未注册的工具名永远不会被匹配。

实验性 Timeline 插件的 5 个 `timeline_*` 工具（`timeline_tree`, `timeline_tasks`, `timeline_pull`, `timeline_read`, `timeline_reply`）默认自动放行；宿主未注册这些工具时不会匹配到。

`apply_patch` 在默认编辑名单中。DSH 0.4 里 `applyPatch` 默认跟随 `edit`（默认开启），因此它随 `write`、`edit` 一起注册。更早的宿主或显式关闭 `applyPatch` 时不会注册它，名单里的名字不起作用。

这四份名单由 `packages/dsh-user-approval-mode/test/tool-family-defaults.test.ts` 钉住。

### 配置选项

| 选项 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `default` | string | `off` | 新会话的模式：`request`、`auto-edit`、`smart`、`yolo`、`off` |
| `editTools` | string[] | 见上表 | 编辑族的工具 |
| `shellTools` | string[] | 见上表 | Shell 族的工具 |
| `readOnlyTools` | string[] | 见上表 | 只读族的工具 |
| `autoAllowTools` | string[] | 见上表 | 始终绕过审批的工具，与族无关 |
| `unclassified` | string | `ask` | 未分类工具的策略：`ask` 或 `allow` |
| `readOnlyGitCommands` | boolean | `true` | 放行严格解析的只读命令链（见[只读 git 命令](#只读-git-命令)） |
| `readOnlyCommands` | boolean | `true` | 放行严格解析的只读基础命令链（见[只读基础命令](#只读基础命令)） |
| `runCodePureExpressions` | boolean | `true` | 放行顶层 `run_code` 的宽语法；`false` 恢复严格语法（见下文 PTC preset） |
| `smartDenySleep` | boolean | `true` | `smart` 模式下直接拒绝整条命令只有一条独立 `sleep` 的 shell 调用；`false` 交回正常 smart 流水线（见 [Smart 单条 sleep 拒绝](#smart-单条-sleep-拒绝)） |
| `sandboxDefaults` | object | 所有非 `off` 模式均为 `workspace-write` | 切换进各模式时写入的沙箱策略；`off` 恢复组合默认 |
| `askReason` | string | `[{family}] Tool: {tool} \| Mode: {mode}` | 审批弹窗模板。占位符：`{tool}`、`{mode}`、`{family}` |
| `smartProvider` | string \| null | `null` | 分类器 LLM provider；`null` 继承宿主默认模型 |
| `smartModel` | string \| null | `null` | 分类器 LLM 模型；`null` 继承宿主默认模型 |
| `smartReasoningEffort` | string \| null | `null` | 分类调用的 reasoning 档位；`null` 使用模型默认 |
| `smartExtraDangerPatterns` | string[] | `[]` | 在 LLM 调用前追加检查的危险正则 |
| `smartDangerPatterns` | string[] \| null | `null` | 整组替换内置 13 条危险规则；`null` 保留内置 |
| `smartSessionMemory` | boolean | `true` | 按会话记住已批准的 shell 调用 |
| `smartSessionMemoryTtlMs` | number | `1800000` | 记忆 TTL（30 分钟） |
| `smartTimeoutMs` | number | `15000` | 单次分类调用的超时 |
| `smartClassifierPrompt` | string | 内置 | 覆盖分类器系统提示词 |

### 审批弹窗文案

默认审批原因：

```
[{family}] Tool: {tool} | Mode: {mode}
```

默认**自带双语**：中文 UI 通过宿主 `displayReason` 通道显示 `[{family}] 工具: {tool} | 模式: {mode}`，会话日志保留英文。用单行模板覆盖：

```yaml
config:
  askReason: '⚠️ 工具 {tool} 需要您的批准（当前模式：{mode} | 工具类型：{family}）'
```

自定义模板单语原样显示。占位符：`{tool}`、`{mode}`、`{family}`（`edit` | `shell` | `readonly` | `other`）。上游审批弹窗不支持内联标记与换行，模板请保持单行。危险命令弹窗例外：模板正文原样保留，同时弹窗会加上下文中按界面语言选择的前缀，并隐藏命中的规则。

`smart` 模式下，命中危险清单的 shell 调用（包括顶层 `run_code` 程序）会把审批弹窗标题改成以 `⚠ 危险命令 — `（中文）或 `⚠ Dangerous command — `（英文）开头，后面保持原样。弹窗不显示命中的 `[smart: pattern=…]` 正则原文，会话日志仍保留。大模型判 ask、fail-safe、沙箱提权和其他 ask 的文案不变。

PTC 调用会自动追加后缀：顶层 `run_code` 的 ask 追加 `[code: …]` 摘要，子调用追加 `[args: …]`（命令或路径）。两者都是单行、最多 200 字符，并对两种语言版本生效。

### 只读 git 命令

只有每一环都是严格解析后的只读调用时，整条 shell 命令才免审：

- **放行形式**：`git status`、`log`、`diff`、`show`、`rev-parse`、`rev-list`、`describe`、`shortlog`、`show-ref`、`for-each-ref`、`ls-files`、`ls-tree`、`blame`、`name-rev`、`merge-base`、`count-objects`；以及 `git branch`、`tag`、`remote`（`-v`、`get-url`）、`stash list|show`、`worktree list`、`submodule status|summary` 的列表形式；允许 `git -C <path>` 与 `--no-pager` 前缀。
- **命令链**：用 `;`、`&`、`|`、`&&`、`||` 或换行连接的链，只有每一环单独都豁免时才豁免。`echo "…"`、`head …` 与 `pwd …` 是允许的非 git 环节，但含 `head` 或 `pwd` 的链必须至少包含一个 git 环节（`git status | head -50`、`git log | head`、`git status && head -1`、`git status && pwd`、`pwd && git log`）。纯 `head` 或纯 `pwd` 的链（`head -n 5 README.md`、`ls | head`、`pwd`、`pwd && ls`）仍归基础层处理。
- **永不放行**：重定向（`>`、`>>`、`<`、`2>&1`）、命令替换、带引号的非 echo 参数（`git log --format='%h %s'`、`head "file name"`、`git status && pwd "x"`）、管道接到其他非 git 命令（`git log | cat`、`git status | grep`）、包装器或环境变量前缀或路径（`git status && /bin/pwd`）、`cd repo && git status`、配置/路径类全局选项、`--output*` / `--ext-diff` / `--textconv`、写形式、`config` / `symbolic-ref` / `grep` / `cat-file`，以及所有网络命令（`fetch`、`pull`、`clone`、`ls-remote`、`remote show`）。
- **开关**：关掉 `readOnlyGitCommands` 后，git 链（包括链里的 `pwd` 环节）在 `request` 与 `auto-edit` 下恢复弹窗（同时移除 `smart` 的这条短路）；纯 `pwd` 链与单独的 `head` 仍跟随 `readOnlyCommands`。每次放行都会记日志 `[dsh-user-approval[read-only-git]] decision=allow detail=<label>`。
- **已知天花板**：`diff` / `log` / `show` / `blame` 仍可能执行仓库配置的 textconv 过滤器或外部 diff 驱动；只有显式 `--ext-diff` / `--textconv` 会被拒。见 [ADR 0003](docs/adr/0003-read-only-command-fast-path.md)。

### 只读基础命令

只有每一环都是严格解析后的 `pwd`、`ls`、`find`、`wc`、`grep`、`head` 调用或 `echo` 行时，整条 shell 命令才免审：

- **放行形式**：`pwd`、`ls`、`wc`、`grep` 与 `head` 接受任意参数。`grep` 与 `head` 只读取文件或标准输入并输出到标准输出，没有写文件、执行程序或联网的选项。`wc` 的选项和文件路径都放行，包括 `--files0-from`；它只读取输入并输出统计，没有写文件或执行程序的选项。`find` 只允许开头的 `-H` / `-L` / `-P`、起始路径，以及下表白名单谓词组成的表达式。`echo "…"` 可以作为链中的一环。
- **命令链**：用 `;`、`&`、`|`、`&&`、`||` 或换行连接的链，只有每一环都是上述命令或 `echo` 时才豁免。只由基础命令组成的管道（如 `ls | head`、`wc -l file | head`）放行。链中出现未支持的环节（`wc -l file | cat`）或跨层混合（`git status && wc -l README.md`）仍会弹窗；除 `head` 与 `pwd` 外，两层快路径不交叉匹配。同时含 `head` 或 `pwd` 与 git 环节的链（`git log | head`、`head -1 file && git status`、`git status && pwd`、`pwd && git log`）由 git 层处理并跟随 `readOnlyGitCommands`；纯 `head` 或纯 `pwd` 链（`head -n 5 README.md`、`ls | head`、`pwd && ls`）跟随 `readOnlyCommands`。
- **`find` 白名单**：零参谓词与运算符 `-true`、`-false`、`-empty`、`-nouser`、`-nogroup`、`-readable`、`-writable`、`-executable`、`-print`、`-print0`、`-ls`、`-prune`、`-quit`、`!`、`-not`、`,`、`-a`、`-and`、`-o`、`-or`；一参谓词 `-name`、`-iname`、`-path`、`-ipath`、`-wholename`、`-iwholename`、`-regex`、`-iregex`、`-lname`、`-ilname`、`-type`、`-xtype`、`-size`、`-mtime`、`-mmin`、`-atime`、`-amin`、`-ctime`、`-cmin`、`-newer`、`-anewer`、`-cnewer`、`-user`、`-group`、`-uid`、`-gid`、`-perm`、`-links`、`-inum`、`-samefile`、`-fstype`、`-maxdepth`、`-mindepth`、`-used`、`-printf`，以及 `-newermt` 这类 `-newerXY` 写法。参数按位置吃：`find . -name "-delete"` 通过，而 `find . "-delete"` 与 `find . -name x -delete` 会弹窗。
- **永不放行**：`find` 的写/执行动作（`-delete`、`-exec`、`-execdir`、`-ok`、`-okdir`、`-fprint`、`-fprint0`、`-fprintf`、`-fls`、`-D`、`-O`、`-files0-from`）、未列出的谓词与缩写、缺少操作数的谓词、括号分组、反斜杠转义、重定向、命令替换、引号里的分隔符、包装器或路径（`sudo ls`、`/bin/ls`、`"ls" -la`、`sudo wc`、`/usr/bin/wc`、`"wc" -l`、`sudo grep`、`/bin/grep`、`"grep" x`、`sudo head`、`/bin/head`、`"head" -1`、`/bin/pwd`、`cd / && ls`），以及同时含 git 环节与非 `head` / `pwd` 基础命令的混合链（`git status && wc -l README.md` 两层都不匹配；`git log | head` 与 `git status && pwd` 归 git 层）。
- **引号**：参数按 shell 引号规则切分（单双引号分组并去掉，相邻片段拼接）；引号未闭合会弹窗。整条文本禁止 `$`、反引号和反斜杠。
- **开关**：关掉 `readOnlyCommands` 后，纯基础命令链（包括 `pwd`）在 `request` 与 `auto-edit` 下恢复弹窗（同时移除 `smart` 的这条短路）；`git status && pwd` 仍跟随 `readOnlyGitCommands`，在该开关开启时继续放行。每次放行都会记日志 `[dsh-user-approval[read-only-commands]] decision=allow detail=<label>`。
- **边界**：与 git 层同样保守——`find . -name "a;b"` 因切段不看引号而弹窗，`find . -printf "%p\n"` 因整条禁止反斜杠而弹窗。见 [ADR 0005](docs/adr/0005-read-only-basic-command-layer.md)。

### Smart 单条 sleep 拒绝

`smart` 模式下，在五步流水线之前，闸门会直接拒绝整条命令只有一条独立 `sleep` 的 shell 调用（`smartDenySleep`，默认开启）。命中的写法有 `sleep`、`sleep 5`、`sleep 0.5`、`sleep "2"`，以及前后带空格的同样写法。返回 `{ kind: 'deny', reason: 'Standalone sleep commands are denied. Use job_output to wait for a background job, wait_agent to wait for subagents, or continue with other work.' }`，不带 `info`、`ApprovalError` 或 `APPROVAL_REJECTED`，因此不会触发拒绝策略停轮。它不弹审批、不调用分类器、不读写会话记忆、不进入危险清单，并记录日志 `[dsh-user-approval[smart]] decision=deny detail=single-sleep`。

只拦单条 `sleep`。和其它命令连用（`sleep 5 && echo done`）、包装（`sudo sleep 5`、`bash -c "sleep 5"`）、循环、管道、重定向、命令替换以及其他命令仍走原有 smart 流程。顶层 `run_code` 的程序文本不检查，但程序里的 `bash` 子调用仍会进入同一个闸门。其他模式不变：`request` 与 `auto-edit` 仍弹审批，`yolo` 与 `off` 仍放行。关掉 `smartDenySleep` 后，单条 sleep 交回正常 smart 流水线。见 [ADR 0006](docs/adr/0006-smart-single-sleep-deny.md)。

## 拒绝策略

`dsh-user-approval-reject` 组件监听审批拒绝，改写拒绝文案，并可结束当前 turn。

| `onReject` | 工具调用被拒后的行为 |
|---|---|
| `'stop'`（默认） | 配置了文案时改写拒绝文本，并阻止下一次 agent step，结束本轮。 |
| `'continue'` | 配置了文案时改写拒绝文本，允许模型继续。 |

配置字段：

| 选项 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `onReject` | `'stop' \| 'continue'` | `'stop'` | 运行时 profile 级设置：拒绝后结束本轮还是继续。 |
| `stopOnRejectTools` | string[] | `[]` | 触发本组件的工具名；空列表匹配全部工具。 |
| `messages` | Record<string, string> | 见 `cordis.patch.yml` | 按工具覆盖的拒绝文案，支持 `{tool}` / `{name}` 占位符。 |
| `defaultMessage` | string | 见 `cordis.patch.yml` | 未命中 `messages` 时的模板；留空则沿用上游文案。 |

检测依据结构化身份而非文案：只有 `error.info.name === 'ApprovalError'` 且 `error.info.code === 'APPROVAL_REJECTED'` 时才触发；取消与审批不可用不算拒绝。`pnpm --dir packages/dsh-user-approval-reject ci:drift` 会对照已安装的 `@deepseek-ai/dsh-tools` 校验这些上游身份。

运行时编辑是 profile 级的：输入框「拒绝策略」芯片在 `stop` ↔ `continue` 间即时切换；插件页「拒绝策略」行打开配置卡，包含 `onReject` 选择器与 Save / Discard。宿主 API 使用同一设置表单：

```ts
import { REJECT_POLICY_SETTINGS_NAMESPACE } from 'dsh-user-approval-reject'

await ctx.settings.update(REJECT_POLICY_SETTINGS_NAMESPACE, { onReject: 'continue' })
```

组件的设置命名空间/行 id 为 `reject-policy`，配置卡 slot key 为 `dsh-approval-policy-bundle#reject-policy`。

## 已知限制

### 会话状态与 UI 同步

每个会话的模式存入可选的 `user_approval_mode` 存储域（每个 session id 一条记录），不写会话日志，所以即使宿主不支持自定义事件也能加载会话；宿主挂载 `storageDomain` 时，DSH 重启后会恢复该模式。内存映射仍是实时缓存；该服务缺失或打不开时回退到内存，重启后恢复为配置的默认值。存储里出现本版本不认识的 mode 时忽略它，沿用配置默认值，直到下次切换。

插件激活后，等模式存储域打开且 `sessionPersistence` 与 `sessions` 都可用时，后台一次性清理两个会话列表里都不存在的记录。归档会话和工作区已移除但日志仍在的会话会保留；服务缺失、列表读取失败或存储域未打开时整体跳过删除，删除失败只记日志，不阻塞启动。`session/disposed` 不作为删除依据。

Web UI 芯片在挂载时向服务器查询当前模式，并在自己切换后更新；用 `/approval-mode` 或在另一个窗口切换后，芯片会保持旧值，直到刷新或重新挂载。技术背景见[插件事件兼容性问题](docs/2026-08-20-plugin-event-compatibility-issue.md)。

### Smart 模式风险

分类器是**尽力而为**的加速器，不是安全边界。

- **LLM 可能误判。** 内置 13 条危险规则（`rm -rf /`、`mkfs`、`curl|sh`、fork bomb 等）作为硬底先于 LLM 运行，但无法枚举所有破坏性模式。只在最坏情况可恢复的环境中使用 `smart`。
- **自动放行是静默的。** 分类器与快路径放行不会弹窗，理由只记录在 DSH 日志里。
- **会话记忆只在进程内。** 它是按会话隔离的 FIFO `Map`，以 `sha256(toolName + rawArguments)` 为键（上限 200 条），重启即清空。每条唯一 shell 调用花一次 LLM 调用；TTL 内重复免费。换更轻的模型或更低的 reasoning 档位可降本。
- **LLM 接线缺失时退回 ask。** 若宿主没有 `ctx.llm` 或 `ctx.agentDefaultModel`，smart 模式的 shell 调用会转人工审批。

### PTC preset（`run_code`）

`ptc` 下模型只能直接调用 `run_code`。顶层程序在应用 `autoAllowTools` 之前先按代码结构裁决：

- 纯 `tools.*` 程序，以及（开启 `runCodePureExpressions` 时）受识别的纯表达式、控制流与白名单内建方法，会放行交给子调用闸门；其余 JS 在 `request` / `auto-edit` 下弹窗。`smart` 下受识别的程序在危险清单之后、分类器之前快速放行。
- 每个 `tools.*` 子调用仍按真实工具名逐个过闸。顶层 ask 追加 `[code: …]` 摘要，子调用 ask 追加 `[args: …]`。
- 直接造成 Node 副作用（`import('node:fs')`、`child_process`）的程序不经过工具调用，绕过了闸门，所以 `ptc` 下的 `request` 不等于「每次写盘都要批准」；硬边界是沙箱。
- 子调用被拒只会为该绑定抛 `ToolCallError`；程序可以 catch 后重试，每次重试都会重新过闸。审批等待计入 `run_code` 的运行预算。
- 从 `autoAllowTools` 删掉 `run_code`，可恢复「每个程序盲弹一次」、不做代码检查的模式。

细节见 [run_code 审批流程](docs/2026-11-07-run-code-approval-flow.html) 与 [strip 流程](docs/2026-11-21-run-code-strip-flow.html)。

### Composer 工具行布局

「审批」芯片与「拒绝策略」芯片都位于 `conversation.input.left`，紧邻权限芯片。进入 `/plan` 时，平台会把计划芯片渲染在 `conversation.input.plan`，夹在两者之间；这个顺序由 `ui-conversation` 固定。

## 自带 skill

包内随附一个代理 skill：`dsh-approval-shell-style`。插件挂载期间，它会出现在每个会话的技能目录中，通过 `skill({ name: "dsh-approval-shell-style" })` 加载。它不会被复制到 `~/.dsh/skills` 或工作区；同名的项目级或用户级 skill 会覆盖它。它说明快路径的命令写法、哪些调用仍会弹窗、被拒后如何处理，以及 PTC 规则。

## 依赖

依赖与 peer 范围声明在 [package.json](./package.json) 以及 `packages/` 下两个组件的清单中。主要运行时部分是 `acorn`（PTC 代码闸门解析器）、工作区组件以及宿主的 `@deepseek-ai/dsh-*` 包。

## 相关项目

- [dsh-tool-list-dir](https://github.com/R-LEI2536/dsh-tool-list-dir) — 只读目录列表工具，推荐与本插件配合使用。

## 许可证

MIT
