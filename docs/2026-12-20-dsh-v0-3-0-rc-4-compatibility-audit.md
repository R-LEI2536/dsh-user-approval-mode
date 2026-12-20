# dsh-user-approval-mode v0.17.1 升 DSH v0.3.0-rc.4 兼容性审计

- **对象**：`dsh-user-approval-mode` `0.17.0` → `0.17.1`（新分支 `dsh-0.3.0-rc4`，worktree `.agents/worktrees/dsh-0.3.0-rc4`，基线 `main@a49dcb4`）
- **指南**：`deepseek-harness-dsh-v0.3.0-rc.2/DSH-0.3.0-rc.4-插件升级指南.md`（§4.4 给出本插件的必修面）
- **目标运行时**：`0.3.0-rc.4`（目标快照根 `package.json:3`）
- **本机环境**：Node `v26.15.0`、pnpm `11.28.5`；本次会话的 shell 里没有 `dsh` 命令，兼容门改用本轮安装的 `@deepseek-ai/dsh-app-boot@0.3.0-rc.4` 实算，没有借用旧宿主的实现
- **执行日期**：2026-12-20
- **状态**：已提交并合并到 `main`，作为 `v0.17.1` 发布

本轮**执行了**依赖安装、锁文件重生成、`pnpm run typecheck`、201 个测试、`pnpm run build`、兼容门实算和 bundle patch 解析；**没有执行** rc.4 宿主上的 `dsh plugin add` 安装门、冷启动和浏览器验证（本会话没有可用的 `dsh` 命令，也没有把这一版装进真实 profile）。

## 一、结论

1. 这次只动依赖声明和版本文档，不改源码，也不抬 peer 下限。15 个 `@deepseek-ai/dsh-*` devDependencies 从 `0.3.0-rc.2` 精确钉到 `0.3.0-rc.4`，`cordis` / `schemastery` 的 dev 钉从 `4.2.0` / `3.20.0` 跟到 `4.2.1` / `3.20.1`；15 条 peer 仍是 `^0.3.0-rc.2`，安装下限不变。
2. 指南 §4.4 对本插件的必改项只有这两条依赖声明，源码不用改。`ui-approval` 新增的可选字段 `rejectCountdown`、`user-questions` 的截止时间都不在本插件的消费面里；`tool-bash` 执行侧的 `description` 变可选也不影响本插件的 shell 归类。
3. 兼容门实算通过：现役声明在 `0.3.0-rc.4` 下放行，三组对照都被拒；同一份声明在 `0.3.0-rc.2` 下也放行（peer 范围本来就是宽的），在 `0.2.2-rc.3` 和 `0.4.0-rc.1` 下被拒。
4. `pnpm typecheck`、201 个测试、`pnpm build` 全部退出 0。重建后的 `lib/client.js` 只差 CSS Module 哈希和构建目录的绝对路径注释，没有代码变化，所以把这份纯路径噪声丢掉了，`lib/` 保持仓库里原来的字节。
5. CUA 默认开启（`ui-cua.enabled` 与 `offerSkill` 默认 `true`）是宿主行为。开启审批模式（非默认的 `off`）时，`cua` / `cua_run_code` 不在本插件的默认工具名单里，仍按 `unclassified: ask` 处理；本轮按指南建议保持 `ask`，不把它们加进 `autoAllowTools`，默认 `off` 模式不变。

## 二、`package.json` 差异

| 字段 | 0.17.0 | 0.17.1 | 说明 |
|---|---|---|---|
| `version` | `0.17.0` | **`0.17.1`** | 按 patch 递增（指南 §4.4 建议） |
| 15 个 `@deepseek-ai/dsh-*` devDeps | `0.3.0-rc.2`（精确） | **`0.3.0-rc.4`（精确）** | devDeps 不进兼容门，只用来对着目标 rc 做类型验证和构建 |
| `@deepseek-ai/cordis` devDep | `4.2.0` | **`4.2.1`** | 目标宿主包的 peer 是 `~4.2.1`；插件自己的 peer `>=4.0.5` 不变 |
| `@deepseek-ai/schemastery` devDep | `3.20.0` | **`3.20.1`** | 目标 `dsh-settings` 的 peer 是 `~3.20.1`；插件自己的 peer `>=3.18.5` 不变 |
| 15 条 `@deepseek-ai/dsh-*` peers | `^0.3.0-rc.2` | **不变** | 保持覆盖 rc.2、rc.3、rc.4 和后续 `0.3.0` 版本 |
| `dependencies` / `files` / `dsh` / `scripts` | — | **不变** | 运行期依赖仍是 `@rh854lkjd/dsh-tool-list-dir >=0.2.7`、`acorn`、`zod` |

