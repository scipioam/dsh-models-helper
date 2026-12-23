# AGENTS.md — dsh-models-helper 技术综述

面向编码智能体和新加入的开发者。产品介绍见 [README.md](README.md)，进度见 [ROADMAP.md](ROADMAP.md)。**新版从 [M4–M7 索引](docs/v2/README.md) 进入，一次只做用户指派的一个里程碑。**

> 如果仓库根目录有 `LOCAL.md`，那是当前机器的本地说明（不入库），记录了本机路径、资源限制和环境特殊情况，请一并阅读。

## 1. 当前实现基线（M5）

用户已于 2026-12-23 确认 M5 复核通过。页面、选模、更新中心及兼容限制见 [M5 交接记录](docs/v2/implementation/M5-review.md)，供应商分组、目录、更新计划、撤销与调度见 [M4 交接记录](docs/v2/implementation/M4-review.md)。M6 从已通过复核的 `work/m5` 接续，交接分支为 `work/m6`。

项目是一个 DSH **bundle**，包含 Host 插件和 Web Client 插件。M1–M3 从 models.dev / OpenRouter 拉取模型元数据，结合 DSH 自带的 pi-ai 模型目录（作为 compat 与推理档位的模板），生成或更新 `llm-pi-ai` 中的自定义供应商配置，并依据会话用量估算花费。**M3.0–M3.4 已完成（2026-11-18）**，包括 M1 的克隆/绑定/检查更新/字段锁/默认模型切换、M2 的本地价格表与每轮/会话花费、M3 的三个智能体工具（状态/检查/审批后应用）、界面与本地化打磨、图标与详情页。M3.5 发布按用户要求暂缓。M0 探针与 `probe-results/` 已清理。

## 2. 必读顺序

1. 先读 [ROADMAP.md](ROADMAP.md) 的当前状态。原型已于 2026-12-21 确认，无需重新征求设计意见；这不等于任何正式功能已验收。
2. 新版按 M4 → M5 → M6 → M7 串行派发。读[总览](docs/v2/README.md)、[共通规约](docs/v2/implementation/README.md)和本里程碑的**设计 + 实施计划**。子编号是该会话内的步骤，不是要求另开会话的任务。交付后停下等独立审核。
3. 对照当前源码和测试。本文 §4–§6 与[旧版设计](docs/DESIGN.md)说明 M3 基线，旧行为不自动成为新版要求。新旧差异以本阶段设计和下列规约为准；未涉及的既有功能不得顺手移除。
4. 涉及 DSH 的具体行为按 §10 核对当前安装。旧版记录、离线原型和本机笔记均不能代替运行验证。

## 3. 技术栈与硬性约定

| 约定 | 原因 |
|---|---|
| TypeScript 源码，esbuild 打包到 `lib/index.js`（Host，ESM/Node）与 `lib/client.js`（Client，IIFE） | DSH 直接加载 `lib/`；本地目录安装是 `link:`，不会替你构建 |
| **`lib/` 必须随源码一起提交**；改了 `src/` 就重新构建再提交 | 安装方无需运行构建脚本 |
| **运行时零依赖**：`@deepseek-ai/schemastery` 打包进 Host bundle；`dependencies` 保持为空 | `link:` 安装不会为被链接目录安装依赖；也避免安装脚本审批 |
| **不 import 任何 DSH 包**（包括类型）。所需服务的形状在 `src/host/dsh.ts`、`src/client/dsh.ts` 里按结构声明 | profile 插件无法稳定解析 DSH 内部包；结构类型让 DSH 小版本变动只影响局部 |
| Client 不 `require` 任何 DSH Client 包；React 由页面模块加载器在工厂函数执行时注入（`src/client/runtime.ts` 的 live binding） | DSH 的插件实践要求；Client 包随时可能变 |
| 样式只用 `--dsw-alias-*` 主题 token，类名统一 `dmh-` 前缀，以 `<style>` 元素渲染在组件内 | 跟随宿主主题与明暗模式，卸载即清理 |
| 文案全部走 Client locale 服务，命名空间 `dsh-models-helper`；`src/client/locales.ts` 中 `zh` 是键集合的真源，`en` 必须同键 | 中英文界面 |
| 插件配置字段一律 `.volatile()` | 才能通过 `settings.mutate` 在线修改且不重启插件 |
| **外部请求必须有授权**：显式同步/查询，或 M4 起用户主动开启且符合策略的 Host 定时同步。首次和升级默认关闭；账户目录与官方用量分开授权，额度只手动查 | 渲染、选模、体检、估价不访问外部来源。手动检查每次发条件请求；自动关闭不禁用手动操作。禁止主动模型测试 |
| **价格不写入 llm-pi-ai**：来源价快照存数据目录、手动覆盖存插件配置；金额不持久化，渲染时按本地价格表计算 | 保持 llm-pi-ai 配置干净；改价或同步后估算即时重算 |
| 构建和测试保持单进程：vitest 单 fork、无 watch，tsc 不与其他重任务并行 | 项目需要能在低配机器上开发 |

