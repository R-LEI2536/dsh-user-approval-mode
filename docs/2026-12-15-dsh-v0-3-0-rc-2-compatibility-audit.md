# dsh-user-approval-mode v0.17.0 升 DSH v0.3.0-rc.2 兼容性审计

- **对象**：`dsh-user-approval-mode` `0.16.1` → `0.17.0`（分支 `chore/dsh-0.3.0-rc.2`，基线 `origin/main@d9506ed`，即已发布的 `v0.16.1`；先 rebase 到线上 main，保留 0.15.0–0.16.1 的全部功能）
- **指南**：`deepseek-harness/DSH-0.3.0-rc.2-插件升级指南.md`（§4.3 给出本插件的必修面）
- **目标运行时**：`0.3.0-rc.2`（本地 git 标签 `dsh-v0.3.0-rc.2`，版本只读该标签 `package.json:3`；rc.1 解压快照仅留作前期对照）
- **本机宿主**：`dsh 0.2.2-rc.3`；Node `v24.18.0`（低于目标树的 `engines.node` 下限，见 §八）
- **执行日期**：2026-12-15

本轮**执行了**依赖安装、锁文件重生成、`tsc`、199 个测试、`pnpm build`、兼容门实算、废弃 API 扫描；**没有执行** 0.3.0-rc.2 宿主上的冷启动、`dsh plugin add` 安装门与浏览器验证——本机宿主仍是 0.2.2-rc.3，且 Node 未达 0.3.0 的下限（§八）。

> **2026-12-17 补记**：审批模式持久化新增第 16 条 DSH peer
> `@deepseek-ai/dsh-storage-domain`（peer `^0.3.0-rc.2` / dev `0.3.0-rc.2`），
> `zod` 运行时依赖从 `^4.4.3` 改为精确 `4.6.6`。当前依赖计数为 16；兼容门在
> `0.3.0-rc.2` 上复算仍为 PASS，`0.2.2-rc.3` 仍被拒；测试数为 210。下文 §二、§五、
> §六中的 15 / 199 是 2026-12-15 当轮的记录，当前值以本补记为准。

> **2026-12-19 补记**：审批模式残留清理新增第 17 条 DSH peer
> `@deepseek-ai/dsh-session-persistence`（peer `^0.3.0-rc.2` / dev
> `0.3.0-rc.2`）；当前依赖计数为 17，测试数为 222。兼容门在 `0.3.0-rc.2`
> 上复算仍为 PASS，`0.2.2-rc.3` 仍被拒。清理只在 `user_approval_mode` 存储域
> 打开、`sessionPersistence` 与 `sessions` 都可用时于后台执行；两边的会话列表
> 取并集，归档会话及从工作区移除但日志仍存在的会话保留；服务缺失时跳过，
> 列表失败时不删除任何记录，删除失败只记日志，均不阻断启动。下文 §二、§五、§六中的 15 / 199 与上一则补记
> 中的 16 / 210 是此前轮次的记录，当前值以本条为准。

> **2026-12-21 合并到 dev 后补记**：审批模式持久化与残留清理两条改动合入
> `dev`（0.18.0 之后，CHANGELOG 记在 Unreleased）。devDependencies 跟随主线钉
> `0.3.0-rc.4`，peer 仍为 `^0.3.0-rc.2`；`zod` 钉 `4.6.6`。当前 17 条 DSH peer、
> 247 个测试；`pnpm typecheck`、`pnpm test`、`pnpm build` 通过，兼容门在
> `0.3.0-rc.4` 上复算 PASS、`0.2.2-rc.3` 被拒。上面两则补记中的 `0.3.0-rc.2`
> dev 版本与 210 / 222 测试数是分支开发当轮的记录，当前值以本条为准。

## 一、结论

