# dsh-models-helper 设计文档

> 本文是 M0–M3 的实现基线。后续设计按阶段拆在 [M4–M7 总览](v2/README.md)，其中自动更新、账户目录、增强选择器与请求级等价费用尚未上线。

> 目标 DSH 版本：0.2.2-rc.2（pi-ai 1.5.2）· 阶段与进度见 [ROADMAP.md](../ROADMAP.md)，技术综述见 [AGENTS.md](../AGENTS.md)

**基本约定**：npm 包名 `dsh-models-helper`；显示名「模型助手」/ *Models helper*；TypeScript + esbuild，源码与构建产物一同入库（安装时无需构建脚本）；单元测试用 vitest；提供中英文文案。

## 1. 背景与根因

以下事实基于 DSH 0.2.2-rc.2 / pi-ai 1.5.2，数量为 2026-11-13 的实测值。

| # | 事实 | 后果 |
|---|---|---|
| 1 | 内置供应商的模型目录 = DSH 打包的 pi-ai 生成目录，只随 DSH 升级更新；模型页对内置供应商"获取可用模型"直接读这份目录，不联网。 | 新模型要等 DSH 发版。 |
| 2 | 内置路由写 `models` 列表会整体替换目录，条目按同 id 继承目录参数；**目录外的 id 什么也继承不到**（容量回落 1M/128K、仅文本、无推理、无 compat）。 | 手工追加新模型等于从零配置。 |
| 3 | 目录外模型需要路由级唯一协议；混合协议目录（opencode-go：anthropic-messages 5 / openai-completions 21 / openai-responses 5 / gemini 1；openrouter：anthropic-messages 20 / openai-completions 383）对新模型直接报 `needs an api`，设路由级 `api` 又会改写所有模型。 | 内置路由上实际无法追加新模型。 |
| 4 | 自定义路由一条只能一种协议、参数全手填；pi-ai 目录里的部分 compat 被列为 *withheld*（如 `supportsMidConvoSystemMessages`、`sessionAffinityFormat`、`openRouterRouting`），自定义路由上写会被拒绝。 | 改用自定义供应商 = 参数全丢 + 少量原生特性永久丢失。 |
| 5 | pi-ai 目录有 `cost`，但 DSH 显式置零、无任何消费者。`TokenUsage` 提供互斥的 input / output / cacheRead / cacheWrite。 | 价格只能由插件自存自用（本地价格快照，见 §7）；花费估算可行。 |
| 6 | models.dev/api.json 是 pi-ai 目录的上游，实时可取（opencode-go 有 40 个，内置目录 32 个）；OpenRouter `/api/v1/models` 公开可取（共 475 个）。 | 有可靠的新鲜数据源。 |

## 2. 目标与非目标

**目标（v1）**

1. 一键把内置供应商克隆为**绑定了参数来源**的自定义供应商：参数自动补全；按协议组拆分；原 key 复制到克隆路由自己的凭据引用（`<ROUTE>_API_KEY`），此后与内置路由互不影响。
2. 已有自定义供应商可事后绑定参数来源。
3. 手动"检查更新 → 字段级差异 → 勾选应用"；每次检查更新都强制联网获取最新数据，并刷新本地价格快照；自动识别并保护手改值。
4. 每个模型的单价展示与编辑（本地价格快照，可手动覆盖、可恢复来源价）；估算每轮、会话（含子智能体）花费并显示在对话界面；估算只读本地价格表，不联网。
5. 智能体可以读取供应商状态、检查更新，并在用户审批后应用差异；工具与界面调用同一套 Host 操作，结果有界。

**非目标（v1）**

- 不修改内置供应商路由本身；克隆后原路由保留不动。
- 不做定时自动写入或后台自动检查；界面不展示"有更新"类被动提示（差异只在用户点「检查更新」后计算）。
- 不支持多币种（统一 USD / 百万 token）。
- 只处理 `llm-pi-ai` 命名空间；`llm-deepseek`、DeepSeek 账号不在范围内。
- 无法恢复自定义路由上被 withheld 的 compat。

## 3. 核心概念

- **来源（Source）**：产出标准化 `SourceModel` 列表的元数据提供者。
  - `models.dev:<providerId>`：models.dev 中某个供应商。
  - `openrouter`：OpenRouter 官方 `/api/v1/models`，仅用于 OpenRouter 网关。