`pnpm-lock.yaml` 已跟踪，随本次升级重生成：15 个直接 DSH devDeps 全部解析到 `0.3.0-rc.4`，文件里不再有 `0.3.0-rc.2`；`cordis 4.2.1`、`schemastery 3.20.1`、`cordis-plugin-group/include/loader 1.2.1`、`cosmokit 1.10.1`。`@rh854lkjd/dsh-tool-list-dir` 仍解析到 `0.3.3`，没有趁机升级。`pnpm-workspace.yaml` 未改：现有 `minimumReleaseAgeExclude` 已整段豁免 `@deepseek-ai/dsh-*`、`@deepseek-ai/cordis*`、`@deepseek-ai/cosmokit`、`@deepseek-ai/schemastery`。

## 三、指南 §4.4 逐条核对

| # | 指南要求 | 本轮结果 | 证据 |
|---|---|---|---|
| 1 | 15 个 DSH devDeps 改为 `0.3.0-rc.4`；cordis / schemastery 改为 `4.2.1` / `3.20.1` | 已改 | `package.json`、`pnpm-lock.yaml` |
| 2 | peer 范围保持 `^0.3.0-rc.2`；无源码改动 | peer 未动；`src/` 无改动 | `git status` 只有依赖与文档；源码扫描 0 命中 |
| 3 | 重建 `lib/`；跑 typecheck、test、build；更新 lockfile 和文档 | 三项命令均通过；`lib/` 产物只出现路径噪声，已还原；文档已同步 | 见 §五、§六 |
| 4 | CUA 默认开启后保持 `unclassified: ask`，不顺手加进 `autoAllowTools` | 保持 `ask` | 未改默认配置、`README` 与测试 |
| 5 | list-dir 依赖 `>=0.2.7` 接受新版；旧解析 `0.3.3` 是既有遗留，不混进本次升级 | 仍解析 `0.3.3`，范围未改 | `pnpm-lock.yaml` |

`TODO.md` 里没有 rc.2 / 15 个 peer 的旧说法（只有 smart 分类器的待办），所以没有为这次升级改写它；指南里提到的状态更新在 `README.md`、`README.zh.md`、`CONTEXT.md`、`CHANGELOG.md` 四处完成。

## 四、兼容门实测

用真实的 `evaluatePluginCompatibility` 实算。实现取自本轮 devDependencies 带进来的 `@deepseek-ai/dsh-app-boot@0.3.0-rc.4`（在 `node_modules/.pnpm` 里，版本 `0.3.0-rc.4`），没有用包名字符串推算，也没有借用旧宿主。因为 shell 里没有 `dsh` 命令，`compat-gate.mjs` 和 `verify-all.mjs` 的 `--dsh-bin` / `DSH_BIN` 指向了该包的 `lib/index.js`；门禁函数本身仍是 rc.4 的真实代码。

| 清单 | 运行时 | 结果 |
|---|---|---|
| 本轮现役声明（15 × `^0.3.0-rc.2`） | `0.3.0-rc.4` | **PASS**（返回 `undefined`） |
| 对照 A：`engines.dsh` 精确 `0.3.0-rc.2` | `0.3.0-rc.4` | **REJECT**（`requirements.engines.dsh = 0.3.0-rc.2`） |
| 对照 B：去掉 `engines`，单条 dsh peer 精确 `0.3.0-rc.2` | `0.3.0-rc.4` | **REJECT**（`requirements.@deepseek-ai/dsh-api-remotes = 0.3.0-rc.2`） |
| 对照 C：`engines.dsh` 精确 `0.3.0-rc.4` | `0.3.0-rc.2` | **REJECT**（`requirements.engines.dsh = 0.3.0-rc.4`） |
| 同一份声明 | `0.3.0-rc.2` | **PASS**（宽 peer 范围，非对照） |
| 同一份声明 | `0.2.2-rc.3` | **REJECT**（下限没动，旧线仍不接纳） |
| 同一份声明 | `0.4.0-rc.1` | **REJECT**（`^0.3.0-rc.2` 不覆盖下一条 0.x 线） |

`compat-gate.mjs` 输出 `compat-gate: ok`；`verify-all.mjs` 输出 `bundle patches (1) OK ./cordis.patch.yml`、`compat-gate: ok`、`verify-all: ok`。仓库根没有 `check-*.mjs`，所以这一项为空。

## 五、安装、构建与产物