## 4. 目录结构（M3 基线及新版文档）

```
README.md               产品说明：是什么、怎么装、怎么用
AGENTS.md               本文
ROADMAP.md              阶段目标、任务、验收标准与进度
LOCAL.md                （不入库）当前机器的本地说明
cordis.patch.yml        bundle 补丁：插入 Loader 行 id=models-helper, name=dsh-models-helper
package.json            dsh.bundle / dsh.client 声明、exports、files
locale/{en,zh}.json     插件管理里显示的 meta.title / meta.description
icon.svg                插件图标（36×36）
lib/                    构建产物（入库）
scripts/build.mjs       esbuild：先 Host 后 Client，顺序执行
vitest.config.ts        单 fork、文件串行、无测试文件时通过
pnpm-workspace.yaml     不运行 esbuild 的安装脚本
src/shared/rpc.ts       前后端共用的 RPC 约定：endpoint 常量、方法表、价格/用量类型与投影 key
src/shared/cost.ts      纯计费公式：分段选档、缓存价回退、价格归一化、金额/Token 格式化
src/shared/selection.ts 纯选择规则：默认勾选、差异子集校验（界面/页脚/工具共用）
src/shared/errors.ts    RPC 错误码清单与 locale key 映射（本地化完整性测试用）
src/host/
  index.ts              Host 入口：导出 name / Config / apply；在 connection 可用时注册 RPC 方法
  rpc.ts                精确 Fetch 路由 /api/dsh-models-helper/rpc，说 Connection 的 client-request/server-response 信封
  dsh.ts                Host 侧 DSH 服务的结构类型
  domain.ts             compat 门控表、绑定/锁/价格覆盖、模型字段归一化与快照类型
  util.ts               deepEqual / cloneJson / errorText / iso
  merge.ts              合并引擎（纯）：thinkingLevelMap 转换、offered/withheld compat、同系列推断、价格合并
  diff.ts               差异引擎（纯）：快照/当前/来源三方比较、默认勾选、字段锁定
  pi-ai.ts              在运行时定位并加载已安装的 pi-ai 目录（模板）
  sources.ts            models.dev / OpenRouter 的读取与归一化为 SourceModel（带 online 标记）
  cache.ts              条件请求磁盘缓存（ETag/Last-Modified）；失败才回退旧副本并记录原因
  routes.ts             llm-pi-ai 配置的读取视图（effective/profile、路由目录、模型）
  store.ts              绑定与价格覆盖（插件 Config）、模型字段快照与价格快照（数据目录 JSON）、缓存状态
  prices.ts             价格表：覆盖 → 快照 → 模板 cost 的解析、prices RPC
  usage.ts              两个 session projection 单元（总量 / 每轮）与 wire 视图
  usage-math.ts         带符号的用量增量运算
  actions.ts            用户操作的唯一实现：status / clone / bind / diff / apply / lock / unbind / cache / defaultModel
  tools.ts              M3 智能体工具：status / check / apply + tools/pre-execute 审批门禁
  tool-summary.ts       工具结果的有界投影（计数 + 截断的模型/字段/价格样本）
src/client/
  index.tsx             Client 入口：window.__ModuleLoader__.load({ id, factory })，注册 locale 与 slot
  Card.tsx              供应商卡片面板：按内置 / 已绑定 / 未绑定渲染克隆、绑定、检查更新
  Wizards.tsx           克隆向导与绑定面板（内联展开，不用宿主弹层）
  Updates.tsx           M5 更新中心接替旧 DiffPanel 和 Sync，负责审核、勾选、锁定、应用和撤销
  Footer.tsx            页脚：绑定汇总、全部检查更新、来源缓存状态与刷新
  ui.tsx                useStatus、时间/字段格式化、徽标与横幅
  runtime.ts            React live binding
  api.ts                Host RPC 的类型化调用封装（传输错误折叠为 { ok: false }）
  dsh.ts                Client 侧 DSH 服务与 slot owner props 的结构类型
  prices.ts             Client 共享内存价格表（prices.list + 改价后失效重取）
  errors.ts             RPC 失败按 code 本地化（含 diff.error）；未知 code 走通用文案
  diff-selection.ts     差异面板的默认勾选（以 Host 的 defaultChecked 为准）
  Cost.tsx              每轮（turnTail）与会话（header utilities）花费显示
  cost-view.ts          花费显示的纯逻辑：预算、子会话聚合、投影值收窄
  Prices.tsx            供应商卡片内的价格表与内联改价
  locales.ts            zh / en 词典
  styles.ts             组件内样式（只用主题 token）
test/                   vitest 单元测试：merge/diff/sources/normalize/cache/apply/actions/
                        prices/usage/cost/cost-view/selection/diff-selection/tools/
                        tool-summary/locales，host-fixture.ts 提供内存版 HostContext
docs/DESIGN.md          M0–M3 历史设计
docs/v2/                总览与 M4–M7 设计，每阶段一份
docs/v2/implementation/ 共通规约与 M4–M7 实施计划，每阶段一份
prototype/              已确认的离线交互示例，不是 Client 入口或数据源
docs/DETAIL.md         插件详情页（英文，单图）
docs/DETAIL.zh.md      插件详情页（中文，单图）
docs/preview.svg       详情页配图（640×300，无文字）
```