- **模板（Template）**：已安装 pi-ai 目录中的某个内置供应商（如 `opencode-go`），**只**用来补 compat 和推理档位写法。
- **协议组（Protocol group）**：来源中 `(api, baseURL)` 相同的模型集合；一个协议组对应一条自定义路由。
- **绑定（Binding）**：一条自定义路由 ↔ `{ source, template, group, autoIncludeNew, locks }`；价格覆盖独立存放在插件 Config（`priceOverrides`），绑定对象里的同名字段只为兼容早期配置。
- **快照（Snapshot）**：上次应用时插件写入的每个模型、每个字段的值，用于识别手改。
- **价格快照（Price snapshot）**：最近一次克隆或检查更新时从来源取到的单价，连同数据获取时间存数据目录；界面和花费估算只读它，渲染时不联网。
- **价格覆盖（Price override）**：用户手动改过的单价，存插件配置，优先于快照；清除后回到快照价。

### 3.1 SourceModel（标准化记录）

```ts
interface SourceModel {
  id: string
  name?: string
  family?: string              // models.dev family，用于找"同系列"模板
  api?: PiAiProtocol           // openai-completions | openai-responses | anthropic-messages | google-generative-ai
  baseURL?: string
  contextWindow?: number
  maxTokens?: number
  input?: ('text' | 'image')[]
  reasoning?: { supported: boolean; efforts?: string[]; kind?: 'effort' | 'toggle' | 'budget' }
  cost?: Price                 // USD / 1M tokens
  releaseDate?: string
  status?: string              // models.dev: alpha/beta/deprecated…
}
interface Price {
  input: number; output: number; cacheRead?: number; cacheWrite?: number
  tiers?: { inputTokensAbove: number; input: number; output: number; cacheRead?: number; cacheWrite?: number }[]
}
```

### 3.2 来源字段映射

| 字段 | models.dev | OpenRouter `/api/v1/models` |
|---|---|---|
| api | 模型 `provider.npm` ?? 供应商 `npm`：`@ai-sdk/openai-compatible`→openai-completions，`@ai-sdk/openai`→openai-responses，`@ai-sdk/anthropic`→anthropic-messages，`@ai-sdk/google`→google-generative-ai，`@openrouter/ai-sdk-provider`→openai-completions；其他 npm 跳过并提示 | `endpoints` 含 `/api/v1/messages` 且模板同 id 用 anthropic-messages → anthropic-messages，否则 openai-completions |
| baseURL | 模型 `provider.api` ?? 供应商 `api`；anthropic-messages 去掉末尾 `/v1`（SDK 会补 `/v1/messages`） | completions：`https://openrouter.ai/api/v1`；messages：`https://openrouter.ai/api` |
| contextWindow | `limit.context` | `top_provider.context_length` ‖ `context_length` |
| maxTokens | `limit.output` | `top_provider.max_completion_tokens` |
| input | `modalities.input ∩ {text,image}` | `architecture.input_modalities ∩ {text,image}` |
| reasoning | `reasoning` + `reasoning_options`（effort 值列表 / toggle / budget_tokens） | `supported_parameters` 含 `reasoning` / `reasoning_effort` |
| cost | `cost.input/output/cache_read/cache_write`，`tiers[].tier.type=context` → `inputTokensAbove` | `pricing.prompt/completion/input_cache_read/input_cache_write` × 1e6 |

协议组划分以"模板中同 id 模型的协议"为最高优先级（保证 opencode-go 的 Claude 仍走 anthropic-messages），其次是来源声明。

## 4. 字段合并规则

对绑定中的每个模型，自上而下取第一个有值的层：

| 字段 | 优先级（高 → 低） | 写入位置 |
|---|---|---|
| `name` | 锁定/手改 → 来源 → 模板同 id → 不写（回落 id） | 模型 |
| `contextWindow` | 锁定/手改 → 来源 → 模板同 id → 不写（路由默认 1M） | 模型 |
| `maxTokens` | 锁定/手改 → 来源 → 模板同 id → 不写（路由默认 128K） | 模型 |
| `input` | 锁定/手改 → 来源 → 模板同 id → 不写（仅文本） | 模型 |
| `reasoningEfforts` | 锁定/手改 → 模板同 id `thinkingLevelMap` → 同系列模板 → 来源档位推导 → 来源 `reasoning:false` 时写 `false` | 模型 |
| `compat` | 锁定/手改 → 模板同 id（仅 offered 字段）→ 同协议同系列模板 → 不写 | 模型（与路由级相同的字段省略） |
| 路由 `compat` | 协议组内全部模板模型 offered compat 的公共交集 | 路由 |
| 价格 | 手动覆盖 → 价格快照（克隆/检查更新时写入）→ 模板 `cost`（离线兜底）→ 无价格不显示 | 覆盖存插件配置、快照存数据目录；均不写入 llm-pi-ai |