1. **本版只对齐 0.3.0 一条线，不再兼 0.2.2。** 这是上一轮定下的方向：`0.2.2` 线即将停用，留着双线会逼我们继续用客户端包的包根 import，把 `/client` 迁移一直压后。产物还没正式投入使用，本轮直接把下限抬到 `0.3.0-rc.2`（§三）。
2. **改动集中在依赖声明与 client 侧的 import 路径**：15 条 dsh peer 为 `^0.3.0-rc.2`，15 个 dsh devDep 精确钉 `0.3.0-rc.2`；React peer 为 `^19.3.1`，并按指南 §3.2 补上 `react-dom` peer 与 `react-dom` / `@types/react-dom` dev；两个组件与类型增补从 `/client` 取值；`lib/` 因此真实重建（§二、§四、§七）。
3. **宿主 API 面没有需要重写的契约。** 0.3.0-rc.2 类型下 `tsc` 0 错误、199 个测试通过；指南 §3 的废弃/改名清单在 `src/` 命中 0 条（§六）。
4. **兼容门实算通过**：现役声明在运行时 `0.3.0-rc.2` 下放行，三组对照全部被拒；同一份声明在 `0.2.2-rc.3` 下**被拒**——这正是新版的下限，不是意外（§五）。
5. **rc.1 → rc.2 的增量不影响本插件。** 两标签间 68 个提交，本 fleet 引用的插件 API 源码没有实质变化；新增卡片只有 `v0.3.0-rc.2/cua-native-cleanup`（CUA 包搬目录与旧构建产物清理），本插件不加载 CUA 包、不写 `ui-cua` 配置。
6. **版本号取 `0.17.0`。** 线上 `origin/main` 已经发布了 `0.15.0`、`0.16.0`、`0.16.1`（`0.14.0` 也已发布），分支原先写的 `0.15.0` 与线上撞号；rebase 到 `origin/main@d9506ed` 后取下一个 minor `0.17.0`，保留线上 `0.15.0`–`0.16.1` 的全部功能与测试。分支也随目标改为 `chore/dsh-0.3.0-rc.2`。

## 二、`package.json` 差异

| 字段 | 0.16.1 | 0.17.0 | 说明 |
|---|---|---|---|
| `version` | `0.16.1` | **`0.17.0`** | `0.15.0`–`0.16.1` 已在 `origin/main` 发布，分支原先写的 `0.15.0` 与线上撞号，rebase 到 `origin/main@d9506ed` 后取下一个 minor |
| 15 个 `@deepseek-ai/dsh-*` devDeps | `0.2.2-rc.3`（精确） | **`0.3.0-rc.2`（精确）** | devDeps 不进兼容门，只用于对着目标 rc 做类型验证；精确钉避免 pnpm 11 的发布隔离把新 rc 判回旧 rc |
| 15 条 `@deepseek-ai/dsh-*` peers | `^0.2.1-rc.2` | **`^0.3.0-rc.2`** | 单线：`^0.2.x` 的上界是 `<0.3.0-0`，到不了新线；反过来 `^0.3.0-rc.2` 也不再接纳 `0.2.x`，旧宿主会被门禁禁用（§三） |
| `@deepseek-ai/cordis` devDep | `4.1.0` | **`4.2.0`** | 目标树 vendor 底座（指南 §1.4）；peer `>=4.0.5` 不变 |
| `@deepseek-ai/schemastery` devDep | `3.19.0` | **`3.20.0`** | 同上；peer `>=3.18.5` 不变 |
| `react` peer | `^18.2.0` | **`^19.3.1`** | 0.3.0 Web 外壳提供 React 19.3，且不再支持 React 18；单线后没必要再兼 18 |
| `react-dom` peer | 无 | **`^19.3.1`**（新增） | 指南 §3.2 要求两个 client 插件一并声明 |
| `react` devDep | `^18.2.0` | **`^19.3.1`** | 让 `tsc` 面对目标行会的 React 类型 |
| `react-dom` devDep | 无 | **`^19.3.1`**（新增） | 同上 |
| `@types/react` devDep | `~18.3.1` | **`~19.3`** | 同上，实际解析 `19.3.3` |
| `@types/react-dom` devDep | 无 | **`~19.3`**（新增） | 实际解析 `19.3.0` |
| `dependencies` | `@rh854lkjd/dsh-tool-list-dir >=0.2.7`、`acorn ^8.19.0`、`zod ^4.4.3` | **不变** | 线上 0.15.0 加入的 `acorn` 随分支 rebase 保留；见 §四最后一条 |
| `files` / `dsh.bundle` / `dsh.client` | — | **不变** | 产物形态与装载入口都没动 |

`pnpm-workspace.yaml` 未改：`minimumReleaseAgeExclude` 已按包名整段豁免 `@deepseek-ai/dsh-*`、`@deepseek-ai/cordis*`、`@deepseek-ai/cosmokit`、`@deepseek-ai/schemastery`，本轮目标包全部落在豁免内，lockfile 也确认解析到 `0.3.0-rc.2`。