## 5. DSH 集成点速查（以 0.2.2-rc.2 为准）

### Host

| 服务（`ctx.get(...)`） | 用途 | 代码位置 |
|---|---|---|
| `connection` | `connection.fetch.register({ path: '/api/dsh-models-helper/rpc', methods: ['POST'], requestBody: 'buffered', fetch })` 注册精确路由；**只有 owner Peer 能到达** | `src/host/rpc.ts` |
| `settings` | `describe()` 读各 namespace 的 `value`（生效值）/ `user`（profile 层）/ `revision`；`mutate(ns, ops, revision)` 按路径写入 | `src/host/store.ts`、`src/host/actions.ts` |
| `configEditor` | `entries()` 找 llm-pi-ai 的 Loader 行（用于定位其包目录） | `src/host/pi-ai.ts` |
| `pluginPackages` | `packageOf(specifier, parentURL)` 按 profile 的解析规则定位包目录 | `src/host/pi-ai.ts` |
| `llm` | `listConfigurableProviders()`：每条路由的 `declared`（`false` 为内置目录路由，`true` 为手工声明）等 | `src/host/actions.ts` |
| `profileContext` | `home`（DSH home）→ 数据目录 `<home>/integrations/dsh-models-helper/` | `src/host/store.ts` |
| `agentDefaultModel` | `currentSelection()` / `saveSelection()`：克隆后切换默认模型 | `src/host/actions.ts` |
| `credentials` | `resolve()` / `set()` / `unset()`：克隆时把原 key 复制到路由自己的 `<ROUTE>_API_KEY` 引用；`route.separateKey` 修复早期共享引用 | `src/host/actions.ts` |
| `tools` | `register({ name, description, parameters, output: { schema, render }, execute })` 注册模型工具；`tools/pre-execute` 返回 `{ kind: 'ask' }` 由 `ctx.approval` 解析 | `src/host/tools.ts` |

相关 settings namespace：`llm-pi-ai`（所有 pi-ai 供应商，路径 `providers.<routeId>`）与 `models-helper`（本插件，即 Loader 行 id）。

### Client