补充规则：

- **thinkingLevelMap → reasoningEfforts**：值为字符串 → 该档位发送该值；值为 `null` → 不提供；缺省 → `off` 视为"支持且不发送"（`off:` 留空），`minimal…high` 视为以档位名发送，`xhigh`/`max` 视为不提供。
- **来源档位推导**：effort 值 `none` → `off: none`；其余值若是 pi-ai 档位名则原样（`off/minimal/low/medium/high/xhigh/max`），不是则丢弃并在差异里提示；toggle → `{ off:, high: high }` 并标记"推断"；budget_tokens → `{ off:, low: low, medium: medium, high: high }` 并标记"推断"。
- **同系列**：优先 models.dev `family` 相同的模板模型；否则取 id 最长公共前缀；多个候选取 `release_date` 最新者。
- **来源标注（provenance）**：每个字段记住取自哪一层；差异面板中"推断"来源（同系列 / 档位推导）单独标识。
- `maxTokens` 写入会成为每次请求的默认上限；pi-ai 本就以 `model.maxTokens`（并按上下文裁剪）作为默认值，因此行为不变。
- Gemini 路由的推理档位只允许 `minimal/low/medium/high`，且值必须等于档位名（与 llm-pi-ai 约束一致）。

## 5. 手改识别与差异

三方比较：**快照**（上次写入值） vs **当前配置** vs **来源新值**。

| 情况 | 分类 | 默认勾选 |
|---|---|---|
| 来源有、路由无、快照也没有，且 `autoIncludeNew` 开 | 新增模型 | ✓ |
| 来源有、路由无、快照也没有，且 `autoIncludeNew` 关 | 候选模型 | ✗ |
| 快照有、路由无 | 用户手动删除，不再提议 | — |
| 当前 = 快照，来源 ≠ 快照 | 字段更新 | ✓ |
| 当前 ≠ 快照，来源 = 快照 | 手改（无变化，不显示） | — |
| 当前 ≠ 快照，来源 ≠ 快照 | 冲突 | 未设置的字段 ✓；已设置的值 ✗ |
| 路由有、来源无 | 来源已下架 | ✗（勾选才删除） |
| 字段被锁定 | 不参与比较 | — |
| 无快照、模型已在路由（首次绑定或手动新增） | 当前值视为手改，未设置字段可补全 | 未设置字段 ✓；与当前值不同的字段 ✗ |

- 应用时一次 `settings.mutate('llm-pi-ai', ops, revision)`，只对勾选项生成 set/unset；成功后更新快照。
- revision 冲突（另一标签页或手改 `cordis.patch.yml`）→ 提示并重新计算差异。
- `autoIncludeNew` 默认：协议组模型数 ≤ 80 时开，否则关（OpenRouter 关）；克隆后在卡片上可随时切换。它只影响**以后检查更新**时新模型的分类，不会影响克隆时已勾选的模型。
- 快照只覆盖实际写入路由的模型；在模型页手动删掉的模型会因快照仍在而被识别为“用户删除”，检查更新不再提议重新加入；手动新增（如模型页「获取模型」）的模型没有快照，检查更新会补全它未设置的字段，已设置的参数默认不覆盖。

### 5.1 检查更新一定联网

- **每次点击都发起请求**：向来源发送条件请求（`ETag` / `Last-Modified`；304 视为成功，仍算一次有效同步），不复用未过期的缓存来跳过请求。同一来源同一时刻只有一个在途请求；本次完成后再次点击会重新请求。
- **成功**：用新数据计算差异，并刷新价格快照——该绑定协议组内全部来源模型（含未纳入的候选）的来源价与数据获取时间写入；已有手动覆盖的价格不动，只在面板提示"来源价已变化"；来源已下架但仍在路由中的模型保留旧价格。
- **失败**：回退最近一次缓存，面板标注「在线获取失败」、失败原因与数据获取时间，差异和价格基于该缓存数据（价格快照按缓存数据写入，值通常不变）；没有任何缓存时只报错，不生成差异。
- **价格不参与勾选**：价格快照在检查更新完成时写入（在线成功用新数据，回退用缓存；它只是插件本地的派生数据，不写 `llm-pi-ai`）；「应用」只写模型配置与模型字段快照，不改价格。想固定旧价时用「价格覆盖」。
- **时间口径**：「上次同步时间」= 最近一次在线成功的克隆/检查更新；「数据获取时间」= 本次实际使用的来源数据是什么时候取到的（在线下载 200 时 = 现在；304 校验通过时 = 原缓存的获取时间，另记校验时间；失败回退 = 缓存时间）。三者分别记录、分别展示。