## 三、为什么这次只留一条线

`semver.satisfies('0.3.0-rc.2', '^0.2.2-rc.1', { includePrerelease: true })` 为 **false**：`^0.2.x` 的上界是 `<0.3.0-0`。指南 §1.5 用真实 `evaluatePluginCompatibility` 实测过同一张表，本轮门禁的对照组也复现了同样的结论（§五）。指南同时实测 `^0.3.0-rc.2` 覆盖 `0.3.0-rc.3`、`0.3.0`、`0.3.1`，不覆盖 `0.4.0-rc.1`。

两种写法都合规：

- **双线** `^0.2.2-rc.1 || ^0.3.0-rc.2`：一份产物两条线都装得上，代价是必须避开只在 0.3.0 成立的新形态；
- **单线** `^0.3.0-rc.2`：安装下限跟着抬到 0.3.0，旧宿主被门禁禁用，可以放心采用 0.3.0 的推荐写法。

本插件选单线。原因是客户端包的形态变了：`ui-slots` / `ui-primitives` 在 0.3.0 里是 `immediately: true` 的动态插件包，推荐从 `<包名>/client` 取值，而包根是只导出空 `apply` 的 Host 入口。卡片刻意保留了“已构建插件的包根 `require` 与 `/client` 等价”这条兼容承诺，所以双线方案下继续用包根 import 也能跑——但那等于让一份即将停用的旧线决定新代码的写法，而且 `/client` 才是上游明确推荐的方向。既然 `0.2.2` 线本来就要放弃、产物又还没投入使用，直接切到 `/client`，把 peer 收到 `^0.3.0-rc.2`，两边口径一致。

React 同理：`react` / `react-dom` peer 从宽区间收成 `^19.3.1`。0.3.0 外壳提供 React 19.3，0.2.2 宿主提供 18；单线之后没有理由再声明 18。

## 四、上游 corridor 逐项对照（只列与本插件相关的项）