| 服务 / slot | 用途 |
|---|---|
| `connection.rpc.call('/api', 'dsh-models-helper/rpc', { method, args }, signal)` | 调用 Host；返回 `{ ok, value }` 或 `{ ok: false, error }` |
| `locale.register(ns, locale, dict)` / slot 选项 `locale: NS` | 组件通过 `props.t(key, params)` 取文案，`{name}` 占位插值 |
| `slots.inject(name, () => slots.register(options, Component))` | slot 消失时自动撤销、恢复时自动重装 |
| `settings.models.provider-card`（keyed，key=`llm-pi-ai`） | 每张 pi-ai 供应商卡片内的扩展区；owner props：`provider`（含 `provider` 路由 id、`declared`、`displayName`…）、`configured`、`keyConfigured` |
| `settings.models.footer`（list） | 模型页底部扩展区：绑定汇总、全部检查更新、来源缓存 |
| `conversation.chat.turnTail`（list，id=`dsh-models-helper-turn-cost`） | 每轮花费；owner 给 `turn`，标准 props 含 `useProjection` / `sessionId` / `useSessions` |
| `conversation.session.header.utilities`（list，id=`dsh-models-helper-session-cost`） | 会话累计（含子智能体）；点开按模型分项，弹层按锚点 `position: fixed` |
| `useProjection(key)` | 读取本会话的客户端可见投影值（baseline + `session/projection` 推送），未知 key 返回 `undefined` |
| `useSessions(s => s.byId)` | M5 目标 rc.4 要求传选择器。`byId[*].parentId` / `projectionValues` 用于子智能体聚合 |

`package.json` 的 `dsh.client.inject` 列出需要先激活的 Client 包（connection、locale、settings-models、ui-conversation、ui-chat），只用于排序激活，不会被 import。

### 智能体工具（M3）

| 工具 | 作用 | 网络/写入 | 实现 |
|---|---|---|---|
| `models_helper_status` | 路由、绑定、模板、缓存时间、默认模型 | 不联网、只读 | `helperStatus` |
| `models_helper_check` | 单路由或全部检查更新；失败回退缓存 | **每次强制联网**；刷新价格快照 | `bindingDiff` |
| `models_helper_apply` | 按 `revision` + 推荐/显式选择应用差异 | 写 `llm-pi-ai`；`tools/pre-execute` → `ask` | `bindingApply` |

工具结果是有界投影（见 `tool-summary.ts`），不是原始 `DiffResult`；`apply` 的选择必须落在最近一次 diff 内。审批由 DSH 的 `ctx.approval` 解析，通道缺失或策略为 `never` 时失败关闭。

### RPC 方法（M1 / M2）

| 方法 | 作用 | 网络/写入 |
|---|---|---|
| `helper.status` | 路由、绑定、模板、默认模型、缓存状态的快照 | 不联网、只读 |
| `cache.refresh` | 强制重新校验两个来源文档，返回缓存状态 | 联网，不写配置 |
| `clone.plan` / `clone.apply` | 生成克隆计划 / 写路由+绑定+快照+价格 | plan 联网；apply 写 `llm-pi-ai` 与插件配置 |
| `bind.options` / `binding.bind` | 候选来源与模板 / 绑定并给出首次差异 | 联网；bind 写绑定与价格快照 |
| `binding.diff` | 检查更新（单路由或全部） | **每次都联网**（失败回退缓存），刷新价格快照 |
| `binding.apply` | 按选择写 `models` 数组并重建快照 | 写 `llm-pi-ai`，revision 乐观锁 |
| `binding.lock` / `binding.unbind` | 字段锁 / 解除绑定（并清理快照与价格） | 写插件配置/数据目录 |
| `binding.setAutoInclude` | 切换「自动纳入新模型」：检查更新时新模型默认勾选/仅候选 | 写插件配置 |
| `route.separateKey` | 把路由的共享凭据复制到自己的 `<ROUTE>_API_KEY` 并改引用 | 写凭据与 `llm-pi-ai` |
| `defaultModel.use` | 切换默认模型（`agentDefaultModel.saveSelection`） | 写 profile |
| `prices.list` | 所有路由的本地价格表：每个模型解析出的价格与来源（覆盖/快照/模板） | 不联网、只读 |
| `prices.setOverride` | 设置或清除某模型的手动单价（`price: null` 恢复来源价） | 写插件配置 |

### pi-ai 模板加载

`@earendil-works/pi-ai` 是 `@deepseek-ai/dsh-llm-pi-ai` 的私有依赖，不能按名字 import。加载链：`configEditor.entries()` 中 name 为 `@deepseek-ai/dsh-llm-pi-ai` 的行 → `entry.parent.tree.ctx.baseUrl` → `pluginPackages.packageOf()` 得到 llm-pi-ai 目录 → 以该目录为起点再定位 pi-ai（失败时沿 `node_modules` 向上查找）→ 读 pi-ai 的 `exports["./providers/*"].import`，把 `*` 换成 `all` 后动态 import → `getBuiltinModels(providerId)`。加载失败不缓存，下次调用会重试。