## 6. 用户流程

### 6.1 克隆内置供应商

1. 模型页内置供应商卡片 →「克隆为自定义供应商」。
2. 选来源：自动匹配同 id 的 models.dev 供应商；`openrouter` 额外提供"OpenRouter 官方"。模板默认就是该内置供应商。打开向导即强制拉取来源数据（失败回退缓存并标注数据获取时间；无缓存时提示联网失败）。
3. 协议组列表（显示模型数），默认全选；每组可取消、可改路由 id（预填 `<内置id>-<协议后缀>`，如 `opencode-go-chat`、`opencode-go-anthropic`、`opencode-go-responses`、`opencode-go-gemini`）与显示名（如 `OpenCode Go · Anthropic`）。
4. 每组的模型勾选列表（搜索、全选/全不选）与"自动纳入新模型"开关。
5. 确认 → 先经 `ctx.credentials.resolve` 读取原路由当前 key，复制到每条新路由自己派生的凭据引用（`<ROUTE>_API_KEY`，`ctx.credentials.set`）；写入每条新路由（`api`、`baseURL`、`apiKeyEnv` 指向该独立引用、路由 compat、`models`）、写入绑定、记录模型字段快照与价格快照（协议组内全部来源模型的来源价与数据获取时间）。复制失败或原路由没有可读 key 时，新路由不带 `apiKeyEnv`，界面提示到模型页填写。
6. 若当前默认模型指向原路由且克隆中有同名模型 → 提示一键切换默认模型。原路由保留，已有会话不受影响。

### 6.2 绑定已有自定义供应商

自定义供应商卡片 →「绑定参数来源」→ 选来源、模板、协议组 → 强制拉取来源并写入价格快照 → 直接进入首次差异。

### 6.3 检查更新

1. 绑定卡片 →「检查更新」→ **强制联网**拉取最新来源数据（条件请求，见 §5.1）。
2. 成功 → 用新数据计算差异并刷新价格快照；失败 → 回退最近缓存，面板标注「在线获取失败」、失败原因与数据获取时间，差异和价格基于该缓存数据（价格快照按缓存数据刷新）；没有任何缓存时只报错、不生成差异。
3. 差异面板（新增 / 候选 / 更新 / 冲突 / 已下架 分组，字段级 old → new，带来源标注；价格变化作为只读分组展示）→ 勾选 →「应用」写 `llm-pi-ai` 与模型字段快照。
4. 页脚「全部检查更新」对所有绑定执行同一流程：各来源只请求一次，结果复用于所有绑定。
5. 上次同步时间取最近一次成功；数据获取时间按本次实际使用的数据来源单独记录并展示（见 §5.1）。

## 7. 价格与花费估算