| 0.3.0 corridor 变化 | 是否命中 | 依据 |
|---|---|---|
| **React 19**：移除 `ReactDOM.render`、`findDOMNode`、`unmountComponentAtNode`、字符串 ref、旧 context、函数组件 `defaultProps` / `propTypes`，`useRef` 必须给初值 | **只命中声明面，组件代码不动** | `src/` 只有 `useState` / `useEffect` / `useSyncExternalStore` / `useRef<HTMLButtonElement \| null>(null)`（`src/client/ApprovalModeSettings.tsx:146`、`src/client/ApprovalModeChip.tsx:10,42`），没有 ReactDOM，也没有被移除的写法；`grep` 0 命中（§六）。产物里 `react` 与 `react/jsx-runtime` 仍是 external，没有自带 React 副本 |
| 三个 Client 包（`ui-slots` / `ui-primitives` / `ui-dockkit`）改为 `immediately: true` 的动态插件包，推荐从 `<包名>/client` 取值 | **命中，已迁** | 值 import 改到 `@deepseek-ai/dsh-client-ui-primitives/client`（两个组件），类型与 `declare module` 改到 `@deepseek-ai/dsh-client-ui-slots/client`；`tsdown.config.ts` 的 external 列表同步加上这两个子路径与 `react-dom`。重建后的 `lib/client.js` 里是 `require("@deepseek-ai/dsh-client-ui-primitives/client")`，不再是包根 |
| `tool-registry-roots`：`setExecutor`、`register(tool, {when})`、`resolve()`、`executable()`、`definitions()`、`schemas()`、`createRunCodeTool()`、行名 `tool-executor-*` → `tool-registry-*` | 否 | 本插件不注册工具、不碰执行器注册表；`src/` 对上述符号 grep 0 命中 |
| `tool-call-parent`：`ToolExecution.parent` 由 token 变成 `{ token, environment }` | 命中但**无需改** | `src/index.ts:319,594` 只判断 `exec.parent === undefined`（用来区分 PTC 子调用与原生调用），不与 token 比较、也不当 map 键 |
| cordis 4.2 的 `ctx.emit()` 改为聚合抛错 | 否 | `src/` 无 `ctx.emit(` 调用 |
| `apply_patch` 在 `tool-fs` 未显式配置时默认开启，进入工具表 | **命中，但行为是既有决定** | 本插件不装载工具，只做分类。`apply_patch` 不在四份出厂名单里，会落到 `unclassified: ask`——这正是 0.11.0 起就写进 README 的有意行为：部署方要用就把它加进 `editTools`。指南 §4.3 第 5 点要求“拍板”，本轮维持现状并保留文档说明 |
| Session 日志格式 / SQLite schema 拆包 | 否 | 本插件不直接写会话存储、不挂 DB 后端；两树 `SESSION_FORMAT_VERSION` 都是 4 |
| `engines.node` 从 `>=24.9.0` 抬到 `^24.22.3 \|\| >=26.13.1` | **影响宿主，不影响插件** | 插件自身不声明 `engines.node`；但本机 Node 是 `24.18.0`，低于宿主新下限，所以本机起不了 0.3.0 宿主（§八） |
| rc.1 → rc.2 增量（68 个提交、新增卡片 `v0.3.0-rc.2/cua-native-cleanup`） | 否 | 本插件不加载 CUA 包、不写 `ui-cua` 配置；rc.2 增量集中在 `.agents/`、`docs/`、CUA 包从 `packages/experimental/` 搬到 `packages/computer-use/` 与各包版本号，本 fleet 引用的插件 API 源码无实质变化 |
| 补入 `v0.2.2-rc.1` 目录的 5 张卡（`package-export-cleanup`、`ptc-bootstrap-protocol`、`ptc-inspect-output`、`ptc-scoped-repl-default`、`web-fetch-transport-error-codes`） | 否 | 本插件不引用那三个被清导出的包、不配置 `launch.bootstrapPath`、不调用 `ctx.web.fetch`、不读 PTC 完成值或程序格式；`run_code` 只当审批传输层（`autoAllowTools`、`exec.parent`），不读 PTC 的输出 |
| `@rh854lkjd/dsh-tool-list-dir` 这条运行期依赖 | **不变** | 声明是 `>=0.2.7`，本轮解析到 `0.3.3`；它自己的 peer 仍写 `~4.0.4` / `^0.2.0-rc.1`，在 `0.3.0-rc.2` 宿主上会被门禁判为不兼容。这是它的升级轮要解决的事（0.4.3 已发布但被 pnpm 的发布隔离挡住，未在豁免名单里），本轮不动，也不把它写进本插件的兼容结论 |

## 五、兼容门实测

用**真实**的 `evaluatePluginCompatibility` 实算，实现来自 `@deepseek-ai/dsh-app-boot@0.3.0-rc.2`（npm 装到 `.agents/gate`，临时目录、未入库），脚本是 skill 自带的 `compat-gate.mjs`：

| 清单 | 运行时 | 结果 |
|---|---|---|
| 本轮现役声明（15 × `^0.3.0-rc.2`，react / react-dom `^19.3.1`） | `0.3.0-rc.2` | **PASS**（返回 `undefined`） |
| 对照 A：`engines.dsh` 精确 `0.2.2-rc.3` | `0.3.0-rc.2` | **REJECT**（`requirements.engines.dsh = 0.2.2-rc.3`） |
| 对照 B：去掉 `engines`，单条 dsh peer 精确 `0.2.2-rc.3` | `0.3.0-rc.2` | **REJECT** |
| 对照 C：`engines.dsh` 精确 `0.3.0-rc.2` | `0.2.2-rc.3` | **REJECT** |
| 旧运行时下的现役声明 | `0.2.2-rc.3` | **REJECT**——单线的预期行为，旧宿主会整条 bundle 被跳过 |

判定式与指南 §1.5 一致：有 `engines.dsh` 就只看它，否则逐条校验 `peerDependencies` 里的 `@deepseek-ai/dsh*`，比较用 `semver.satisfies(runtime, range, { includePrerelease: true })`。

## 六、§3 废弃/改名清单核对（命中 0 条）

grep 词表（`path=src`）：`ReactDOM`、`findDOMNode`、`unmountComponentAtNode`、`defaultProps`、`propTypes`、`JSX.Element`、`setExecutor`、`createRunCodeTool`、`tool-executor-native`、`ctx.emit(`、`sessionProjections`、`subagentModelSelection`、`register(` 的第二参形态；另查包根 import `@deepseek-ai/dsh-client-ui-primitives'` / `@deepseek-ai/dsh-client-ui-slots'`。