## 6. 旧版实现注意事项与新版迁移边界

1. **`describe().value` 含 schema 物化的默认值**（`modelOverrides: {}`、`compat.chatTemplateKwargs: {}`、`defaultContextWindow` 等）。做差异和快照时要读 `describe().user` 并对默认值做归一化，否则所有字段都会被误判为手改。
2. **`settings.mutate` 只接受 volatile 字段路径**，并以 `revision` 做乐观锁；过期会抛出 `changed since it was read`。应对方式是重新 describe 并重算差异，不要盲目重试。
3. **pi-ai 的 compat 分 offered / withheld**。自定义路由上写 withheld 字段（如 `supportsMidConvoSystemMessages`、`sessionAffinityFormat`、`openRouterRouting`）会被 llm-pi-ai 拒绝，合并引擎必须过滤掉。可写字段清单以已安装 llm-pi-ai 的 `src/catalog.ts` 里的 `*_COMPAT_GATE` 为准。
4. **compat 字段只能写到声明它的协议上**：模型级写错协议会报错，路由级会被跳过，但如果路由上没有任何模型能读到该字段，同样报错。
5. **Gemini（`google-generative-ai`）路由**的推理档位只允许 `minimal/low/medium/high`，且值必须等于档位名。
6. **`reasoningEfforts`** 中只有 `off` 可以留空（null）；至少要有一个 `off` 以外的档位；`false` 表示不推理。
7. **内置路由的 key 引用**通常是模型页派生的 `<ROUTE>_API_KEY`。在模型页删除该路由会连凭据一起删除。克隆路由使用自己派生的 `<ROUTE>_API_KEY`：克隆时用 `ctx.credentials.resolve` 读取原 key 并 `set` 到新引用，因此删除/改键原路由不影响克隆；早期共享引用的克隆可通过 `route.separateKey` 修复。
8. **models.dev 的 api.json 约 6 MB**：只缓存原文到磁盘，每次解析后只保留需要的供应商，不要把整个对象常驻内存。
9. **精确 Fetch 路由路径必须以 `/api/` 开头**；endpoint 的每一段只能包含 `[A-Za-z0-9_$.-]`。
10. **Host 代码更新不会自动生效**：`link:` 安装下文件变化要等下一次 profile 重组。需要在插件管理里把本插件包停用再启用（或执行任一会触发重组的插件管理操作）；Client 端刷新页面即可。
11. **价格来源**：M3 为显式克隆/检查刷新价格快照（覆盖 → 快照 → 模板 `cost`）。M4 可按已授权策略刷新；M5 供应商页只展示该渠道报价，无报价显示 `—`；M7 以确切原厂版本的参考价计算等价费用。三者不能共用旧版回退链。
12. **检查更新每次都强制联网**（条件请求，304 也算成功），失败才回退缓存并标注数据获取时间与失败原因；不能因缓存未过期而跳过请求；无缓存时只报错、不生成差异。
13. **快照不等于目录**。M3 通过路由快照判断手动删除；整表重建可能丢失删除证据或吸收手改。M4 分开维护已见 ID、删除记录与字段归属，只更新实际成功写入的字段。无归属的既有值不当作可覆盖值。
14. **`autoIncludeNew` 是 M3 的勾选偏好**，不是后台联网、导入整个目录或自动写入的授权。M4 首次建立完整基线，已有候选归入发现，不充当新上线提醒。
15. **会话投影必须用可选注入注册**：`ctx.inject(['sessionProjections'], scoped => registry.register(def))`，缺失注册表的组合（CLI 等）不能因此加载失败。`stateSchema` / `wire.viewSchema` 只需要 `{ parse }`（注册表内部按 `ZodType` 擦除后调用 `.parse`），不必引入 zod；`stateVersion` 在状态字段或折叠语义变化时递增；`state` 必须是纯 JSON。`wire.summary` 默认 true（随会话列表的每一行下发），每轮明细必须显式 `summary: false`，否则列表要携带每个会话的全部轮次。
16. **`useProjection` 是 slot 的标准 prop，不要自己订阅 `session/event`**：Client 不折叠会话日志；未知 key 返回 `undefined`（能力未挂载或尚无 baseline）。每轮组件用 `turn.turn` 作 key；会话组件按 rc.4 契约用 `useSessions(s => s.byId)` 的 `parentId` 链找子会话，子会话值来自 summary 投影，缺失时只计入“未就绪”，不要逐个子会话发 RPC。
17. **金额只从本地价格表算**：USD / 1M tokens，按 `input+cacheRead+cacheWrite` 严格大于阈值选档。M3 缺缓存价时回退输入价；M7 按请求选档，只有来源明确这样计费才能回退。缺价不是零；金额不落盘。详见 [M7 计费和占比](docs/v2/M7.md)。