- **单位**：USD / 1M tokens；字段 input / output / cacheRead / cacheWrite，可选按输入上下文分段（tiers）。
- **价格只在显式同步时从网上取**：克隆与检查更新会拉取来源价，写入数据目录下的**价格快照**（含来源价与数据获取时间）；之后界面和估算一律读本地，任何渲染路径都不联网。价格查找（适用于任何路由，不限绑定）：**手动覆盖（插件配置）→ 价格快照 → 模板/内置目录 `cost`（离线兜底）→ 无价格显示 `—`**。
- **内置路由**：没有绑定来源，使用模板 `cost`（随 DSH 升级变化）；需要跟随来源价时克隆为自定义供应商。手工建的自定义路由同理，可绑定来源后获得价格快照。
- **金额不持久化**：只持久化 token 用量；Client 每次渲染按当前本地价格表计算金额。修改覆盖、恢复来源价或检查更新刷新快照后，所有已显示的估算立即重算（不刷新页面、不联网）。
- **单次调用花费** = input×p.in + output×p.out + cacheRead×p.cacheRead + cacheWrite×p.cacheWrite（`TokenUsage` 各项互斥）；分段按 input+cacheRead+cacheWrite 选档；缺 cacheRead/cacheWrite 单价时按选中档位的 input 单价计。公式与价格归一化在 `src/shared/cost.ts`（Host 与 Client 共用，纯函数）。
- **价格覆盖的存放**：手动覆盖写在插件 Config 的顶层 `priceOverrides`（`route → model → Price`），与绑定解耦，因此内置路由与未绑定自定义路由也能改价；`Binding.priceOverrides` 只作为早期配置的兼容读取。
- **数据流**：Host 侧两个 session projection 单元纯折叠 `assistant/message` / `assistant/attempt` 的 usage，按 `(provider, model)` 累计 token（不存金额，保持日志可重放），经 `wire.view` 交给 Client：
  - `modelsHelperUsage`：整会话累计，作为 summary key 随会话列表的每一行携带（值很小），供会话标题栏聚合子会话。
  - `modelsHelperTurns`：按轮次分项，`summary: false`，只在当前附加会话的 baseline/推送里出现，供每轮显示。
  - 两个单元都按 `(provider, model)` 聚合 token；Client 按合计 prompt 数选分段（单次调用精确，同轮多次跨段为近似，见 §10）。两者都保留最近一次尝试的样本 `last`，同一 `(turn, step)` 的重复结算会替换而不是重复计数；`llm/retry-started` 关闭替换窗口，重试的用量另计。`assistant/attempt`（未产生消息的失败/取消尝试）按最近一次 `request/context` 的路由归属，缺失时记为 `unknown`。
- **Client 价格表**：一次 `prices.list` RPC 取得所有路由的本地价格（覆盖 → 快照 → 模板 `cost` → 无），共享在 Client 内存中；改价或克隆/绑定/解绑后失效重取。渲染与估算不联网。
- **显示**：
  - `conversation.chat.turnTail`：每轮花费，悬停显示 输入/输出/缓存读/缓存写 明细（`title` 多行文本）。
  - `conversation.session.header.utilities`：会话累计（含子智能体会话），点开按模型分项；弹层用 `position: fixed` 按锚点定位，避免标题栏裁剪。
- **子智能体**：会话列表的 `byId` 行带 `parentId` 与 summary 投影值；标题栏按 `parentId` 链递归找到后代会话，把每个子会话的 `modelsHelperUsage.totals` 合并进总账。缺失投影值的子会话单独计数并在明细里提示。
- **价格表界面**（M2）：卡片内展示每个模型的来源价、覆盖值、数据获取时间与来源；可编辑覆盖、可「恢复来源价」；修改立即写入插件配置并触发全界面重算。
- **已知限制**：两次手动同步之间来源价的变化不会反映在估算里（价格可能陈旧，用数据获取时间提示用户）；不追溯历史价格。

## 8. 界面

| 位置 | 内容 |
|---|---|
| `settings.models.provider-card`（key `llm-pi-ai`）· 内置供应商 | 「克隆为自定义供应商」；来源提示（只用缓存计算，渲染时不联网；无缓存时不显示） |
| 同上 · 已绑定的自定义供应商 | 来源徽标、上次同步时间、「检查更新」→ 差异面板、价格表（来源价、覆盖、数据获取时间；可覆盖 / 恢复来源价）、字段锁 |
| 同上 · 未绑定的自定义供应商 | 「绑定参数来源」；价格表（模板价 / 覆盖） |
| 同上 · 内置供应商（不显示价格表） | 价格仍参与估算，取模板 `cost`；要跟随来源价请克隆 |
| `settings.models.footer` | 绑定汇总、「全部检查更新」、缓存数据获取时间与「刷新」（只刷新元数据缓存，不改价格快照） |
| `conversation.chat.turnTail` | 每轮花费（悬停显示输入/输出/缓存明细；无价格显示 `—`） |
| `conversation.session.header.utilities` | 会话累计（含子智能体；点开按模型分项，弹层按锚点定位） |

UI 遵循宿主主题 token（`--dsw-alias-*`）与 locale，中英文文案；不引用宿主 Client 包组件，控件自绘。

**不做被动提示**：页面不主动计算或展示"有更新 / 有 N 个新模型"；差异只在用户点击「检查更新」后出现。价格与估算保持可见，并标注数据获取时间。

## 9. 架构

