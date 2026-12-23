# M5 页面与选模 · 交接记录

**2026-12-23，用户确认 M5 复核通过。** 本文保留初审发现、返工对应表、隔离验证及后续回归路径。用户确认的是阶段复核结论，以下清单不代表逐项实机测试记录。

[设计](../M5.md) · [实施计划](M5.md) · [共通规约](README.md)

## 工作区与基线

- M4 基线为 `work/m4@d214fdf`，M5 从 `work/m5@99df9e0` 开始。M6 使用 `work/m6` 接续通过复核的 M5 提交。
- Windows，Node.js 24.22.1，pnpm 11.21.0。目标为 DSH Web 0.3.0-rc.4。核对了同版桌面安装包内的 dsh-doc、layout、sidebar、settings、renderer、model-selection、agent-team 等源码。初审时 DSH 内智能体确认运行版本为 rc.4，侧栏、main 和设置入口已激活，会话花费条目未激活，相关修复见 P1-1。
- 使用 `pnpm.cmd run check` 完成类型检查、单 fork Vitest 和构建。26 个测试文件共 362 项通过，含 M4 既有 261 项和 M5 的 101 项。另在独立同布局副本执行 `pnpm.cmd install --offline --frozen-lockfile --ignore-scripts` 与 `node scripts/build.mjs`，两份产物逐一对照 SHA-256 一致。没有新增运行时依赖。
- Host `lib/index.js` 为 `1C8B38613E3100D16DAF2189BC43BA3B309E200EBCAD9ABA7D044B5AEADF8890`。
- Client `lib/client.js` 为 `7DE27E3F729F505AC2CAA7FA99767A46AC99448573778D13EFB6CDBDF7572FF8`。

## 首轮返工对应表

| 编号 | 变更与复验依据 |
| --- | --- |
| P1-1 | `Cost.tsx`、`dsh.ts` 通过 `useSessions(s => s.byId)` 读取快照。弹层状态与 effect 移至独立的会话子组件，投影空缺、晚到、清空不会改变父组件的 Hook 数量。`m5-profile.test.ts` 校验注册契约，浏览器夹具验证多次渲染。实机 active 状态是复核重点。 |
| P1-2 | `update-state.ts` 对已应用的字段、添加、删除记录明确的未选决定，覆盖默认勾选与手动勾选。当前连接内撤销再重查需重新选择。只有匹配到同一批次失败记录且证据未变才保留原确认。`m5-updates.test.ts` 和浏览器夹具覆盖。 |
| P1-3 | `Updates.tsx` 的 `writeUpdates` 统一处理更新中心、供应商添加与撤销。存在实际变更即刷新共享本地价格，含部分成功。`m5-rpc.test.ts` 经注册的 Host 入口验证增删和计价，浏览器夹具核对每轮及会话金额。 |
| P2-1 | `prices.ts`、`ui.tsx` 强制刷新发起新读，普通并发共享最近的在途读取，仅最新请求可发布。`m5-refresh.test.ts` 4 项覆盖新旧响应的两种顺序。 |
| P2-2 | `update-state.ts`、`Updates.tsx` 对无存储目录按批次历史核算失败、跳过与未选模型，缺少明细时保留保守下限和重查按钮。不把跳过字段数当作模型数。跨授权失效。`m5-updates.test.ts` 含部分失败及无历史场景。 |
| P2-3 | 用户接受 rc.4 兼容模式。`app-locales.ts` 在中英文设置中说明，无当前模型或模型失效时先用原生列表选一个可用模型，重新打开菜单后选择「按供应商选模」。`m5-picker.test.ts` 与模拟宿主菜单覆盖，不改原生 DOM。 |
| P2-4 | `actions.ts` 在复制前、改引用前校验源、目标和版本。失败只清理可确认由本次写入、仍同值且未被使用的目标。若无法确认则保留凭据，返回本地化的 `models-helper/key-copy-partial`。`m5-credentials.test.ts` 注入轮换、写入失败、清理失败和新增引用。宿主缺少原子的条件写入及删除，跨进程同时改键仍有竞争窗口。 |
| P2-5 | 用户确认沿用 M4 的显式本地撤销。`journal.ts` 在预览和执行均不依赖联网授权。仅密钥轮换时可在重新确认账户前撤销，仍核对路由身份、生命周期、可写性、配置版本、字段锁、后续修改、默认和最后模型。重新确认新账户后旧批次不能跨账户撤销。`m5-host.test.ts` 验证本地撤销无需解析密钥且重新授权前禁止查询。 |
| P3-1 | `Updates.tsx`、`update-state.ts` 对整批预检拒绝保留未消费计划，传输结果不明时降为只读，要求重查。确认提交后按 Host 行为消费计划。`m5-updates.test.ts` 覆盖。 |
| P3-2 | `App.tsx`、`library.ts` 从当前可见候选恢复上次访问组，隐藏模板不抢占已配置组。原生卡片明确跳转时仍能展开对应模板。`m5-library.test.ts` 覆盖。 |
| P3-3 | `Management.tsx`、`groups.ts` 使用相同的去首尾空白值校验、提交和核对凭据，拒绝纯空白。`m5-credentials.test.ts` 使用隔离凭据。 |

