# dsh-approval-policy-bundle v0.20.1 升 DSH v0.4.0-rc.1 兼容性审计

- **对象**：`dsh-approval-policy-bundle` `0.20.0` → `0.20.1`（分支 `dsh-0.4.0-rc1`，worktree `.agents/worktrees/dsh-0.4.0-rc1`，基线 `main@087c78e`）
- **指南**：`/home/hive/projects/dsh-plugin_dev/deepseek-harness-dsh-v0.3.0-rc.4/DSH-0.4.0-rc.1-插件升级指南.md`（§4.4 给出本插件的必修面）
- **目标运行时**：`0.4.0-rc.1`（目标快照 `deepseek-harness-dsh-v0.4.0-rc.1` 根 `package.json:3`）
- **本机环境**：Node `v26.15.0`、pnpm `11.28.5`；PATH 上没有 `dsh`，兼容门借用基线快照 `.tmp-compat/node_modules` 中已安装的 `@deepseek-ai/dsh-app-boot@0.4.0-rc.1`
- **执行日期**：2026-12-27
- **状态**：已提交（`0a9f157`）并合并到 `dev`，随 `v0.20.1` 发布（tag `v0.20.1` 指向 `b9c4c40`）；worktree 分支 `dsh-0.4.0-rc1` 保留

本轮**执行了**依赖安装、锁文件重生成、`pnpm run build`、`pnpm run typecheck`、`pnpm run test`（审批模式 255 个测试；拒绝策略测试与 `ci:drift`）、兼容门实算和 bundle patch 解析 `[实跑]`；**没有执行** `0.4.0-rc.1` 宿主上的 `dsh plugin add` 安装门、冷启动和浏览器验证 `[未验证]`。

## 一、结论

1. 指南 §4.4 对本插件的必改面是版本声明与文档，源码无必修项 `[源码]`。三个包版本从 `0.20.0` 改为 `0.20.1`；DSH devDeps 精确钉到 `0.4.0-rc.1`（根 19 / mode 17 / reject 11），`cordis` / `schemastery` dev 钉到 `4.3.0` / `3.21.0`；根与 mode 的 17 条 DSH peer 改为 `^0.3.0-rc.2 || ^0.4.0-rc.1`，reject 的 11 条改为 `^0.2.2-rc.3 || ^0.3.0-rc.2 || ^0.4.0-rc.1`；没有新增 `engines.dsh` `[实跑]`。
2. `pnpm install` 后 lockfile 直接解析到目标版本：19/17/11 个 DSH devDeps 全部落在 `0.4.0-rc.1`，`cordis 4.3.0`，`schemastery 3.21.0`，`react` / `react-dom` 19.3.1，`@rh854lkjd/dsh-tool-list-dir` 仍为 `0.3.3` `[实跑]`。
3. `pnpm run build`、`pnpm run typecheck`、`pnpm run test` 全部退出 0：审批模式 255 个测试通过，拒绝策略测试通过且 `ci:drift` 通过 `[实跑]`。构建重新生成的 `lib/client.js` 出现 CSS Module 类名哈希与 `//#region` 绝对路径注释变化，属于构建路径噪声；本次没有源码改动，已还原两份产物，最终 diff 不含 `lib/` 噪声 `[实跑]`。
4. 兼容门实算通过：三个 shipped manifest 在 `0.4.0-rc.1` 与 `0.3.0-rc.4` 下 PASS，在 `0.5.0` 下 REJECT；三组对照在目标运行时下都被拒 `[实跑]`。
5. `pnpm peers check` 仍有 7 条未满足 peer，全部来自既有的 `@rh854lkjd/dsh-tool-list-dir@0.3.3` 旧链路，与本次升级的 devDeps 无关 `[实跑]`。
6. 源码核对：`smart-classifier.ts:537` 的 `source: { kind: 'plugin' }` 是一次性分类请求；`session.header?.cwd`（`smart-classifier.ts:753`）仍存在；`mode/src/index.ts:468` 只调用 `persistence.list()`，不继承/实现 `SessionPersistence`；客户端 `inject` 仍是点号键（`src/client/index.ts:65`），目标仍兼容；源码中没有 `sessionDirectory`、workflow / ralph 相关行 `[源码]`。