```
Host（index.js）
├─ SourceRegistry      拉取 models.dev / OpenRouter；只在显式动作（克隆、检查更新、页脚刷新）时联网，
│                      条件请求，失败回退缓存；缓存不用于跳过显式同步
├─ PriceStore          价格快照（数据目录 prices.json）与手动覆盖（插件配置）← 克隆/检查更新写入（回退时用缓存数据）
├─ TemplateCatalog     运行时读取已安装 pi-ai 目录（compat、thinkingLevelMap、cost）
├─ MergeEngine         纯函数：SourceModel × 模板 × 绑定 × 快照 → 期望配置 + 差异
├─ BindingStore        绑定 → 插件自己的 Config（volatile 字段，settings.mutate 写入 profile 补丁）
├─ PriceStore          价格快照（prices.json）+ 手动覆盖（插件 Config 的 priceOverrides）→ 价格表 RPC
├─ SnapshotStore       模型字段快照 → 数据目录 snapshots.json（派生缓存）
├─ Writer              settings.mutate('llm-pi-ai', ops, revision)
├─ CostProjection      modelsHelperUsage（summary）+ modelsHelperTurns（attached）两个 sessionProjections 单元 + wire.view（只投影 token，不算钱）
├─ ToolSurface         models_helper_status / check / apply → 复用 helperStatus / bindingDiff / bindingApply；
│                      tools/pre-execute 只对 apply 返回 ask，结果经 tool-summary 裁剪
└─ RPC 端点            供 Client 调用（clone / bind / diff / apply / prices / refresh）
Client（client.js，esbuild 由 JSX 打包）
├─ provider-card 面板 / 克隆向导 / 差异面板 / 价格表（读写同一份本地价格表）
├─ footer 汇总
├─ turnTail、session header 花费显示（useProjection + 本地价格表实时计算，不联网）
└─ 内存价格表：prices.list 一次取得；改价或路由变更后重取，所有估算随之重算
```

**网络边界**：任何页面渲染、差异展示、价格表展示与花费估算都只读本地数据（缓存 / 价格快照 / 插件配置 / 模板），不联网。联网只发生在显式动作：克隆、检查更新（含全部检查更新）、页脚「刷新」，以及智能体的 `models_helper_check`（它等价于一次检查更新）。页脚刷新只更新元数据缓存，不改价格快照；价格快照只随克隆、检查更新与工具 check 更新。

## 10. 风险与已知限制

- **模板读取路径**：pi-ai 不是 profile 插件可直接 import 的包，需要在运行时从 `llm-pi-ai` 的安装目录定位 `@earendil-works/pi-ai/providers/all`（M0 已验证可行，见 §11）。DSH 升级可能改变目录结构；读取失败时降级为"无模板"（compat 留空并在面板醒目提示）。
- **withheld compat 丢失**：例如 kimi-k3 的 mid-convo 系统消息、opencode 的 session affinity、OpenRouter 路由偏好；克隆路由上的这些模型会以用户角色提醒接收后续系统文本。
- **推断值可能不准**：新模型的 compat/档位来自同系列推断，差异中明确标注。
- **数据源误差**：models.dev / OpenRouter 的容量或价格可能有误；所有写入都经手动确认。
- **价格可能陈旧**：价格只随克隆与检查更新刷新，两次同步之间来源价的变化不会反映；估算按本地价格快照计算，界面展示数据获取时间，用户可再次点「检查更新」刷新。
- **离线行为**：检查更新/克隆失败时回退最近缓存，面板标注「在线获取失败」、失败原因与数据获取时间；无缓存时无法检查与更新价格。
- **选择器重复**：原内置路由与克隆路由在模型选择器里并存。
- **删除原路由会删 key（已隔离）**：模型页删除路由会 `credentials.unset` 该路由的引用。M1 起克隆路由使用自己的 `<ROUTE>_API_KEY`（克隆时复制原 key），删除或改键原路由不再影响克隆；早期共享引用的克隆可在卡片上点「创建独立密钥」修复，原路由卡片在其仍被共享时继续提示。
- **花费为估算**：按本地价格快照计算，不追溯历史价格；不含网关额外费用（如 OpenRouter web search）。
- **分段价的近似**：投影按 `(turn, provider, model)` 聚合 token，Client 用聚合后的 prompt 数选段。同一轮（或同一会话累计）内多次调用跨越分段阈值时，估算会与逐次选段的结果有偏差；单次调用的轮次是精确的。
- **智能体写入依赖审批通道**：`models_helper_apply` 通过 `tools/pre-execute` 请求一次性审批；没有审批应答者、审批被拒/取消、或会话策略为 `never` 时不写入。这是有意的失败关闭，不提供绕过开关；无头组合中 apply 不可用，status/check 仍可用。
- **工具结果需要裁剪**：check 的完整差异可能有几百个模型；工具只返回分组计数与有上限的样本，并标记 `truncated`。需要完整列表时在界面查看；不要声称工具结果等同于完整差异。
- **工具 apply 依赖内存中的检查结果**：插件重载或 apply 成功后必须重新 check；旧 `revision` 会返回明确错误。