18. **工具注册不需要 import DSH 包**：`ctx.tools.register` 只要求定义对象带 `name`/`description`/`parameters`/`output`/`execute`；`parameters` 是原生 JSON Schema，`output.render` 返回内容块。结构声明在 `src/host/dsh.ts`。
19. **智能体写入工具必须经过 `tools/pre-execute` 的 `ask`**：返回 `{ kind: 'ask', reason, displayReason }` 后由 `tools` 流水线调用 `ctx.approval.request`；`rejected`/`cancelled`/`unavailable`/`policy: never` 都不会执行工具。后台策略不是工具授权；工具不得借定时任务绕过审批。
20. **工具结果会进入会话日志与下一次请求**：必须裁剪。`models_helper_check` 只返回计数 + 每路由 20 行/总计 120 行/10 条价格变化，超出显式 `truncated`；不要直接把 `DiffResult` 原样返回。
21. **M3 的 `bindingApply` 依赖路由最近一次 diff**。M4 改为独立计划，区分界面、工具和后台，过期或语义不明确时拒绝并要求重查。不能用后台结果替换用户正在审核的内容。
22. **错误消息要按 code 本地化**：Host 的 `RpcError.message` 是中文诊断；Client 用 `src/client/errors.ts` 按 `code` 取 `errorCode.*`，未知 code 走通用文案。新增错误码时同步 `src/shared/errors.ts` 与两个 locale 字典（`test/locales.test.ts` 会检查）。

## 7. 常用命令

```sh
pnpm install          # 只有开发依赖
pnpm run typecheck    # tsc --noEmit（含 test/、scripts/）
pnpm run test         # vitest，单 fork，无测试文件时也通过
pnpm run build        # 生成 lib/
pnpm run check        # 以上三步顺序执行；提交前运行
```

只有带构建脚本的依赖才需要审批；esbuild 的二进制来自平台可选依赖，`pnpm-workspace.yaml` 已将其安装脚本设为不运行。

## 8. 开发与验证循环

1. 修改 `src/`，运行 `pnpm run check`。下列安装、重载、在线查询及真实写入仅在用户明确授权的环境验证；否则用隔离夹具并在交接中标出未验证项。不要自行改变用户审批策略。
2. **首次**：把仓库目录作为本地插件安装（插件页的「添加插件」，或智能体的 `plugin_manager install_bundle`，target 为仓库绝对路径）。
3. **之后**：停用再启用插件包，让 Host 加载新代码；刷新页面，让 Client 加载新代码。
4. 验证手段（按优先级）：
   - 有浏览器控制时直接看页面；没有时用 Cordis inspect（`Slots.listSubTree` 看 slot 是否被占用，`Config.listConfigs` 看 Loader 行），并请用户操作。
   - 没有浏览器控制时，Host 的状态落在数据目录：`snapshots.json`（模型字段快照）、`prices.json`（价格快照）、`cache/*.meta.json`（来源获取时间与失败原因）；写入结果可直接读 `<DSH_HOME>/profiles/<profile>/cordis.patch.yml` 核对（价格覆盖在插件 Config 的 `priceOverrides` 下）。
   - 会话投影的落盘证据是 `<DSH_HOME>/storages/session_projcache/sessions/<sessionId>.json`：`turn/end` 会写入当前会话的 checkpoint，`record.rows.modelsHelperUsage` 应出现（summary 单元），`modelsHelperTurns` 为 `summary: false` 时同样在 rows 里但不会随会话列表下发。页面未刷新时用它能确认 Host 单元已注册并折叠。
   - 纯逻辑（归一化、合并、差异）一律写 vitest 单测，不依赖 DSH 运行时。
   - M3 工具：重载 Host 后在新一轮让智能体调用 `models_helper_status`/`models_helper_check`，与界面逐项对比；有审批通道和测试授权时先验证拒绝不写入，再用临时路由验证批准写入并清理。