- 安装命令：`pnpm install --config.minimumReleaseAge=0 --store-dir=/home/hive/projects/dsh-plugin_dev/dsh-user-approval/.pnpm-store`。worktree 里原本没有 `node_modules`，这里复用了主仓库已有的可写 store；store 目录被 `.gitignore` 忽略，不会进提交。
- 解析结果：15/15 个直接 DSH devDeps 落在 `0.3.0-rc.4`；`cordis 4.2.1`、`schemastery 3.20.1`、`react 19.3.1`、`react-dom 19.3.1`、`@types/react 19.3.3`、`@types/react-dom 19.3.0`。只有 DSH 线、`cordis` 线、`schemastery` 和随行的 `cordis-plugin-*` / `cosmokit` 版本变化，没有无关依赖升级。
- `pnpm typecheck`：`tsc -p tsconfig.test.json`，退出 0，无错误。
- `pnpm test`：201 个测试全部通过，0 失败、0 跳过。
- `pnpm build`：`tsc && tsdown` 成功；`lib/client.js` 重新生成后，diff 只有两个 CSS Module 的类名哈希（因为构建目录的绝对路径变了）和对应的 `//#region` 路径注释，组件的 JS 代码没有变化。指南要求区分这类路径变化与真正的代码变化，所以执行 `git restore lib/client.js` 把这份噪声还原，最终 `lib/` 不产生 diff。
- `pnpm peers check`：退出 1，仍有 7 条未满足 peer 警告，全部来自既有的 `@rh854lkjd/dsh-tool-list-dir@0.3.3` 链路（它要 `cordis ~4.0.4`、`schemastery ~3.18.4`、`dsh-tools ^0.2.0-rc.1`、`dsh-system-prompt ^0.2.0-rc.1`，它拖进来的 `@deepseek-ai/dsh-fs@0.2.0-rc.2` 又要 `dsh-brand` / `dsh-llm` / `dsh-sandbox@0.2.0-rc.2`）。本轮升级的 15 个包没有新增警告；这条旧链的清理按指南留给另一个提交。

## 六、源码与 API 面核对

指南 §3 没有给本插件列源码必改项。为确认不是漏看，我在 `src/` 里扫了与本插件表面积相关的名字和 rc.2/rc.4 变化点：

`rejectCountdown`、`userQuestions`、`settingsScope`、`assertNever`、`send_button_click`、`startSession`、`whenDraftExists`、`clearPreviousDraft`、`TooltipSide`、`dsh-invariants`

结果：**0 命中**。原因不是巧合：

- 本插件不做工具注册，也不写 preset、bundle 行或 session projection；它只挂 `tools/pre-execute` 钩子、占两个 client slot（`conversation.input.left` 的 chip 和 `settings.section` 的设置页）、注册 `/approval-mode` 命令、配置一次 settings，以及经可选 `skills` 服务注册 skill provider。
- rc.2 → rc.4 的变更中，与本插件相关的只有 `ui-approval` 新增可选字段 `rejectCountdown` 和 `user-questions` 的截止时间，本插件都不消费；`tool-bash` 模型侧 schema 的 `required` 仍是 `description`、`command`，本插件的 shell 归类不受影响。
- 15 个 peer 包名在 rc.4 仍然存在；`tsc` 面对 rc.4 类型 0 错误，也说明用到的导入和类型没有被改名或删除。

## 七、未验证与待办

- **rc.4 宿主上的验证全部待做**：`dsh plugin --profile <name> add` 安装门、冷启动（stderr 不应出现本插件的 `disabling profile plugin row` 或 `skipping profile bundle`）、Web UI 里 chip 与设置页的渲染和 locale 文案、`/approval-mode` 往返，以及 `/client` 在真实模块加载器里的解析。本轮只有静态检查与兼容门两层证据。
- **CUA 行为只在源码层面确认**：审批模式下（非默认 `off`），`cua` / `cua_run_code` 仍按 `unclassified: ask` 处理；在 macOS/Windows 的 rc.4 宿主上触发一次 CUA 工具审批，确认归类、应用授权和系统输入限制都符合预期。Linux 上无法观察这一步。
- **`@rh854lkjd/dsh-tool-list-dir` 需要自己的升级轮**：它当前解析到 `0.3.3`，peer 仍指向 0.2.x，与本插件的 rc.4 声明不匹配；它不在本插件的 `src/` 里被使用，本轮按指南保持不动。
- 本次改动已随 `v0.17.1` 提交并合并到 `main`；升级分支 `dsh-0.3.0-rc4` 仅本地保留。