## 11. M0 技术验证结论（2026-11-13，DSH 0.2.2-rc.2）

全部探针在运行中的 Web 实例上通过；探针结果由 Host 落盘在 `<DSH_HOME>/integrations/dsh-models-helper/probe-results/`（`<DSH_HOME>` 即 `profileContext.home`，默认为用户目录下的 `.dsh`）。

| 问题 | 结论 | 实现方式 |
|---|---|---|
| 能否读取 pi-ai 模板 | ✅ pi-ai 1.5.2，43 个供应商 | `configEditor.entries()` 找到 llm-pi-ai 行 → `pluginPackages.packageOf()` 定位其包目录 → 再从该目录定位 `@earendil-works/pi-ai` → 按 `exports["./providers/*"]` 动态 import `providers/all.js` |
| Client ↔ Host 通信 | ✅ | Host：`ctx.connection.fetch.register()` 注册精确路由 `/api/dsh-models-helper/rpc`（仅 owner 可达）；Client：`ctx.connection.rpc.call('/api', 'dsh-models-helper/rpc', …)`，信封为 `client-request` / `server-response` |
| 读 llm-pi-ai 配置 | ✅ | `ctx.settings.describe()` 的 `llm-pi-ai` 描述符；`apiKeyEnv`（credential-ref，非 secret）可读。经模型页保存 key 的内置路由，引用名为派生的 `<ROUTE>_API_KEY`（如 `OPENCODE_GO_API_KEY`、`OPENROUTER_API_KEY`） |
| 写 llm-pi-ai 配置 | ✅ 新路由即时注册为 `declared=true`，无需重启；过期 revision 被拒绝；删除干净 | `ctx.settings.mutate('llm-pi-ai', ops, revision)` |
| 写插件自身配置 | ✅ | 同上，作用于本插件 namespace `models-helper`（字段需 `.volatile()`） |
| 模型页挂载点 | ✅ 卡片内面板与页脚面板正常显示 | `settings.models.provider-card`（key `llm-pi-ai`）、`settings.models.footer` |
| 来源可用性 | ✅ | models.dev：opencode-go 40 个（内置没有的 8 个），4 个协议组与模板一致（Anthropic 端点去掉 `/v1` 后与模板完全相同）；OpenRouter 官方：408 个支持工具调用的模型（内置没有的 13 个） |
| 数据目录 | ✅ | `<DSH_HOME>/integrations/dsh-models-helper/`：`cache/`（models-dev.json 约 6 MB、openrouter-models.json 约 0.9 MB）+ 后续的模型字段快照与价格快照（M1/M2） |

**对后续实现的影响**

- `describe().value` 是**生效值**，包含 schema 物化的默认值（如 `modelOverrides: {}`、`compat.chatTemplateKwargs: {}`、`defaultContextWindow`）。差异比较与快照必须基于 `describe().user`（profile 层）并对默认值做归一化，否则每个字段都会被误判为"手改"。
- 经模型页保存 key 的内置路由，引用正是派生的 `<ROUTE>_API_KEY`，§10 中"在模型页删除原路由会连带删除凭据"的风险因此是常见情况而非边缘情况；M1 的克隆通过复制 key 到独立引用隔离该风险，并对早期共享引用的克隆提供「创建独立密钥」修复。
- 开发循环：仓库以 `link:` 方式安装；重建后 Host 端需要一次 Plugin Manager 操作（停用再启用本插件包）触发重组，Client 端需要刷新页面（详见 [AGENTS.md](../AGENTS.md) §8）。
- 价格与来源数据只在显式同步动作时联网（§5.1、§7、§9）：M2 的投影与花费显示不能从渲染路径触发来源请求；检查更新的失败回退必须把数据获取时间一并带回 Client 展示。
- 尚未验证（留到对应里程碑）：`agentDefaultModel.saveSelection()`（M1）、session projection + `wire.view` 与对话区 slot（M2）、智能体工具与审批（M3）。

## 11.1 M2 运行验证（2026-11-18，DSH 0.2.2-rc.2）