## 审查入口

| 范围 | 实现与有意变化 |
| --- | --- |
| M5.0–1 | `src/client/index.tsx`、`App.tsx`、`workspace.ts`、`controls.tsx`。侧栏和 main 使用同一独立 ID，设置和主页面共用读写。按内容宽度切换布局，长列表分段展示。请求过期及重连后清理旧数据。原生卡片无法关闭宿主设置弹窗时会提示用户关闭，缺 layout 时提供内联管理，避免递归挂载设置。 |
| M5.2–3 | `Models.tsx`、`library.ts`、`Management.tsx`。按真实组和路由操作，筛选保留分组草稿。仅可证明唯一、授权且兼容的候选支持直接单加。复杂目标和批量按原计划中的明确路由与子集确认。只展示同渠道报价，缺价、免费、未确认分开。聚合依赖版本证据或显式映射，展开后操作具体目标。 |
| M5.4–5 | `Updates.tsx`、`update-state.ts`、`Management.tsx`。本地待办只读预览，重查才有可提交计划。三方值、锁、忽略、保留、价格确认、失败和撤销共用同一入口。独立保存启用状态和频率，关闭后保留组策略。换键预览含共用引用的隐式路由，跨组移出成员会清理残留规则和映射。 |
| M5.6 | `Picker.tsx`、`picker-state.ts`。**默认关闭的兼容模式**。rc.4 原生 model-selection 拥有 label、options、pane 子插槽，agent-team 也使用 options、pane。只注册自己的菜单项和面板，不占用父控件或重写 /model。读取当前会话目录和权限，选择失败不记最近，不改默认模型。 |
| M5.7 | 原生 `Card.tsx`、`Footer.tsx` 收拢为状态、风险和管理入口。高级页复用 `RouteControls`、`Wizards.tsx`、`Prices.tsx` 的克隆、绑定、解除、独立密钥、克隆后默认模型及自定义估算价。旧 Sync、DiffPanel 由更新中心与设置接替。每轮与会话仍为 M3 口径估算。 |

Host 和共享约定见 `src/shared/{rpc,updates,preferences}.ts` 及 `src/host/{index,preferences,updates,groups,journal,state}.ts`。新增 `preferences.get/change`、`catalog.public`、`updates.pending`、`updates.previewUndo`。旧 RPC 兼容，M5 页面额外携带配置双版本，直接添加由 Host 复核，撤销核对预览令牌与当前保护条件。界面、工具、后台各自持有计划。Go 公开旁查不携带账户凭据，不修改目录授权。

偏好按 profile 放在数据目录的 `preferences.json` v1，包含开关、上次访问组、收藏、隐藏和最多 20 条增强面板成功选择。缺文件使用默认值，未知版本拒绝改写。原 `state.json` v1 新增可选的来源字段摘要 `review`，旧记录没有摘要时要手动检查。禁止落盘的目录只在本次操作中使用，部分提交后在当前连接保留剩余计数和重查入口。重连或更换授权后需重查。Windows 曾在 M4-R2 遇到替换文件瞬时 EPERM，`replace-file.ts` 仅有限重试相同的原子改名，不删除旧文件或重放配置操作。

## 隔离验证与复跑

