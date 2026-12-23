# M4 工作区交接 · 已完成

> 2026-12-23，用户确认 M4 完成。M5 从 `work/m4` 的 R12 修复提交 [`d214fdf`](https://github.com/scipioam/dsh-models-helper/commit/d214fdfd0ab8420ec8389aaf9f5d23cf188a78e2) 开始，后续交接使用 `work/m5`。下文保留各轮交接时的验证结果和实机核验清单。

基线为 `main@3c5e3971ae32ae7f27fa6200656de5a8e4c2b9f2`。2026-12-21 在 Ubuntu、Node 24.24.0、pnpm 11.21.0 上开发。未重载插件、读写真实 profile、访问真实账户或改动审批。M3.5 继续暂缓，未开展 M5。

## 查证范围

全局安装位于 `~/.npm-global/lib/node_modules/@deepseek-ai/dsh`。在该目录的 `node_modules/@deepseek-ai/` 下读取了 0.3.0-rc.4 的 `dsh-agent-preset/skills/dsh-doc`、`dsh-settings/src/index.ts`、`dsh-llm/src`、`dsh-llm-pi-ai/src/{catalog,adapter,index}.ts`、`dsh-credentials/src/index.ts`、`dsh-tools/src/pipeline.ts`、`cordis/src/fiber.ts` 和模型页 slot 源码。通过隔离的包定位夹具运行项目模板加载器，pi-ai 1.10.0 返回 OpenCode Go 四种协议共 31 个模型和 OpenRouter 412 个模型。实际运行中的 Web 版本、服务挂载、配置层和权限未实测。

[Go 列表契约](https://opencode.ai/docs/console/api/models/)区分公开与带认证的工作区目录。只支持官方推理列表端点。旧地址、其他适配器、受管目录、仅有内置目录或单项覆盖、未能定位完整用户层列表或协议模板的情况，保留原生编辑，助手不盲目改写。自定义地址不能接收 Go 查询密钥。未调用模型、额度或真实目录接口。

## 代码入口

共享契约见 `src/shared/{rpc,updates}.ts`，owner RPC 注册在 `src/host/index.ts`。下表供后续审核与复用。

| 操作 | Host 与调用约定 |
| --- | --- |
| 分组与迁移 | `groups.ts` 的 `groups.list` 返回两套 revision、建议、旧数据状态和只读原因。虚拟单路由组未授权。确认后用 `groups.save` 保存成员，传原 ID 可改名或重组，选子集可拆分。`groups.map` 按路由与模型纠正或解除明确映射。相似名称不合并。 |
| 配置与授权 | `groups.migrate`、`groups.authorize`、`groups.policy`、`groups.ignore`、`sync.configure` 都要求当前版本。切换来源回到手动。组授权要核对实际引用，Go 账户组要求各路由解析到同一非空密钥。随机代号隔离授权，数据目录只存用于发现轮换的校验值。 |
| 目录与价格 | `catalog.ts`、`sources.ts`、`updates.ts`。本地 `catalog.list` 按路由读有范围、时间与完整性标记的目录。报价仅来自对应来源，单位 USD/百万 tokens，区分缺失、未确认、免费与有价。旧 `prices.list` 仍服务 M2 估算。公开报价可用 `updates.confirmPrices` 单独确认。私有 Go 目录报价不混入旧价格表。 |
| 检查和添加 | `binding.diff` 支持空参数、`groupId`、`route` 或 `route + modelId`。主动添加使用 `discover: true`，逐路由返回独立计划。手动检查强制在线校验。空目录、缺页、重复 ID、模板冲突、离线或条目比上次完整结果减少超过 25% 时只给诊断，保留上次有效时间。 |
| 应用、历史、恢复 | `updates.ts`、`journal.ts`、`state.ts`。`binding.apply` 接受计划 ID、路由、版本和子集，多路由用 `updates.apply` 一次提交。`updates.history` 仅返回状态摘要，`updates.undo` 比对写后值、默认模型、锁与后续改动。启动核对未完成意图，无自动重放。保留最近 50 批，三种调用方各最多 64 份计划，15 分钟失效。旧请求缺 ID 时重查。 |
| 凭据 | `credentials.preview` 展示引用及共享影响，`credentials.replace` 复核选中的影响范围并逐项报告。独立引用修复仍用 `route.separateKey`。克隆需单独同意复制密钥且地址必须匹配模板。凭据不进入模型撤销。 |
| 调度与入口 | `scheduler.ts` 使用 Host 作用域计时器，默认每日，可设置 1–720 小时。错过只补一次，失败从 5 分钟开始退避。按 profile 对调度及写入分别互斥，无法可靠取得文件锁则停止相应操作。`Sync.tsx`、`Footer.tsx`、`Card.tsx`、`DiffPanel.tsx` 沿用模型页。完整策略编辑与凭据管理界面留待后续审核。 |

## 迁移与回退

`sync` 是新的 volatile 配置。保留原绑定、锁和覆盖价。`autoIncludeNew` 仅作订阅新增的手动勾选偏好。旧数据先显示预览，确认后按当前绑定导入已配置模型的旧价格和删除证据。旧快照无法证明字段归属，既有值先保护。原始文件不覆盖。新数据按 profile 分目录，`state.json` 版本 1 存归属、删除、已见、待处理、调度与意图。来源缓存按授权和查询范围隔离，私有响应不落原文。遇到不支持的状态版本应保留文件，停止写入并核对版本。

回退前关闭后台，在历史里按需撤销本次写入。通过宿主设置核对独立凭据、克隆出的路由与未撤销的手改。停用后恢复基线版本配套的源码与两个 bundle，重新启用并刷新 Web。保留旧目录以及新 profile 目录备查。回退代码不会自动撤销已写入的路由、覆盖价或密钥。若旧宿主拒绝新增配置，备份后仅移除插件新增的 `sync` 项，保留原字段。

## 独立审核

已在低优先级下串行执行 `pnpm run check`，类型检查通过，17 个测试文件共 167 项通过（含 M4 新增 27 项），已重新生成 `lib/index.js` 与 `lib/client.js`。另在临时目录加载两个构建产物，用夹具核对 RPC 信封、volatile 配置、默认关闭、四个 Client slot 注册、中英文词典和释放，全程无外部请求。未模拟浏览器渲染或实际 DSH 权限校验。

`test/updates.test.ts` 使用临时目录、内存设置、脱敏响应和假时钟。涵盖四路确认合组、拆分、失联、500 选 26、首次新增与忽略恢复、手改 A 删除 B 只应用 C、多份计划、版本过期、工具审批边界、200/304、401/403、离线有无缓存、缺页、异常缩减、私有 no-store、换账户、跨 profile、部分写入、重启逐项核验、撤销冲突、关停与补查。原套件覆盖合并、工具裁剪、本地化、价格覆盖与会话估算。夹具中的拒绝在 ask 处停止，未代替宿主审批。

以下操作仅供获授权的隔离实机审核，使用临时路由，完成后清理。不要改变用户的审批策略。

1. 在目标 Web 确认版本及挂载。载入新 Host 并刷新 Client，核对中英文、亮暗主题、键盘、窄屏和卸载清理。首次或升级均应关闭后台，打开价格和模型页无来源请求。
2. 核对旧数据预览与导入，确认 Go 四路合组后核对实际路由、凭据引用和默认模型不变。用测试账户核验官方目录字段、条件校验、撤权和密钥轮换。检查旧端点是否只能只读。
3. 两个窗口分别检查，在一处手改并提交。另一处旧计划应被拒绝。验证多路由提交、重载后历史和选择性撤销。确认 DSH 实际的 user 层默认值、revision 及锁生效。
4. 在支持审批的测试会话执行工具检查。先拒绝应用并确认无写入，另一次仅批准临时路由的指定字段，核对结果和界面一致。
5. 在临时组开启策略，再开启总开关。核对首次基线、漏跑补查和多实例互斥。在请求途中关闭、撤权、解绑或卸载，确认无后续自动提交。重新加载后验证手动检查与原有价格覆盖仍可用。

## 第一轮审核返工

2026-12-21，`main@3c5e3971ae32ae7f27fa6200656de5a8e4c2b9f2` 的 M4 工作区待复审。保留首轮源码、测试和未跟踪文件。先在 `test/updates.test.ts` 增加 22 项复现及对照用例，修复前 20 项失败，先迁移和历史 49 批两个对照通过。后续扩展到 32 项，以下名称均为该文件中的测试组及用例。未进入 M5。

### M4-R1 · 分组先后与迁移

- **根因**　迁移循环把已有组的路由整体跳过，随后写入全局完成标记。旧文件解析失败也会被当作无数据。
- **修复**　`src/host/groups.ts` 将缺组时建组和按绑定导入分开。核验用户层路由、分组授权、凭据、身份与旧模型交集。保留既有组、策略、授权、已见和归属，合并手删证据并清除相应待处理项。旧价格只补已配置模型的空缺，保留原获取时间，不导入旧字段归属。先持久化本地数据再发布完成标记，设置版本冲突时恢复导入前状态。另见 `state.ts`、`store.ts`、`domain.ts`、`prices.ts`、`updates.ts` 和 `src/client/locales.ts`。
- **回归**　`M4-R1 migration` 12 项通过。`imports once and keeps deleted B out of follow` 的两种顺序重复迁移后都只新增 C。`merges evidence without replacing newer ownership, seen IDs, prices or group settings` 和 `rolls back a migration revision conflict and fills only missing prices on retry` 验证新旧状态并存与失败后重试。`does not mark an unsafe import complete` 覆盖轮换、身份不符、失联、损坏、无效行、重新确认替换账户、未知凭据和无交集。
- **剩余风险**　M3 文件按 home 存放，缺少可独立证明原账户的标识。导入前仍需用户确认所列路由属于当前账户。无法确认时整次停止。已有完成标记不会自动重导，若曾运行首轮未审核版本，需另核旧文件与删除记录。多文件和 DSH 设置之间没有宿主事务，实机需核对中断后重试。

### M4-R2 · 有界历史与撤销归属

- **根因**　撤销写入第 51 条记录时，原批次先被裁掉。恢复逻辑找不到原记录，按普通写入认领了刚恢复的用户值。
- **修复**　`src/host/journal.ts` 的 `undo` 将原批次传给 `commit`，裁剪前把每项需恢复的归属写入逆向意图。空对象表示无归属，经过 JSON 往返仍可辨认。`recover` 对旧意图只采用可追溯的原归属，证据缺失则保持未认领。结构见 `src/host/state.ts`，历史仍最多 50 批。
- **回归**　`M4-R2 bounded undo` 3 项通过。`restores ownership and survives restart at %i batches` 在 49、50 批均通过。截取实际写入前的磁盘意图模拟重启，核对 A 保持用户值 123、C 恢复插件原归属后可维护、D 的后来手改 333 保留，恢复未重放写入。`leaves a legacy inverse with missing evidence unowned` 覆盖旧意图缺证据。
- **剩余风险**　无法从已丢失的历史反推旧归属。待实机核对异常退出、重载后 user 层值和历史状态。

### M4-R3 · OpenRouter 混合协议

- **根因**　将网关的 Chat Completions 接口与同 ID 模板采用的协议直接比较，普通的 Messages 模板也触发整路冲突。
- **修复**　`src/host/sources.ts`、`catalog.ts`、`merge.ts`、`updates.ts` 分别处理[网关模型端点](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties)、路由协议与模板。仅在确认 OpenRouter 来源和官方地址后允许两种已知传输方式并存。跨协议同 ID 只用适用的来源证据，禁用异协议模板与同系列兼容参数推断。真正冲突或重复的 ID 进入 `CatalogInfo.issues`，不生成写入计划、下架或新基线。优先保留上次有效目录，首次公开检查可只读查看无歧义项。诊断见 `src/shared/updates.ts` 和 `src/client/{errors,locales}.ts`。
- **回归**　`M4-R3 OpenRouter` 6 项通过。`uses only target-compatible fields in a mixed catalog` 覆盖官方和 models.dev 两种来源。`respects an explicit Messages target without borrowing Chat template fields` 覆盖反向匹配。`does not mark a configured model removed when its source switches endpoints without a template`、`isolates duplicate IDs in a read-only first observation and waits for a complete baseline`、`isolates contradictory endpoints without removal, baseline advancement or automatic writes` 验证冲突保护。
- **交叉核对与风险**　用项目 `loadTemplateCatalog` 只读加载本机 pi-ai 1.10.0，得到 Chat Completions 389 项、Messages 23 项。两种模拟来源均分别用审核给出的两个 ID 和全量 412 个模板 ID 检查，得到 2 和 412 项有效目录，模拟添加 Claude 未带入异协议模板参数。真实响应的端点集合和宿主校验仍待实机核对。

### M4-R4 · OpenCode Go v2 能力和厂商

- **根因**　旧解析只读扁平能力字段，未区分不支持与证据缺失。渠道所有者曾被直接用于厂商匹配，自动添加缺少工具能力门槛。
- **修复**　按 [OpenCode 模型列表契约](https://opencode.ai/docs/console/api/models/) 在 `src/host/sources.ts` 读取 `capabilities.tools.supported`、`capabilities.reasoning.supported`、`effort` 与 `canonical_id`，保留可信旧形状。Go 厂商订阅只取有效原厂 ID 的命名空间，排除渠道名，旧所有者标签仅供展示。明确不支持工具的条目仅作目录证据，工具或端点证据不足不自动添加。明确档位优先，模板默认与推断档位不作为 Go 明确来源自动写入。见 `catalog.ts`、`merge.ts`、`updates.ts`、`scheduler.ts` 和 `src/shared/{rpc,updates}.ts`。Go 派生缓存升为版本 2，旧缓存不能借 304 沿用缺失的能力信息。
- **回归**　`M4-R4 Go v2` 5 项通过。`parses nested capabilities, canonical identity and legacy evidence without inventing support` 验证解析。`automatically writes only supported explicit additions` 以公开和账户两种夹具通过 `runDue → automatic → applyPlans`，仅符合条件的新增项写入模拟宿主。`requires endpoint evidence and never promotes template defaults to explicit efforts` 与 `subscribes by canonical vendor and supported reasoning, never by channel or unknown owner` 验证端点、推断、能力与厂商过滤。
- **交叉核对与风险**　用本机 31 个 Go 模板 ID 和地址构造模拟 v2 数据，匹配到 Chat Completions 16 项、Responses 7 项、Messages 7 项、Gemini 1 项。未请求真实列表。工作区权限、能力降级、真实 SDK 与端点组合、缓存头和撤权仍待授权环境核对。

### M4-R5 · 报价和更新待办

- **根因**　`updatePrices` 遍历全量报价时将所有变价都加入更新列表，绕过了旧候选降噪。
- **修复**　`src/host/updates.ts` 独立维护完整目录报价与计划内价格差异。常规检查只列已配置和有效订阅新增。单模型可明确查询，主动发现仍可浏览旧候选。确认仅接受审核过的变价，手动覆盖继续优先。
- **回归**　`M4-R5 price noise` 2 项通过。`confirms 26 configured prices, retains 500 quotes and supports explicit discovery and subscription` 验证确认数 26、目录报价 500、发现候选 474，并核对单模型、订阅和覆盖价。`keeps all 474 changed old candidate quotes out of a routine update` 验证只改 474 个旧候选时普通差异为 0，报价均已更新，随后 26 个已配置模型变价均可见。
- **剩余风险**　需实机核对模型页计数、价格确认和估算刷新。账户私有报价仍不混入原有公开价格快照。

### M4-R6 · 本地忽略与恢复

- **根因**　`catalog.list` 复用了上次联网时保存的 `pending` 布尔值，变更忽略配置后读取到旧状态。
- **修复**　`src/host/updates.ts` 的检查与本地查询共用 `matches`、`ignored` 和 `pendingAddition`。按当前组规则、模型证据、已配置、删除和原始待处理集合重新计算。忽略只控制可见性，不消耗待办或重置已见时间。
- **回归**　`M4-R6 local ignores` 的 `projects %s ignore and restore immediately across checks` 4 项通过。模型、系列、厂商、本次变化均验证立即隐藏、跨检查保留、立即恢复、无额外请求，恢复后沿用同一变化 ID。
- **剩余风险**　已打开的页面需重新读取本地目录才能看到新结果。多窗口操作与真实界面刷新待实机核验。

### 返工验证和交回

- 低优先级串行执行 `nice -n 10 pnpm run check`，TypeScript 通过，Vitest 单 fork、17 个文件共 **199/199** 通过，含原有 167 项和新增 32 项。原有手改、锁、删除、账户隔离、工具审批、后台关停和独立计划用例均保留。
- 已生成 `lib/index.js` 和 `lib/client.js`，另串行执行构建并逐字节比对，两者均一致。隔离加载产物核对 RPC、默认关闭、四个 slot、中英文词典与释放，无外部请求。`git diff --check` 和 10 个未跟踪文件的逐文件检查通过。
- 实机仍按上方「独立审核」五步在另获授权的环境执行，重点复验迁移顺序、版本冲突、撤销中断、真实目录、审批拒绝与关停。回退沿用上方「迁移与回退」。未接触真实 profile、账户、凭据或审批策略，未重载、发送模型请求、提交、推送或发布。停在 M4 待复审。

## 第二轮审核返工

第二轮独立审核已复测通过 M4-R1 至 M4-R6。本轮仍以 `main@3c5e3971ae32ae7f27fa6200656de5a8e4c2b9f2` 和第一轮工作区为基线，只处理 R7、R8。先在 `test/updates.test.ts` 增加 27 项隔离测试，修复前 22 项失败，四种来源的真实缺失对照和 Messages 非目标协议对照通过。随后补测排队取消与绑定身份、撤权落盘时中断、仅有模板端点证据，最终新增 30 项。

### M4-R7 · 解绑撤权与重绑

**根因**　解绑只移除了绑定与部分本地数据。原组、策略、授权代次和凭据校验记录仍在。相同参数重绑会算出原身份，只有中途读取分组等操作才可能记录失联。RPC 入口取消调度也覆盖不到直接调用和共享目录请求的所有等待者。

**修复**

- `src/host/actions.ts` 的 `changeBinding` 在 profile 写锁内处理解绑与重绑。按受影响组取消排队和在途请求，清除该组各调用方的计划。先持久化撤权，再通过插件命名空间的一次带 revision 的 `settings.mutate` 更新分组与绑定。已核对本机 DSH 0.3.0-rc.4 的 `dsh-settings/src/index.ts`。设置失败或进程中断时不恢复旧校验记录。
- `groups.ts` 的 `revokeMembership` 移除原代次的校验记录与调度时间。空组移除。保留其余成员时沿用组 ID 和名称，换代并回到公开绑定来源、手动策略。原账户已失联时需重新确认。独立组保留原有授权与策略。`state.ts` 用短期的 `pendingUnbind` 记录旧配置摘要与被撤销的代次，重启只核对实际配置，不重放设置写入。
- `domain.ts`、`store.ts`、`groups.ts` 和 `catalog.ts` 为新绑定保存随机 `instanceId`，参与路由身份与未分组的缓存范围。已有绑定缺少该字段时沿用原身份。重绑也会清除旧实现遗留的无绑定成员。首次检查只使用用户选定的公开来源。`updates.ts`、`catalog.ts` 和 `scheduler.ts` 复核排队请求的授权、组代次和调度资格。中英文解绑确认文案见 `src/client/locales.ts`。

**回归**　`M4-R7 binding lifetime` 共 **14/14** 通过。

| 用例 | 结果 |
| --- | --- |
| `rebinds publicly after %s under %s and requires fresh consent` | 立即、先读分组、先重启，分别覆盖 maintain 和 follow + add。原手动检查认证 1 次。重绑、手动公开检查和调度后认证总数仍为 1，模拟宿主模型写入 0 次，旧计划被拒。重新确认组、授权并启用策略后认证总数为 2，模型写入 1 次。 |
| `revokes the shared generation while keeping unrelated groups active` | 共享组剩余成员回到手动，独立组正常认证并写入，原路由模型和密钥保留。 |
| `fails closed across interrupted settings writes`、`preserves independent scheduling if the process exits between revocation and settings` | 覆盖写前、只完成 unset、已完成设置后报错，以及截取撤权落盘时的真实状态并配合旧设置重启。原授权不可用，独立组仍可按期更新。 |
| `clears a dangling pre-fix membership before binding the same identity`、`cancels queued authorization and gives a repeated binding a different identity`、`aborts a shared in-flight account request on direct unbind` | 遗留成员不会恢复账户请求。排队授权函数未执行，在途请求收到中止信号，迟到结果未写入。 |

**兼容性与剩余风险**　全局开关不变。重绑后先按独立手动路由使用，需要用户重新确认组与策略，访问 Go 工作区另需授权。解绑遇到设置冲突时，原绑定可能仍显示，但旧授权已经撤销，应核对设置后重新解绑。已发出的请求无法收回。待隔离实机核对 DSH 设置通知、跨实例撤权、重载、故障时文件清理和多成员确认文案。若旧版本在本轮修复前已经完成无痕重绑，现有数据无法自动识别该段历史，需核对其账户授权与策略。

### M4-R8 · 目录存在性、协议与工具能力

**根因**　归一化先过滤不支持工具或证据缺失的模型，差异计算又把可写集合当作存在集合。5 个模型中仅少 1 个时，缩减保护无法纠正误判。显式仅支持 Responses 的条目还会被归入未知协议。

**修复**

- `src/host/sources.ts` 的目录读取模式保留能力证据，克隆和来源建议继续沿用原有筛选。`catalog.ts` 按[OpenRouter 模型列表契约](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties)识别明确属于其他端点的条目。无同 ID 目标模板且未配置的 Responses 或 Messages 条目可跳过。已配置 ID 切换协议、未知端点、缺页或异常缩减继续禁止生成写入计划。未增加 Responses 路由。
- `src/host/updates.ts` 和 `src/shared/updates.ts` 在本地目录提供 `tools` 与 `eligibility`，区分可用、工具能力未知、明确不支持、非对话、Go 端点证据不足。按实际观察记录已见和规模，只把证据充分的模型放入可写差异。`src/host/diff.ts` 按独立的 `presentIds` 判断缺失。`scheduler.ts` 还会复核工具支持，未知能力不自动添加或维护。
- Go 派生缓存升至版本 3，避免沿用旧缓存过滤后的存在集合。既有本地目录可读，缺失的新证据待下次获授权检查刷新。旧正向 models.dev 夹具及混合协议、推断档位样本补充 `tool_call: true`，原有用例和断言保留。新用例独立覆盖显式否定和省略字段。

**回归**　`M4-R8 presence and eligibility` 共 **16/16** 通过。

| 用例 | 结果 |
| --- | --- |
| `keeps present %s models read-only when tool support is %s` | OpenRouter、models.dev、Go 公开与账户目录各测明确不支持及未知两种情况。A 不进入下架计划，提交 remove 被拒，新增的同类模型不自动添加。B 正常维护，能力恢复后不重复提醒。 |
| `still permits confirmed removal for a genuinely absent ID in %s` | 四种完整目录均可对真正缺失的 A 逐项手动确认删除，默认不勾选，保留 B。 |
| `skips unrelated %s endpoints but rejects a configured switch`、`guards non-chat metadata, unknown protocols, pagination and shrink independently of tool filtering` | 非目标 Responses、Messages 均不阻塞 Chat Completions。已配置协议变化和异常目录不误报下架，不推进基线。非对话模型保留诊断。 |
| `keeps a Go row with only template endpoint evidence out of automatic maintenance` | 仅有模板端点的已配置模型保持原值。 |

**兼容性与剩余风险**　工具或端点证据不足的模型仍可查看，不进入助手写入计划。若来源长期不提供这些字段，需保持只读并使用原生编辑能力。用本机 pi-ai 1.10.0 的真实模板和模拟来源复核 OpenRouter 2 项与 412 项目录，额外加入仅支持 Responses 的非目标模型后仍可正常检查。实际目录字段、缓存条件请求、账户可见范围和宿主协议校验待授权实机确认。

### 第二轮验证与交回

- Ubuntu、Node 24.24.0、pnpm 11.21.0。低优先级串行 `nice -n 10 pnpm run check` 通过，类型检查、单 fork 的 17 个测试文件 **229/229**、Host 与 Client 构建全部通过。含既有 199 项和本轮 30 项。
- `lib/index.js` 与 `lib/client.js` 再次顺序构建并逐字节核对一致。隔离加载产物核对 RPC、默认关闭、四个 slot、中英文词典与释放，无外部请求。`git diff --check` 和 10 个未跟踪文件逐文件检查通过。
- 实机复验使用获授权的临时路由，记录解绑前后的认证请求与模型写入次数，再验证独立组、拒绝审批、重载和关闭。回退前关闭后台，单独核对旧版本保存的组授权。未操作真实账户、profile、凭据或审批策略，未重载插件、发送模型请求、提交、推送或发布。停在 M4 等待第三轮独立审核。

## 第三轮审核返工：实机兼容性

2026-12-21，沿用 `main@3c5e3971ae32ae7f27fa6200656de5a8e4c2b9f2` 和第三轮代码审核通过的 R1–R8 工作区。本轮仅处理 R9–R11。全局安装包核对为 DSH 0.3.0-rc.4、pi-ai 1.10.0。运行中的插件仍为审核者上次加载的版本。

### 复现与回归

先顺序匿名读取三个公开模型列表，从响应及本机模板提取 `test/public-catalog-fixture.ts`。只保留代表性记录的协议、端点、身份、能力和限额等字段。测试不依赖网络、DSH 安装或目录总数。

首批 13 项新增测试在修改源码前 **13 项失败**。其中 R9 有 6 项，R10 有 2 项，R11 有 5 项，注册工具直接定位到 `$.results[0].planId`。修复后这 13 项全部通过。补测反向模板隔离通过，另一个补测复现了 OpenRouter 双路重复自动添加，扩展同组路由选择保护后通过。最终新增 **15/15** 通过。R10 正向夹具使用只含 ID 的已有模型，避免把精简响应省略名称与用户自定义名称之间的冲突混入自动维护对照。

### M4-R9 · Go 多协议

- **根因**　旧解析将多个 API 键当成冲突。匹配阶段又把单个模板的协议当作该模型唯一可用的协议。`gemini-4-argon` 和 `minimax-m4` 都能中断官方目录解析，后者还会阻塞 models.dev 的两条路由。
- **修复**　`src/host/sources.ts` 为每个 ID 保留一组 Go 端点。按协议校验 SDK、官方地址和规范化后的路径，保留端点级工具与推理证据。识别非目标的 Interactions、决策与嵌入记录。`catalog.ts` 逐路由选择端点，只有官方目录能同时证明目标与另一模板的协议和地址时才接受跨协议匹配。认证请求仍只发往固定的 Go 模型列表，禁止跟随重定向。Go 派生缓存升至 v4，v3 不再发送条件校验头，新缓存支持 304。
- **证据不足时**　仅绑定 models.dev 时，已核实官方地址上的 Go Chat 和 Messages 模板分歧标为 `protocol-unverified`。两路都保留存在性，`merge.ts` 和 `updates.ts` 隔离该项的字段、下架、发现添加与报价更新，不额外请求 Go。其他模型可正常生成计划。显式协议切换、错误地址、未知 API、矛盾 SDK 与重复 ID 仍阻止相关计划。没有迁移路由、模型、凭据或默认选择。
- **多路新增**　`updates.ts`、`scheduler.ts` 与 `src/shared/{rpc,updates}.ts` 依据同组成员检查其他适用协议。多个目标可用时以未勾选候选交给用户选择，后台跳过。已配置模型仍按原路由维护。
- **回归**　`test/updates.test.ts` 中 `M4-R9 Go transports` **7/7** 通过。`matches each of four routes once, independent of API order` 分别覆盖公开与模拟账户请求。其余用例覆盖 `isolates models.dev template disagreement`、`uses only Messages capabilities`、`keeps a multi-route addition unchecked`、`rejects a configured switch` 和 `discards a v3 conditional cache`，核对了实际模拟写入、模板双向隔离及缓存重验。

### M4-R10 · OpenRouter Batch

- **根因**　仅支持 Batch 的条目也可能声明文本输出和工具。旧端点分类把这类明确的非目标记录计入目录缺失。
- **修复**　`src/host/sources.ts` 与 `catalog.ts` 保留端点列表并复核分页总数 `total_count`。先检查 ID 重复，再跳过未配置的纯 Batch 条目，即便有同 ID 模板也不据此添加。已配置 ID 改为 Batch 时报告协议变化，不生成下架计划。未知端点、缺页、异常缩减和授权失败继续受保护。没有新增 Batch 调用能力。
- **回归**　`test/updates.test.ts` 中 `M4-R10 OpenRouter Batch` **3/3** 通过。`skips Batch-only tools and text` 覆盖正常模型维护和发现入口，`protects configured IDs` 覆盖协议切换、重复、未知端点与缺页，`does not auto-add the same Chat and Messages gateway model to both routes` 验证双路后台保护。

### M4-R11 · 工具无损 JSON

- **根因**　失败路由显式返回了值为 `undefined` 的 `planId`。DSH 的 `dsh-tools/src/pipeline.ts` 在渲染前用 `dsh-util-values` 校验原对象，任一路由包含非法值都会使整个汇总被拒绝。空原因、默认档位和嵌套价格或兼容字段也有相同风险。
- **修复**　`src/host/tool-summary.ts` 省略缺失的计划、原因和可选字段，对字段和价格生成可序列化的小型快照。只投影来源范围、已知原因或 HTTP 状态，每路最多列 5 条模型诊断，阻断项优先，异常 ID 遮蔽，溢出计数。具体原因区分重复 ID、模板差异、协议变化、地址与 SDK 冲突等。`updates.ts` 在应用结果没有批次时省略 `batchId`。未新增运行依赖或更改审批。
- **回归**　`test/tool-summary.test.ts` 的 `M4-R11 lossless summaries` **4/4** 和 `test/updates.test.ts` 的 `M4-R11 registered tools` **1/1** 通过。`test/lossless.ts` 递归检查原对象、数组和数值并严格比较 JSON 往返结果。覆盖无计划、单路失败、混合结果、状态、缺价、截断、诊断脱敏、渲染、应用成功和无计划拒绝。

### 真实公开响应与本机模板核对

仅对下表三个地址执行匿名 GET，均为 HTTP 200。用项目加载器定位本机 31 个 Go 和 412 个 OpenRouter 模板。将每份原响应分别回放到临时内存 Host，先核对源码，再核对构建后的 `lib/index.js`。每次只解析一份完整目录，四路共用一次读取。用 `models_helper_status`、`models_helper_check` 和 `models_helper_apply` 核对计划及模拟配置写入，每份响应只选择正常 Chat 模型的上下文字段，模拟写入均为 1 个模型。各路均未误报下架。下表只记录此次观测。

| 来源 | 实际响应和计划 |
| --- | --- |
| [Go 公开目录](https://opencode.ai/inference/go/v1/models) | 40 条。其中 32 个对话 ID、5 个决策和 3 个嵌入 ID。Chat、Messages、Responses、Gemini 分别匹配 20、7、5、1 条，四路均有计划。MiniMax M4 同时匹配前两路，Gemini 4 Argon 选择 Generate Content。 |
| [models.dev](https://models.dev/api.json) | opencode-go 53 条。上述四路分别有 34、7、9、2 条符合条件。另有同一 MiniMax M4 在前两路只读，均报告模板差异，四路均能检查其他模型。 |
| [OpenRouter 公开目录](https://openrouter.ai/api/v1/models) | 480 条。Chat 范围内 389 条，其中 334 条符合能力条件。91 条纯 Batch 均跳过，无不完整诊断。 |

另直接使用本机 `@deepseek-ai/dsh-util-values@0.3.0-rc.4` 的 `snapshotJsonValue` 校验三个工具的返回值与渲染内容。成功、单路失败、混合结果、缺价和截断均通过。负对照重新放入显式未定义的计划 ID 后被拒绝。该验证使用隔离夹具，没有启动或重载 DSH。

### 第三轮验证与剩余风险

- Ubuntu、Node 24.24.0、pnpm 11.21.0。低优先级串行执行 `nice -n 10 pnpm run check`，类型检查通过，Vitest 单 fork、17 个文件 **244/244** 通过，含全部原有 229 项。两个 bundle 顺序构建后复建逐字节一致，Client 内容与上一轮相同。`git diff --check`、暂存区及 12 个未跟踪文件均逐项核对。完整目录未纳入仓库。
- **待实机复验**　由审核会话重载后，在实际工具流水线复核 Go 四路及 OpenRouter 检查、失败与成功混合返回、用户层字段和审批拒绝。账户目录仅用模拟响应验证，实际授权范围、缓存头和凭据轮换仍需另获授权后验证。仅有 models.dev 证据时 MiniMax M4 继续只读。新协议、未知地址或 SDK 组合需重新核实，不能据此迁移现有模型。
- 沿用上方迁移与回退说明。未访问真实账户或凭据，未改 profile、插件运行状态或审批策略，未发送模型请求。未提交、推送、发布或进入 M5。停在 M4 等待再次实机验收。

## 第四轮审核返工 · M4-R12 同组新增选路

2026-12-22，在 Windows 本地分支 `work/m4` 上接续 `cbedf1743498599639df83f15f83d293d53d185f`（已含 R1–R11）。本次仅修复 R12，待独立复审和 DSH 实机验收。上一轮实机记录中的五路检查运行在 R12 修复前的版本。

### 复现与修复

同一账户组内，models.dev 和旧 OpenRouter 响应可能没有端点列表。混用来源时，各路由看到的端点也可能不同。原实现仅从当前行的端点推断其他可选路由，导致同一新增 ID 被默认勾选多次，或被后台写到一条甚至多条未经用户选择的路由。关闭 `autoIncludeNew` 只改变手动勾选偏好，无法消除该风险。

- `src/host/updates.ts` 先收集本次检查中各路由匹配的 ID 和已配置 ID，保留来源明确声明的其他协议证据。在同一确认组内判断新增目标，再保存界面、工具或后台各自的独立计划。已忽略、已配置或未成为待办的同组条目仍能证明另有目标。不同账户组互不影响。
- 单路检查仅用本次已取到的同范围文档核对同组其他路由，不增加来源请求，不推进其他路由的已见基线。其他来源未查、检查失败或存在多个目标时，保留 `requiresRouteChoice: true` 的未勾选候选。用户可以明确指定一路添加。检查整个组后，能证明唯一的目标仍按原策略处理。
- `src/host/scheduler.ts` 要求整组成员均有完整结果。后台提交前，`applyPlans` 在写锁内核对 Host 保存的选择限制和同组其他路由的最新目录。若并发检查发现第二个目标，拒绝过期提交，不产生写入历史。已有模型的字段维护、审批、价格、配置和存储格式不变，无需迁移。

### 隔离验证

`test/updates.test.ts` 的 `M4-R12 group addition targets` 新增 **17 项**。首批 13 项在原代码上失败 10 项，另 3 项对照通过。后续补测并发检查、来源发布时间差和两种勾选偏好下的唯一目标。R9、R10、R12 合计 **27/27** 通过。

| 场景 | 核对结果 |
| --- | --- |
| 两条 Chat 路由，独立凭据引用指向同一模拟账户 | models.dev 和无端点的 OpenRouter 各覆盖两种勾选偏好。Go 公开目录、显式端点 OpenRouter 也保持未勾选。`runDue` 后两路配置不变，历史为空。 |
| Chat 使用 models.dev，Messages 使用 OpenRouter | 官方仅声明 Messages 或同时声明两种端点时均不自动写入。覆盖单路、单模型、全部检查、工具计划、路由顺序、另一来源滞后或失败。 |
| 同批出现不同目标、手动选路、不同账户 | 共享 ID 即使在一路被忽略也不自动选另一条。唯一目标正常写入。手动添加后仅维护所选路由的上下文，另一条路由不补加。独立账户可各新增一次。 |
| 提交前证据变化 | 改写返回的差异不能绕过 Host 计划。另一条路由的并发检查发现同一 ID 时，即便设置版本未变，旧后台计划仍被拒绝。 |

Windows 使用 Node 24.22.1、pnpm 11.21.0。串行 `pnpm run check` 通过，类型检查、单 fork 的 **17 个文件 261/261 项**（含原有 244 项）和两个 bundle 构建均通过。再次构建逐字节一致，仅 `lib/index.js` 内容变化。`git diff --check` 通过。一次定向运行遇到临时价格文件重命名 `EPERM`，首次全量运行中 R2 的 50 批次用例有一次提示重查，未确认两者是否相关。原样复测定向用例、R2 三项和全量检查均通过。

另以构建后的 `lib/index.js`、内存 Host、模拟模板、模拟来源及可控计时器回放 7 个场景。6 个多目标场景的 RPC 返回均未默认勾选，后台写入与历史均为零，随后手动指定一路均只新增一次。唯一 Chat 目标由后台新增一次，历史与配置一致。

### 交回实机审核

本机未安装 DSH。未访问真实账户、改动 profile 或审批策略、重载插件或开展 M5。本轮通过 `work/m4` 交接。DSH 内审核会话核对交接 SHA 后，在获授权的临时环境复核同组新增、单路确认、两窗口版本冲突、选择性撤销、在途关停、真实审批及浏览器表现。按上方迁移与回退说明清理临时数据。回退至 R12 前的版本时，应保持多目标组的自动新增关闭。