| 问题 | 结论 |
|---|---|
| plain JS 插件能否注册 session projection | ✅ `ctx.inject(['sessionProjections'], …)` 后 `register(definition)` 成功；注册表只调用 `stateSchema.parse` / `wire.viewSchema.parse`，`{ parse }` 结构对象即可，不需要 zod |
| `wire.view` 是否让值进入会话列表 summary | ✅ `summaryKeys()` 出现 `modelsHelperUsage`；`modelsHelperTurns` 声明 `summary: false`，未进入列表（避免每行携带全部轮次） |
| `prices.list` 的真实数据 | ✅ 内置 `opencode-go` 32 个模型取模板价；绑定路由（`openrouter-custom` 24 个、四个 opencode-go 协议组）取价格快照并带获取时间；只返回已配置/有绑定的路由，避免把整套目录下发 |
| 投影折叠是否与 DSH 统计一致 | ✅ 与 `tokenUsage` 逐桶相同（本会话实测 input 281,949 / output 121,044 / cacheRead 28,790,400 / cacheWrite 0），每轮单元同时含 turn 1 / turn 2 |
| 对话区 slot 与 Client 渲染 | ✅ 用户确认（2026-11-18）：价格表可改价/恢复来源价；每轮与会话花费正常显示、点开有分项；金额与手算一致 |

## 11.2 M3 实现状态（2026-11-18）

| 问题 | 结论 |
|---|---|
| 无 DSH import 注册工具 | ✅ 定义对象带 `name`/`description`/`parameters`/`output`/`execute` 即可；`output.schema` 走受支持 JSON Schema 子集，`render` 返回内容块 |
| 写入前审批 | ✅ `tools/pre-execute` 返回 `{ kind: 'ask' }`，由 `tools` 流水线调用 `ctx.approval.request`；拒绝/取消/无应答者/`never` 均不执行 |
| 与界面同一实现 | ✅ 三个工具分别调用 `helperStatus` / `bindingDiff` / `bindingApply`；没有第二套业务逻辑 |
| 选择安全 | ✅ `bindingApply` 校验选择必须落在最近一次 diff 内；新增/删除行、更新字段都在校验范围 |
| 输出有界 | ✅ status 最多 100 条路由/绑定；check 每路由 20 行、总计 120 行、10 条价格变化；推荐选择超过 100 行时省略 |
| 测试 | ✅ `pnpm run check`：tsc + 140 个测试 + esbuild；新增选择/摘要/工具注册/错误本地化/差异默认勾选测试 |
| 运行中工具冒烟 | ✅ status 可用并已过滤为 5 条实际路由；check 在 `opencode-go-gemini` 上 online=true、1 个 candidate；apply 拒绝路径未写入；批准路径经 `approval/asked` → `approval/decided: allowed-once`，返回 `changed:1`、revision 3，status 的 modelCount 1→2、llmRevision 3 |
| 图标/详情页渲染 | ⏳ 文件与路径已校验；最终视觉需用户刷新插件页确认 |

## 12. 智能体工具（M3）

| 工具 | 作用 | 网络/写入 | 实现 |
|---|---|---|---|
| `models_helper_status` | 路由、绑定、模板、缓存时间、默认模型 | 不联网、只读 | `helperStatus` |
| `models_helper_check` | 单路由或全部检查更新；失败回退缓存 | 每次强制联网；刷新价格快照 | `bindingDiff` |
| `models_helper_apply` | 按 `revision` + 推荐/显式选择应用差异 | 写 `llm-pi-ai`；执行前经 `ask` 审批 | `bindingApply` |

- `check` 返回每个路由的分组计数、`revision`、推荐选择；模型行有上限，超出标记 `truncated`。
- `apply` 接受 `accept: "recommended"`（与界面默认勾选相同）或显式 `selection`；显式选择必须是最近一次 diff 的子集。
- 审批的 `displayReason` 带路由与新增/更新/删除计数，中英文都有；`reason` 供审计。
- 工具错误映射为英文可行动消息并保留稳定 code；界面的错误按 code 本地化。
- 工具结果进入会话日志与下一次请求，因此只返回摘要而不是原始 `DiffResult`。

## 13. 里程碑

M0 技术验证 → M1 克隆、绑定与同步 → M2 价格与花费 → M3 智能体工具、打磨与发布（M3.5 发布暂缓）。各阶段的任务、验收标准与进度统一维护在 [ROADMAP.md](../ROADMAP.md)，本文不再重复。