5. 测试中改动过的用户状态（如临时供应商）必须恢复。写入测试本身就遵循"增加后立即删除"。
6. 涉及来源同步的改动要验证两条路径：在线成功（拿到新数据）与失败回退（缓存数据 + 数据获取时间标注）；价格与估算相关改动还要确认渲染路径没有发起来源请求。

## 9. 编码约定

- RPC：方法名形如 `<领域>.<动作>`，例如 `helper.status`、`binding.diff`。通过 `src/shared/rpc.ts` 的 `RpcMethods` 统一暴露参数和结果类型；Host 领域模块实现、`src/host/index.ts` 注册。可按领域拆分，不要求把全部逻辑追加到 `actions.ts`。业务错误抛 `RpcError(code, message)`，code 统一以 `models-helper/` 为前缀。
- 一个操作只实现一次，放在 Host；界面和智能体工具调用同一个 Host 方法。工具的裁剪/选择转换放在边缘，不复制业务逻辑。
- 新增 RPC 错误码时同步 `src/shared/errors.ts` 和 `src/client/locales.ts` 的 `errorCode.*`；不要让 Client 直接显示 Host 的中文错误消息。
- 合并引擎、差异计算写成纯函数，输入为 SourceModel、模板模型、绑定和快照，输出期望配置和差异；I/O 留在边缘。
- 注释说明"为什么"；对 DSH 行为的假设写明出处（README 或源码文件）。
- 新增文案同时加 zh 和 en；不要硬编码界面字符串。
- 不在组件外操作 DOM，不向 `document.body` 追加节点；弹层需要时使用宿主 slot。

## 10. 查找 DSH 事实（含其他 Harness）

**先确定目标版本，不要求开发机安装 DSH。** M4–M7 当前参考目标是 DSH Web `0.3.0-rc.4`，不是 §5 的 M3 旧版本。用户指定其他目标时以指定版本为准。开发机的 CLI 不一定是目标机器正在运行的版本；如有差异，记录两者，不自行改目标或升级宿主。

1. **在目标 DSH 内**：加载 `dsh-doc`。有 `cordis_inspect` 时先查 `Runtime.getVersion`，再按需核实 `Service.listService`、`Event.listEvents`、`Config.listConfigs`、`Slots.listSubTree`、`Theme.listTokens`。真实挂载和占用以该运行环境为准。
2. **其他 Harness，可读同版本安装**：直接读安装包中的文档，无需注册 Skill。下方命令只定位 **npm 全局安装候选**，先确认第一行列出的包和版本匹配；第二行输出 CLI 包目录和技能入口路径。适用于 Bash 和 PowerShell，非全局安装、路径无权访问或解析失败就用第 3 条。

   ```sh
   npm ls -g '@deepseek-ai/dsh' --depth=0
   node -e "const p=require('node:path'),d=p.join(process.argv[1],'@deepseek-ai','dsh'); console.log(d); const m=require.resolve('@deepseek-ai/dsh-agent-preset/package.json',{paths:[d]}); console.log(p.join(p.dirname(m),'skills','dsh-doc','SKILL.md'))" "$(npm root -g)"
   ```

3. **只有仓库与网络**：查 [DSH 对应版本源码](https://github.com/deepseek-ai/deepseek-harness/tree/dsh-v0.3.0-rc.4) → [dsh-doc 入口](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/packages/preset/agent-preset/skills/dsh-doc/SKILL.md) → 任务对应的 `references/`。按 `packages/README.md` 找所属包，再核对包名、README 和 `src/`。也可查[同版本 npm 发布信息](https://registry.npmjs.org/@deepseek-ai%2Fdsh/0.3.0-rc.4)及相关包。换目标时同步替换标签和包版本并验证可用；不能拿 `master`、`latest` 或搜索摘要代替。

查配置与协议看 `dsh-settings`、`dsh-llm-pi-ai`；查界面看 `dsh-client-ui-settings-models`、`dsh-client-ui-conversation`、`dsh-client-connection`；查投影与结算看 `dsh-session-projection`、`dsh-token-meter`。安装包的 `docs/user/` 是用户文档，具体服务以对应包源码为准。只需查本次相关部分，不复制上游文档进仓库，不把 DSH 加入项目依赖。

没有 DSH 工具不妨碍独立开发、测试和构建。不能确认的宿主行为按[共通规约](docs/v2/implementation/README.md)交回实机验证，不模拟工具调用或把查阅源码当成已联调。