## 二、`package.json` 差异

| 字段 | 0.20.0 | 0.20.1 | 说明 |
|---|---|---|---|
| `version`（根 / mode / reject） | `0.20.0` | **`0.20.1`** | 按指南 §4.4 建议的 patch 递增 |
| 根 19 个 `@deepseek-ai/dsh-*` devDeps | `0.3.0-rc.4`（精确） | **`0.4.0-rc.1`（精确）** | devDeps 不进兼容门，只用于对着目标 rc 做类型验证与构建 |
| mode 17 个 `@deepseek-ai/dsh-*` devDeps | `0.3.0-rc.4`（精确） | **`0.4.0-rc.1`（精确）** | 含 `dsh-api-remotes` 等 17 项 |
| reject 11 个 `@deepseek-ai/dsh-*` devDeps | `0.3.0-rc.4`（精确） | **`0.4.0-rc.1`（精确）** | 含 `dsh-agent` 等 11 项 |
| 三处 `@deepseek-ai/cordis` devDep | `4.2.1` | **`4.3.0`** | 目标宿主包的 peer 是 `~4.3.0`；插件 peer 保持 `>=4.0.5` / `^4.0.5` |
| 三处 `@deepseek-ai/schemastery` devDep | `3.20.1` | **`3.21.0`** | 目标 `dsh-settings` 的 peer 是 `~3.21.0`；插件 peer 保持 `>=3.18.5` / `^3.18.5` |
| 根 / mode 17 条 DSH peer | `^0.3.0-rc.2` | **`^0.3.0-rc.2 \|\| ^0.4.0-rc.1`** | 覆盖 0.3.0-rc.2 到 0.3.x 与 0.4.0-rc.1 到 0.4.x，不覆盖 0.5.0 |
| reject 11 条 DSH peer | `^0.2.2-rc.3 \|\| ^0.3.0-rc.2` | **`^0.2.2-rc.3 \|\| ^0.3.0-rc.2 \|\| ^0.4.0-rc.1`** | 保留 reject 既有的 0.2.2 分支并追加 0.4.0 范围 |
| 根 / mode / reject 的 `engines` | — | **不变（未新增 `engines.dsh`）** | 门禁仍由 DSH peer 决定；不额外改变门禁语义 |
| `dependencies` / `files` / `dsh` / `scripts` | — | **不变** | 运行期依赖仍是 `@rh854lkjd/dsh-tool-list-dir >=0.2.7`、`acorn`、`zod` |

`pnpm-lock.yaml` 已跟踪，随本次升级重生成：三个工作区包的 DSH devDeps 全部解析到 `0.4.0-rc.1`；`cordis 4.3.0`、`schemastery 3.21.0`；`@rh854lkjd/dsh-tool-list-dir` 仍解析到 `0.3.3`，没有趁机升级 `[实跑]`。`pnpm-workspace.yaml` 未改：现有 `minimumReleaseAgeExclude` 已按包名整段豁免 `@deepseek-ai/dsh-*`、`@deepseek-ai/cordis*`、`@deepseek-ai/cosmokit`、`@deepseek-ai/schemastery`，本轮解析无需追加 `--config.minimumReleaseAge=0` `[实跑]`。

## 三、指南 §4.4 逐条核对

| # | 指南要求 | 本轮结果 | 证据 |
|---|---|---|---|
| 1 | 根 / mode 17 条 DSH peer、reject 11 条 peer 改 union | 已改 | 三个 `package.json` `[实跑]` |
| 2 | 19 / 17 / 11 个 DSH devDeps 精确 `0.4.0-rc.1` | 已改 | `package.json` 与 `pnpm-lock.yaml` `[实跑]` |
| 3 | 三处 `cordis` `4.3.0`、`schemastery` `3.21.0` | 已改 | 三个 `package.json` `[实跑]` |
| 4 | 三处版本 `0.20.1` | 已改 | 三个 `package.json` `[实跑]` |
| 5 | 根 `pnpm install`、`pnpm run build`、`pnpm run typecheck`、`pnpm run test`（含 reject 的 `ci:drift`） | 全部退出 0 | 见 §五 `[实跑]` |
| 6 | `README.md:78`、`README.zh.md:78` 的兼容下限改为新范围 | 已改，不再写“≥ 0.3.0-rc.2” | `README.md:78`、`README.zh.md:78` |
| 7 | `CHANGELOG` 新增 0.20.1 段（保留已有 Unreleased 内容） | 已加；Unreleased 原内容保留 | `CHANGELOG.md:47` |
| 8 | `TODO` 新段 | 已加，记录待做的实机验证与后续项 | `TODO.md` |
| 9 | 源码无必修项；`kind: 'plugin'` 一次性分类请求不写入 Session | 未改源码；按源码复核 | §六 `[源码]` |
| 10 | `@rh854lkjd/dsh-tool-list-dir` 依赖不混入本次升级 | 未改声明；lock 仍为 `0.3.3` | `pnpm-lock.yaml` `[实跑]` |
| 11 | 可选：客户端 `inject` 点号键迁移 | 未做（非阻塞，指南 §5 建议另做） | §六 `[源码]` |