结果：**0 命中**。为什么这些不可能是本插件的命中面：

- 本插件注册的东西没有变：一个 `tools/pre-execute` 钩子、两个 client slot occupant（`conversation.input.left` 的 chip、`settings.section` 的设置页）、`/approval-mode` 命令、一次 `settings.configure`，以及经可选 `skills` 服务注册的 skill provider。
- 不注册工具、不写 preset、不挂 bundle 行、不读 system-prompt 负载、不碰 projection / schedule / subagent / agent 运行时——上表里大量破坏面（`cua-*`、`forge-*`、`office-*`、`session-*`、`ptc-*` 等）因此天然不耦合。
- 两个 slot 的名字与注册方式在目标树里仍在（`PropsRuntime<'conversation.input.left'>`、`PropsRuntime<'settings.section'>` 在 0.3.0-rc.2 类型下编译通过，`ctx.slots.inject` / `register` 签名不变）。

## 七、安装、构建与产物

- 安装：`pnpm install --store-dir=.pnpm-store`。显式传 `--store-dir` 是因为仓库 `.npmrc` 的 `store-dir` 在 pnpm 11.28.5 下不生效，pnpm 仍去写只读的 `~/.local/share/pnpm/store/v11`，报 `EROFS`。
- 解析结果：15/15 dsh devDeps 落在 `0.3.0-rc.2`；`cordis 4.2.0`、`schemastery 3.20.0`、`react 19.3.1`、`react-dom 19.3.1`、`@types/react 19.3.3`、`@types/react-dom 19.3.0`。锁文件相对 `origin/main@d9506ed` 为 600 行增 / 575 行删（2167 → 2192 行），改动主要是版本号、peer 区段与新增的 react-dom 条目。
- `pnpm peers check`（exit 1）报的 6 条全部来自既存的第三方链：`@rh854lkjd/dsh-tool-list-dir@0.3.3` 要 `cordis ~4.0.4` / `schemastery ~3.18.4` / `dsh-tools ^0.2.0-rc.1` / `dsh-system-prompt ^0.2.0-rc.1`，它拖进来的 `@deepseek-ai/dsh-fs@0.2.0-rc.2` 又要 `dsh-brand` / `dsh-llm` / `dsh-sandbox@0.2.0-rc.2`。与 0.13.0 / 0.14.0 同一条旧依赖，**本轮没有新增告警**。
- 构建：`pnpm build`（`tsc && tsdown`）成功；`tsc` 没有报错，说明 15 个包的 `0.3.0-rc.2` 类型面与本插件用法相容。
- 产物：`lib/` 真实重建，随源码一起提交。`lib/client.js` 现在 `require("@deepseek-ai/dsh-client-ui-primitives/client")`；`react` 与 `react/jsx-runtime` 仍是 external；`react-dom` 进了 external 列表但产物里没有对它的 `require`（插件不直接 import 它，声明是为对齐宿主）。“CSS Module 哈希包含源码绝对路径”这一点仍在，所以本机构建的类名与维护者机器上的不同，它们只是内部查表键，宿主不感知。

## 八、未验证与待办

- **0.3.0-rc.2 宿主机验证全部待做**：`dsh plugin --profile <name> add` 安装门、冷启动、Web UI 里 chip 与设置页的实际渲染、locale 文案、`/approval-mode` 往返，以及 `/client` 子路径在真实模块加载器里的解析。本轮只有静态与门禁两层证据。
- **Node 必须先生级**：本机 `v24.18.0`，目标树要求 `^24.22.3 || >=26.13.1`（指南 §8 提到本机已装 26.15.0，但升级后的终端会话尚未生效）。不换 Node 起不了 0.3.0 宿主，也就跑不了上面那组验证。这是宿主升级轮的第一步，不是收尾项。
- **`apply_patch` 的分类维持 `unclassified: ask`**（§四第 6 条），与 0.11.0 起的文档一致；如果部署方希望它跟 `edit` 族走，在设置页把它加进 `editTools`。
- **`dsh-tool-list-dir` 需要自己的升级轮**：它被本插件当运行期依赖使用，而它当前的 peer 声明在 `0.3.0-rc.2` 宿主上过不了门。
