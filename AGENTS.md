# AGENTS.md

写给在本仓库工作的编码 agent。开始前先读：

- [CONTEXT.md](./CONTEXT.md)：术语与行为契约的唯一来源，改行为前必须看。
- [README.zh.md](./README.zh.md)：面向用户的配置与使用说明；英文版 [README.md](./README.md) 同步维护。
- [CHANGELOG.md](./CHANGELOG.md)：发布历史，新改动写进 `## [Unreleased]`。
- `docs/adr/`：关键决策（配置全部可用户设置、smart 分类器、只读快路径、PTC transport 等）。

## 仓库结构

这是 DeepSeek Harness 的用户审批 bundle，由外壳加两个可独立开关的组件组成：

| 位置 | 包 | 职责 |
|---|---|---|
| 仓库根 | `dsh-approval-policy-bundle` | 外壳。`src/index.ts` 只有 `export {}`；`cordis.patch.yml` 插入 `dsh-user-approval-mode` 与 `reject-policy` 两行；持有 bundle 标题、图标、`docs/DETAIL.md` 与 `files` 白名单 |
| `packages/dsh-user-approval-mode` | `dsh-user-approval-mode` | 审批模式：Host 在 `src/index.ts`（`tools/pre-execute` 闸门、`/approval-mode` 命令、设置、会话模式存储），Client 在 `src/client/`（输入框「审批」芯片、设置页） |
| `packages/dsh-user-approval-reject` | `dsh-user-approval-reject` | 拒绝策略：Host 在 `src/index.ts`（`tools/post-execute` 改写文案、`agent/pre-step` 停轮），Client 在 `src/client/`（「拒绝策略」芯片、插件页行配置卡） |

每个组件的 Host 入口是 `src/index.ts`，Client 入口是 `src/client/index.ts`；`lib/` 是提交进仓库的构建产物。自带 skill 在 `packages/dsh-user-approval-mode/skills/dsh-approval-shell-style/SKILL.md`。

## 命令

```bash
pnpm install
pnpm build       # 两个组件 + 外壳；改过 src 后必须执行
pnpm test        # 审批模式测试 + 拒绝策略测试 + 上游漂移校验
pnpm typecheck
pnpm --dir packages/dsh-user-approval-mode test    # 只跑一个包
node --import tsx --test packages/dsh-user-approval-mode/test/gate-read-only-git.test.ts   # 只跑一个测试文件
```

仓库有 `.codegraph/` 索引；查代码结构、调用链和影响面时优先用 CodeGraph（`codegraph_explore` 或 `codegraph explore`），再退回 grep/read。不要读 `.env`；`local-docs/`、`ref_codes/`、`.scratch/`、`.dsh/`、`.agents/` 是本地笔记或工具产物，不入库也不要引用为产品依据。

## 硬性约束

1. **`lib/` 随源码同一提交。** 改动任一包的 `src/` 后跑 `pnpm build`，把三个包里受影响的 `lib/` 一起提交。不要手改 `lib/`，不要给包加 `prepare` 脚本（GitHub 安装时正是靠提交好的产物免构建）。根 `package.json` 的 `files` 白名单必须带上两个组件的全部运行时文件（包括 `cordis.patch.yml`、`skills/`、`locale/`、`icon.svg`、`docs/`），漏一项就是安装后静默不挂载。
2. **组件依赖只能是 `file:packages/...`，不能改成 `workspace:*`**（git 安装的 tarball 会解析不到 workspace 包）。
3. **术语按 CONTEXT.md 来。** 用 `ApprovalMode`、`ToolFamily`、只读 git 快路径等既定叫法；不要称它「permission mode」「tool group」或「白名单」。外壳别叫 `dsh-user-approval`（会和官方 `@deepseek-ai/dsh-user-approval` 冲突）。
4. **Host / Client 边界不要打穿。** 裁决、模式状态、命令处理都在 Host；Client 只通过 slots 注册界面，通过 `remote.commands` 执行 `/approval-mode`、通过 `configForms` 读写配置，不在 Client 里持有业务真相。
5. **用户可编辑配置必须是 volatile，并在事件发生时读取最新值。** 闸门用 `cfgThunk()` / `config.<field>.get()` 取当前配置，不能启动时快照一次就完事；部署方专属字段（`default`、`unclassified`、危险规则、会话记忆、提示词等）保持普通配置，不放进设置页。
6. **拒绝检测只认结构化身份**：`error.info.name === 'ApprovalError'` 且 `error.info.code === 'APPROVAL_REJECTED'`。不要加按文案匹配的兜底；`APPROVAL_CANCELLED` / `APPROVAL_UNAVAILABLE` 不触发。改拒绝策略相关代码后必须让 `check-official-template.ts` 漂移校验通过。
7. **只读 git / 基础命令快路径是严格解析器，不是模式清单，必须 fail-closed。** 放宽语法、加命令或改分层前先读对应 ADR 和测试；任何无法证明「不写、不执行、不联网」的链路都要落回 ask。smart 五步流水的顺序不能乱：危险清单 → 只读快路径 → 会话记忆 → LLM 分类器 → fail-safe。改命令契约还要同步自带 skill 的 `SKILL.md`。smart 的单条 sleep 硬拒绝在闸门里，排在五步流水线之前，五步顺序不变。
8. **PTC 里 `run_code` 是 transport，不属于任何工具族**，它放 `autoAllowTools`，顶层调用按代码结构裁决，程序内每个 `tools.*` 子调用仍按真实工具名重入同一个闸门。
9. **版本与兼容线三个包一起走。** DSH peer 范围、devDependencies 精确钉的宿主版本按 CONTEXT.md「DSH dependency line」维护；升级 DSH 线时参考 `docs/` 里最新一份兼容性审计，不能凭 README 猜测。只通过 GitHub 分发，不发 npm registry。

## 改动流程

- 行为、配置、术语变化：同步更新 `CONTEXT.md`、`README.md`、`README.zh.md`、`CHANGELOG.md` 的 Unreleased，以及相关 `docs/adr/`。
- 闸门行为变化必须补 `test/gate-*.test.ts`；默认工具族名单由 `test/tool-family-defaults.test.ts` 钉住；bundle 安装形态由 `test/bundle-install-shape.test.ts` 钉住。
- 收尾时 `pnpm build`、`pnpm test`、`pnpm typecheck` 全过，并确认 `lib/` 已包含在提交范围内；不要提交 `.codegraph/`、`node_modules/` 或本地笔记目录。