`CONTEXT.md` 的“DSH dependency line”段同步改写为两段 DSH 范围、当前 dev pin 和实测结论；历史审计文档不改写。

## 四、兼容门实测

用真实的 `evaluatePluginCompatibility` 实算。实现取自基线快照 `.tmp-compat/node_modules` 中已安装的 `@deepseek-ai/dsh-app-boot@0.4.0-rc.1`（通过 `DSH_BIN` 指向其 `lib/index.js`），没有用包名字符串推算，也没有借用旧宿主 `[实跑]`。

| 清单 | 运行时 `0.3.0-rc.4` | 运行时 `0.4.0-rc.1` | 运行时 `0.5.0` |
|---|---|---|---|
| `dsh-approval-policy-bundle`（根） | PASS | **PASS** | **REJECT** |
| `dsh-user-approval-mode` | PASS | **PASS** | **REJECT** |
| `dsh-user-approval-reject` | PASS | **PASS** | **REJECT** |

`compat-gate.mjs` 在根清单上的结果（目标 `0.4.0-rc.1`，上一个 `0.3.0-rc.4`）：

| 检查 | 结果 |
|---|---|
| 现役根 manifest at `0.4.0-rc.1` | **PASS**（返回 `undefined`） |
| 对照 A：`engines.dsh` 精确 `0.3.0-rc.4` | **REJECT**（`requirements.engines.dsh = 0.3.0-rc.4`） |
| 对照 B：去掉 `engines`，单条 dsh peer 精确 `0.3.0-rc.4` | **REJECT**（`requirements.@deepseek-ai/dsh-api-remotes = 0.3.0-rc.4`） |
| 对照 C：`engines.dsh` 精确 `0.4.0-rc.1` | **REJECT**（`requirements.engines.dsh = 0.4.0-rc.1`） |
| 同一份根声明 at `0.3.0-rc.4` | **PASS**（范围覆盖上一 rc 线，非对照） |

修改前的基线对照：当前根清单在 `0.4.0-rc.1` 下被拒（17 条 peer 都是 `^0.3.0-rc.2`），三组对照都被拒 `[实跑]`。

`verify-all.mjs` 输出 `bundle patches (1) OK ./cordis.patch.yml`、`compat-gate: ok`、`verify-all: ok`；仓库根没有 `check-*.mjs` `[实跑]`。

## 五、安装、构建与产物