- `test/host-fixture.ts` 将 llm-pi-ai 与 models-helper 版本分开，凭据变更不改变配置版本。`test/m5-rpc.test.ts` 5 项从插件 apply 加载真实 connection.fetch 注册逻辑，通过 Request、JSON 及 Response 信封覆盖偏好、错误、未知方法、非法 JSON、取消传播、独立版本冲突、添加与撤销计价。服务及来源均在夹具中，真实 owner 路由鉴权仍须由宿主确认。
- `test/m5-replace-file.test.ts` 7 项故障注入覆盖 Windows EPERM、EACCES、EBUSY 的有限重试、耗尽保留原文件、其他平台与无关错误不重试。仅重试原子改名，最多共五次尝试。错误范围参考 rc.4 的 dsh-atomic-write。此结果不代表已在实机复现文件争用。
- 另有 `m5-host` 25 项、`m5-credentials` 14 项、`m5-profile` 4 项、`m5-library` 16 项、`m5-picker` 8 项、`m5-refresh` 4 项和 `m5-updates` 18 项。测试使用本地夹具，未访问真实账户。
- [可复跑的离线浏览器测试](../../../test/m5-ui/README.md) 用 Node 24.22.1、React 19.2.3、Playwright Core 1.58.2、Chrome 159.0.8154.108 加载最终 Client 构建。按文档设置本地依赖后执行 `node test/m5-ui/run.mjs`。4 组均通过，分别覆盖会话投影与更新撤销、不同渠道报价及单加批量、无当前模型与增强菜单往返、窄屏返回及内联降级。断言包含非本地请求、控制台错误、缺失翻译和卸载残留。此处为真实 React 加模拟 DSH，不能推断真实插槽状态。
- 返工未操作真实 profile、凭据、账户、审批策略或 DSH 实例，无用户状态需要恢复。测试使用的隔离 profile 及浏览器上下文已清理。

## DSH 技术回归参考

请先加载 dsh-doc，用 Runtime.getVersion、Config.listConfigs 和 Slots.listSubTree 核实运行版本、实际插件路径和加载状态。区分磁盘与运行中的构建。安装、重载、刷新真实 Client、联网同步、开启增强、真实写入须有对应授权。不得更改审批策略、读取或输出密钥、主动发送模型测试消息或启动第二个 DSH。不得将模拟测试计作实机通过。

1. **优先排查 P1-1**。初审在 `conversation.session.header.utilities` 中发现唯一 `dsh-models-helper-session-cost` 条目为 `active=false`。获准重载使用新构建并刷新 Client 后，复查是否为 `active=true`，投影变化后是否仍激活。对照 `conversation.chat.turnTail`、main、侧栏和设置注册，记录运行时异常。
2. **真实 RPC 与账户边界**。核对 owner-only、双版本冲突、目录授权和取消。初审的 desktop profile 无现成绑定或历史。仅在获准的临时组测试四路一次更新、真实报价、匿名公开旁查、单加、部分失败与撤销、仅轮换密钥后本地回退、授权撤销与自动调度。记录清理结果，禁止借用真实密钥试验。
3. **原生兼容**。核对原生选模、团队菜单、/model 和子会话使用的目录及选择服务。增强关闭时助手不占用 options、pane，开启后应与团队项共存。检查权限锁、重连、停用和恢复，确认不会写全局默认。
4. 按编号列出复核结果、证据、受阻原因、缺陷与严重程度。技术评估独立给出，界面和使用感受由用户验收。

## 用户界面回归参考

- 会话花费在已有用量会话中出现，展开分项、子会话汇总及切换对话正常。
- 应用后撤销，再检查时，原本默认及手动勾选的条目都不会自行重新勾选。
- 有本地价格的新增或恢复模型无需整页刷新即可计价，缺价、免费和渠道差异显示正确。
- 无当前模型时先选原生模型，再开增强菜单。核对收藏命中、键盘、团队菜单及开关恢复。
- 四路组管理、搜索、筛选隐藏数量、预览取消、应用和撤销符合预期。检查窄屏返回、主题、文案、焦点及整体使用感受。
- 获准重载后会话入口仍正常，插件关闭或卸载后原生功能可用。

## 回退与后续边界

关闭增强选模即可撤下助手菜单项，关闭后台更新会保留组策略。获准的临时写入应马上按预览撤销并复查，凭据替换不可撤销。需要退回 M4 时，在用户授权下先备份配置和对应 profile 数据，再用独立的 M4 基线副本及其配套 lib 恢复，勿重置当前工作区或删除状态文件。旧版不读取独立偏好文件。M6、M7 可复用详情、筛选、分组、真实目标和目录报价证据，目前没有新增请求采集、官方额度、原厂估值或试算。