- 安装命令：`pnpm install --store-dir=/home/hive/projects/dsh-plugin_dev/dsh-user-approval/.pnpm-store`。worktree 里原本没有 `node_modules`，复用了主仓库已有的可写 store；store 目录被 `.gitignore` 忽略，不会进提交 `[实跑]`。
- 解析结果：19/17/11 个直接 DSH devDeps 全部落在 `0.4.0-rc.1`；`cordis 4.3.0`、`schemastery 3.21.0`、`react 19.3.1`、`react-dom 19.3.1`、`@types/react 19.3.3`、`@types/react-dom 19.3.0`、`typescript 5.9.3`、`tsdown 0.22.14`、`tsx 4.23.15` `[实跑]`。
- `pnpm run build`：两个组件 `tsc && tsdown` 与根 `tsc` 成功，退出 0；两份 `lib/client.js` 重新生成后 diff 仅见 CSS Module 类名哈希与 `//#region` 绝对路径注释变化 `[实跑]`。
- `pnpm run typecheck`：`tsc -p tsconfig.test.json`（两个组件）与根 `tsc --noEmit` 通过，退出 0，无错误 `[实跑]`。
- `pnpm run test`：审批模式 255 个测试全部通过（0 失败、0 跳过）；拒绝策略 1 个测试通过，`ci:drift` 输出 `PASS approval error name` / `PASS approval rejection code` `[实跑]`。
- `lib/` 处理：本次没有 `src/` 改动，两个 `lib/client.js` 的 diff 是构建路径噪声，按仓库惯例执行 `git restore` 还原，最终工作区不包含 `lib/` 噪声 `[实跑]`。
- `pnpm peers check`：退出 1，7 条未满足 peer 全部来自既有 `@rh854lkjd/dsh-tool-list-dir@0.3.3` 链路（其要 `cordis ~4.0.4`、`schemastery ~3.18.4`、`dsh-tools ^0.2.0-rc.1`、`dsh-system-prompt ^0.2.0-rc.1`，以及它拖入的 `@deepseek-ai/dsh-fs@0.2.0-rc.2` 的 `dsh-brand` / `dsh-llm` / `dsh-sandbox@0.2.0-rc.2`）；本次升级的 19/17/11 个包没有新增警告 `[实跑]`。

## 六、源码与 API 面核对

指南 §4.4 没有给本插件列源码必改项。按指南点名的面核对：

- `kind: 'plugin'`：`packages/dsh-user-approval-mode/src/smart-classifier.ts:537` 仍为一次性 `llm.stream` 分类请求的 `source`；它不写入 Session，不经过 V4 消息来源校验，本轮不改 `[源码]`（运行期未在目标宿主实际发出请求 `[未验证]`）。
- `session.header?.cwd`：`src/smart-classifier.ts:753` 仍使用该字段，目标保留 `[源码]`。
- `SessionPersistence`：`packages/dsh-user-approval-mode/src/index.ts:463-469` 只调用 `persistence.list()`，不继承 / 实现 `SessionPersistence`，不命中新增抽象成员 `[源码]`。
- 客户端 `inject`：`packages/dsh-user-approval-mode/src/client/index.ts:65` 仍为 `['slots', 'remote', 'remote.commands', 'remote.models', 'locale', 'configForms']`；`0.4.0-rc.1` 的 `normalizeServiceName` 仍兼容点号键，冒号迁移属指南 §5 的可选建议 `[源码]`。
- 旧 `sessionDirectory` 与 workflow / ralph 行：`src/` 下命中 0 条；本插件不注册工具、不写 preset / bundle 行、不调用目录读取 API `[源码]`。
- 版本范围校验：`evaluatePluginCompatibility` 实算已覆盖（见 §四）`[实跑]`。

## 七、未验证与待办

- **`0.4.0-rc.1` 宿主上的验证全部待做**：`dsh plugin --profile <name> add` 安装门、冷启动（stderr 不应出现本插件的 `disabling profile plugin row` 或 `skipping profile bundle`）、Web UI 里 chip / 设置页 / reject card 的渲染与 locale 文案、`/approval-mode` 往返，以及 `/client` 在真实模块加载器里的解析 `[未验证]`。
- **`kind: 'plugin'` 分类请求未在目标宿主实际发出**：按源码它不进入 V4 持久化校验，但运行时如果 adapter 拒绝该 source，仍需改成 producer-owned kind `[未验证]`。
- **`@rh854lkjd/dsh-tool-list-dir` 仍锁在 `0.3.3`**：其旧 peer 链产生 7 条 peer 警告；它不在本插件 `src/` 里被 import，本轮按指南保持不动，等 list-dir `0.4.7` 发布后另开提交清理 `[实跑]`/`[源码]`。
- **真实数据启动前备份**：按指南 §7，第一次在真实数据上启动 `0.4.0-rc.1` 前备份 `workspace.json`、`schedule.json` 与实际使用的 SQLite 数据库 `[源码]`。
- 本轮改动已提交（`0a9f157`）并合并到 `dev`，随 `v0.20.1` 发布（tag `v0.20.1` 指向 `b9c4c40`）；worktree 与分支保留。
