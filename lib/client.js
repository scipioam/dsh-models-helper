"use strict";
(() => {
  // src/client/runtime.ts
  var React = void 0;
  function setReact(value) {
    React = value;
  }

  // src/shared/rpc.ts
  var RPC_ENDPOINT = "dsh-models-helper/rpc";
  var PACKAGE_NAME = "dsh-models-helper";
  function deriveKeyRef(route) {
    return `${route.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_API_KEY`;
  }
  var USAGE_TOTALS_KEY = "modelsHelperUsage";
  var USAGE_TURNS_KEY = "modelsHelperTurns";
  var MODEL_FIELDS = ["name", "contextWindow", "maxTokens", "input", "reasoningEfforts", "compat"];

  // src/client/api.ts
  function createApi(connection) {
    return {
      async call(method, args, signal) {
        try {
          return await connection.rpc.call("/api", RPC_ENDPOINT, { method, args }, signal);
        } catch (error) {
          return { ok: false, error: { code: "models-helper/transport", message: error instanceof Error ? error.message : String(error), details: {} } };
        }
      }
    };
  }

  // src/client/app-locales.ts
  var appZh = {
    "app.groups": "供应商",
    "app.library": "模型库",
    "app.updates": "更新中心",
    "app.settings": "设置",
    "app.mine": "我的模型",
    "app.advanced": "高级",
    "app.policy": "更新策略",
    "app.unmanaged": "未绑定来源",
    "app.manage": "在模型助手管理",
    "app.opened": "已打开模型助手。如果设置仍在显示，请关闭设置查看。",
    "app.customPrice": "自定义估算单价",
    "app.customHint": "这里的旧版估算使用手动覆盖、快照或模板。编辑仅影响估算。",
    "app.every": "每 {n} 小时检查",
    "app.manual": "仅手动",
    "app.reload": "刷新本地数据",
    "app.native": "原生供应商设置",
    "app.nativeHelp": "也可前往「设置 → 模型」管理原生供应商和凭据。",
    "app.back": "返回供应商",
    "app.findGroup": "搜索供应商或路由",
    "app.include": "显示未配置的供应商",
    "app.count": "{n} 个模型",
    "app.readOnly": "只读",
    "app.clear": "清除筛选",
    "app.more": "加载更多（剩余 {n}）",
    "app.none": "还没有配置供应商。请先到原生设置添加。",
    "app.checked": "上次检查 {time}",
    "app.setupRoute": "绑定来源或核对分组",
    "app.paused": "自动更新已关闭。本组策略已暂停，仍可手动检查。",
    "app.suspended": "暂停",
    "app.match": "订阅至少选一项，跟随供应商可留空。所有填写的条件须同时满足，仅匹配建立基线后首次出现的模型。",
    "app.vendor": "厂商 ID",
    "app.family": "系列",
    "app.capability": "能力",
    "app.all": "全部",
    "app.image": "图片输入",
    "app.reasoning": "推理",
    "app.autoAdd": "允许自动添加有明确目标和完整参数的匹配模型。关闭后只提醒。",
    "app.rules": "字段规则",
    "app.guard": "推断值、锁定项、手动冲突与删除不会自动写入。",
    "app.price": "来源价",
    "app.shrink": "容量缩小",
    "app.missing": "来源缺失",
    "app.default": "默认 · {value}",
    "app.auto": "自动",
    "app.confirm": "需确认",
    "app.ignore": "忽略",
    "app.modified": "其他窗口已更改这组策略。请先重置草稿。",
    "app.save": "保存",
    "app.reset": "重置",
    "app.saved": "已保存",
    "app.ignoredRules": "已忽略（{n}）",
    "app.change": "这次变化",
    "app.model": "模型",
    "app.restore": "恢复提醒",
    "app.resetRules": "切换目录也会清空该组的忽略规则。",
    "app.confirmAccess": "确认切换目录",
    "app.background": "后台更新",
    "app.lastSuccess": "上次成功 {time}",
    "app.due": "下次尝试 {time}",
    "app.frequency": "检查频率",
    "app.hours": "间隔小时数（1–720）",
    "app.rulesAccess": "默认字段规则、组策略与目录授权",
    "app.fieldDefaults": "默认自动维护名称、增大的容量与来源价。容量缩小、输入、推理、兼容与下架默认需要确认。选择供应商可单独覆盖。",
    "app.setup": "请先绑定来源并在供应商的高级页确认账户。",
    "app.picker": "对话选模",
    "app.enablePicker": "在原生菜单内启用按供应商选模",
    "app.compat": "兼容模式保留原生菜单、其他扩展和 /model。未选模型或当前模型已不可用时，DSH 会直接打开原生列表。请先选一个可用模型，再打开菜单，选择「按供应商选模」。只切换当前会话，最近列表仅记录从此面板成功切换的模型。",
    "app.migration": "导入旧版记录",
    "app.snapshot": "模型快照",
    "app.groupName": "供应商组名",
    "app.rename": "仅改名称",
    "app.members": "确认账户、合并或拆分",
    "app.regroup": "请只勾选同一账户的路由。确认后选中路由会组成一组，移出的路由将独立分组。受影响的组回到手动和公开来源，需重新核对授权、映射和忽略规则。",
    "app.suggest": "选择建议的同组路由 · {routes}",
    "app.routes": "底层路由",
    "app.keys": "查看更换密钥的影响范围",
    "app.keyImpact": "以下引用所列的所有路由都会受到影响，包括其他组。密钥更换不可撤销。仅更换密钥时，可先在操作记录中撤销此前的模型变更。重新确认账户后，旧批次将无法撤销。",
    "app.newKey": "新密钥",
    "app.replace": "确认更换所选密钥",
    "app.success": "已更换，请重新确认账户",
    "app.failed": "更换失败",
    "app.unattempted": "尚未尝试",
    "app.free": "免费",
    "app.unpriced": "未确认",
    "app.rates": "渠道报价 · 输入 / 输出（美元 / 百万 Token）",
    "app.hide": "隐藏，不删除",
    "app.show": "取消隐藏",
    "app.identity": "校正原厂版本映射",
    "app.identityHint": "仅填写已确认的厂商/确切版本，留空恢复来源映射。映射只用于展示聚合。",
    "app.follow": "关注 {value}",
    "app.followHint": "保存后将替换这组的订阅条件。",
    "app.ignoreValue": "忽略 {value}",
    "app.star": "收藏 {name} · {route}",
    "app.pick": "选择 {name} · {route}",
    "app.publicNote": "公开目录，账户可用性未验证",
    "app.deleted": "曾手动移除，需确认",
    "app.addOne": "添加",
    "app.findModel": "搜索名称、厂商或模型 ID",
    "app.filter": "筛选模型",
    "app.available": "可添加",
    "app.favorites": "收藏",
    "app.recent": "最近",
    "app.hidden": "已隐藏",
    "app.discover": "发现",
    "app.combined": "聚合",
    "app.separate": "逐条",
    "app.local": "这里只读取本地目录。选择供应商并进入「添加模型」可查询最新目录。",
    "app.channels": "{n} 个渠道",
    "app.noMatch": "没有匹配的模型。",
    "app.needCatalog": "还没有可浏览的目录。绑定来源后可手动查询。",
    "app.refreshCatalog": "查询最新目录",
    "app.publicSearch": "查询公开目录",
    "app.addHint": "添加或预览时如无有效计划，会向所选来源查询。简单添加立即写入，可在历史中撤销。",
    "app.batch": "批量选择",
    "app.exitBatch": "退出并清空选择",
    "app.selectPage": "全选当前可见项",
    "app.deselect": "全部取消",
    "app.selected": "已选 {n} 项，当前隐藏 {hidden} 项",
    "app.preview": "预览添加",
    "app.plan": "将新增 {n} 项，跳过 {skipped} 项",
    "app.routeChoice": "请确认目标路由",
    "app.skipped": "跳过",
    "app.confirmAdd": "确认添加",
    "reason.configured": "已添加",
    "reason.detached": "路由或凭据已变化。若仅更换密钥，请在重新确认账户前处理需要撤销的模型变更。",
    "reason.adapter": "此适配器由宿主管理",
    "reason.configuration": "配置或协议无法安全写入，请核对原生设置",
    "reason.catalog": "内置目录，请在高级页克隆或使用原生设置",
    "reason.unbound": "请先绑定更新来源",
    "reason.ignored": "已忽略，可在更新策略中恢复",
    "reason.stale": "目录校验失败，仅显示已有数据，请重试",
    "reason.public": "公开目录未验证账户可见性。返回账户目录添加。",
    "reason.unknown": "缺少可添加的证据",
    "reason.tools-unsupported": "不支持工具",
    "reason.tools-unknown": "工具支持未确认",
    "reason.non-chat": "非对话模型",
    "reason.endpoint-unknown": "未确认端点",
    "reason.protocol-unverified": "协议未验证"
  };
  var appEn = {
    "app.groups": "Providers",
    "app.library": "Library",
    "app.updates": "Updates",
    "app.settings": "Settings",
    "app.mine": "My models",
    "app.advanced": "Advanced",
    "app.policy": "Policy",
    "app.unmanaged": "No source linked",
    "app.manage": "Manage in Models Helper",
    "app.opened": "Models Helper is open. Close settings if it is still visible.",
    "app.customPrice": "Custom estimate prices",
    "app.customHint": "Legacy estimates use overrides, snapshots or templates. Edits affect estimates only.",
    "app.every": "Every {n} h",
    "app.manual": "Manual only",
    "app.reload": "Reload local data",
    "app.native": "Provider settings",
    "app.nativeHelp": "You can also edit providers and credentials in Settings → Models.",
    "app.back": "Back to providers",
    "app.findGroup": "Find a provider or route",
    "app.include": "Include unconfigured providers",
    "app.count": "{n} models",
    "app.readOnly": "Read only",
    "app.clear": "Clear filters",
    "app.more": "Load more ({n} left)",
    "app.none": "Add your first provider in Settings.",
    "app.checked": "Last check {time}",
    "app.setupRoute": "Link a source or review grouping",
    "app.paused": "Automatic updates are off. The group policy is paused. Manual checks remain available.",
    "app.suspended": "Paused",
    "app.match": "Set at least one subscription filter. Following a provider allows empty filters. All filters must match. Only models first seen after the baseline qualify.",
    "app.vendor": "Vendor ID",
    "app.family": "Family",
    "app.capability": "Capability",
    "app.all": "All",
    "app.image": "Image input",
    "app.reasoning": "Reasoning",
    "app.autoAdd": "Automatically add matches with a verified target and complete parameters. Leave off for notifications only.",
    "app.rules": "Field rules",
    "app.guard": "Inferred values, locks, manual conflicts and removals are excluded from automatic writes.",
    "app.price": "Source price",
    "app.shrink": "Lower limits",
    "app.missing": "Missing at source",
    "app.default": "Default · {value}",
    "app.auto": "Automatic",
    "app.confirm": "Review",
    "app.ignore": "Ignore",
    "app.modified": "The policy changed elsewhere. Reset the draft to review it.",
    "app.save": "Save",
    "app.reset": "Reset",
    "app.saved": "Saved",
    "app.ignoredRules": "Ignored ({n})",
    "app.change": "This change",
    "app.model": "Model",
    "app.restore": "Restore alerts",
    "app.resetRules": "Switching catalogs also clears the group’s ignore rules.",
    "app.confirmAccess": "Confirm catalog change",
    "app.background": "Background updates",
    "app.lastSuccess": "Last success {time}",
    "app.due": "Next attempt {time}",
    "app.frequency": "Check frequency",
    "app.hours": "Hours between checks (1–720)",
    "app.rulesAccess": "Default rules, group policies and catalog access",
    "app.fieldDefaults": "Names, increased limits and source prices default to automatic. Lower limits, input, reasoning, compatibility and removals require review by default. Customize these per group.",
    "app.setup": "Link a source and confirm the account in the provider’s Advanced tab.",
    "app.picker": "Conversation model selection",
    "app.enablePicker": "Enable provider groups in the native model menu",
    "app.compat": "Compatibility mode keeps the native menu, other extensions and /model. If no model is selected or the current model is unavailable, DSH opens the native list directly. Select an available model first, then reopen the menu and select “Choose by provider”. Changes affect only the current session. Recents track successful switches from this pane.",
    "app.migration": "Import legacy records",
    "app.snapshot": "Model snapshot",
    "app.groupName": "Provider group name",
    "app.rename": "Rename only",
    "app.members": "Confirm, merge or split an account",
    "app.regroup": "Select routes for one account only. Selected routes form a group. Removed routes become separate groups. Affected groups return to manual updates and public sources. Check grants, mappings and ignore rules again.",
    "app.suggest": "Select suggested routes · {routes}",
    "app.routes": "Routes",
    "app.keys": "Review key replacement",
    "app.keyImpact": "All routes listed for each selected reference are affected, including other groups. Key replacement cannot be undone. If only the key changed, you can still undo earlier model edits in History before reconfirming the account. Reconfirmation retires those batches.",
    "app.newKey": "New key",
    "app.replace": "Replace selected keys",
    "app.success": "Replaced. Reconfirm this account.",
    "app.failed": "Replacement failed",
    "app.unattempted": "Not attempted",
    "app.free": "Free",
    "app.unpriced": "Unconfirmed",
    "app.rates": "Provider quote · input / output (USD per 1M tokens)",
    "app.hide": "Hide without removing",
    "app.show": "Unhide",
    "app.identity": "Edit canonical version",
    "app.identityHint": "Enter a verified vendor/exact-version only. Clear to restore the source mapping. This only groups display rows.",
    "app.follow": "Follow {value}",
    "app.followHint": "Saving replaces this group’s subscription filters.",
    "app.ignoreValue": "Ignore {value}",
    "app.star": "Favorite {name} · {route}",
    "app.pick": "Select {name} · {route}",
    "app.publicNote": "Public listing, account access unverified",
    "app.deleted": "Previously removed, review required",
    "app.addOne": "Add",
    "app.findModel": "Search names, vendors or model IDs",
    "app.filter": "Filter models",
    "app.available": "Available to add",
    "app.favorites": "Favorites",
    "app.recent": "Recent",
    "app.hidden": "Hidden",
    "app.discover": "Discover",
    "app.combined": "Grouped",
    "app.separate": "Individual",
    "app.local": "Showing local catalogs. Select a provider and open Add models to fetch its latest catalog.",
    "app.channels": "{n} channels",
    "app.noMatch": "No matching models.",
    "app.needCatalog": "No catalog yet. Link a source and fetch its catalog.",
    "app.refreshCatalog": "Fetch catalog",
    "app.publicSearch": "Browse public catalog",
    "app.addHint": "Adding or previewing without a current plan queries the selected source. Simple additions apply immediately and can be undone in history.",
    "app.batch": "Select multiple",
    "app.exitBatch": "Exit and clear",
    "app.selectPage": "Select visible",
    "app.deselect": "Clear selection",
    "app.selected": "{n} selected, {hidden} hidden",
    "app.preview": "Preview additions",
    "app.plan": "{n} additions, {skipped} skipped",
    "app.routeChoice": "Confirm destination route",
    "app.skipped": "Skipped",
    "app.confirmAdd": "Confirm additions",
    "reason.configured": "Already configured",
    "reason.detached": "The route or credentials changed. If only the key changed, undo any unwanted model edits before reconfirming the account.",
    "reason.adapter": "Managed by the host adapter",
    "reason.configuration": "Review the configuration or protocol in native settings before editing",
    "reason.catalog": "Built-in catalog. Clone in Advanced or use native settings.",
    "reason.unbound": "Link a source first",
    "reason.ignored": "Ignored. Restore in Policy.",
    "reason.stale": "Catalog validation failed. Showing available data only. Retry the check.",
    "reason.public": "Public listings do not verify access. Return to the account catalog to add models.",
    "reason.unknown": "Insufficient evidence for adding",
    "reason.tools-unsupported": "Tools unsupported",
    "reason.tools-unknown": "Tool support unknown",
    "reason.non-chat": "Not a chat model",
    "reason.endpoint-unknown": "Unverified endpoint",
    "reason.protocol-unverified": "Unverified protocol"
  };

  // src/client/update-locales.ts
  var updateZh = {
    "review.on": "后台已开启，每 {hours} 小时检查已启用策略的组。",
    "review.off": "仅手动更新。组策略已暂停，仍可检查并应用。",
    "review.scopeHint": "查看已添加模型的变化与新命中订阅的模型。其他候选请到模型库发现。",
    "review.scope": "检查范围",
    "review.all": "全部供应商",
    "review.showAll": "查看全部待办（{count}）",
    "review.noBinding": "暂无可检查的绑定。请先在供应商页绑定来源或克隆供应商。",
    "review.notChecked": "此范围暂无检查记录。点击检查可查询来源。",
    "review.required": "需要处理",
    "review.new": "新命中订阅",
    "review.local": "本地记录仅供预览。重新检查后可以应用。",
    "review.unsubmitted": "{route} 至少还有 {count} 个模型的变更未全部应用。本地没有可用的详情，请重新检查这条路由。",
    "review.hint": "勾选后应用来源值，未选项保留当前值。锁定字段后，后续检查会跳过该字段。",
    "review.changed": "已保存。重新检查可生成新的应用计划。",
    "review.conflict": "冲突",
    "review.current": "实际值",
    "review.source": "来源值",
    "review.baseline": "上次写入",
    "review.clear": "清除此字段",
    "review.use": "应用 {route} 的 {model} 字段「{field}」的来源值",
    "review.add": "将 {model} 添加到 {route}",
    "review.remove": "从 {route} 移除 {model}",
    "review.parameters": "查看参数 · {api}",
    "review.choice": "有多个可能的目标。勾选即指定 {route}（{api}）。",
    "review.invisible": "该账户当前看不到此模型。",
    "review.missing": "公开来源已不再列出此模型。",
    "review.keep": "保留当前值，忽略本次变化",
    "review.skipChange": "忽略此次",
    "review.ignore": "忽略此模型",
    "review.unit": "输入、输出及缓存价按美元 / 百万 Token 展示。确认将更新列出的全部报价。",
    "review.toConfirm": "待确认",
    "review.refreshed": "已刷新",
    "review.issues": "查看来源诊断（{count}）",
    "review.issue.source-conflict": "来源冲突",
    "review.issue.incomplete": "信息不完整",
    "review.issue.protocol-unverified": "协议未验证，仅供查看",
    "review.issue.offline": "离线或来源不可用",
    "review.issue.template-missing": "缺少协议模板",
    "review.issue.shrink": "目录异常缩减",
    "review.issue.empty": "目录为空",
    "review.issue.unavailable": "请核对绑定与账户授权",
    "review.issue.duplicate-id": "模型 ID 重复",
    "review.issue.invalid-metadata": "元数据无效",
    "review.issue.unknown-api": "协议未知",
    "review.issue.sdk-mismatch": "SDK 不匹配",
    "review.issue.url-mismatch": "地址不匹配",
    "review.issue.protocol-switch": "协议发生变化",
    "review.issue.template-mismatch": "模板不匹配",
    "review.issue.missing-endpoint": "缺少端点",
    "review.noCache": "无可用缓存（{reason}）",
    "review.scopeApply": "核对全部勾选项（{routes} 条路由，{count} 个模型，含未展开项）",
    "review.deleting": "将删除 {count} 个模型",
    "review.recommend": "重新勾选推荐项",
    "review.history": "操作记录",
    "review.noHistory": "应用模型变更后可在这里查看记录和撤销。",
    "review.actions": "{count} 项",
    "review.partial": "部分未完成",
    "review.origin.ui": "手动应用",
    "review.origin.tool": "智能体工具",
    "review.origin.background": "自动更新",
    "review.origin.undo": "撤销",
    "review.action.add": "添加模型",
    "review.action.remove": "删除模型",
    "review.status.applied": "已应用",
    "review.status.undone": "已撤销",
    "review.status.conflict": "冲突",
    "review.status.pending": "待核验",
    "review.status.failed": "失败",
    "review.preview": "预览撤销",
    "review.revert": "可恢复 {count} 项",
    "review.undoHint": "恢复以下仍符合条件的变更。凭据与默认选择保持不变。",
    "review.reverse.add": "移除新增模型",
    "review.reverse.remove": "恢复已删除模型",
    "review.skip.changed": "已改动，跳过",
    "review.skip.locked": "已锁定，跳过",
    "review.skip.later": "有后续写入，跳过",
    "review.skip.readOnly": "路由只读或已变更，跳过",
    "review.skip.default": "当前默认模型，跳过",
    "review.skip.last": "最后一个模型，跳过",
    "review.skip.inactive": "未生效或已撤销，跳过"
  };
  var updateEn = {
    "review.on": "Background checks run every {hours} hours for groups with active policies.",
    "review.off": "Manual updates only. Group policies are paused. You can still check and apply changes.",
    "review.scopeHint": "Review configured models and new subscription matches. Find other candidates in the model library.",
    "review.scope": "Check scope",
    "review.all": "All providers",
    "review.showAll": "Show all outstanding items ({count})",
    "review.noBinding": "No bindings to check. Bind a source or clone a provider on the Providers page.",
    "review.notChecked": "No checks recorded for this scope yet. Run a check to query sources.",
    "review.required": "Needs review",
    "review.new": "New subscription matches",
    "review.local": "Local preview only. Check again to apply changes.",
    "review.unsubmitted": "{route} still has pending changes for at least {count} models. Check this route again to reload the missing details.",
    "review.hint": "Check fields to use source values. Unchecked fields keep their current values. Future checks skip locked fields.",
    "review.changed": "Saved. Check again for a fresh plan.",
    "review.conflict": "Conflict",
    "review.current": "Current value",
    "review.source": "Source value",
    "review.baseline": "Last written",
    "review.clear": "Clear this field",
    "review.use": "Use the source value for {field} on {route} · {model}",
    "review.add": "Add {model} to {route}",
    "review.remove": "Remove {model} from {route}",
    "review.parameters": "View parameters · {api}",
    "review.choice": "Multiple targets are possible. Check to select {route} ({api}).",
    "review.invisible": "This model is no longer visible to this account.",
    "review.missing": "The public source no longer lists this model.",
    "review.keep": "Keep current values and ignore this change",
    "review.skipChange": "Ignore this change",
    "review.ignore": "Ignore this model",
    "review.unit": "Input, output and cache rates in USD per million tokens. Confirmation updates every listed price.",
    "review.toConfirm": "Awaiting confirmation",
    "review.refreshed": "Refreshed",
    "review.issues": "View source diagnostics ({count})",
    "review.issue.source-conflict": "Conflicting sources",
    "review.issue.incomplete": "Incomplete metadata",
    "review.issue.protocol-unverified": "Unverified protocol, read only",
    "review.issue.offline": "Offline or source unavailable",
    "review.issue.template-missing": "Protocol template unavailable",
    "review.issue.shrink": "Unexpected drop in catalog size",
    "review.issue.empty": "Empty catalog",
    "review.issue.unavailable": "Check the binding and account access",
    "review.issue.duplicate-id": "Duplicate model ID",
    "review.issue.invalid-metadata": "Invalid metadata",
    "review.issue.unknown-api": "Unknown protocol",
    "review.issue.sdk-mismatch": "SDK mismatch",
    "review.issue.url-mismatch": "Address mismatch",
    "review.issue.protocol-switch": "Protocol changed",
    "review.issue.template-mismatch": "Template mismatch",
    "review.issue.missing-endpoint": "Missing endpoint",
    "review.noCache": "No usable cache ({reason})",
    "review.scopeApply": "Review all selected changes ({routes} routes, {count} models, including collapsed items)",
    "review.deleting": "Removing {count} models",
    "review.recommend": "Reset to recommendations",
    "review.history": "Activity history",
    "review.noHistory": "After you apply changes you can review and undo them here.",
    "review.actions": "{count} items",
    "review.partial": "Some changes were incomplete",
    "review.origin.ui": "Manual update",
    "review.origin.tool": "Agent tool",
    "review.origin.background": "Background update",
    "review.origin.undo": "Undo",
    "review.action.add": "Add model",
    "review.action.remove": "Remove model",
    "review.status.applied": "Applied",
    "review.status.undone": "Undone",
    "review.status.conflict": "Conflict",
    "review.status.pending": "Pending verification",
    "review.status.failed": "Failed",
    "review.preview": "Preview undo",
    "review.revert": "{count} changes can be reverted",
    "review.undoHint": "Revert eligible changes below. Credentials and the default selection stay unchanged.",
    "review.reverse.add": "Remove added model",
    "review.reverse.remove": "Restore removed model",
    "review.skip.changed": "Skipped after an edit",
    "review.skip.locked": "Skipped because it is locked",
    "review.skip.later": "Skipped after a later write",
    "review.skip.readOnly": "Skipped because the route changed or is read only",
    "review.skip.default": "Skipped to keep the default model",
    "review.skip.last": "Skipped to keep the last model",
    "review.skip.inactive": "Skipped because the change failed or was undone"
  };

  // src/client/picker-locales.ts
  var pickerZh = {
    "picker.title": "按供应商选模",
    "picker.compat": "兼容模式",
    "picker.search": "搜索供应商、模型或 ID",
    "picker.empty": "没有可选的匹配模型。",
    "picker.clear": "清除搜索",
    "picker.favorites": "收藏",
    "picker.recent": "最近选择",
    "picker.star": "收藏 {route} 的 {model}",
    "picker.default": "供应商默认",
    "picker.effort": "当前模型的推理档位",
    "picker.more": "再显示 {count} 项",
    "picker.manage": "在模型助手中管理",
    "picker.error": "无法读取会话目录或保存选择，请重试。",
    "picker.busy": "此会话正由其他 DSH 写入，请关闭其他实例后重试。",
    "picker.unavailable": "此选择已不可用，请重新查看会话目录。",
    "picker.noCatalog": "目录暂不可用 · {names}",
    "picker.noGroups": "无法读取供应商分组，按会话目录显示。",
    "picker.preference": "无法保存选模偏好，请重试。",
    "picker.locked": "当前会话暂时不允许切换模型。",
    "picker.disabled": "当前会话无法使用增强选模，请返回原生菜单。",
    "picker.dismiss": "关闭菜单"
  };
  var pickerEn = {
    "picker.title": "Choose by provider",
    "picker.compat": "Compatibility mode",
    "picker.search": "Provider, model or ID",
    "picker.empty": "No available models match.",
    "picker.clear": "Clear search",
    "picker.favorites": "Favorites",
    "picker.recent": "Recently selected",
    "picker.star": "Favorite {model} on {route}",
    "picker.default": "Provider default",
    "picker.effort": "Current reasoning effort",
    "picker.more": "Show {count} more",
    "picker.manage": "Manage in Model Helper",
    "picker.error": "Could not load models or save your selection. Try again.",
    "picker.busy": "Another DSH instance is writing to this session. Close it and try again.",
    "picker.unavailable": "That choice is unavailable. Check the session model list again.",
    "picker.noCatalog": "Models unavailable · {names}",
    "picker.noGroups": "Provider groups are unavailable. Showing the session model list.",
    "picker.preference": "Could not save your preference. Try again.",
    "picker.locked": "Model selection is locked in this session.",
    "picker.disabled": "Enhanced selection is unavailable here. Return to the native menu.",
    "picker.dismiss": "Close menu"
  };
  var pickerStyles = `
.dmh-picker-entry, .dmh-picker button {
  display: flex; align-items: center; justify-content: space-between; gap: 5px;
  appearance: none; border: 0; background: transparent; border-radius: 6px;
  font: inherit; color: var(--dsw-alias-label-primary); cursor: pointer;
  padding: 6px 8px; text-align: start; box-sizing: border-box; min-width: 0;
  overflow-wrap: anywhere;
}
.dmh-picker-entry { width: 100%; font-size: 13px; }
.dmh-picker button:not(:disabled):hover, .dmh-picker-entry:not(:disabled):hover {
  background: var(--dsw-alias-bg-layer-2);
}
.dmh-picker :focus-visible, .dmh-picker-entry:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px;
}
.dmh-picker :disabled, .dmh-picker-entry:disabled { cursor: default; opacity: .6; }
.dmh-picker {
  font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; white-space: normal;
  color: var(--dsw-alias-label-primary);
}
.dmh-picker .dmh-input { width: 100%; padding: 7px 8px; }
.dmh-picker section { margin-top: 4px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dmh-picker .dmh-picker-heading { color: var(--dsw-alias-label-secondary); font-weight: 600; width: 100%; }
.dmh-picker-line { display: flex; align-items: center; gap: 2px; }
.dmh-picker .dmh-picker-model { flex: 1; }
.dmh-picker small { display: block; font-size: 11px; color: var(--dsw-alias-label-secondary); }
.dmh-picker .dmh-picker-star { font-size: 16px; }
.dmh-picker button[aria-pressed=true] { color: var(--dsw-alias-brand-primary); }
.dmh-picker .dmh-picker-footer { padding: 6px 8px; }
@media (pointer:coarse) {
  .dmh-picker .dmh-input { font-size: 16px; }
  .dmh-picker button, .dmh-picker-entry { min-height: 40px; }
}
`;

  // src/client/locales.ts
  var NS = "dsh-models-helper";
  var zh = {
    ...appZh,
    ...updateZh,
    ...pickerZh,
    "sync.confirmPrices": "接受以上来源报价，保留手动覆盖",
    "sync.confirmedPrices": "已更新 {count} 条来源报价。",
    "sync.confirm": "确认当前账户，设为手动",
    "sync.access": "目录授权",
    "sync.authorize": "切换后回到手动。仅选择 Go 账户目录时，Host 才会将本组密钥发送至 https://opencode.ai/inference/go/v1/models 查询模型。选择公开目录可撤销授权。",
    "sync.batch": "应用以下 {count} 条路由的推荐项",
    "sync.applied": "{route} 已更新 {changed} 个模型，跳过 {skipped} 项",
    "sync.invisible": "账户目录中不可见（{count}）",
    "clone.copyKey": "把原密钥复制到选中路由的独立凭据引用（仅限模板已确认的地址）",
    "clone.unbound": "路由已创建，但绑定失败。请在对应卡片重新绑定。",
    "sync.discover": "添加模型",
    "sync.models": "全部已添加模型",
    "sync.noCandidates": "没有可添加的模型。",
    "sync.enable": "允许 Host 每 {hours} 小时自动更新",
    "sync.scope": "仅检查已启用策略的组。默认更新名称、增大的容量和来源价。关闭后保留手动检查。",
    "sync.policy": "{name} 的更新策略",
    "sync.migrate": "确认旧数据属于当前账户，导入价格和删除记录并保留已有分组",
    "sync.merge": "确认同一账户并合组，重置为手动",
    "sync.manual": "手动",
    "sync.maintain": "仅维护已有",
    "sync.subscribe": "订阅更新",
    "sync.follow": "跟随供应商",
    "sync.binding": "公开来源",
    "sync.go-account": "Go 账户目录",
    "sync.go-public": "Go 公开目录",
    "sync.add": "允许自动添加",
    "sync.check": "检查本组",
    "sync.reload": "刷新设置和历史",
    "sync.readonly": "只读，请核对路由、绑定或账户授权",
    "sync.history": "可撤销的模型更新",
    "sync.undo": "撤销未被修改的项",
    "sync.undone": "{route} 已撤销 {changed} 个模型，跳过 {skipped} 项",
    "title": "模型助手",
    "error": "出错：{message}",
    "errorCode.already-bound": "这个路由已经绑定了更新来源。",
    "errorCode.bad-request": "请求参数无效，请刷新页面后重试。",
    "errorCode.default-model-unavailable": "无法切换默认模型。",
    "errorCode.empty-route": "应用后路由将没有任何模型，已取消。",
    "errorCode.internal": "插件内部错误，详情见 Host 日志。",
    "errorCode.key-copy-failed": "复制 API key 失败。",
    "errorCode.key-copy-partial": "独立密钥可能已写入。请先核对路由的密钥引用和凭据，确认没有其他路由使用后再清理。",
    "errorCode.key-missing": "无法读取当前 API key，请先在模型页填写。",
    "errorCode.no-groups": "来源数据中没有可用的协议分组。",
    "errorCode.no-selection": "没有可应用的内容。",
    "errorCode.no-source": "没有找到与该路由协议组匹配的来源，请检查 api 与 baseURL。",
    "errorCode.not-bound": "这个路由还没有绑定更新来源，请先在供应商卡片中绑定。",
    "errorCode.not-builtin": "这是自定义供应商，请使用「绑定更新来源」而不是克隆。",
    "errorCode.not-declared": "只有自定义供应商支持这个操作。",
    "errorCode.plan-expired": "克隆计划已过期，请重新打开克隆向导。",
    "errorCode.refresh-required": "差异已失效，请先重新检查更新。",
    "errorCode.revision": "配置已在其他窗口被修改，请重新检查更新后再试。",
    "errorCode.route-exists": "路由 id 已存在。",
    "errorCode.route-id": "无法生成唯一的路由 id。",
    "errorCode.route-missing": "llm-pi-ai 里已没有这个供应商，请刷新模型页。",
    "errorCode.selection-invalid": "所选内容与最新差异不一致，请重新检查更新。",
    "errorCode.source-failed": "获取来源数据失败，请稍后重试。",
    "errorCode.source-missing": "models.dev 中没有这个来源供应商。",
    "errorCode.template-missing": "已安装的 pi-ai 目录中没有这个模板供应商。",
    "errorCode.template-unavailable": "已安装的 pi-ai 目录不可用，无法读取模板。",
    "errorCode.transport": "无法连接 Host，请确认插件已启用并刷新页面。",
    "errorCode.unavailable": "所需的 DSH 服务不可用，请重载插件或 DSH。",
    "errorCode.unknown-method": "未知的插件方法，Client 与 Host 版本可能不一致。",
    "errorCode.write-failed": "写入模型配置失败，详情见 Host 日志。",
    "errorCode.generic": "请求失败（{code}）。",
    "retry": "重试",
    "busy": "处理中…",
    "cancel": "取消",
    "close": "关闭",
    "time.unknown": "未知",
    "time.lastSync": "上次同步：{time}",
    "time.never": "尚未同步",
    "time.fetched": "数据获取：{time}",
    "time.checked": "上次校验：{time}",
    "value.none": "未设置",
    "source.models-dev": "models.dev",
    "source.openrouter": "OpenRouter API",
    "provenance.source": "来源",
    "provenance.template": "模板",
    "provenance.inferred": "推断",
    "provenance.same": "未变",
    "field.name": "名称",
    "field.contextWindow": "上下文",
    "field.maxTokens": "最大输出",
    "field.input": "输入类型",
    "field.reasoningEfforts": "推理档位",
    "field.compat": "兼容开关",
    "card.builtin": "内置供应商",
    "card.declared": "自定义供应商",
    "card.clone": "克隆为自定义供应商",
    "card.cloneHint": "生成参数随来源更新的自定义供应商；原供应商保持不变。",
    "card.deleteKeyWarn": "克隆路由共用凭据引用 {key}；在模型页删除原供应商会一并删除凭据，克隆路由将失效。",
    "card.sharedKeyWarn": "此路由与 {others} 共用凭据引用 {key}；删除或修改原路由的密钥会影响它。",
    "card.splitKey": "创建独立密钥",
    "card.splittingKey": "复制中…",
    "card.splitKeyDone": "已创建独立密钥引用 {ref}；此后两个路由的密钥互不影响。",
    "card.defaultNote": "当前默认模型使用这个供应商。",
    "card.check": "检查更新",
    "card.checking": "检查中…",
    "card.boundTo": "更新来源：{source} · 模板：{template}",
    "card.autoInclude": "默认勾选订阅新增模型",
    "card.autoIncludeHint": "只影响手动审核时的勾选。旧候选请从「添加模型」选择。",
    "card.unbind": "解除更新绑定",
    "card.unbindConfirm": "解除后将清除本路由的更新绑定和价格快照，撤销所在组的目录授权，剩余成员恢复公开来源和手动更新。路由、模型和 API key 会保留。确定解除？",
    "card.lockedCount": "已锁定 {count} 个字段",
    "card.bind": "绑定更新来源",
    "card.bindHint": "为这个自定义路由指定更新来源与模板，之后可以检查更新；解除绑定只停止更新，不影响路由和密钥。",
    "clone.title": "克隆 {provider}",
    "clone.source": "来源：{source}",
    "clone.stale": "本次未能验证完整目录。上次有效数据来自 {time}（{reason}）",
    "clone.templateVersion": "模板 pi-ai {version}",
    "clone.group": "{api} · {baseURL}",
    "clone.groupSelect": "克隆这个协议组",
    "clone.routeId": "路由 id",
    "clone.displayName": "显示名",
    "clone.autoInclude": "默认勾选以后订阅命中的新模型",
    "clone.models": "{count} 个模型",
    "clone.search": "搜索模型",
    "clone.selectAll": "全选",
    "clone.selectNone": "全不选",
    "clone.withheld": "{count} 个模型的 withheld 兼容开关已跳过",
    "clone.templateOnly": "{count} 个模型仅存在于内置模板",
    "clone.noTemplate": "{count} 个模型没有内置模板，相关参数为推断",
    "clone.confirm": "开始克隆",
    "clone.applying": "正在写入…",
    "clone.done": "已创建路由：{routes}",
    "clone.keyCopied": "已为 {routes} 创建独立密钥引用（已复制原供应商的密钥）。",
    "clone.keyPending": "密钥尚未复制，请在模型页为 {routes} 填写 API key（引用 {ref}）。",
    "clone.defaultPrompt": "当前默认模型 {model} 在 {provider} 上；是否切换默认模型到新路由？",
    "clone.switchDefault": "切换默认模型",
    "clone.keepDefault": "保持默认模型",
    "clone.noSelection": "至少选择一个协议组",
    "clone.hint": "每个协议组生成一条自定义路由；勾选的模型会带上来源参数与模板 compat。",
    "clone.templateOnlyBadge": "仅模板",
    "clone.inferredBadge": "推断",
    "bind.title": "绑定更新来源",
    "bind.source": "来源",
    "bind.template": "模板",
    "bind.confirm": "绑定并检查",
    "bind.hint": "更新来源决定模型列表与价格，模板决定兼容开关与推理档位写法；绑定只影响检查更新，不改动当前路由配置。",
    "bind.noTemplates": "已安装目录中没有匹配的模板；将只使用来源数据。",
    "bind.noSources": "没有找到与该路由协议组匹配的来源。",
    "diff.title": "检查更新",
    "diff.stale": "本次未能验证完整目录。上次有效数据来自 {time}（{reason}）",
    "diff.online": "数据获取时间 {time}",
    "diff.sourceIssues": "有 {count} 个模型的协议或来源信息不完整或冲突，已暂停本次更新。涉及模型包括 {models}。",
    "diff.error": "无法检查：{message}",
    "diff.warning.template-missing": "已安装的 pi-ai 模板不可用，兼容开关与推理档位只能从来源推断。",
    "diff.added": "新增模型（{count}）",
    "diff.candidates": "候选模型（{count}）",
    "diff.updates": "字段更新（{count}）",
    "diff.conflicts": "冲突（{count}）",
    "diff.removed": "来源未列出（{count}）",
    "diff.priceChanges": "来源报价变化",
    "diff.priceOverridden": "手动覆盖中",
    "diff.empty": "已是最新。",
    "diff.apply": "应用所选",
    "diff.applying": "正在应用…",
    "diff.applied": "已应用 {count} 项",
    "diff.recheck": "重新检查",
    "diff.conflictHint": "来源与当前值不同：当前未设置的字段默认补全；你已设置的值默认不勾选，避免覆盖手改。",
    "diff.removedHint": "勾选后从路由删除这些模型。",
    "diff.lock": "锁定/解锁字段",
    "diff.lockField": "锁定字段",
    "diff.unlockField": "解锁字段",
    "diff.selectAll": "全选本组",
    "diff.unselectAll": "全不选",
    "diff.unlockHint": "已锁定的字段不参与检查更新",
    "diff.lockedNote": "锁定 {count} 个字段",
    "cost.turn": "本轮花费",
    "cost.session": "会话花费",
    "cost.breakdown": "按模型分项",
    "cost.detailLine": "{route} · 输入 {input} · 输出 {output} · 缓存读 {cacheRead} · 缓存写 {cacheWrite} → {amount}",
    "cost.inOut": "入 {input} · 出 {output}",
    "cost.noPrice": "无价格",
    "cost.partial": "部分模型没有本地价格，估算不含这些模型",
    "cost.subagents": "含 {count} 个子智能体会话",
    "cost.subagentsPartial": "{count} 个子智能体会话中 {missing} 个暂无投影数据",
    "cost.localHint": "按本地价格表估算，不联网；修改单价后立即重算。",
    "prices.show": "价格表（{priced}/{total} 有价格）",
    "prices.hide": "收起价格表",
    "prices.noSnapshot": "尚无来源价快照",
    "prices.fetched": "来源价获取：{time}",
    "prices.stale": "在线获取失败，使用缓存价",
    "prices.tiers": "分段价：{tiers}",
    "prices.hint": "USD / 百万 tokens；手动覆盖优先于来源价，未填缓存单价时按输入价计。",
    "prices.summary": "入 ${input} · 出 ${output} · 缓存 ${cacheRead}/${cacheWrite}",
    "prices.source.override": "手动覆盖",
    "prices.source.snapshot": "来源价",
    "prices.source.template": "模板价",
    "prices.source.none": "无价格",
    "prices.sourceSnapshotAt": "快照获取：{time}",
    "prices.edit": "改价",
    "prices.input": "输入",
    "prices.output": "输出",
    "prices.cacheRead": "缓存读",
    "prices.cacheWrite": "缓存写",
    "prices.optional": "可选",
    "prices.save": "保存",
    "prices.reset": "恢复来源价",
    "prices.saved": "已保存 {model} 的手动价格",
    "prices.resetDone": "已恢复 {model} 的来源价",
    "prices.invalid": "请输入非负数字；输入与输出单价必填，缓存单价可选但不能填错",
    "footer.title": "模型助手",
    "footer.bindings": "{count} 个更新绑定",
    "footer.none": "还没有更新绑定。在自定义供应商卡片上绑定更新来源，或从内置供应商克隆。",
    "footer.checkAll": "全部检查更新",
    "footer.checking": "检查中…",
    "footer.results": "检查结果",
    "footer.applyDefault": "应用默认勾选",
    "footer.applied": "已应用",
    "footer.cache": "来源缓存",
    "footer.cacheLine": "{source}：数据获取 {fetched} · 上次校验 {checked}",
    "footer.cacheMissing": "尚未获取（点「刷新来源缓存」拉取）",
    "footer.cacheValue": "数据获取 {fetched} · 上次校验 {checked}",
    "footer.refresh": "刷新来源缓存",
    "footer.refreshing": "刷新中…",
    "footer.refreshDone": "已刷新",
    "footer.refreshOffline": "刷新失败：{reason}",
    "footer.stale": "上次获取失败：{reason}",
    "footer.refreshHint": "刷新只更新来源缓存，不改价格快照；价格随克隆与检查更新更新。",
    "footer.orphans": "{count} 个绑定对应的路由已不存在",
    "footer.unbind": "清除更新绑定",
    "footer.unbindConfirm": "确认清除",
    "footer.unbindCancel": "取消",
    "footer.partial": "已应用 {applied} 个路由，{failed} 个失败",
    "footer.bindingsTitle": "已绑定更新来源"
  };
  var en = {
    ...appEn,
    ...updateEn,
    ...pickerEn,
    "sync.confirmPrices": "Accept listed prices and keep manual overrides",
    "sync.confirmedPrices": "Updated {count} source prices.",
    "sync.confirm": "Confirm this account and set to manual",
    "sync.access": "Catalog access",
    "sync.authorize": "Switching resets the group to manual. Go workspace access allows the Host to send this group’s key to https://opencode.ai/inference/go/v1/models for model listings. Select a public source to revoke.",
    "sync.batch": "Apply recommendations for the {count} routes below",
    "sync.applied": "{route} updated {changed} models, skipped {skipped} items",
    "sync.invisible": "Missing from the workspace catalog ({count})",
    "clone.copyKey": "Copy the original key to separate references for the selected routes at verified template endpoints",
    "clone.unbound": "Routes created. Binding failed. Bind each route from its card.",
    "sync.discover": "Add models",
    "sync.models": "All configured models",
    "sync.noCandidates": "No models to add.",
    "sync.enable": "Allow the Host to update every {hours} hours",
    "sync.scope": "Only groups with an active policy are checked. Defaults update names, increased limits and source prices. Manual checks remain available when off.",
    "sync.policy": "Update policy for {name}",
    "sync.migrate": "Confirm account ownership and import legacy prices and deletions, keeping existing groups",
    "sync.merge": "Confirm same account and merge with a manual policy",
    "sync.manual": "Manual",
    "sync.maintain": "Maintain configured models",
    "sync.subscribe": "Subscription",
    "sync.follow": "Follow provider",
    "sync.binding": "Public source",
    "sync.go-account": "Go workspace catalog",
    "sync.go-public": "Go public catalog",
    "sync.add": "Automatic additions allowed",
    "sync.check": "Check group",
    "sync.reload": "Reload settings and history",
    "sync.readonly": "Read only. Check routes, bindings and account access.",
    "sync.history": "Model updates available to undo",
    "sync.undo": "Undo unchanged items",
    "sync.undone": "{route} reverted {changed} models, skipped {skipped} items",
    "title": "Models helper",
    "error": "Error: {message}",
    "errorCode.already-bound": "This route already has an update source bound.",
    "errorCode.bad-request": "The request was rejected. Refresh the page and try again.",
    "errorCode.default-model-unavailable": "The default model could not be changed.",
    "errorCode.empty-route": "Applying would leave the route with no models; it was cancelled.",
    "errorCode.internal": "Internal plugin error. Check the Host log.",
    "errorCode.key-copy-failed": "Copying the API key failed.",
    "errorCode.key-copy-partial": "The independent key may have been saved. Check the route’s key reference and credentials before retrying. Remove the key only if no route uses it.",
    "errorCode.key-missing": "The current API key could not be read; set it on the Models page first.",
    "errorCode.no-groups": "The source has no usable protocol group.",
    "errorCode.no-selection": "There is nothing to apply.",
    "errorCode.no-source": "No source matches this route protocol group; check api and baseURL.",
    "errorCode.not-bound": "This route has no update source bound. Bind one on its provider card first.",
    "errorCode.not-builtin": "This is a custom provider; use Bind source instead of Clone.",
    "errorCode.not-declared": "Only custom providers support this operation.",
    "errorCode.plan-expired": "The clone plan expired; reopen the clone wizard.",
    "errorCode.refresh-required": "The diff expired. Run Check for updates again first.",
    "errorCode.revision": "The configuration changed in another window. Check for updates and try again.",
    "errorCode.route-exists": "That route id already exists.",
    "errorCode.route-id": "A unique route id could not be generated.",
    "errorCode.route-missing": "That provider no longer exists in llm-pi-ai; refresh the Models page.",
    "errorCode.selection-invalid": "The selection does not match this plan. Check for updates again.",
    "errorCode.source-failed": "Fetching the metadata source failed; retry later.",
    "errorCode.source-missing": "That source provider is not in models.dev.",
    "errorCode.template-missing": "That template provider is not in the installed pi-ai directory.",
    "errorCode.template-unavailable": "The installed pi-ai template directory is unavailable.",
    "errorCode.transport": "Cannot reach the Host. Make sure the plugin is enabled and refresh the page.",
    "errorCode.unavailable": "A required DSH service is unavailable. Reload the plugin or DSH.",
    "errorCode.unknown-method": "Unknown plugin method; the Client and Host versions may differ.",
    "errorCode.write-failed": "Writing the model configuration failed. Check the Host log.",
    "errorCode.generic": "Request failed ({code}).",
    "retry": "Retry",
    "busy": "Working…",
    "cancel": "Cancel",
    "close": "Close",
    "time.unknown": "unknown",
    "time.lastSync": "Last sync: {time}",
    "time.never": "Never synced",
    "time.fetched": "Data fetched: {time}",
    "time.checked": "Last checked: {time}",
    "value.none": "not set",
    "source.models-dev": "models.dev",
    "source.openrouter": "OpenRouter API",
    "provenance.source": "source",
    "provenance.template": "template",
    "provenance.inferred": "inferred",
    "provenance.same": "unchanged",
    "field.name": "name",
    "field.contextWindow": "context",
    "field.maxTokens": "max output",
    "field.input": "input types",
    "field.reasoningEfforts": "reasoning levels",
    "field.compat": "compat switches",
    "card.builtin": "Built-in provider",
    "card.declared": "Custom provider",
    "card.clone": "Clone as custom provider",
    "card.cloneHint": "Creates a custom provider whose parameters follow the source; the original stays untouched.",
    "card.deleteKeyWarn": "Cloned routes share credential reference {key}; deleting the original provider on the Models page deletes that credential and breaks the clones.",
    "card.sharedKeyWarn": "This route shares credential reference {key} with {others}; changing or deleting the original key affects it.",
    "card.splitKey": "Create independent key",
    "card.splittingKey": "Copying…",
    "card.splitKeyDone": "Created independent credential reference {ref}; the two routes no longer affect each other.",
    "card.defaultNote": "The current default model uses this provider.",
    "card.check": "Check for updates",
    "card.checking": "Checking…",
    "card.boundTo": "Update source: {source} · template: {template}",
    "card.autoInclude": "Preselect new subscription matches",
    "card.autoIncludeHint": "Only affects manual review. Use Add models to browse older candidates.",
    "card.unbind": "Remove update binding",
    "card.unbindConfirm": "Remove this binding and its price snapshot? This revokes the group’s catalog permission and returns remaining members to manual updates from public sources. The route, models and API key are kept.",
    "card.lockedCount": "{count} locked fields",
    "card.bind": "Bind update source",
    "card.bindHint": "Pick an update source and template for this custom route; removing the binding only stops update checks and keeps the route and key.",
    "clone.title": "Clone {provider}",
    "clone.source": "Source: {source}",
    "clone.stale": "Could not validate the full catalog. Last valid data from {time} ({reason})",
    "clone.templateVersion": "Template pi-ai {version}",
    "clone.group": "{api} · {baseURL}",
    "clone.groupSelect": "Clone this protocol group",
    "clone.routeId": "Route id",
    "clone.displayName": "Display name",
    "clone.autoInclude": "Preselect future subscription matches",
    "clone.models": "{count} models",
    "clone.search": "Search models",
    "clone.selectAll": "Select all",
    "clone.selectNone": "Select none",
    "clone.withheld": "{count} models had withheld compat switches dropped",
    "clone.templateOnly": "{count} models exist only in the installed template",
    "clone.noTemplate": "{count} models have no installed template; their parameters are inferred",
    "clone.confirm": "Clone",
    "clone.applying": "Writing…",
    "clone.done": "Created routes: {routes}",
    "clone.keyCopied": "Created independent credential references for {routes} (copied the original provider key).",
    "clone.keyPending": "Key not copied. Enter an API key for {routes} on the Models page (reference {ref}).",
    "clone.defaultPrompt": "The current default model {model} runs on {provider}; switch the default to a cloned route?",
    "clone.switchDefault": "Switch default model",
    "clone.keepDefault": "Keep default model",
    "clone.noSelection": "Select at least one protocol group",
    "clone.hint": "Each protocol group becomes one custom route; selected models carry source parameters and template compat.",
    "clone.templateOnlyBadge": "template only",
    "clone.inferredBadge": "inferred",
    "bind.title": "Bind update source",
    "bind.source": "Source",
    "bind.template": "Template",
    "bind.confirm": "Bind and check",
    "bind.hint": "The update source supplies model lists and prices; the template supplies compat switches and reasoning spellings. Binding only affects update checks.",
    "bind.noTemplates": "No matching template in the installed catalog; source data only.",
    "bind.noSources": "No source matches this route protocol group.",
    "diff.title": "Check for updates",
    "diff.stale": "Could not validate the full catalog. Last valid data from {time} ({reason})",
    "diff.online": "Data fetched {time}",
    "diff.sourceIssues": "Update paused because {count} models have incomplete or conflicting protocol or source data. Affected models include {models}.",
    "diff.error": "Cannot check: {message}",
    "diff.warning.template-missing": "The installed pi-ai template is unavailable; compat and reasoning levels can only be inferred from the source.",
    "diff.added": "New models ({count})",
    "diff.candidates": "Candidate models ({count})",
    "diff.updates": "Field updates ({count})",
    "diff.conflicts": "Conflicts ({count})",
    "diff.removed": "Missing from source ({count})",
    "diff.priceChanges": "Source price changes",
    "diff.priceOverridden": "manually overridden",
    "diff.empty": "Up to date.",
    "diff.apply": "Apply selected",
    "diff.applying": "Applying…",
    "diff.applied": "Applied {count} items",
    "diff.recheck": "Check again",
    "diff.conflictHint": "These fields changed upstream after you edited them; unchecked by default.",
    "diff.removedHint": "Checking removes these models from the route.",
    "diff.lock": "Lock/unlock field",
    "diff.lockField": "Lock field",
    "diff.unlockField": "Unlock field",
    "diff.selectAll": "Select group",
    "diff.unselectAll": "Clear group",
    "diff.unlockHint": "Locked fields are skipped by update checks",
    "diff.lockedNote": "{count} fields locked",
    "cost.turn": "This turn",
    "cost.session": "Session cost",
    "cost.breakdown": "By model",
    "cost.detailLine": "{route} · in {input} · out {output} · cache r {cacheRead} · cache w {cacheWrite} → {amount}",
    "cost.inOut": "in {input} · out {output}",
    "cost.noPrice": "no price",
    "cost.partial": "Some models have no local price; the estimate excludes them",
    "cost.subagents": "Includes {count} subagent session(s)",
    "cost.subagentsPartial": "{missing} of {count} subagent session(s) have no projection data yet",
    "cost.localHint": "Estimated from the local price table; no network. Editing a price re-prices immediately.",
    "prices.show": "Prices ({priced}/{total} priced)",
    "prices.hide": "Hide prices",
    "prices.noSnapshot": "No source price snapshot yet",
    "prices.fetched": "Source prices fetched {time}",
    "prices.stale": "Online fetch failed; cached prices in use",
    "prices.tiers": "Tiers: {tiers}",
    "prices.hint": "USD per 1M tokens; a manual override wins over the source price. Empty cache rates fall back to the input rate.",
    "prices.summary": "in ${input} · out ${output} · cache ${cacheRead}/${cacheWrite}",
    "prices.source.override": "override",
    "prices.source.snapshot": "source",
    "prices.source.template": "catalog",
    "prices.source.none": "no price",
    "prices.sourceSnapshotAt": "snapshot fetched {time}",
    "prices.edit": "Edit",
    "prices.input": "Input",
    "prices.output": "Output",
    "prices.cacheRead": "Cache read",
    "prices.cacheWrite": "Cache write",
    "prices.optional": "optional",
    "prices.save": "Save",
    "prices.reset": "Reset to source",
    "prices.saved": "Saved the manual price for {model}",
    "prices.resetDone": "Restored the source price for {model}",
    "prices.invalid": "Enter non-negative numbers; input and output are required, cache prices are optional",
    "footer.title": "Models helper",
    "footer.bindings": "{count} update bindings",
    "footer.none": "No bindings yet. Bind a source on a custom provider card, or clone a built-in provider.",
    "footer.checkAll": "Check all for updates",
    "footer.checking": "Checking…",
    "footer.results": "Check results",
    "footer.applyDefault": "Apply defaults",
    "footer.applied": "Applied",
    "footer.cache": "Source cache",
    "footer.cacheLine": "{source}: data fetched {fetched} · checked {checked}",
    "footer.cacheMissing": 'Not fetched yet (use "Refresh source cache")',
    "footer.cacheValue": "data fetched {fetched} · checked {checked}",
    "footer.refresh": "Refresh source cache",
    "footer.refreshing": "Refreshing…",
    "footer.refreshDone": "Refreshed",
    "footer.refreshOffline": "Refresh failed: {reason}",
    "footer.stale": "Last fetch failed: {reason}",
    "footer.refreshHint": "Refreshing only updates the source cache, not price snapshots; prices follow clones and update checks.",
    "footer.orphans": "{count} bindings point at routes that no longer exist",
    "footer.unbind": "Remove binding",
    "footer.unbindConfirm": "Confirm remove",
    "footer.unbindCancel": "Cancel",
    "footer.partial": "Applied {applied} routes, {failed} failed",
    "footer.bindingsTitle": "Bound update sources"
  };

  // src/client/app-styles.ts
  var appStyles = `
.dmh-app {
  box-sizing: border-box; container-type: inline-size; width: 100%; height: 100%; min-height: 0;
  overflow: auto; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1);
  font-size: 14px; font-variant-numeric: tabular-nums; line-height: 1.55; overflow-wrap: anywhere;
}
.dmh-app.dmh-inline { height: auto; overflow: visible; }
.dmh-app *, .dmh-app *::before { box-sizing: border-box; min-width: 0; }
.dmh-app [hidden] { display: none; }
.dmh-app :is(h2,h3,p) { margin: 0; }
.dmh-app h2 { font-size: 20px; font-weight: 600; line-height: 1.4; }
.dmh-app h3 { font-size: 15px; font-weight: 600; }
.dmh-app small { display: block; font-size: 12px; color: var(--dsw-alias-label-secondary); margin-top: 3px; }
.dmh-app details { padding-block: 6px; }
.dmh-app details + details { border-top: 1px solid var(--dsw-alias-border-l1); }
.dmh-app summary { padding-block: 6px; cursor: pointer; font-weight: 500; }
.dmh-app button { overflow-wrap: anywhere; white-space: normal; max-width: 100%; }
.dmh-app :is(button,input,select,summary):focus-visible, .dmh-app [tabindex="-1"]:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px;
}
.dmh-app .dmh-input, .dmh-app .dmh-select, .dmh-app .dmh-button {
  font: inherit; font-size: 13px; padding: 6px 11px; border-radius: 8px; min-height: 34px;
}
.dmh-app input[type="checkbox"] { cursor: pointer; width: 16px; height: 16px; accent-color: var(--dsw-alias-brand-primary); flex: none; }
.dmh-app .dmh-check { align-items: center; padding-block: 6px; cursor: pointer; }
.dmh-app .dmh-button-primary { font-weight: 550; background: var(--dsw-alias-bg-layer-2); }
.dmh-app .dmh-button:hover:enabled { color: var(--dsw-alias-brand-primary); }
.dmh-app .dmh-banner { padding: 9px 12px; }
.dmh-app .dmh-link { font-size: 13px; }
.dmh-wrap { margin: auto; max-width: 1240px; padding: 18px 28px 40px; }
.dmh-inline .dmh-wrap { padding: 0; }
/* rc.4 ui-layout reserves a 48px shell.leading strip on macOS. */
html[data-platform="darwin"] .dmh-app:not(.dmh-inline) > .dmh-wrap { padding-top: 48px; }
.dmh-heading { padding-block: 6px 10px; }
.dmh-pad { padding: 22px 24px; min-width: 0; }
.dmh-wrap > .dmh-pad { padding-inline: 0; }
.dmh-stack { display: grid; grid-template-columns: minmax(0,1fr); align-content: start; gap: 14px; }
.dmh-tabs { display: flex; align-items: stretch; gap: 20px; border-bottom: 1px solid var(--dsw-alias-border-l1); flex-wrap: wrap; }
.dmh-tabs button, .dmh-star, .dmh-provider, .dmh-name {
  appearance: none; border: 0; background: transparent; font: inherit; color: inherit; cursor: pointer; text-align: left;
}
.dmh-tabs button {
  display: inline-flex; justify-content: center; align-items: center; gap: 5px;
  color: var(--dsw-alias-label-secondary); border-bottom: 2px solid transparent; padding: 8px 1px; min-height: 42px;
}
.dmh-tabs [aria-current=page], .dmh-tabs button:hover { color: var(--dsw-alias-brand-primary); border-bottom-color: currentColor; }
.dmh-tabs [aria-current=page] { font-weight: 600; }
.dmh-master {
  display: grid; align-items: start; grid-template-columns: minmax(215px,24%) minmax(0,1fr);
  margin-top: 20px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 14px;
}
.dmh-master.dmh-narrow { grid-template-columns: minmax(0, 1fr); }
.dmh-side { align-self: stretch; padding: 18px 12px; border-right: 1px solid var(--dsw-alias-border-l1); }
.dmh-side .dmh-check { margin-block: 6px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dmh-providers { max-height: 62vh; overflow-y: auto; margin-bottom: 14px; padding: 3px; }
.dmh-provider { display: flex; align-items: center; width: 100%; gap: 10px; border-radius: 10px; padding: 12px 9px; margin-block: 2px; }
.dmh-provider[aria-pressed=true], .dmh-provider:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); }
.dmh-initial {
  display: grid; place-items: center; width: 34px; height: 34px; flex: none; border-radius: 10px;
  font-size: 16px; font-weight: 600; background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary);
}
.dmh-provider[aria-pressed=true] .dmh-initial { background: var(--dsw-alias-bg-layer-1); }
.dmh-narrow .dmh-side { border: 0; }
.dmh-narrow .dmh-pad > .dmh-button { margin-bottom: 18px; }
.dmh-search { display: flex; align-items: center; position: relative; flex: 1 1 180px; }
.dmh-search svg { position: absolute; left: 10px; color: var(--dsw-alias-label-secondary); pointer-events: none; }
.dmh-app .dmh-search input { width: 100%; padding-left: 32px; }
.dmh-line { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 10px; padding-block: 10px; }
.dmh-line + .dmh-line, .dmh-model + .dmh-model { border-top: 1px solid var(--dsw-alias-border-l1); }
.dmh-star { width: 28px; height: 32px; font-size: 20px; line-height: 1; flex: none; color: var(--dsw-alias-label-secondary); }
.dmh-star[aria-pressed=true] { color: var(--dsw-alias-state-warn-primary); }
.dmh-name { flex: 1 1 100px; padding: 3px; }
.dmh-name:hover, .dmh-name[aria-expanded=true] { color: var(--dsw-alias-brand-primary); }
.dmh-seg { display: flex; gap: 3px; padding: 3px; background: var(--dsw-alias-bg-layer-2); border-radius: 10px; }
.dmh-seg button { border-color: transparent; }
.dmh-seg button[aria-pressed=false] { background: transparent; color: var(--dsw-alias-label-secondary); }
.dmh-seg button[aria-pressed=true] { color: var(--dsw-alias-brand-primary); }
.dmh-note { padding: 12px 15px; background: var(--dsw-alias-bg-layer-2); border-radius: 10px; font-size: 13px; }
.dmh-rates { font-variant-numeric: tabular-nums; font-weight: 500; }
.dmh-secondary { text-align: right; max-width: 35%; }
.dmh-empty { padding: 28px 8px; display: flex; gap: 12px; justify-content: center; align-items: center; flex-wrap: wrap; color: var(--dsw-alias-label-secondary); }
.dmh-app .dmh-price-model { flex-shrink: 1; }
@container (max-width: 570px) {
  .dmh-wrap { padding: 10px 12px 25px; }
  .dmh-heading { row-gap: 12px; }
  .dmh-tabs { gap: 2px 13px; font-size: 13px; }
  .dmh-pad { padding: 14px; }
  .dmh-side { padding: 14px 9px; }
  .dmh-master { margin-top: 12px; }
  .dmh-secondary { display: none; }
  .dmh-line { gap: 6px; }
  .dmh-app h2 { font-size: 18px; }
  .dmh-app .dmh-button, .dmh-app .dmh-select { padding-inline: 8px; }
}
`;

  // src/client/update-styles.ts
  var updateStyles = `
.dmh-review, .dmh-undo { overflow-wrap: anywhere; min-width: 0; }
.dmh-review { container-type: inline-size; }
.dmh-review h3 { margin: 20px 0 6px; font-size: 15px; font-weight: 600; }
.dmh-review details { margin-block: 6px; }
.dmh-review summary { cursor: pointer; color: var(--dsw-alias-label-secondary); }
.dmh-review summary:focus-visible, .dmh-undo button:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 1px;
}
.dmh-review .dmh-row, .dmh-review .dmh-row > *, .dmh-review .dmh-check {
  min-width: 0;
  max-width: 100%;
}
.dmh-review .dmh-button, .dmh-review .dmh-link { white-space: normal; }
.dmh-review .dmh-link:disabled { opacity: .6; cursor: default; }
.dmh-review-empty { text-align: center; padding: 24px 8px; }
.dmh-review-route { margin-top: 16px; }
.dmh-review-item {
  padding: 10px 0;
  border-bottom: 1px solid var(--dsw-alias-border-l1);
}
.dmh-review-item:last-child { border-bottom: none; }
.dmh-review-field {
  margin-top: 8px;
  display: grid;
  gap: 8px;
  align-items: center;
  grid-template-columns: minmax(100px, .3fr) 1fr max-content;
}
.dmh-review-values { min-width: 0; display: flex; flex-wrap: wrap; gap: 8px; }
.dmh-review-values > div { flex: 1 1 88px; min-width: 0; }
.dmh-review-apply {
  margin-block: 12px;
  padding: 12px;
  background: var(--dsw-alias-bg-layer-2);
  border-radius: 8px;
}
.dmh-undo { margin-top: 8px; }
@container (max-width: 480px) {
  .dmh-review-field { grid-template-columns: 1fr auto; }
  .dmh-review-values { grid-row: 2; grid-column: 1 / -1; }
}
`;

  // src/client/styles.ts
  var CSS = `
.dmh-panel {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 8px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.5;
}
.dmh-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.dmh-spread { justify-content: space-between; }
.dmh-title { font-weight: 600; }
.dmh-sub { font-weight: 600; margin-top: 8px; }
.dmh-muted { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dmh-badge {
  display: inline-flex; align-items: center;
  padding: 0 6px; border-radius: 999px;
  border: 1px solid var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-secondary);
  font-size: 11px; line-height: 18px;
}
.dmh-badge-ok { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }
.dmh-badge-warn { color: var(--dsw-alias-state-warn-primary); border-color: var(--dsw-alias-state-warn-primary); }
.dmh-badge-err { color: var(--dsw-alias-state-error-primary); border-color: var(--dsw-alias-state-error-primary); }
.dmh-button {
  appearance: none; cursor: pointer;
  padding: 3px 10px; border-radius: 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 12px;
}
.dmh-button:hover:not(:disabled) { border-color: var(--dsw-alias-brand-primary); }
.dmh-button:disabled { cursor: default; opacity: 0.6; }
.dmh-button:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dmh-button-primary { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dmh-button-danger { color: var(--dsw-alias-state-error-primary); }
.dmh-input, .dmh-select {
  max-width: 100%;
  box-sizing: border-box;
  padding: 2px 6px; border-radius: 5px;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit; font-size: 12px;
}
.dmh-input:focus-visible, .dmh-select:focus-visible, .dmh-link:focus-visible, .dmh-lock:focus-visible, .dmh-cost-button:focus-visible, .dmh-check input:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.dmh-list { margin: 6px 0 0; padding: 0; list-style: none; }
.dmh-list li { display: flex; flex-wrap: wrap; gap: 8px; padding: 2px 0; align-items: baseline; }
.dmh-scroll { max-height: 260px; overflow-y: auto; }
.dmh-ok { color: var(--dsw-alias-state-success-primary); flex: none; }
.dmh-fail { color: var(--dsw-alias-state-error-primary); flex: none; }
.dmh-warn { color: var(--dsw-alias-state-warn-primary); }
.dmh-mono { font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 12px; word-break: break-all; }
.dmh-group { margin-top: 10px; padding: 8px 10px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 6px; }
.dmh-check { display: flex; gap: 6px; align-items: baseline; padding: 1px 0; }
.dmh-check input { margin: 0; flex: none; }
.dmh-field { display: flex; gap: 6px; align-items: baseline; padding: 1px 0 1px 22px; flex-wrap: wrap; }
.dmh-old { color: var(--dsw-alias-state-warn-primary); }
.dmh-new { color: var(--dsw-alias-state-success-primary); }
.dmh-hint { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dmh-actions { display: flex; gap: 8px; flex-wrap: wrap; margin-top: 8px; }
.dmh-banner { margin-top: 6px; padding: 4px 8px; border-radius: 6px; border: 1px solid var(--dsw-alias-state-warn-primary); color: var(--dsw-alias-state-warn-primary); font-size: 12px; }
.dmh-banner-err { border-color: var(--dsw-alias-state-error-primary); color: var(--dsw-alias-state-error-primary); }
.dmh-banner-ok { border-color: var(--dsw-alias-state-success-primary); color: var(--dsw-alias-state-success-primary); }
.dmh-sep { height: 1px; background: var(--dsw-alias-border-l1); margin: 8px 0; }
.dmh-lock { appearance: none; background: none; border: none; cursor: pointer; padding: 0 2px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dmh-lock:hover { color: var(--dsw-alias-brand-primary); }

.dmh-cost-turn { display: flex; gap: 6px; align-items: baseline; margin-top: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary); }
.dmh-cost-session { display: inline-flex; align-items: center; }
.dmh-cost-button {
  appearance: none; cursor: pointer; padding: 2px 8px;
  display: inline-flex; gap: 6px; align-items: baseline;
  border: 1px solid transparent; border-radius: 6px;
  background: none; color: var(--dsw-alias-label-secondary);
  font: inherit; font-size: 12px;
}
.dmh-cost-button:hover { background: var(--dsw-alias-bg-layer-2); border-color: var(--dsw-alias-border-l1); }
.dmh-cost-label { color: var(--dsw-alias-label-secondary); }
.dmh-cost-value { color: var(--dsw-alias-label-primary); font-variant-numeric: tabular-nums; }
.dmh-cost-na { color: var(--dsw-alias-label-secondary); }
.dmh-cost-backdrop { position: fixed; inset: 0; z-index: 40; background: transparent; }
.dmh-cost-pop {
  position: fixed; z-index: 41; min-width: 260px; max-width: 420px; max-height: 60vh; overflow: auto;
  padding: 10px 12px; border-radius: 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 8px 24px var(--dsw-alias-border-l1);
  color: var(--dsw-alias-label-primary); font-size: 12px;
}
.dmh-cost-pop-title { font-weight: 600; margin-bottom: 6px; }
.dmh-cost-lines { list-style: none; margin: 0; padding: 0; }
.dmh-cost-line { display: flex; gap: 8px; align-items: baseline; padding: 2px 0; }
.dmh-cost-route { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dmh-cost-nums { color: var(--dsw-alias-label-secondary); white-space: nowrap; }
.dmh-cost-line-amount { min-width: 64px; text-align: right; font-variant-numeric: tabular-nums; }
.dmh-cost-note { margin-top: 6px; color: var(--dsw-alias-label-secondary); }
.dmh-prices { margin-top: 8px; padding-top: 6px; border-top: 1px solid var(--dsw-alias-border-l1); }
.dmh-link { appearance: none; background: none; border: none; padding: 0; cursor: pointer; color: var(--dsw-alias-brand-primary); font: inherit; font-size: 12px; }
.dmh-link:hover { text-decoration: underline; }
.dmh-price-list { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; max-height: 360px; overflow-y: auto; }
.dmh-price-row { display: flex; gap: 8px; align-items: flex-start; justify-content: space-between; padding: 3px 0; border-bottom: 1px dashed var(--dsw-alias-border-l1); }
.dmh-price-main { display: flex; gap: 6px; align-items: baseline; flex-wrap: wrap; min-width: 0; }
.dmh-price-model { flex: none; }
.dmh-price-nums { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.dmh-price-edit { display: flex; gap: 6px; flex-wrap: wrap; align-items: flex-end; width: 100%; }
.dmh-price-field { display: flex; flex-direction: column; gap: 2px; font-size: 11px; }
.dmh-price-input { width: 84px; }
.dmh-price-edit-button { flex: none; }
`;

  // src/shared/errors.ts
  var RPC_ERROR_CODES = [
    "models-helper/already-bound",
    "models-helper/bad-request",
    "models-helper/default-model-unavailable",
    "models-helper/empty-route",
    "models-helper/internal",
    "models-helper/key-copy-failed",
    "models-helper/key-copy-partial",
    "models-helper/key-missing",
    "models-helper/no-groups",
    "models-helper/no-selection",
    "models-helper/no-source",
    "models-helper/not-bound",
    "models-helper/not-builtin",
    "models-helper/not-declared",
    "models-helper/plan-expired",
    "models-helper/refresh-required",
    "models-helper/revision",
    "models-helper/route-exists",
    "models-helper/route-id",
    "models-helper/route-missing",
    "models-helper/selection-invalid",
    "models-helper/source-failed",
    "models-helper/source-missing",
    "models-helper/template-missing",
    "models-helper/template-unavailable",
    "models-helper/transport",
    "models-helper/unavailable",
    "models-helper/unknown-method",
    "models-helper/write-failed"
  ];
  var CODE_SET = new Set(RPC_ERROR_CODES);
  function isRpcErrorCode(code) {
    return CODE_SET.has(code);
  }
  function errorCodeKey(code) {
    return code.startsWith("models-helper/") ? code.slice("models-helper/".length) : code;
  }

  // src/client/errors.ts
  function errorText(t, failure) {
    if (!isRpcErrorCode(failure.code)) return t("errorCode.generic", { code: failure.code });
    const key = `errorCode.${errorCodeKey(failure.code)}`;
    const text = t(key);
    return text === key ? t("errorCode.generic", { code: failure.code }) : text;
  }
  function diffErrorText(t, diff) {
    const issues = diff.catalog?.issues;
    if (issues?.length) return t("diff.sourceIssues", { count: issues.length, models: issues.slice(0, 3).map((i) => i.modelId).join(", ") });
    if (diff.errorCode !== void 0) {
      return errorText(t, { code: diff.errorCode, message: diff.error ?? "", details: {} });
    }
    return t("diff.error", { message: diff.error ?? "" });
  }

  // src/client/ui.tsx
  function Styles() {
    return /* @__PURE__ */ React.createElement("style", null, CSS);
  }
  var statusState = { busy: false };
  var statusListeners = /* @__PURE__ */ new Set();
  var statusInflight;
  var generation = 0;
  function resetStatus(api) {
    generation++;
    statusInflight = void 0;
    publishStatus({ busy: false });
    if (api && statusListeners.size) void loadStatus(api);
  }
  function publishStatus(next) {
    statusState = next;
    for (const listener of statusListeners) listener();
  }
  function statusSnapshot() {
    return statusState;
  }
  async function loadStatus(api, force = false) {
    if (!force && statusInflight !== void 0) return statusInflight;
    const ticket = ++generation;
    publishStatus({ ...statusState, busy: true });
    const work = (async () => {
      const result = await api.call("helper.status", {});
      if (ticket !== generation) return;
      if (result.ok) publishStatus({ status: result.value, busy: false });
      else publishStatus({ ...statusState, error: result.error, busy: false });
    })();
    statusInflight = work;
    try {
      await work;
    } finally {
      if (work === statusInflight) statusInflight = void 0;
    }
  }
  function useStatus(api) {
    const [snapshot, setSnapshot] = React.useState(statusSnapshot);
    React.useEffect(() => {
      const listener = () => setSnapshot(statusState);
      statusListeners.add(listener);
      listener();
      if (statusState.status === void 0 && statusState.error === void 0 && !statusState.busy) {
        void loadStatus(api);
      }
      return () => {
        statusListeners.delete(listener);
      };
    }, [api]);
    return { status: snapshot.status, error: snapshot.error, busy: snapshot.busy, reload: () => loadStatus(api, true) };
  }
  function Banner({ kind, children }) {
    const variant = kind === "ok" ? " dmh-banner-ok" : kind === "err" ? " dmh-banner-err" : "";
    return /* @__PURE__ */ React.createElement("div", { className: `dmh-banner${variant}` }, children);
  }
  function fmtTime(value, t) {
    if (value === void 0 || value.length === 0) return t("time.unknown");
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    const pad = (n) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }
  function fieldLabel(t, field) {
    return t(`field.${field}`);
  }
  function fieldText(value) {
    if (value === void 0) return "—";
    if (value === null) return "null";
    if (typeof value === "string") return value;
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    const text = JSON.stringify(value);
    return text.length > 120 ? `${text.slice(0, 117)}…` : text;
  }
  function sourceLabel(t, source) {
    if (source.kind === "openrouter") return t("source.openrouter");
    return `${t("source.models-dev")} · ${source.provider}`;
  }
  function ProvenanceBadge({ t, provenance }) {
    if (provenance === void 0 || provenance === "same") return null;
    return /* @__PURE__ */ React.createElement("span", { className: `dmh-badge${provenance === "inferred" ? " dmh-badge-warn" : ""}` }, t(`provenance.${provenance}`));
  }
  function Failure({ error, t }) {
    return error === void 0 ? null : /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, errorText(t, error));
  }

  // src/shared/preferences.ts
  function emptyPreferences() {
    return { version: 1, enhanced: false, favorites: [], recent: [], hidden: [] };
  }
  function modelKey(ref) {
    return JSON.stringify([ref.routeId, ref.modelId]);
  }

  // src/client/workspace.ts
  function createWorkspace(api) {
    const listeners2 = /* @__PURE__ */ new Set();
    let state = { busy: false, prefs: emptyPreferences() };
    let version = 0;
    let generation3 = 0;
    let preferenceVersion = 0;
    let writes = Promise.resolve();
    let prefsLoaded = false;
    const publish2 = (patch) => {
      state = { ...state, ...patch };
      for (const fn of listeners2) fn();
    };
    const subscribe = (fn) => {
      listeners2.add(fn);
      return () => {
        listeners2.delete(fn);
      };
    };
    const readPrefs = async () => {
      const ticket = ++preferenceVersion;
      const priorError = state.preferenceError;
      await writes;
      if (preferenceVersion !== ticket) return;
      const result = await api.call("preferences.get", {});
      if (preferenceVersion !== ticket) return;
      prefsLoaded = result.ok;
      publish2(result.ok ? { prefs: result.value, preferenceError: state.preferenceError === priorError ? void 0 : state.preferenceError } : { prefs: emptyPreferences(), preferenceError: result.error });
    };
    const prefer = (change) => {
      const session = generation3;
      const task = writes.then(async () => {
        if (session !== generation3) return false;
        const result = await api.call("preferences.change", change);
        if (session !== generation3) return false;
        if (result.ok) {
          preferenceVersion++;
          prefsLoaded = true;
          publish2({ prefs: result.value, preferenceError: void 0 });
        } else publish2({ preferenceError: result.error });
        return result.ok;
      });
      writes = task.then(() => {
      });
      return task;
    };
    const reload = async () => {
      const ticket = ++version;
      publish2({ busy: true });
      const [groups] = await Promise.all([api.call("groups.list", {}), readPrefs()]);
      if (ticket !== version) return;
      publish2(groups.ok ? { view: groups.value, busy: false, error: void 0 } : { view: void 0, busy: false, error: groups.error });
    };
    return {
      subscribe,
      snapshot: () => state,
      reload,
      prefer,
      ensurePrefs: () => {
        if (!prefsLoaded) void readPrefs();
      },
      reset: () => {
        generation3++;
        preferenceVersion++;
        writes = Promise.resolve();
        prefsLoaded = false;
        publish2({ view: void 0, prefs: emptyPreferences(), error: void 0, preferenceError: void 0 });
        void reload();
      }
    };
  }
  var stores = /* @__PURE__ */ new WeakMap();
  function workspace(api) {
    if (!stores.has(api)) stores.set(api, createWorkspace(api));
    return stores.get(api);
  }
  function subscribeEnhanced(api, onChange) {
    const store = workspace(api);
    let last;
    const sync = () => {
      const enabled = store.snapshot().prefs.enhanced;
      if (last === enabled) return;
      last = enabled;
      onChange(enabled);
    };
    const off = store.subscribe(sync);
    sync();
    store.ensurePrefs();
    return off;
  }
  function useWorkspace(api) {
    const store = workspace(api);
    const snapshot = React.useSyncExternalStore(store.subscribe, store.snapshot);
    React.useEffect(() => {
      if (!store.snapshot().busy) void store.reload();
    }, [store]);
    return { ...snapshot, prefer: store.prefer, reload: store.reload };
  }
  function useCatalogs(api, view, scope2) {
    const [snapshot, set] = React.useState();
    React.useEffect(() => {
      if (!view) return;
      const controller = new AbortController();
      const { signal } = controller;
      const groups = view.groups.filter((g) => !scope2 || g.groupId === scope2);
      const byRoute = /* @__PURE__ */ new Map();
      const errors = /* @__PURE__ */ new Map();
      void (async () => {
        for (const group of groups) for (const member of group.members) {
          if (!member.source || member.readOnly === "detached") continue;
          const route = member.routeId;
          const result = await api.call("catalog.list", {
            route,
            revision: view.revision,
            llmRevision: view.llmRevision
          }, signal);
          if (signal.aborted) return;
          if (!result.ok) errors.set(route, result.error);
          else if (result.value?.access === group.access) byRoute.set(route, result.value);
        }
        if (!signal.aborted) set({ view, scope: scope2, byRoute, errors });
      })();
      return () => controller.abort();
    }, [api, view, scope2]);
    return snapshot && snapshot.view === view && snapshot.scope === scope2 ? snapshot : void 0;
  }

  // src/client/prices.ts
  var current = { status: "idle" };
  var listeners = /* @__PURE__ */ new Set();
  var inflight;
  var generation2 = 0;
  function resetPrices(api) {
    generation2++;
    inflight = void 0;
    publish({ status: "idle" });
    if (api && listeners.size) void loadPrices(api);
  }
  function publish(next) {
    current = next;
    for (const listener of listeners) listener();
  }
  function subscribePriceTable(listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }
  async function loadPrices(api, force = false) {
    if (!force && inflight !== void 0) return inflight;
    if (!force && (current.status === "ready" || current.status === "loading")) return;
    const ticket = ++generation2;
    publish({ ...current, status: "loading" });
    const work = inflight = (async () => {
      const result = await api.call("prices.list", {});
      if (ticket !== generation2) return;
      if (result.ok) publish({ status: "ready", table: result.value });
      else publish({ status: "error", error: result.error });
    })();
    try {
      await work;
    } finally {
      if (inflight === work) inflight = void 0;
    }
  }
  async function savePriceOverride(api, route, model, price) {
    const result = await api.call("prices.setOverride", { route, model, price });
    if (!result.ok) return { ok: false, error: result.error };
    await loadPrices(api, true);
    return { ok: true };
  }
  function usePriceTable(api) {
    const [snapshot, setSnapshot] = React.useState(current);
    React.useEffect(() => {
      setSnapshot(current);
      const unsubscribe = subscribePriceTable(() => setSnapshot(current));
      void loadPrices(api);
      return unsubscribe;
    }, [api]);
    return snapshot;
  }

  // src/client/update-state.ts
  function decisionKey(diff, row, field) {
    return JSON.stringify([diff.catalog?.sourceScope, diff.route, row.id, field?.field ?? (row.kind === "removed" ? "remove" : "add")]);
  }
  function signature(row, field) {
    return JSON.stringify([row.kind, row.requiresRouteChoice, field ?? row.fields]);
  }
  function recommended(row, policy, field) {
    if (!field) return row.defaultChecked && row.kind === "added" && !row.requiresRouteChoice && row.tools === true && !row.fields.some((f) => f.provenance === "inferred" || (policy.fields?.[f.field] ?? "auto") !== "auto");
    if (!row.defaultChecked || row.kind !== "update" || field.protected || field.new === void 0 || field.provenance === "inferred" || field.provenance === "same") return false;
    const capacity = field.field === "contextWindow" || field.field === "maxTokens";
    const shrink = capacity && typeof field.old === "number" && typeof field.new === "number" && field.new < field.old;
    const rule = policy.fields?.[shrink ? "shrink" : field.field];
    return rule ? rule === "auto" : !shrink && (field.field === "name" || capacity);
  }
  function decide(previous, diff, row, field, checked) {
    return new Map(previous).set(decisionKey(diff, row, field), {
      route: diff.route,
      checked,
      signature: checked ? signature(row, field) : ""
    });
  }
  function recommendAll(previous, entries, enabled) {
    const next = new Map(previous);
    for (const { diff, group, changes, additions } of entries) {
      if (!diff.planId || diff.error) continue;
      for (const row of [...changes, ...additions]) {
        const fields = row.kind === "update" || row.kind === "conflict" ? row.fields : [void 0];
        for (const field of fields) {
          const checked = enabled && recommended(row, group.policy, field);
          next.set(decisionKey(diff, row, field), { route: diff.route, checked, signature: checked ? signature(row, field) : "" });
        }
      }
    }
    return next;
  }
  function chosen(decisions, { diff, group }, row, field) {
    if (!diff.planId || diff.error || field && diff.locked.includes(row.id + "/" + field.field)) return false;
    const old = decisions.get(decisionKey(diff, row, field));
    if (old) return old.checked && old.signature === signature(row, field);
    return recommended(row, group.policy, field);
  }
  function reviews(view, local, manual, scope2 = {}) {
    if (!view) return [];
    const saved = new Map(local.map((diff) => [diff.route, diff]));
    const result = [];
    const current2 = (diff) => diff && !diff.scope?.discover && diff.revision === view.llmRevision && diff.policyRevision === view.revision ? diff : void 0;
    for (const group of view.groups) {
      if (scope2.groupId && group.groupId !== scope2.groupId) continue;
      for (const { routeId, source, readOnly } of group.members) {
        let append2 = function(diff, supplement) {
          if (readOnly && (!diff.error || diff.catalog?.issues?.length)) return;
          if (!diff.error && diff.catalog && diff.catalog.access !== group.access) return;
          const seen = new Set(supplement ? [
            ...supplement.added,
            ...supplement.candidates,
            ...supplement.updates,
            ...supplement.conflicts,
            ...supplement.removed
          ].map((row) => row.id) : []);
          const prices = new Set(supplement?.priceChanges.map((row) => row.id));
          const inScope = (id) => id !== supplement?.scope?.modelId && (!scope2.modelId || id === scope2.modelId);
          const match = ({ id }) => !seen.has(id) && inScope(id);
          const changes = [...diff.conflicts, ...diff.updates, ...diff.removed].filter(match);
          const additions = [...diff.added, ...diff.candidates].filter(match);
          const priceChanges = diff.priceChanges.filter((row) => !prices.has(row.id) && inScope(row.id));
          if (supplement && !diff.error && !changes.length && !additions.length && !priceChanges.length) return;
          const planId = !readOnly && diff === plan && !diff.error && diff.online && diff.catalog?.complete ? diff.planId : void 0;
          result.push({ group, diff: { ...diff, planId, priceChanges }, changes, additions });
        };
        var append = append2;
        if (!source || scope2.route && scope2.route !== routeId) continue;
        const pending = current2(saved.get(routeId));
        const live = current2(manual.get(routeId));
        const newerFailure = pending?.error && (pending.catalog?.attemptedAt ?? "") >= (live?.catalog?.attemptedAt ?? "");
        const plan = live && !newerFailure && (!pending || pending.catalog?.sourceScope === live.catalog?.sourceScope) ? live : void 0;
        if (plan && (!scope2.modelId || !plan.scope?.modelId || plan.scope.modelId === scope2.modelId)) append2(plan);
        if (pending && (!plan || !plan.error && !pending.error)) append2(pending, plan);
      }
    }
    return result;
  }
  function issueCount(entries) {
    return entries.reduce((sum, { diff, changes, additions }) => sum + (diff.error ? 1 : changes.length + additions.length + (diff.priceConfirmation ? diff.priceChanges.length : 0)), 0);
  }
  function receipt(batch, route, history) {
    return history?.origin === "ui" && history.batchId === batch.batchId ? history.items.filter((item) => item.routeId === route) : [];
  }
  function unsubmittedAfterApply(previous, entries, plans, batch, history) {
    const remaining = new Map(previous.map((item) => [item.route, { ...item, llmRevision: batch.revision }]));
    for (const { group, diff, changes, additions } of entries) {
      if (!group.scopeId || group.access === "binding" || !diff.planId || diff.policyRevision === void 0) continue;
      const plan = plans.find((item) => item.route === diff.route && item.planId === diff.planId);
      if (!plan && batch.revision === diff.revision) continue;
      const selected2 = new Map(plan?.selection.map((item) => [item.id, item]));
      const pending = /* @__PURE__ */ new Set();
      let unchecked = 0;
      for (const row of [...changes, ...additions]) {
        const item = selected2.get(row.id);
        if (!item) unchecked++;
        if (!item || item.mode === "update" && row.fields.some((f) => !item.fields?.includes(f.field))) pending.add(row.id);
      }
      const summary = batch.results.find((item) => item.route === diff.route);
      let count2 = pending.size;
      if (plan && (!summary || summary.errorCode || summary.skipped)) {
        const missed = receipt(batch, diff.route, history).filter((item) => item.status !== "applied" && item.status !== "undone");
        for (const item of missed) if (selected2.has(item.modelId)) pending.add(item.modelId);
        const missing = Math.max(1, selected2.size - (summary?.changed ?? 0));
        count2 = Math.max(pending.size, unchecked + Math.min(selected2.size, missing));
      }
      remaining.delete(diff.route);
      if (count2) remaining.set(diff.route, {
        groupId: group.groupId,
        scopeId: group.scopeId,
        access: group.access,
        route: diff.route,
        revision: diff.policyRevision,
        llmRevision: batch.revision,
        count: count2
      });
    }
    return [...remaining.values()];
  }
  function outstanding(items, view, entries, scope2 = {}) {
    const covered = new Set(entries.map((entry) => entry.diff.route));
    return items.filter((item) => {
      if (!view || view.revision !== item.revision || view.llmRevision !== item.llmRevision || covered.has(item.route) || scope2.route && scope2.route !== item.route || scope2.groupId && scope2.groupId !== item.groupId) return false;
      const group = view.groups.find((g) => g.groupId === item.groupId);
      return group?.scopeId === item.scopeId && group.access === item.access && group.members.some((m) => m.routeId === item.route && m.source && !m.readOnly);
    });
  }
  function selectedPlans(entries, decisions) {
    const plans = [];
    for (const entry of entries) {
      const { diff, changes, additions } = entry;
      if (!diff.planId || diff.error) continue;
      const selection = [];
      for (const row of changes) {
        if (row.kind === "removed") {
          if (chosen(decisions, entry, row)) selection.push({ id: row.id, mode: "remove" });
        } else {
          const fields = row.fields.filter((field) => chosen(decisions, entry, row, field)).map((f) => f.field);
          if (fields.length) selection.push({ id: row.id, mode: "update", fields });
        }
      }
      for (const row of additions) {
        if (chosen(decisions, entry, row)) selection.push({ id: row.id, mode: "add" });
      }
      if (selection.length) plans.push({ planId: diff.planId, route: diff.route, revision: diff.revision, selection });
    }
    return plans;
  }
  function manualAfterApply(previous, plans, result) {
    const next = new Map(previous);
    if (!result.ok && [
      "models-helper/refresh-required",
      "models-helper/revision",
      "models-helper/selection-invalid",
      "models-helper/empty-route",
      "models-helper/bad-request"
    ].includes(result.error.code)) return next;
    for (const { route, planId } of plans) {
      const diff = next.get(route);
      if (!diff || diff.planId !== planId) continue;
      if (result.ok) next.delete(route);
      else next.set(route, { ...diff, planId: void 0 });
    }
    if (result.ok) {
      for (const [route, diff] of next) if (diff.revision !== result.value.revision) next.delete(route);
    }
    return next;
  }
  function afterApply(previous, entries, batch, history) {
    const next = new Map(previous);
    for (const entry of entries) {
      const { diff, changes, additions } = entry;
      if (!diff.planId || !batch.results.some((item) => item.route === diff.route)) continue;
      const failed = new Set(receipt(batch, diff.route, history).filter((item) => item.status === "failed").map((item) => JSON.stringify([item.modelId, item.field])));
      for (const row of [...changes, ...additions]) {
        const fields = row.kind === "update" || row.kind === "conflict" ? row.fields : [void 0];
        for (const field of fields) {
          if (!chosen(previous, entry, row, field)) continue;
          const checked = failed.has(JSON.stringify([row.id, field?.field ?? (row.kind === "removed" ? "remove" : "add")]));
          next.set(decisionKey(diff, row, field), { route: diff.route, checked, signature: checked ? signature(row, field) : "" });
        }
      }
    }
    return next;
  }

  // src/client/controls.tsx
  function versions({ view }) {
    return { revision: view.revision, llmRevision: view.llmRevision };
  }
  function target(p) {
    return { ...versions(p), groupId: p.group.groupId };
  }
  function scope(group) {
    return group.confirmed ? { groupId: group.groupId } : { route: group.members[0].routeId };
  }
  function Button({ primary, ...props }) {
    return /* @__PURE__ */ React.createElement("button", { type: "button", className: primary ? "dmh-button dmh-button-primary" : "dmh-button", ...props });
  }
  function Search({ label, value, set }) {
    return /* @__PURE__ */ React.createElement("label", { className: "dmh-search" }, /* @__PURE__ */ React.createElement("svg", { width: "16", height: "16", viewBox: "0 0 20 20", fill: "none", stroke: "currentColor", strokeWidth: "1.6", "aria-hidden": "true" }, /* @__PURE__ */ React.createElement("circle", { cx: "8.5", cy: "8.5", r: "5.8" }), /* @__PURE__ */ React.createElement("path", { d: "m13 13 4.6 4.6" })), /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "search",
        className: "dmh-input",
        placeholder: label,
        "aria-label": label,
        value,
        onChange: (e) => set(e.target.value)
      }
    ));
  }
  function Tabs({ items, value, set, label }) {
    return /* @__PURE__ */ React.createElement("nav", { className: "dmh-tabs", "aria-label": label }, items.map(([id, text]) => /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        key: id,
        "aria-current": id === value ? "page" : void 0,
        onClick: () => set(id)
      },
      text
    )));
  }
  function More({ t, shown, total, next }) {
    return shown < total ? /* @__PURE__ */ React.createElement(Button, { onClick: next }, t("app.more", { n: total - shown })) : null;
  }

  // src/client/Updates.tsx
  function createReviewStore(api) {
    let state = {
      scope: {},
      local: [],
      manual: /* @__PURE__ */ new Map(),
      unsubmitted: [],
      decisions: /* @__PURE__ */ new Map(),
      history: [],
      busy: false,
      loading: true
    };
    const listeners2 = /* @__PURE__ */ new Set();
    let grants = /* @__PURE__ */ new Map();
    let version = 0;
    let disposed = false;
    function patch(next) {
      if (disposed) return;
      state = { ...state, ...next };
      for (const listener of listeners2) listener();
    }
    async function read(view) {
      if (disposed) return;
      const attempt = ++version;
      if (view) {
        const current2 = /* @__PURE__ */ new Map();
        for (const group of view.groups) {
          if (!group.scopeId || group.access === "binding") continue;
          for (const member of group.members) if (member.source && !member.readOnly) {
            current2.set(member.routeId, JSON.stringify([group.groupId, group.scopeId, group.access]));
          }
        }
        const expired = new Set([...grants].filter(([route, grant]) => current2.get(route) !== grant).map(([route]) => route));
        grants = current2;
        if (expired.size) patch({
          manual: new Map([...state.manual].filter(([route]) => !expired.has(route))),
          local: state.local.filter((diff) => !expired.has(diff.route)),
          decisions: new Map([...state.decisions].filter(([, item]) => !expired.has(item.route)))
        });
      }
      patch({ loading: true, unsubmitted: view ? outstanding(state.unsubmitted, view, []) : state.unsubmitted });
      const pending = await api.call("updates.pending", {});
      if (attempt !== version) return;
      const log = await api.call("updates.history", {});
      if (attempt !== version) return;
      const local = pending.ok ? pending.value.results : [];
      patch({
        local,
        unsubmitted: state.unsubmitted.filter((item) => !local.some((diff) => diff.route === item.route && diff.revision === item.llmRevision && diff.policyRevision === item.revision)),
        history: log.ok ? log.value : [],
        readError: !pending.ok ? pending.error : !log.ok ? log.error : void 0,
        loading: false
      });
    }
    function accept(diffs) {
      const manual = new Map(state.manual);
      for (const diff of diffs) {
        if (!diff.scope?.discover) manual.set(diff.route, diff);
      }
      patch({ manual, unsubmitted: state.unsubmitted.filter((item) => !manual.has(item.route)) });
    }
    async function run(work) {
      if (disposed || state.busy) return;
      patch({ busy: true, error: void 0, batch: void 0, notice: void 0 });
      try {
        await work();
      } finally {
        patch({ busy: false });
      }
    }
    return {
      snapshot: () => state,
      patch,
      read,
      accept,
      run,
      dispose() {
        disposed = true;
        version++;
        state = { scope: {}, local: [], manual: /* @__PURE__ */ new Map(), unsubmitted: [], decisions: /* @__PURE__ */ new Map(), history: [], busy: false, loading: true };
        for (const listener of listeners2) listener();
      },
      subscribe(listener) {
        listeners2.add(listener);
        return () => {
          listeners2.delete(listener);
        };
      }
    };
  }
  var stores2 = /* @__PURE__ */ new WeakMap();
  function resetUpdates(api) {
    const store = stores2.get(api);
    stores2.delete(api);
    store?.dispose();
  }
  async function writeUpdates(api, args) {
    const result = "plans" in args ? await api.call("updates.apply", args) : await api.call("updates.undo", args);
    if (result.ok && result.value.results.some((row) => row.changed > 0)) await loadPrices(api, true);
    return result;
  }
  function useUpdates(input) {
    const { api, view, reload } = input;
    const store = stores2.get(api) ?? createReviewStore(api);
    stores2.set(api, store);
    const state = React.useSyncExternalStore(store.subscribe, store.snapshot);
    React.useEffect(() => {
      if (view) void store.read(view);
    }, [store, view]);
    const all = React.useMemo(() => reviews(view, state.local, state.manual), [view, state.local, state.manual]);
    const remaining = outstanding(state.unsubmitted, view, all);
    const visible = React.useMemo(() => state.scope.route || state.scope.groupId ? reviews(view, state.local, state.manual, state.scope) : all, [all, view, state.local, state.manual, state.scope]);
    const plans = React.useMemo(() => selectedPlans(visible, state.decisions), [visible, state.decisions]);
    const check = (scope2) => store.run(async () => {
      if (!view) return;
      store.patch({ scope: scope2 });
      const result = await api.call("binding.diff", { ...scope2, revision: view.revision, llmRevision: view.llmRevision });
      if (!result.ok) {
        const manual = new Map(store.snapshot().manual);
        for (const entry of reviews(view, [], manual, scope2)) manual.delete(entry.diff.route);
        store.patch({ manual, error: result.error });
        return;
      }
      store.accept(result.value.results);
      if (!result.value.results.length) store.patch({ notice: { key: "review.noBinding" } });
      await loadPrices(api, true);
      await reload();
    });
    function accept(diff) {
      store.accept([diff]);
      if (!diff.scope?.discover) store.patch({ scope: { route: diff.route }, error: void 0, batch: void 0, notice: void 0 });
      if (diff.scope?.discover) void store.read();
    }
    function apply2() {
      return store.run(async () => {
        if (!plans.length) return;
        const result = await writeUpdates(api, { plans });
        let history;
        if (result.ok && result.value.batchId && result.value.results.some((row) => row.errorCode || row.skipped)) {
          const log = await api.call("updates.history", {});
          if (log.ok) history = log.value.find((item) => item.batchId === result.value.batchId);
        }
        const current2 = store.snapshot();
        const active = ({ diff }) => !!diff.planId && current2.manual.get(diff.route)?.planId === diff.planId;
        const manual = manualAfterApply(current2.manual, plans, result);
        store.patch(result.ok ? {
          manual,
          batch: result.value,
          decisions: afterApply(current2.decisions, visible.filter(active), result.value, history),
          unsubmitted: unsubmittedAfterApply(
            remaining.filter((item) => current2.unsubmitted.includes(item)),
            all.filter(active),
            plans,
            result.value,
            history
          )
        } : { manual, error: result.error });
        await reload();
      });
    }
    function prices(diff) {
      return store.run(async () => {
        if (!diff.planId) return;
        const result = await api.call("updates.confirmPrices", { planId: diff.planId });
        if (!result.ok) return store.patch({ error: result.error });
        store.accept([{ ...diff, priceConfirmation: false }]);
        store.patch({ notice: { key: "sync.confirmedPrices", count: result.value.changed } });
        await loadPrices(api, true);
        await store.read();
      });
    }
    function lock(route, model, field, locked) {
      return store.run(async () => {
        if (!view) return;
        const result = await api.call("binding.lock", {
          route,
          model,
          field,
          locked,
          revision: view.revision,
          llmRevision: view.llmRevision
        });
        store.patch(result.ok ? { notice: { key: "review.changed" } } : { error: result.error });
        await reload();
      });
    }
    function ignore(entry, row, kind) {
      return store.run(async () => {
        const value = kind === "model" ? row.id : row.changeId;
        if (!view || !entry.group.confirmed || !value) return;
        const result = await api.call("groups.ignore", {
          groupId: entry.group.groupId,
          revision: view.revision,
          llmRevision: view.llmRevision,
          rule: { routeId: entry.diff.route, kind, value }
        });
        store.patch(result.ok ? { notice: { key: "review.changed" } } : { error: result.error });
        await reload();
      });
    }
    return {
      ...input,
      state,
      store,
      visible,
      plans,
      check,
      accept,
      apply: apply2,
      lock,
      ignore,
      prices,
      unsubmitted: outstanding(remaining, view, all, state.scope),
      busy: state.busy,
      count: issueCount(all) + remaining.reduce((total, item) => total + item.count, 0)
    };
  }
  function List({ rows, render, t }) {
    const [limit, setLimit] = React.useState(20);
    return /* @__PURE__ */ React.createElement(React.Fragment, null, rows.slice(0, limit).map(render), /* @__PURE__ */ React.createElement(More, { t, total: rows.length, shown: limit, next: () => setLimit((n) => n + 20) }));
  }
  function Results({ t, batch, undo = false }) {
    return /* @__PURE__ */ React.createElement("div", { role: "status" }, batch.results.map((row) => /* @__PURE__ */ React.createElement(Banner, { key: row.route, kind: row.errorCode || row.skipped ? "warn" : "ok" }, t(undo ? "sync.undone" : "sync.applied", { route: row.route, changed: row.changed, skipped: row.skipped }), row.errorCode && /* @__PURE__ */ React.createElement(React.Fragment, null, " · ", errorText(t, { code: row.errorCode, message: "", details: {} })))));
  }
  function UndoPreview(props) {
    return /* @__PURE__ */ React.createElement(Undo, { key: props.batchId, ...props });
  }
  function Undo({ api, t, batchId, reload, completed }) {
    const [preview, setPreview] = React.useState();
    const [error, setError] = React.useState();
    const [batch, setBatch] = React.useState();
    const [busy, setBusy] = React.useState(false);
    const trigger = React.useRef(null);
    const cancel = () => {
      setPreview(void 0);
      trigger.current?.focus();
    };
    async function open() {
      setBusy(true);
      setError(void 0);
      const result = await api.call("updates.previewUndo", { batchId });
      if (result.ok) setPreview(result.value);
      else setError(result.error);
      setBusy(false);
    }
    async function confirm() {
      if (!preview || busy) return;
      setBusy(true);
      const result = await writeUpdates(api, { batchId, token: preview.token });
      setPreview(void 0);
      if (result.ok) setBatch(result.value);
      else setError(result.error);
      await reload();
      setBusy(false);
    }
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-undo", onKeyDown: (e) => {
      if (e.key === "Escape" && preview && !busy) {
        e.stopPropagation();
        cancel();
      }
    } }, !completed && /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        ref: trigger,
        className: "dmh-button",
        "aria-expanded": !!preview,
        disabled: busy,
        onClick: () => preview ? cancel() : void open()
      },
      busy ? t("busy") : t("review.preview")
    ), error && /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, errorText(t, error)), batch && /* @__PURE__ */ React.createElement(Results, { t, batch, undo: true }), preview && !completed && /* @__PURE__ */ React.createElement("div", { className: "dmh-group" }, /* @__PURE__ */ React.createElement("strong", null, t("review.revert", { count: preview.items.filter((item) => !item.reason).length })), /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("review.undoHint")), /* @__PURE__ */ React.createElement(List, { t, rows: preview.items, render: (item, i) => /* @__PURE__ */ React.createElement("div", { key: i, className: "dmh-row" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, item.routeId, " · ", item.modelId), /* @__PURE__ */ React.createElement("span", null, item.field === "add" || item.field === "remove" ? t("review.reverse." + item.field) : fieldLabel(t, item.field)), item.reason && /* @__PURE__ */ React.createElement("span", { className: "dmh-warn" }, t("review.skip." + item.reason))) }), /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", onClick: cancel, disabled: busy }, t("cancel")), /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: "dmh-button dmh-button-danger",
        onClick: () => {
          void confirm();
        },
        disabled: busy || !preview.items.some((item) => !item.reason)
      },
      t("sync.undo")
    ))));
  }
  function display(value) {
    if (value === void 0) return "—";
    return typeof value === "string" ? value : JSON.stringify(value);
  }
  function rates(t, price) {
    if (!price) return "—";
    return [price, ...price.tiers ?? []].map(
      (rate) => ("inputTokensAbove" in rate ? ">" + rate.inputTokensAbove + " · " : "") + t("prices.summary", { input: rate.input, output: rate.output, cacheRead: rate.cacheRead ?? "—", cacheWrite: rate.cacheWrite ?? "—" })
    ).join(" / ");
  }
  function ChangeRow({ center, entry, row }) {
    const { t, busy, state, store } = center;
    const { diff, group } = entry;
    const editable = !!diff.planId && !busy;
    const add = row.kind === "added" || row.kind === "candidate";
    const remove = row.kind === "removed";
    const conflict = row.kind === "conflict";
    const choose = (field, checked) => store.patch({ decisions: decide(store.snapshot().decisions, diff, row, field, checked) });
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-review-item" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("label", { className: "dmh-check" }, (add || remove) && /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "checkbox",
        disabled: !editable,
        checked: chosen(state.decisions, entry, row),
        "aria-label": t(remove ? "review.remove" : "review.add", { model: row.id, route: diff.route }),
        onChange: (e) => choose(void 0, e.target.checked)
      }
    ), /* @__PURE__ */ React.createElement("strong", { className: "dmh-mono" }, row.id), conflict && /* @__PURE__ */ React.createElement("span", { className: "dmh-badge dmh-badge-warn" }, t("review.conflict"))), group.confirmed && /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, row.changeId && /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: "dmh-link",
        disabled: busy,
        onClick: () => {
          void center.ignore(entry, row, "change");
        }
      },
      t(add ? "review.skipChange" : "review.keep")
    ), /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: "dmh-link",
        disabled: busy,
        onClick: () => {
          void center.ignore(entry, row, "model");
        }
      },
      t("review.ignore")
    ))), row.requiresRouteChoice && /* @__PURE__ */ React.createElement("div", { className: "dmh-warn" }, t("review.choice", { route: diff.route, api: diff.api })), remove && /* @__PURE__ */ React.createElement("div", { className: "dmh-warn" }, t(diff.catalog?.access === "go-account" ? "review.invisible" : "review.missing"), " ", t("diff.removedHint")), add ? /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("review.parameters", { api: diff.api })), row.fields.map((f) => /* @__PURE__ */ React.createElement("div", { className: "dmh-row", key: f.field }, fieldLabel(t, f.field), " ", /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, display(f.new)), /* @__PURE__ */ React.createElement(ProvenanceBadge, { t, provenance: f.provenance })))) : row.fields.map((f) => /* @__PURE__ */ React.createElement("div", { key: f.field, className: "dmh-review-field" }, /* @__PURE__ */ React.createElement("label", { className: "dmh-check" }, /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "checkbox",
        disabled: !editable || diff.locked.includes(row.id + "/" + f.field),
        checked: chosen(state.decisions, entry, row, f),
        "aria-label": t("review.use", { model: row.id, route: diff.route, field: fieldLabel(t, f.field) }),
        onChange: (e) => choose(f, e.target.checked)
      }
    ), fieldLabel(t, f.field)), /* @__PURE__ */ React.createElement("div", { className: "dmh-review-values" }, conflict && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, t("review.baseline")), /* @__PURE__ */ React.createElement("div", { className: "dmh-mono" }, display(f.baseline))), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, t("review.current")), /* @__PURE__ */ React.createElement("div", { className: "dmh-mono" }, display(f.old))), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, t("review.source"), " ", /* @__PURE__ */ React.createElement(ProvenanceBadge, { t, provenance: f.provenance })), /* @__PURE__ */ React.createElement("div", { className: "dmh-mono dmh-new" }, f.new === void 0 ? t("review.clear") : display(f.new)))), /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: "dmh-link",
        disabled: busy,
        onClick: () => {
          void center.lock(diff.route, row.id, f.field, true);
        }
      },
      t("diff.lockField")
    ))));
  }
  function Prices({ center, entry }) {
    const { t, busy, state } = center;
    const { diff } = entry;
    const complete = !state.scope.modelId || state.scope.modelId === diff.scope?.modelId;
    return /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("diff.priceChanges"), " · ", diff.priceChanges.length, " · ", t(diff.priceConfirmation ? "review.toConfirm" : "review.refreshed")), /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("review.unit")), /* @__PURE__ */ React.createElement(List, { t, rows: diff.priceChanges, render: (price) => /* @__PURE__ */ React.createElement("div", { key: price.id, className: "dmh-review-item" }, /* @__PURE__ */ React.createElement("strong", { className: "dmh-mono" }, price.id), price.overridden && /* @__PURE__ */ React.createElement("span", { className: "dmh-badge" }, t("diff.priceOverridden")), /* @__PURE__ */ React.createElement("div", { className: "dmh-mono" }, rates(t, price.old), " → ", rates(t, price.new))) }), diff.priceConfirmation && diff.planId && complete && /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: "dmh-button",
        disabled: busy,
        onClick: () => {
          void center.prices(diff);
        }
      },
      t("sync.confirmPrices"),
      " (",
      diff.priceChanges.length,
      ")"
    ));
  }
  function RouteRows({ center, entry, additions }) {
    const { t, busy } = center;
    const { diff, group } = entry;
    const rows = additions ? entry.additions : entry.changes;
    const fresh = diff.planId && !diff.error;
    const reason = diff.staleReason && (/^HTTP \d+$/.test(diff.staleReason) ? diff.staleReason : t("review.issue." + diff.staleReason));
    return /* @__PURE__ */ React.createElement("section", { className: "dmh-review-route" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement("strong", null, group.name), /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, diff.route), diff.catalog && /* @__PURE__ */ React.createElement("span", { className: "dmh-badge" }, t("sync." + diff.catalog.access))), !fresh && /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: "dmh-button",
        disabled: busy,
        onClick: () => {
          void center.check({ route: diff.route, modelId: center.state.scope.modelId });
        }
      },
      t("diff.recheck")
    )), diff.error ? /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, diffErrorText(t, diff), " ", reason && (diff.fetchedAt ? t("diff.stale", { time: fmtTime(diff.fetchedAt, t), reason }) : t("review.noCache", { reason }))) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, t("time.checked", { time: fmtTime(diff.catalog?.validatedAt, t) }), " · ", t("diff.online", { time: fmtTime(diff.fetchedAt, t) })), !fresh && /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("review.local")), /* @__PURE__ */ React.createElement(List, { t, rows, render: (row) => /* @__PURE__ */ React.createElement(ChangeRow, { key: row.id, center, entry, row }) }), !additions && diff.priceConfirmation && diff.priceChanges.length > 0 && /* @__PURE__ */ React.createElement(Prices, { center, entry })), !additions && diff.catalog?.issues?.length ? /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", { className: "dmh-warn" }, t("review.issues", { count: diff.catalog.issues.length })), /* @__PURE__ */ React.createElement(List, { t, rows: diff.catalog.issues, render: (item, i) => /* @__PURE__ */ React.createElement("div", { key: i, className: "dmh-row" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, item.modelId), t("review.issue." + item.reason), item.detail && /* @__PURE__ */ React.createElement("span", null, t("review.issue." + item.detail))) })) : null);
  }
  function Locks({ center }) {
    const { visible, busy, t, state, status, view } = center;
    const { scope: scope2 } = state;
    const known = new Map(status?.bindings.map((binding) => [binding.route, binding.locked]));
    for (const { diff } of visible) known.set(diff.route, diff.locked);
    const locks = [];
    for (const group of view?.groups ?? []) {
      if (scope2.groupId && group.groupId !== scope2.groupId) continue;
      for (const { routeId: route, source, readOnly } of group.members) {
        if (!source || readOnly || scope2.route && scope2.route !== route) continue;
        for (const id of known.get(route) ?? []) {
          const field = MODEL_FIELDS.find((name) => id.endsWith("/" + name));
          const model = id.slice(0, id.lastIndexOf("/"));
          if (field && (!scope2.modelId || model === scope2.modelId)) locks.push({ route, model, field });
        }
      }
    }
    if (!locks.length) return null;
    return /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("diff.lockedNote", { count: locks.length })), /* @__PURE__ */ React.createElement(List, { t, rows: locks, render: ({ route, model, field }) => /* @__PURE__ */ React.createElement("div", { className: "dmh-row", key: JSON.stringify([route, model, field]) }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, route, " · ", model), fieldLabel(t, field), /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: "dmh-link",
        disabled: busy,
        onClick: () => {
          void center.lock(route, model, field, false);
        }
      },
      t("diff.unlockField")
    )) }));
  }
  function History({ center }) {
    const { t, state, api, reload } = center;
    return /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement("h3", null, t("review.history")), !state.history.length && /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, t("review.noHistory")), /* @__PURE__ */ React.createElement(List, { t, rows: state.history, render: (row) => /* @__PURE__ */ React.createElement("div", { className: "dmh-review-item", key: row.batchId }, /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, fmtTime(row.writtenAt ?? row.createdAt, t), " · ", t("review.origin." + row.origin), " · ", t("review.actions", { count: row.items.length }), " · ", /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, [...new Set(row.items.map((item) => item.routeId))].join(", ")), row.items.some((item) => item.status === "conflict" || item.status === "failed") && /* @__PURE__ */ React.createElement("span", { className: "dmh-warn" }, " · ", t("review.partial")), row.items.every((item) => item.status === "undone") && /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, " · ", t("review.status.undone"))), /* @__PURE__ */ React.createElement(List, { t, rows: row.items, render: (item, i) => /* @__PURE__ */ React.createElement("div", { key: i, className: "dmh-row" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, item.routeId, " · ", item.modelId), item.field === "add" || item.field === "remove" ? t("review.action." + item.field) : fieldLabel(t, item.field), /* @__PURE__ */ React.createElement("span", { className: "dmh-badge" }, t("review.status." + item.status))) }), !row.undoOf && /* @__PURE__ */ React.createElement(
      UndoPreview,
      {
        api,
        t,
        batchId: row.batchId,
        reload,
        completed: !row.items.some((item) => item.status === "applied")
      }
    ))) }));
  }
  function Updates(center) {
    const { t, view, state, store, busy, plans, visible, count: count2, check, apply: apply2 } = center;
    const { scope: scope2 } = state;
    const groups = view?.groups.filter((g) => g.members.some((member) => member.source)) ?? [];
    const active = groups.find((group) => scope2.groupId === group.groupId || group.members.some((member) => member.routeId === scope2.route));
    const missing = (scope2.groupId || scope2.route) && !active;
    const narrowScope = missing || scope2.route && (scope2.modelId || active?.confirmed);
    const changes = visible.filter((row) => row.changes.length || row.diff.error || row.diff.priceConfirmation && row.diff.priceChanges.length || row.diff.catalog?.issues?.length);
    const refreshed = visible.filter((row) => !row.diff.priceConfirmation && row.diff.priceChanges.length);
    const news = visible.filter((row) => row.additions.length);
    const selection = plans.flatMap((p) => p.selection.map((item) => ({ ...item, route: p.route })));
    const hasPending = issueCount(visible) > 0 || center.unsubmitted.length > 0;
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-review", "aria-busy": busy }, /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t(view?.enabled ? "review.on" : "review.off", { hours: view?.intervalHours ?? 24 })), /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("review.scopeHint"))), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement(
      "select",
      {
        className: "dmh-select",
        "aria-label": t("review.scope"),
        value: narrowScope ? "current" : active?.groupId ?? "",
        disabled: busy,
        onChange: (e) => {
          const group = groups.find((g) => g.groupId === e.target.value);
          store.patch({ scope: group ? scope(group) : {}, error: void 0, batch: void 0, notice: void 0 });
        }
      },
      /* @__PURE__ */ React.createElement("option", { value: "" }, t("review.all")),
      narrowScope && /* @__PURE__ */ React.createElement("option", { disabled: true, value: "current" }, scope2.route ?? scope2.groupId, " ", scope2.modelId),
      groups.map((group) => /* @__PURE__ */ React.createElement("option", { key: group.groupId, value: group.groupId }, group.name, " · ", group.members[0]?.routeId))
    ), /* @__PURE__ */ React.createElement(Button, { primary: true, disabled: busy || !groups.length || !!missing, onClick: () => {
      void check(scope2);
    } }, t(!active ? "footer.checkAll" : scope2.modelId || scope2.route ? "diff.recheck" : "sync.check")))), (scope2.route || scope2.groupId) && /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, scope2.route, " ", scope2.modelId), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-link", disabled: busy, onClick: () => store.patch({ scope: {} }) }, t("review.showAll", { count: count2 }))), /* @__PURE__ */ React.createElement("div", { role: "status" }, (busy || state.loading) && /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, t("busy")), state.error && /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, errorText(t, state.error)), state.readError && /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, errorText(t, state.readError), " ", /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-link", disabled: busy, onClick: () => {
      void store.read();
    } }, t("retry"))), state.notice && /* @__PURE__ */ React.createElement(Banner, { kind: "ok" }, t(state.notice.key, { count: state.notice.count ?? 0 })), state.batch && /* @__PURE__ */ React.createElement(Results, { t, batch: state.batch }), !state.loading && !busy && center.unsubmitted.map((item) => /* @__PURE__ */ React.createElement(Banner, { key: item.route, kind: "warn" }, t("review.unsubmitted", { route: item.route, count: item.count }), " ", /* @__PURE__ */ React.createElement(Button, { onClick: () => {
      void check({ route: item.route });
    } }, t("diff.recheck"))))), !state.loading && !busy && !state.readError && !state.error && !hasPending && /* @__PURE__ */ React.createElement("div", { className: "dmh-review-empty" }, t(!groups.length || missing ? "review.noBinding" : visible.length ? "diff.empty" : "review.notChecked"), visible.length > 0 && /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, visible.map(({ diff }) => /* @__PURE__ */ React.createElement("div", { key: diff.route }, diff.route, " · ", t("time.checked", { time: fmtTime(diff.catalog?.validatedAt, t) }))))), changes.length > 0 && /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement("h3", null, t("review.required")), changes.some((entry) => entry.changes.length) && /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("review.hint")), changes.map((entry) => /* @__PURE__ */ React.createElement(RouteRows, { key: JSON.stringify([entry.diff.route, entry.diff.planId]), center, entry }))), /* @__PURE__ */ React.createElement(Locks, { center }), news.length > 0 && /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement("h3", null, t("review.new")), news.map((entry) => /* @__PURE__ */ React.createElement(RouteRows, { key: JSON.stringify([entry.diff.route, entry.diff.planId]), center, entry, additions: true }))), visible.some((entry) => entry.diff.planId && (entry.changes.length || entry.additions.length)) && /* @__PURE__ */ React.createElement("div", { className: "dmh-review-apply" }, selection.length > 0 && /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("review.scopeApply", { count: selection.length, routes: plans.length })), /* @__PURE__ */ React.createElement(List, { t, rows: selection, render: (item, i) => /* @__PURE__ */ React.createElement("div", { key: i, className: "dmh-row" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, item.route, " · ", item.id), item.fields?.map((field) => fieldLabel(t, field)).join(", ") ?? t("review.action." + item.mode)) })), /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement(Button, { primary: true, disabled: busy || !selection.length, onClick: () => {
      void apply2();
    } }, t("diff.apply"), " (", selection.length, ")"), /* @__PURE__ */ React.createElement(Button, { disabled: busy, onClick: () => store.patch({ decisions: recommendAll(state.decisions, visible, true) }) }, t("review.recommend")), /* @__PURE__ */ React.createElement(Button, { disabled: busy || !selection.length, onClick: () => store.patch({ decisions: recommendAll(state.decisions, visible, false) }) }, t("diff.unselectAll")), selection.some((row) => row.mode === "remove") && /* @__PURE__ */ React.createElement("span", { className: "dmh-warn" }, t("review.deleting", {
      count: selection.filter((row) => row.mode === "remove").length
    })))), refreshed.map((entry) => /* @__PURE__ */ React.createElement("div", { key: entry.diff.route, className: "dmh-row" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, entry.diff.route), /* @__PURE__ */ React.createElement(Prices, { center, entry }))), /* @__PURE__ */ React.createElement(History, { center }));
  }

  // src/client/Footer.tsx
  function Manage({ api, t, open, route }) {
    const [state, set] = React.useState("closed");
    return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Button, { onClick: () => set(state === "inline" ? "closed" : open(route) ? "opened" : "inline") }, t(state === "inline" ? "cancel" : "app.manage")), state === "opened" && /* @__PURE__ */ React.createElement("small", { role: "status" }, t("app.opened")), state === "inline" && /* @__PURE__ */ React.createElement(Application, { api, t, route }));
  }
  function Footer(props) {
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-panel dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("b", null, props.t("title")), /* @__PURE__ */ React.createElement(Manage, { ...props }));
  }

  // src/client/Wizards.tsx
  function initialGroups(plan) {
    const map = /* @__PURE__ */ new Map();
    for (const group of plan.groups) {
      map.set(`${group.api}\0${group.baseURL}`, {
        selected: true,
        routeId: group.suggestedId,
        displayName: group.suggestedName,
        autoInclude: group.autoIncludeNew,
        modelIds: new Set(group.models.map((model) => model.id)),
        search: ""
      });
    }
    return map;
  }
  function CloneWizard(props) {
    const { plan, api, t, isOpenRouter, onSource, onCancel, onDone } = props;
    const [copyKey, setCopyKey] = React.useState(false);
    const [groups, setGroups] = React.useState(() => initialGroups(plan));
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState(void 0);
    const update = (key, apply2) => {
      setGroups((previous) => {
        const next = new Map(previous);
        const current2 = next.get(key);
        if (current2 !== void 0) next.set(key, apply2(current2));
        return next;
      });
    };
    const confirm = async () => {
      const chosen2 = [];
      for (const group of plan.groups) {
        const state = groups.get(`${group.api}\0${group.baseURL}`);
        if (state === void 0 || !state.selected) continue;
        chosen2.push({
          api: group.api,
          baseURL: group.baseURL,
          routeId: state.routeId.trim(),
          displayName: state.displayName.trim(),
          autoIncludeNew: state.autoInclude,
          modelIds: group.models.filter((model) => state.modelIds.has(model.id)).map((model) => model.id)
        });
      }
      if (chosen2.length === 0) {
        setError(t("clone.noSelection"));
        return;
      }
      setBusy(true);
      setError(void 0);
      const result = await api.call("clone.apply", { planId: plan.planId, copyKey, provider: plan.provider, source: plan.source, groups: chosen2 });
      setBusy(false);
      if (result.ok) onDone(result.value);
      else setError(errorText(t, result.error));
    };
    const groupCard = (group) => {
      const key = `${group.api}\0${group.baseURL}`;
      const state = groups.get(key);
      if (state === void 0) return /* @__PURE__ */ React.createElement("div", { key });
      const search2 = state.search.trim().toLowerCase();
      const models = group.models.filter((model) => search2.length === 0 || model.id.toLowerCase().includes(search2));
      const toggleAll = (checked) => {
        update(key, (current2) => ({ ...current2, modelIds: checked ? new Set(models.map((model) => model.id)) : /* @__PURE__ */ new Set() }));
      };
      return /* @__PURE__ */ React.createElement("div", { className: "dmh-group", key }, /* @__PURE__ */ React.createElement("label", { className: "dmh-check" }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: state.selected, onChange: (event) => update(key, (current2) => ({ ...current2, selected: event.target.checked })) }), /* @__PURE__ */ React.createElement("span", { className: "dmh-sub" }, t("clone.groupSelect")), /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, group.api), /* @__PURE__ */ React.createElement("span", { className: "dmh-muted dmh-mono" }, group.baseURL), /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, t("clone.models", { count: group.models.length }))), group.withheldCompat > 0 ? /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("clone.withheld", { count: group.withheldCompat })) : null, group.templateOnly > 0 ? /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("clone.templateOnly", { count: group.templateOnly })) : null, group.noTemplate > 0 ? /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("clone.noTemplate", { count: group.noTemplate })) : null, state.selected ? /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "dmh-row", style: { marginTop: 6 } }, /* @__PURE__ */ React.createElement("label", { className: "dmh-hint" }, t("clone.routeId"), /* @__PURE__ */ React.createElement("input", { className: "dmh-input dmh-mono", value: state.routeId, onChange: (event) => update(key, (current2) => ({ ...current2, routeId: event.target.value })) })), /* @__PURE__ */ React.createElement("label", { className: "dmh-hint" }, t("clone.displayName"), /* @__PURE__ */ React.createElement("input", { className: "dmh-input", value: state.displayName, onChange: (event) => update(key, (current2) => ({ ...current2, displayName: event.target.value })) })), /* @__PURE__ */ React.createElement("label", { className: "dmh-check", title: t("card.autoIncludeHint") }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: state.autoInclude, onChange: (event) => update(key, (current2) => ({ ...current2, autoInclude: event.target.checked })) }), /* @__PURE__ */ React.createElement("span", { className: "dmh-hint" }, t("clone.autoInclude")))), /* @__PURE__ */ React.createElement("div", { className: "dmh-row", style: { marginTop: 6 } }, /* @__PURE__ */ React.createElement("input", { className: "dmh-input", placeholder: t("clone.search"), value: state.search, onChange: (event) => update(key, (current2) => ({ ...current2, search: event.target.value })) }), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", onClick: () => toggleAll(true) }, t("clone.selectAll")), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", onClick: () => toggleAll(false) }, t("clone.selectNone")), /* @__PURE__ */ React.createElement("span", { className: "dmh-hint" }, t("clone.models", { count: state.modelIds.size }))), /* @__PURE__ */ React.createElement("ul", { className: "dmh-list dmh-scroll" }, models.map((model) => /* @__PURE__ */ React.createElement("li", { key: model.id }, /* @__PURE__ */ React.createElement(
        "input",
        {
          type: "checkbox",
          checked: state.modelIds.has(model.id),
          onChange: (event) => {
            update(key, (current2) => {
              const modelIds = new Set(current2.modelIds);
              if (event.target.checked) modelIds.add(model.id);
              else modelIds.delete(model.id);
              return { ...current2, modelIds };
            });
          }
        }
      ), /* @__PURE__ */ React.createElement("span", { className: "dmh-mono" }, model.id), model.fields.name === void 0 ? null : /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, model.fields.name), model.templateOnly ? /* @__PURE__ */ React.createElement("span", { className: "dmh-badge dmh-badge-warn" }, t("clone.templateOnlyBadge")) : null, !model.inTemplate ? /* @__PURE__ */ React.createElement("span", { className: "dmh-badge dmh-badge-warn" }, t("clone.inferredBadge")) : null)))) : null);
    };
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-group", "data-dmh-wizard": "clone" }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-title" }, t("clone.title", { provider: plan.provider })), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", onClick: onCancel }, t("cancel"))), /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, t("clone.source", { source: plan.source.kind === "openrouter" ? t("source.openrouter") : `${t("source.models-dev")} · ${plan.source.provider}${plan.sourceName === void 0 ? "" : ` (${plan.sourceName})`}` })), plan.templateVersion === void 0 ? null : /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, t("clone.templateVersion", { version: plan.templateVersion })), plan.online ? null : /* @__PURE__ */ React.createElement(Banner, { kind: "warn" }, t("clone.stale", { time: fmtTime(plan.fetchedAt, t), reason: plan.staleReason ?? "" })), isOpenRouter ? /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", onClick: () => onSource({ kind: "models-dev", provider: plan.provider }) }, t("source.models-dev")), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", onClick: () => onSource({ kind: "openrouter" }) }, t("source.openrouter"))) : null, /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("clone.hint")), plan.groups.map(groupCard), /* @__PURE__ */ React.createElement("label", { className: "dmh-check" }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: copyKey, onChange: (e) => setCopyKey(e.target.checked) }), t("clone.copyKey")), error === void 0 ? null : /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, t("error", { message: error })), /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-button-primary", disabled: busy, onClick: () => {
      void confirm();
    } }, busy ? t("clone.applying") : t("clone.confirm")), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", disabled: busy, onClick: onCancel }, t("cancel"))));
  }
  function BindPanel(props) {
    const { options, api, t, onCancel, onBound } = props;
    const [sourceIndex, setSourceIndex] = React.useState(0);
    const [templateIndex, setTemplateIndex] = React.useState(0);
    const [busy, setBusy] = React.useState(false);
    const [error, setError] = React.useState(void 0);
    const source = options.sources[sourceIndex];
    const template = options.templates[templateIndex];
    const bind = async () => {
      if (source === void 0) {
        setError(t("bind.noSources"));
        return;
      }
      if (template === void 0) {
        setError(t("bind.noTemplates"));
        return;
      }
      setBusy(true);
      setError(void 0);
      const result = await api.call("binding.bind", {
        route: options.route,
        option: { source: source.source, template, api: options.api, baseURL: options.baseURL }
      });
      setBusy(false);
      if (result.ok) onBound(result.value.diff);
      else setError(errorText(t, result.error));
    };
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-group", "data-dmh-wizard": "bind" }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-title" }, t("bind.title")), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", onClick: onCancel }, t("cancel"))), /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("bind.hint")), /* @__PURE__ */ React.createElement("div", { className: "dmh-row", style: { marginTop: 6 } }, /* @__PURE__ */ React.createElement("label", { className: "dmh-hint" }, t("bind.source"), /* @__PURE__ */ React.createElement("select", { className: "dmh-select", value: sourceIndex, onChange: (event) => setSourceIndex(Number(event.target.value)) }, options.sources.map((candidate, index) => /* @__PURE__ */ React.createElement("option", { key: `${candidate.source.kind}:${candidate.source.kind === "openrouter" ? "" : candidate.source.provider}`, value: index }, `${candidate.label} (${candidate.modelCount})`)))), /* @__PURE__ */ React.createElement("label", { className: "dmh-hint" }, t("bind.template"), /* @__PURE__ */ React.createElement("select", { className: "dmh-select", value: templateIndex, onChange: (event) => setTemplateIndex(Number(event.target.value)) }, options.templates.map((candidate, index) => /* @__PURE__ */ React.createElement("option", { key: candidate, value: index }, candidate))))), options.sources.length === 0 ? /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, t("bind.noSources")) : null, options.templates.length === 0 ? /* @__PURE__ */ React.createElement(Banner, { kind: "warn" }, t("bind.noTemplates")) : null, error === void 0 ? null : /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, t("error", { message: error })), /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-button-primary", disabled: busy || options.sources.length === 0 || options.templates.length === 0, onClick: () => {
      void bind();
    } }, busy ? t("busy") : t("bind.confirm")), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", disabled: busy, onClick: onCancel }, t("cancel"))));
  }

  // src/client/Prices.tsx
  function draftOf(price) {
    return {
      input: price === void 0 ? "" : String(price.input),
      output: price === void 0 ? "" : String(price.output),
      cacheRead: price?.cacheRead === void 0 ? "" : String(price.cacheRead),
      cacheWrite: price?.cacheWrite === void 0 ? "" : String(price.cacheWrite)
    };
  }
  function parseField(value) {
    const text = value.trim();
    if (text.length === 0) return void 0;
    const number = Number(text);
    return Number.isFinite(number) && number >= 0 ? number : void 0;
  }
  function priceText(price, t) {
    if (price === void 0) return "—";
    const cacheRead = price.cacheRead ?? price.input;
    const cacheWrite = price.cacheWrite ?? price.input;
    return t("prices.summary", {
      input: String(price.input),
      output: String(price.output),
      cacheRead: String(cacheRead),
      cacheWrite: String(cacheWrite)
    });
  }
  function sourceLabel2(t, source) {
    return t(`prices.source.${source}`);
  }
  function tierText(price) {
    if (price?.tiers === void 0 || price.tiers.length === 0) return void 0;
    return price.tiers.map((tier) => `>${tier.inputTokensAbove}: ${tier.input}/${tier.output}`).join(" · ");
  }
  function PriceTable(props) {
    const { route, api, t } = props;
    const prices = usePriceTable(api);
    const [open, setOpen] = React.useState(false);
    const [editing, setEditing] = React.useState(void 0);
    const [draft, setDraft] = React.useState({ input: "", output: "", cacheRead: "", cacheWrite: "" });
    const [busy, setBusy] = React.useState(void 0);
    const [error, setError] = React.useState(void 0);
    const [note, setNote] = React.useState(void 0);
    const table = prices.table?.routes.find((row) => row.route === route);
    if (table === void 0) {
      if (prices.status !== "error" || prices.error === void 0) return null;
      return /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, errorText(t, prices.error), " ", /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-link", onClick: () => {
        void loadPrices(api, true);
      } }, t("retry")));
    }
    const startEdit = (model) => {
      setEditing(model.id);
      setDraft(draftOf(model.price));
      setError(void 0);
      setNote(void 0);
    };
    const save = async (model, clear) => {
      setBusy(model.id);
      setError(void 0);
      let price = null;
      if (!clear) {
        const input = parseField(draft.input);
        const output = parseField(draft.output);
        if (input === void 0 || output === void 0) {
          setBusy(void 0);
          setError(t("prices.invalid"));
          return;
        }
        price = { input, output };
        if (model.price?.tiers !== void 0) price.tiers = model.price.tiers;
        const cacheRead = parseField(draft.cacheRead);
        const cacheWrite = parseField(draft.cacheWrite);
        if (draft.cacheRead.trim().length > 0 && cacheRead === void 0) {
          setBusy(void 0);
          setError(t("prices.invalid"));
          return;
        }
        if (draft.cacheWrite.trim().length > 0 && cacheWrite === void 0) {
          setBusy(void 0);
          setError(t("prices.invalid"));
          return;
        }
        if (cacheRead !== void 0) price.cacheRead = cacheRead;
        if (cacheWrite !== void 0) price.cacheWrite = cacheWrite;
      }
      const result = await savePriceOverride(api, route, model.id, price);
      setBusy(void 0);
      if (!result.ok) {
        setError(errorText(t, result.error));
        return;
      }
      setEditing(void 0);
      void props.onChanged?.();
      setNote(clear ? t("prices.resetDone", { model: model.id }) : t("prices.saved", { model: model.id }));
    };
    const priced = table.models.filter((model) => model.price !== void 0).length;
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-prices" }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-link", onClick: () => setOpen((value) => !value), "aria-expanded": open }, open ? t("prices.hide") : t("prices.show", { priced, total: table.models.length })), /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, table.fetchedAt === void 0 ? t("prices.noSnapshot") : t("prices.fetched", { time: fmtTime(table.fetchedAt, t) }), table.online === false ? ` · ${t("prices.stale")}` : "")), note === void 0 ? null : /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, note), !open ? null : /* @__PURE__ */ React.createElement("div", { className: "dmh-price-list" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("prices.hint")), table.models.map((model) => /* @__PURE__ */ React.createElement("div", { key: model.id, className: "dmh-price-row" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-price-main" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono dmh-price-model" }, model.id), /* @__PURE__ */ React.createElement("span", { className: "dmh-price-nums", title: tierText(model.price) }, priceText(model.price, t)), tierText(model.price) === void 0 ? null : /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, t("prices.tiers", { tiers: tierText(model.price) ?? "" })), /* @__PURE__ */ React.createElement("span", { className: `dmh-badge${model.source === "override" ? " dmh-badge-ok" : model.source === "none" ? " dmh-badge-err" : ""}` }, sourceLabel2(t, model.source)), model.source === "override" && model.fetchedAt !== void 0 ? /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, t("prices.sourceSnapshotAt", { time: fmtTime(model.fetchedAt, t) })) : null, model.staleReason === void 0 ? null : /* @__PURE__ */ React.createElement("span", { className: "dmh-warn", title: model.staleReason }, t("prices.stale"))), editing === model.id ? /* @__PURE__ */ React.createElement("div", { className: "dmh-price-edit" }, ["input", "output", "cacheRead", "cacheWrite"].map((field) => /* @__PURE__ */ React.createElement("label", { key: field, className: "dmh-price-field" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, t(`prices.${field}`)), /* @__PURE__ */ React.createElement(
      "input",
      {
        className: "dmh-input dmh-price-input",
        type: "number",
        min: "0",
        step: "any",
        value: draft[field],
        placeholder: field === "input" || field === "output" ? "0" : t("prices.optional"),
        onChange: (event) => setDraft({ ...draft, [field]: event.target.value })
      }
    ))), error === void 0 ? null : /* @__PURE__ */ React.createElement("div", { className: "dmh-banner dmh-banner-err" }, error), /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-button-primary", disabled: busy !== void 0, onClick: () => {
      void save(model, false);
    } }, busy === model.id ? t("busy") : t("prices.save")), model.source === "override" ? /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", disabled: busy !== void 0, onClick: () => {
      void save(model, true);
    } }, t("prices.reset")) : null, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", disabled: busy !== void 0, onClick: () => setEditing(void 0) }, t("cancel")))) : /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-price-edit-button", onClick: () => startEdit(model) }, t("prices.edit"))))));
  }

  // src/client/Card.tsx
  function Card(props) {
    const { t, api, provider } = props;
    const { status } = useStatus(api);
    const route = status?.routes.find((r) => r.id === provider.provider);
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-panel", "data-dmh-card": provider.provider }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, t("title"), " · ", route?.binding ? sourceLabel(t, route.binding.source) : t("app.unmanaged")), /* @__PURE__ */ React.createElement(Manage, { ...props, route: provider.provider })), !!route?.sharedKeyWith?.length && /* @__PURE__ */ React.createElement(Banner, { kind: "warn" }, t(
      route.declared ? "card.sharedKeyWarn" : "card.deleteKeyWarn",
      { key: route.apiKeyEnv ?? "?", others: route.sharedKeyWith.join(", ") }
    )));
  }
  function RouteControls(props) {
    const { provider, t, api } = props;
    const { status, error, reload, busy: statusBusy } = useStatus(api);
    const [state, setState] = React.useState({ kind: "none" });
    const [busy, setBusy] = React.useState(void 0);
    const [actionError, setActionError] = React.useState(void 0);
    const [cloneResult, setCloneResult] = React.useState(void 0);
    const [keyMessage, setKeyMessage] = React.useState(void 0);
    const [confirmUnbind, setConfirmUnbind] = React.useState(false);
    const route = status?.routes.find((row) => row.id === provider.provider);
    const binding = status?.bindings.find((row) => row.route === provider.provider);
    const declared = route?.declared ?? provider.declared === true;
    const startClone = async (source) => {
      setBusy("plan");
      setActionError(void 0);
      setCloneResult(void 0);
      const result = await api.call("clone.plan", { provider: provider.provider, ...source === void 0 ? {} : { source } });
      setBusy(void 0);
      if (result.ok) setState({ kind: "clone", clone: result.value });
      else setActionError(errorText(t, result.error));
    };
    const startBind = async () => {
      setBusy("bind-options");
      setActionError(void 0);
      const result = await api.call("bind.options", { route: provider.provider });
      setBusy(void 0);
      if (result.ok) setState({ kind: "bind", bind: result.value });
      else setActionError(errorText(t, result.error));
    };
    const unbind = async () => {
      setBusy("unbind");
      const result = await api.call("binding.unbind", { ...props.version, route: provider.provider });
      setBusy(void 0);
      setConfirmUnbind(false);
      if (!result.ok) {
        setActionError(errorText(t, result.error));
        return;
      }
      setState({ kind: "none" });
      await refreshLists();
    };
    const splitKey = async () => {
      setBusy("split");
      setActionError(void 0);
      setKeyMessage(void 0);
      const result = await api.call("route.separateKey", { ...props.version, route: provider.provider });
      setBusy(void 0);
      if (result.ok) {
        setKeyMessage(t("card.splitKeyDone", { ref: result.value.ref }));
        await refreshLists();
      } else {
        setActionError(errorText(t, result.error));
      }
    };
    const setAutoInclude = async (next) => {
      setBusy("auto-include");
      setActionError(void 0);
      const result = await api.call("binding.setAutoInclude", { ...props.version, route: provider.provider, autoIncludeNew: next });
      setBusy(void 0);
      if (result.ok) await refreshLists();
      else setActionError(errorText(t, result.error));
    };
    const refreshLists = async () => {
      await props.changed();
      await loadPrices(api, true);
    };
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-panel", "data-dmh-card": provider.provider }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-title" }, provider.displayName), /* @__PURE__ */ React.createElement("span", { className: "dmh-badge" }, declared ? t("card.declared") : t("card.builtin")), /* @__PURE__ */ React.createElement("span", { className: "dmh-muted" }, provider.provider)), route === void 0 ? null : /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, !declared && binding === void 0 ? /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-button-primary", disabled: busy !== void 0, onClick: () => {
      void startClone();
    } }, busy === "plan" ? t("busy") : t("card.clone")) : null, route.canBind && binding === void 0 ? /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-button-primary", disabled: busy !== void 0, onClick: () => {
      void startBind();
    } }, busy === "bind-options" ? t("busy") : t("card.bind")) : null, binding !== void 0 ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-button-danger", disabled: busy !== void 0, onClick: () => setConfirmUnbind(true) }, t("card.unbind"))) : null)), error === void 0 ? null : /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, errorText(t, error), " ", /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", disabled: busy !== void 0, onClick: () => {
      void reload();
    } }, t("retry"))), status === void 0 && error === void 0 && statusBusy ? /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("busy")) : null, actionError === void 0 ? null : /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, t("error", { message: actionError })), !declared && route !== void 0 && route.sharedKeyWith !== void 0 && route.sharedKeyWith.length > 0 ? /* @__PURE__ */ React.createElement(Banner, { kind: "warn" }, t("card.deleteKeyWarn", { key: route.apiKeyEnv ?? "?" })) : null, declared && route?.apiKeyEnv !== void 0 && route.apiKeyEnv !== deriveKeyRef(provider.provider) && (route.sharedKeyWith?.length ?? 0) > 0 ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(Banner, { kind: "warn" }, t("card.sharedKeyWarn", { key: route.apiKeyEnv, others: (route.sharedKeyWith ?? []).join(", ") })), /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", disabled: busy !== void 0, onClick: () => {
      void splitKey();
    } }, busy === "split" ? t("card.splittingKey") : t("card.splitKey")))) : null, keyMessage === void 0 ? null : /* @__PURE__ */ React.createElement(Banner, { kind: "ok" }, keyMessage), status?.defaultSelection?.provider === provider.provider ? /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("card.defaultNote")) : null, binding === void 0 ? null : /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, t("card.boundTo", { source: sourceLabel(t, binding.source), template: binding.template })), /* @__PURE__ */ React.createElement("div", { className: "dmh-muted" }, binding.lastSync === void 0 ? t("time.never") : t("time.lastSync", { time: fmtTime(binding.lastSync, t) }), binding.locked.length > 0 ? ` · ${t("card.lockedCount", { count: binding.locked.length })}` : ""), /* @__PURE__ */ React.createElement("label", { className: "dmh-check", title: t("card.autoIncludeHint") }, /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "checkbox",
        checked: binding.autoIncludeNew,
        disabled: busy !== void 0,
        onChange: (event) => {
          void setAutoInclude(event.target.checked);
        }
      }
    ), /* @__PURE__ */ React.createElement("span", { className: "dmh-hint" }, t("card.autoInclude")))), confirmUnbind ? /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-warn" }, t("card.unbindConfirm")), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-button-danger", disabled: busy !== void 0, onClick: () => {
      void unbind();
    } }, t("card.unbind")), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button", onClick: () => setConfirmUnbind(false) }, t("cancel"))) : null, /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("app.customPrice")), /* @__PURE__ */ React.createElement("p", { className: "dmh-hint" }, t("app.customHint")), /* @__PURE__ */ React.createElement(PriceTable, { route: provider.provider, api, t, onChanged: props.changed })), state.kind === "clone" && state.clone !== void 0 ? /* @__PURE__ */ React.createElement(
      CloneWizard,
      {
        plan: state.clone,
        api,
        t,
        isOpenRouter: provider.provider === "openrouter",
        onSource: (source) => {
          void startClone(source);
        },
        onCancel: () => setState({ kind: "none" }),
        onDone: (result) => {
          setCloneResult(result);
          setState({ kind: "none" });
          void refreshLists();
        }
      }
    ) : null, cloneResult === void 0 ? null : /* @__PURE__ */ React.createElement("div", { className: "dmh-group" }, cloneResult.warnings.includes("binding-failed") && /* @__PURE__ */ React.createElement(Banner, { kind: "warn" }, t("clone.unbound")), /* @__PURE__ */ React.createElement(Banner, { kind: "ok" }, t("clone.done", { routes: cloneResult.routes.join(", ") })), cloneResult.keys === void 0 ? null : cloneResult.keys.map((key) => key.status === "copied" ? /* @__PURE__ */ React.createElement("div", { key: key.route, className: "dmh-muted" }, t("clone.keyCopied", { routes: key.route })) : /* @__PURE__ */ React.createElement(Banner, { key: key.route, kind: "warn" }, t("clone.keyPending", { routes: key.route, ref: key.ref }))), cloneResult.defaultSuggestion === void 0 ? null : /* @__PURE__ */ React.createElement(DefaultSuggestion, { api, t, suggestion: cloneResult.defaultSuggestion })), state.kind === "bind" && state.bind !== void 0 ? /* @__PURE__ */ React.createElement(
      BindPanel,
      {
        options: state.bind,
        api,
        t,
        onCancel: () => setState({ kind: "none" }),
        onBound: (diff) => {
          setState({ kind: "none" });
          props.onBound(diff);
          void refreshLists();
        }
      }
    ) : null);
  }
  function DefaultSuggestion(props) {
    const { api, t, suggestion } = props;
    const [busy, setBusy] = React.useState(false);
    const [done, setDone] = React.useState(false);
    const [error, setError] = React.useState(void 0);
    const use = async () => {
      setBusy(true);
      const result = await api.call("defaultModel.use", suggestion);
      setBusy(false);
      if (result.ok) setDone(true);
      else setError(errorText(t, result.error));
    };
    if (done) return /* @__PURE__ */ React.createElement(Banner, { kind: "ok" }, t("clone.switchDefault"));
    return /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("clone.defaultPrompt", { model: suggestion.model, provider: suggestion.provider })), /* @__PURE__ */ React.createElement("div", { className: "dmh-actions" }, /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-button dmh-button-primary", disabled: busy, onClick: () => {
      void use();
    } }, t("clone.switchDefault"))), error === void 0 ? null : /* @__PURE__ */ React.createElement(Banner, { kind: "err" }, t("error", { message: error })));
  }

  // src/client/Management.tsx
  function policyKey(policy) {
    const { mode, additions, vendor, family, capability, fields } = policy;
    return JSON.stringify([mode, additions, vendor, family, capability, Object.entries(fields ?? {}).sort()]);
  }
  function PolicyForm(p) {
    const { api, group, t, view, busy } = p;
    const [draft, set] = React.useState(p.initial ?? group.policy);
    const [original, baseline] = React.useState(group.policy);
    const [saved, done] = React.useState(false);
    const changed = policyKey(original) !== policyKey(group.policy);
    const filtered = draft.mode === "follow" || draft.mode === "subscribe";
    const update = (next) => {
      done(false);
      set({ ...draft, ...next });
    };
    const valid = draft.mode !== "subscribe" || draft.vendor?.trim() || draft.family?.trim() || draft.capability;
    const submit = async () => {
      const policy = { ...draft, vendor: draft.vendor?.trim() || void 0, family: draft.family?.trim() || void 0 };
      if (!filtered) {
        delete policy.vendor;
        delete policy.family;
        delete policy.capability;
        delete policy.additions;
      }
      if (await p.save(() => api.call("groups.policy", { ...target(p), policy }))) {
        baseline(policy);
        done(true);
      }
    };
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-stack" }, /* @__PURE__ */ React.createElement("label", { className: "dmh-line" }, t("sync.policy", { name: group.name }), /* @__PURE__ */ React.createElement(
      "select",
      {
        className: "dmh-select",
        value: draft.mode,
        onChange: (e) => update({ mode: e.target.value })
      },
      ["manual", "maintain", "subscribe", "follow"].map((v) => /* @__PURE__ */ React.createElement("option", { key: v, value: v }, t("sync." + v)))
    )), !view.enabled && draft.mode !== "manual" && /* @__PURE__ */ React.createElement(Banner, { kind: "warn" }, t("app.paused")), filtered && /* @__PURE__ */ React.createElement("div", { className: "dmh-stack" }, /* @__PURE__ */ React.createElement("p", { className: "dmh-hint" }, t("app.match")), ["vendor", "family"].map((key) => /* @__PURE__ */ React.createElement("label", { className: "dmh-line", key }, t("app." + key), /* @__PURE__ */ React.createElement("input", { className: "dmh-input", maxLength: 500, value: draft[key] ?? "", onChange: (e) => update({ [key]: e.target.value }) }))), /* @__PURE__ */ React.createElement("label", { className: "dmh-line" }, t("app.capability"), /* @__PURE__ */ React.createElement(
      "select",
      {
        className: "dmh-select",
        value: draft.capability ?? "",
        onChange: (e) => update({ capability: e.target.value || void 0 })
      },
      ["", "image", "reasoning"].map((v) => /* @__PURE__ */ React.createElement("option", { key: v, value: v }, t("app." + (v || "all"))))
    )), /* @__PURE__ */ React.createElement("label", { className: "dmh-check" }, /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "checkbox",
        checked: draft.additions === "add",
        onChange: (e) => update({ additions: e.target.checked ? "add" : "notify" })
      }
    ), t("app.autoAdd"))), /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("app.rules")), /* @__PURE__ */ React.createElement("p", { className: "dmh-hint" }, t("app.guard")), [...MODEL_FIELDS, "price", "shrink", "missing"].map((field) => {
      const label = ["price", "shrink", "missing"].includes(field) ? t("app." + field) : t("field." + field);
      const def = ["name", "contextWindow", "maxTokens", "price"].includes(field) ? "auto" : "confirm";
      return /* @__PURE__ */ React.createElement("label", { className: "dmh-line", key: field }, label, /* @__PURE__ */ React.createElement("select", { className: "dmh-select", value: draft.fields?.[field] ?? "", onChange: (e) => {
        const fields = { ...draft.fields };
        if (e.target.value) fields[field] = e.target.value;
        else delete fields[field];
        update({ fields });
      } }, /* @__PURE__ */ React.createElement("option", { value: "" }, t("app.default", { value: t("app." + def) })), ["auto", "confirm", "ignore"].filter((v) => field !== "missing" || v !== "auto" || draft.fields?.missing === "auto").map((v) => /* @__PURE__ */ React.createElement("option", { key: v, value: v }, t("app." + v)))));
    })), changed && /* @__PURE__ */ React.createElement(Banner, { kind: "warn" }, t("app.modified")), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement(Button, { primary: true, disabled: busy || !valid || changed, onClick: submit }, t("app.save")), /* @__PURE__ */ React.createElement(Button, { disabled: busy, onClick: () => {
      baseline(group.policy);
      set(group.policy);
      done(false);
    } }, t("app.reset")), saved && !changed && /* @__PURE__ */ React.createElement("span", { role: "status", className: "dmh-ok" }, t("app.saved"))), /* @__PURE__ */ React.createElement(Access, { ...p }), group.ignores.length > 0 && /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("app.ignoredRules", { n: group.ignores.length })), group.ignores.map((rule, i) => /* @__PURE__ */ React.createElement("div", { key: i, className: "dmh-line" }, /* @__PURE__ */ React.createElement("span", null, rule.routeId, " · ", t("app." + rule.kind), " · ", rule.value), /* @__PURE__ */ React.createElement(Button, { disabled: busy, onClick: () => p.save(() => api.call("groups.ignore", {
      ...target(p),
      rule,
      restore: true
    })) }, t("app.restore"))))));
  }
  function Access(p) {
    const { api, group, t } = p;
    const [access, select] = React.useState(group.access);
    if (!group.go) return /* @__PURE__ */ React.createElement("div", { className: "dmh-hint" }, t("sync.binding"), " · ", sources(group));
    return /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("sync.access"), " · ", t("sync." + group.access)), /* @__PURE__ */ React.createElement("p", null, t("sync.authorize")), /* @__PURE__ */ React.createElement("p", { className: "dmh-warn" }, t("app.resetRules")), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement("select", { className: "dmh-select", "aria-label": t("sync.access"), value: access, onChange: (e) => select(e.target.value) }, ["binding", "go-public", "go-account"].map((v) => /* @__PURE__ */ React.createElement("option", { key: v, value: v }, t("sync." + v)))), /* @__PURE__ */ React.createElement(Button, { disabled: p.busy || group.access === access, onClick: () => p.save(() => api.call("groups.authorize", { ...target(p), access, confirm: true })) }, t("app.confirmAccess"))));
  }
  function sources(group) {
    if (group.access !== "binding") return "opencode.ai";
    return [...new Set(group.members.flatMap((m) => !m.source ? [] : m.source.kind === "openrouter" ? ["OpenRouter"] : ["models.dev"]))].join(", ");
  }
  function Settings(p) {
    const { t, api, busy, view } = p;
    const [interval, set] = React.useState();
    const [selected2, select] = React.useState("");
    const groups = view.groups.filter((g) => g.confirmed && g.members.some((m) => m.source && !m.readOnly));
    const group = groups.find((g) => g.groupId === selected2) ?? groups[0];
    const hours = Number(interval ?? view.intervalHours);
    const valid = Number.isInteger(hours) && hours >= 1 && hours <= 720;
    const saveInterval = async () => {
      if (await p.save(() => api.call("sync.configure", { ...versions(p), intervalHours: hours, enabled: view.enabled }))) set(void 0);
    };
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-stack" }, /* @__PURE__ */ React.createElement("h3", null, t("app.background")), /* @__PURE__ */ React.createElement("label", { className: "dmh-check" }, /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "checkbox",
        role: "switch",
        checked: view.enabled,
        disabled: busy,
        onChange: (e) => {
          const enabled = e.target.checked;
          void p.save(() => api.call("sync.configure", { ...versions(p), enabled }));
        }
      }
    ), t("sync.enable", { hours: view.intervalHours })), /* @__PURE__ */ React.createElement("p", null, t("sync.scope"), " ", t("app.guard")), !view.enabled && /* @__PURE__ */ React.createElement("strong", null, t("app.manual")), groups.map((g) => /* @__PURE__ */ React.createElement("div", { className: "dmh-line", key: g.groupId }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, g.name), " · ", sources(g), " · ", t("sync." + g.access), /* @__PURE__ */ React.createElement("small", null, t("app.lastSuccess", { time: fmtTime(g.lastSuccess, t) }), " · ", t("app.due", { time: fmtTime(g.nextAttempt, t) }))), /* @__PURE__ */ React.createElement("span", null, policyLabel(t, g, view.enabled), " ", g.policy.additions === "add" && t("sync.add")))), /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("app.frequency")), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement("label", null, t("app.hours"), " ", /* @__PURE__ */ React.createElement(
      "input",
      {
        className: "dmh-input",
        type: "number",
        min: 1,
        max: 720,
        step: 1,
        value: interval ?? view.intervalHours,
        onChange: (e) => set(e.target.value)
      }
    )), /* @__PURE__ */ React.createElement(Button, { disabled: busy || !valid, onClick: saveInterval }, t("app.save")))), /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("app.rulesAccess")), /* @__PURE__ */ React.createElement("p", null, t("app.fieldDefaults")), group ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("select", { "aria-label": t("app.groups"), className: "dmh-select", value: group.groupId, onChange: (e) => select(e.target.value) }, groups.map((g) => /* @__PURE__ */ React.createElement("option", { key: g.groupId, value: g.groupId }, g.name, " · ", g.members[0]?.routeId))), /* @__PURE__ */ React.createElement(PolicyForm, { ...p, group, key: group.scopeId ?? group.groupId })) : /* @__PURE__ */ React.createElement("p", null, t("app.setup"))), /* @__PURE__ */ React.createElement("h3", null, t("app.picker")), /* @__PURE__ */ React.createElement("label", { className: "dmh-check" }, /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "checkbox",
        role: "switch",
        checked: p.prefs.enhanced,
        onChange: (e) => void p.prefer({ kind: "enhanced", enabled: e.target.checked })
      }
    ), t("app.enablePicker")), /* @__PURE__ */ React.createElement("p", { className: "dmh-hint" }, t("app.compat")), !view.migrated && view.legacy.length > 0 && /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("app.migration")), view.legacy.map((r) => /* @__PURE__ */ React.createElement("p", { key: r.routeId }, r.routeId, " · ", r.snapshot && t("app.snapshot"), " ", r.prices && t("app.price"))), /* @__PURE__ */ React.createElement(Button, { disabled: busy, onClick: () => p.save(() => api.call("groups.migrate", { ...versions(p), confirm: true })) }, t("sync.migrate"))), /* @__PURE__ */ React.createElement(Cache, { ...p }));
  }
  function policyLabel(t, group, enabled) {
    return t("sync." + group.policy.mode) + (!enabled && group.policy.mode !== "manual" ? " · " + t("app.suspended") : "");
  }
  function Cache({ api, t, reload }) {
    const { status } = useStatus(api);
    const [message, report] = React.useState("");
    const [busy, set] = React.useState(false);
    return /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("footer.cache")), ["modelsDev", "openrouter"].map((k) => {
      const c = status?.cache[k];
      return /* @__PURE__ */ React.createElement("div", { className: "dmh-line", key: k }, /* @__PURE__ */ React.createElement("b", null, k === "modelsDev" ? "models.dev" : "OpenRouter"), c?.fetchedAt ? t("footer.cacheValue", { fetched: fmtTime(c.fetchedAt, t), checked: fmtTime(c.checkedAt, t) }) : t("footer.cacheMissing"), c?.staleReason && /* @__PURE__ */ React.createElement("span", { className: "dmh-warn" }, t("prices.stale")));
    }), /* @__PURE__ */ React.createElement("p", null, t("footer.refreshHint")), /* @__PURE__ */ React.createElement(Button, { disabled: busy, onClick: async () => {
      set(true);
      const r = await api.call("cache.refresh", {});
      report(!r.ok ? errorText(t, r.error) : r.value.online ? t("footer.refreshDone") : t("prices.stale"));
      await reload();
      set(false);
    } }, busy ? t("busy") : t("footer.refresh")), /* @__PURE__ */ React.createElement("span", { role: "status" }, message));
  }
  function GroupEditor(p) {
    const { view, group, api, t, busy } = p;
    const [name, set] = React.useState(group.name);
    const [routes, select] = React.useState(group.members.map((m) => m.routeId));
    const members = view.groups.flatMap((g) => g.members.filter((m) => m.configured).map((m) => ({ ...m, owner: g.name })));
    const suggestion = view.suggestions.find((ids) => group.members.some((m) => ids.includes(m.routeId)));
    const save = async (rename) => {
      const version = versions(p);
      let saved;
      const ok = await p.save(async () => {
        const result = await api.call("groups.save", {
          ...version,
          name,
          groupId: group.confirmed ? group.groupId : void 0,
          ...rename ? {} : { routes, confirm: true }
        });
        if (result.ok) saved = result.value.groups.find((g) => group.confirmed ? g.groupId === group.groupId : g.members.some((m) => m.routeId === routes[0]));
        return result;
      });
      if (ok && saved) p.showGroup(saved, "advanced");
    };
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-stack" }, /* @__PURE__ */ React.createElement("label", { className: "dmh-line" }, t("app.groupName"), /* @__PURE__ */ React.createElement("input", { className: "dmh-input", maxLength: 500, value: name, onChange: (e) => set(e.target.value) })), group.confirmed && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement(
      Button,
      {
        disabled: busy || !name.trim() || name.trim() === group.name,
        onClick: () => save(true)
      },
      t("app.rename")
    )), /* @__PURE__ */ React.createElement("details", { open: !group.confirmed && group.members.some((m) => m.configured) }, /* @__PURE__ */ React.createElement("summary", null, t("app.members")), /* @__PURE__ */ React.createElement("p", null, t("app.regroup")), suggestion && /* @__PURE__ */ React.createElement(Button, { onClick: () => select(suggestion) }, t("app.suggest", { routes: suggestion.join(", ") })), /* @__PURE__ */ React.createElement("div", { className: "dmh-scroll" }, members.map((m) => /* @__PURE__ */ React.createElement("label", { className: "dmh-check", key: m.routeId }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: routes.includes(m.routeId), onChange: (e) => select(e.target.checked ? [...routes, m.routeId] : routes.filter((x) => x !== m.routeId)) }), m.owner, " · ", m.routeId))), /* @__PURE__ */ React.createElement("p", { className: "dmh-mono" }, routes.join(" + ")), /* @__PURE__ */ React.createElement(
      Button,
      {
        disabled: busy || !name.trim() || !routes.length || routes.some((r) => !members.some((m) => m.routeId === r)),
        onClick: () => save(false)
      },
      t("sync.confirm")
    )));
  }
  function Credentials(p) {
    const { api, t, group, reload } = p;
    const [preview, show] = React.useState();
    const [refs, choose] = React.useState([]);
    const [busy, block] = React.useState(false);
    const [error, fail] = React.useState();
    const [result, report] = React.useState();
    const secret = React.useRef(null);
    const stale = preview && (preview.revision !== p.view.revision || preview.llmRevision !== p.view.llmRevision);
    React.useLayoutEffect(() => {
      if (stale) {
        show(void 0);
        fail({ code: "models-helper/revision", message: "", details: {} });
      }
    }, [stale]);
    React.useLayoutEffect(() => {
      show(void 0);
      choose([]);
    }, [group.scopeId]);
    const begin = async () => {
      block(true);
      fail(void 0);
      report(void 0);
      const r = await api.call("credentials.preview", { groupId: group.groupId });
      block(false);
      if (!r.ok) return fail(r.error);
      show(r.value);
      choose(r.value.references.map((ref) => ref.ref));
    };
    const replace = async () => {
      const value = secret.current?.value.trim();
      if (stale || !preview || !secret.current || !value) return;
      block(true);
      const pending = api.call("credentials.replace", {
        ...preview,
        groupId: group.groupId,
        confirm: true,
        references: preview.references.filter((ref) => refs.includes(ref.ref)),
        value
      });
      secret.current.value = "";
      show(void 0);
      const r = await pending;
      if (r.ok) report(r.value);
      else fail(r.error);
      block(false);
      await reload();
    };
    return /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement(Button, { disabled: busy || p.busy || !!preview, onClick: begin }, t("app.keys")), /* @__PURE__ */ React.createElement(Failure, { t, error }), preview && /* @__PURE__ */ React.createElement("div", { className: "dmh-group" }, preview.references.length === 0 ? t("sync.readonly") : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("p", { className: "dmh-warn" }, t("app.keyImpact")), preview.references.map((r) => /* @__PURE__ */ React.createElement("label", { key: r.ref, className: "dmh-check" }, /* @__PURE__ */ React.createElement("input", { type: "checkbox", checked: refs.includes(r.ref), onChange: (e) => choose(e.target.checked ? [...refs, r.ref] : refs.filter((x) => x !== r.ref)) }), r.ref, " → ", r.routes.join(", "))), /* @__PURE__ */ React.createElement(
      "input",
      {
        className: "dmh-input",
        type: "password",
        autoComplete: "new-password",
        ref: secret,
        placeholder: t("app.newKey"),
        "aria-label": t("app.newKey")
      }
    ), /* @__PURE__ */ React.createElement(Button, { disabled: !refs.length || busy || p.busy || stale, onClick: replace }, t("app.replace"))), /* @__PURE__ */ React.createElement(Button, { onClick: () => show(void 0) }, t("cancel"))), result?.map((r) => /* @__PURE__ */ React.createElement("div", { role: "status", key: r.ref }, r.ref, " · ", t("app." + r.status))));
  }
  function Advanced(p) {
    const { t, group, status } = p;
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-stack" }, /* @__PURE__ */ React.createElement(GroupEditor, { ...p, key: group.scopeId ?? group.groupId }), group.confirmed && /* @__PURE__ */ React.createElement(Credentials, { ...p }), /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("h3", null, t("app.routes")), /* @__PURE__ */ React.createElement(Button, { onClick: p.native }, t("app.native"))), group.members.map((m) => {
      const route = status?.routes.find((r) => r.id === m.routeId);
      return /* @__PURE__ */ React.createElement("div", { key: m.routeId }, /* @__PURE__ */ React.createElement("strong", null, m.routeId), " · ", m.api ?? "—", m.readOnly && /* @__PURE__ */ React.createElement("p", { className: "dmh-hint" }, t("reason." + m.readOnly)), route && m.readOnly !== "adapter" && /* @__PURE__ */ React.createElement(RouteControls, { key: group.scopeId ?? group.groupId, version: versions(p), provider: {
        provider: route.id,
        declared: route.declared,
        displayName: route.displayName
      }, api: p.api, t, onBound: p.bound, changed: p.reload }), !route && m.source && /* @__PURE__ */ React.createElement(Orphan, { ...p, route: m.routeId }));
    }));
  }
  function Orphan(p) {
    const [error, fail] = React.useState();
    return /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, p.t("card.unbind")), /* @__PURE__ */ React.createElement("p", null, p.t("card.unbindConfirm")), /* @__PURE__ */ React.createElement(Button, { onClick: async () => {
      const r = await p.api.call("binding.unbind", { ...versions(p), route: p.route });
      if (!r.ok) return fail(r.error);
      await p.reload();
    } }, p.t("footer.unbindConfirm")), /* @__PURE__ */ React.createElement(Failure, { t: p.t, error }));
  }

  // src/client/library.ts
  var configured = (g) => g.members.some((m) => m.configured);
  var count = (g) => g.members.reduce((n, m) => n + (m.configured ? m.models.length : 0), 0);
  function initialGroup(groups, last) {
    return groups.find((g) => g.groupId === last) ?? groups.find(configured) ?? groups[0];
  }
  function providerList(groups, all, last, target2) {
    const available = groups.filter((g) => configured(g) || g.members.some((m) => m.source));
    const reveal = !!target2 && !available.some((g) => g.groupId === target2) && groups.some((g) => g.groupId === target2);
    const expanded = all || reveal || !available.length;
    const candidates = expanded ? groups : available;
    return { candidates, expanded, available, group: initialGroup(candidates, target2 ?? last) };
  }
  function search(query, ...terms) {
    const target2 = terms.join(" ").toLowerCase();
    return query.trim().toLowerCase().split(/\s+/).every((word) => target2.includes(word));
  }
  function rowsFor(group, catalogs, discover) {
    const rows = [];
    for (const member of group.members) {
      const routeId = member.routeId;
      const catalog = member.readOnly === "detached" ? void 0 : catalogs.get(routeId);
      const models = new Map(catalog?.models.filter((m) => m.routeId === routeId).map((m) => [m.modelId, m]));
      const mine = new Map(member.configured ? member.models.map((m) => [m.modelId, m]) : []);
      const ids = discover ? models.keys() : mine.keys();
      for (const modelId of ids) {
        const detail = models.get(modelId);
        const owned = mine.get(modelId);
        rows.push({
          routeId,
          modelId,
          group,
          member,
          detail,
          catalog,
          name: owned?.name || detail?.name || modelId,
          configured: !!owned || detail?.configured === true,
          mapped: !!owned?.canonicalId,
          canonicalId: owned?.canonicalId ?? detail?.canonicalId
        });
      }
    }
    return rows;
  }
  function blocked(row) {
    if (row.configured) return "configured";
    if (row.member.readOnly) return row.member.readOnly;
    if (row.detail?.ignored || row.group.ignores.some((rule) => rule.kind === "model" && rule.routeId === row.routeId && rule.value === row.modelId)) return "ignored";
    if (!row.catalog?.complete || !row.catalog.online) return "stale";
    if (row.catalog.access !== row.group.access) return "public";
    if (row.detail?.eligibility !== "eligible") return row.detail?.eligibility ?? "unknown";
  }
  function quote(row) {
    const model = row.detail;
    if (row.catalog?.access !== row.group.access || model?.routeId !== row.routeId || model.modelId !== row.modelId || model.unit !== "USD/1M" || !["quoted", "free"].includes(model.quoteStatus)) return;
    return model.quote;
  }
  function filterRows(rows, query, filter, prefs) {
    const hidden = new Set(prefs.hidden.map(modelKey));
    const recent = new Map(prefs.recent.map((m, i) => [modelKey(m), i]));
    const favorites = new Set(prefs.favorites.map(modelKey));
    const result = rows.filter((row) => {
      if (!search(
        query,
        row.modelId,
        row.name,
        row.detail?.vendor,
        row.detail?.family,
        row.group.name,
        row.canonicalId,
        row.routeId
      )) return false;
      const key = modelKey(row);
      if (filter === "hidden") return hidden.has(key);
      if (hidden.has(key)) return false;
      if (filter === "favorites") return favorites.has(key);
      if (filter === "recent") return recent.has(key);
      if (filter === "image") return row.detail?.input?.includes("image");
      if (filter === "reasoning") return row.detail?.reasoning;
      return filter !== "available" || !blocked(row);
    });
    if (filter === "recent") result.sort((a, b) => recent.get(modelKey(a)) - recent.get(modelKey(b)));
    return result;
  }
  function aggregate(rows, enabled) {
    const buckets = /* @__PURE__ */ new Map();
    for (const row of rows) {
      const version = row.detail?.version?.trim();
      const exact = row.mapped || version && !/^(latest|current|default|stable|preview|auto)$/i.test(version);
      const key = enabled && row.canonicalId && exact ? JSON.stringify(["canonical", row.canonicalId, version || null]) : modelKey(row);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(row);
    }
    return [...buckets.values()];
  }
  function batchPage(rows, selected2, pick) {
    const next = new Map(selected2);
    const visible = /* @__PURE__ */ new Set();
    for (const row of rows) {
      if (blocked(row)) continue;
      const key = modelKey(row);
      visible.add(key);
      if (pick) next.set(key, { routeId: row.routeId, modelId: row.modelId });
      if (pick === false) next.delete(key);
    }
    return { next, hidden: [...next.keys()].filter((k) => !visible.has(k)).length, visible: visible.size };
  }
  function previewAdd(group, selection, diffs) {
    const preview = { plans: [], skipped: [], entries: [] };
    const ids = /* @__PURE__ */ new Set();
    for (const { routeId, modelId } of selection) {
      const ref = { routeId, modelId };
      if (ids.has(modelKey(ref))) continue;
      ids.add(modelKey(ref));
      const member = group.members.find((m) => m.routeId === routeId);
      const diff = diffs.find((d) => d.route === routeId && d.scope?.discover && d.catalog?.access === group.access && (group.confirmed ? d.scope.groupId === group.groupId : d.scope.route === routeId));
      const row = diff?.candidates.find((m) => m.id === modelId);
      if (!member || member.readOnly || !diff?.planId || !diff.online || !diff.catalog?.complete || diff.error || !row || row.ignored || group.ignores.some((rule) => rule.kind === "model" && rule.routeId === routeId && rule.value === modelId) || member.models.some((m) => m.modelId === modelId)) {
        preview.skipped.push(ref);
        continue;
      }
      let plan = preview.plans.find((p) => p.route === routeId);
      if (!plan) {
        plan = { route: routeId, revision: diff.revision, planId: diff.planId, selection: [] };
        preview.plans.push(plan);
      }
      plan.selection.push({ id: modelId, mode: "add" });
      preview.entries.push({ ...ref, row });
    }
    return preview;
  }

  // src/client/Models.tsx
  function Rates({ row, t }) {
    const price = quote(row);
    return /* @__PURE__ */ React.createElement("span", { className: "dmh-rates" }, price ? row.detail?.quoteStatus === "free" ? t("app.free") : price.input + " / " + price.output : "—", row.detail?.quoteStatus === "unknown" && /* @__PURE__ */ React.createElement("small", null, t("app.unpriced")));
  }
  function ModelDetails(p) {
    const { row, t, api, group } = p;
    const { detail, catalog, modelId, routeId, member } = row;
    const [canonical, set] = React.useState(row.canonicalId ?? "");
    const [follow, setFollow] = React.useState();
    const local = !catalog || catalog.access === group.access;
    const editable = local && group.confirmed && !member.readOnly;
    const vendor = detail?.subscriptionVendor ?? (group.access === "binding" ? detail?.vendor : void 0);
    const hidden = p.prefs.hidden.some((r) => modelKey(r) === modelKey(row));
    const costs = quote(row);
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-note dmh-stack" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("b", null, group.name), " · ", routeId, " / ", modelId, /* @__PURE__ */ React.createElement("small", null, [vendor, detail?.family, detail?.version, row.canonicalId, member.api].filter(Boolean).join(" · ")), /* @__PURE__ */ React.createElement("small", null, [detail?.input?.join(", "), detail?.reasoning ? t("app.reasoning") : "", detail?.reasoningEfforts?.join(", ")].filter(Boolean).join(" · "))), /* @__PURE__ */ React.createElement("div", null, t("app.rates"), " · ", /* @__PURE__ */ React.createElement(Rates, { row, t }), costs?.tiers?.map((tier) => /* @__PURE__ */ React.createElement("small", { key: tier.inputTokensAbove }, "> ", tier.inputTokensAbove, " · ", tier.input, " / ", tier.output)), catalog && /* @__PURE__ */ React.createElement("small", null, t("sync." + catalog.access), " · ", fmtTime(catalog.fetchedAt, t), " · ", catalog.endpoint), catalog && !catalog.complete && /* @__PURE__ */ React.createElement("small", null, t("reason.stale"))), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, p.library && /* @__PURE__ */ React.createElement(Button, { onClick: () => p.showGroup(group, row.configured ? "mine" : "add", modelId) }, t(row.configured ? "app.manage" : "sync.discover")), /* @__PURE__ */ React.createElement(Button, { onClick: () => p.prefer({ kind: "hide", ref: { routeId, modelId }, enabled: !hidden }) }, t(hidden ? "app.show" : "app.hide")), local && member.source && !member.readOnly && row.configured && /* @__PURE__ */ React.createElement(Button, { disabled: p.busy, onClick: () => p.check({ route: routeId, modelId }) }, t("card.check")), editable && !detail?.ignored && /* @__PURE__ */ React.createElement(Button, { disabled: p.busy, onClick: () => p.save(() => api.call("groups.ignore", { ...target(p), rule: { routeId, kind: "model", value: modelId } })) }, t("review.ignore")), detail?.ignored && /* @__PURE__ */ React.createElement(Button, { onClick: () => p.showGroup(group, "policy") }, t("app.restore"))), editable && /* @__PURE__ */ React.createElement("details", null, /* @__PURE__ */ React.createElement("summary", null, t("app.identity")), /* @__PURE__ */ React.createElement("p", null, t("app.identityHint")), /* @__PURE__ */ React.createElement("input", { className: "dmh-input", "aria-label": t("app.identity"), maxLength: 500, value: canonical, onChange: (e) => set(e.target.value) }), /* @__PURE__ */ React.createElement(
      Button,
      {
        disabled: p.busy || !!canonical.trim() && !/^[^/\s]+\/[^/\s]+$/.test(canonical.trim()),
        onClick: () => p.save(() => api.call("groups.map", { ...target(p), routeId, modelId, canonicalId: canonical.trim() || void 0 }))
      },
      t(canonical.trim() ? "app.save" : "app.reset")
    )), editable && (vendor || detail?.family) && /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, ["vendor", "family"].map((kind) => {
      const value = kind === "vendor" ? vendor : detail?.family;
      return value && /* @__PURE__ */ React.createElement(React.Fragment, { key: kind }, /* @__PURE__ */ React.createElement(Button, { onClick: () => setFollow({ mode: "subscribe", [kind]: value, additions: "notify", fields: group.policy.fields }) }, t("app.follow", { value })), /* @__PURE__ */ React.createElement(Button, { disabled: p.busy, onClick: () => p.save(() => api.call("groups.ignore", {
        ...target(p),
        rule: { kind, value, routeId }
      })) }, t("app.ignoreValue", { value })));
    })), follow && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("p", null, t("app.followHint")), /* @__PURE__ */ React.createElement(PolicyForm, { key: JSON.stringify(follow), ...p, initial: follow }), /* @__PURE__ */ React.createElement(Button, { onClick: () => setFollow(void 0) }, t("cancel"))));
  }
  function ModelLine(p) {
    const { row, t, prefs, action } = p;
    const [expanded, toggle] = React.useState(false);
    const key = modelKey(row);
    const favorite = prefs.favorites.some((ref) => modelKey(ref) === key);
    const reason = action ? blocked(row) : row.member.readOnly;
    const button = React.useRef(null);
    const name = row.name;
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-model", onKeyDown: (e) => {
      if (expanded && e.key === "Escape" && !e.nativeEvent.isComposing) {
        e.stopPropagation();
        toggle(false);
        button.current?.focus();
      }
    } }, /* @__PURE__ */ React.createElement("div", { className: "dmh-line" }, row.configured && /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        className: "dmh-star",
        "aria-label": t("app.star", { name, route: row.routeId }),
        "aria-pressed": favorite,
        onClick: () => p.prefer({ kind: "favorite", ref: { routeId: row.routeId, modelId: row.modelId }, enabled: !favorite })
      },
      favorite ? "★" : "☆"
    ), action?.selected && !reason && /* @__PURE__ */ React.createElement(
      "input",
      {
        type: "checkbox",
        "aria-label": t("app.pick", { name, route: row.routeId }),
        checked: action.selected.has(key),
        disabled: action.busy,
        onChange: () => action.pick(row)
      }
    ), /* @__PURE__ */ React.createElement("button", { type: "button", className: "dmh-name", ref: button, "aria-expanded": expanded, onClick: () => toggle(!expanded) }, /* @__PURE__ */ React.createElement("b", null, name), name !== row.modelId && /* @__PURE__ */ React.createElement("small", null, row.modelId), p.library && /* @__PURE__ */ React.createElement("small", null, row.group.name, " · ", row.routeId), !p.library && action && row.group.members.length > 1 && /* @__PURE__ */ React.createElement("small", null, row.routeId), row.catalog && row.catalog.access !== "go-account" && (action || p.library && !row.configured) && /* @__PURE__ */ React.createElement("small", null, t("app.publicNote")), reason && /* @__PURE__ */ React.createElement("small", null, t("reason." + reason)), row.detail?.deleted && !reason && /* @__PURE__ */ React.createElement("small", null, t("app.deleted"))), /* @__PURE__ */ React.createElement("div", { className: "dmh-secondary" }, /* @__PURE__ */ React.createElement(Rates, { row, t })), action && !action.selected && !reason && /* @__PURE__ */ React.createElement(Button, { disabled: action.busy, onClick: () => action.pick(row) }, t("app.addOne")), p.library && !row.configured && !blocked(row) && /* @__PURE__ */ React.createElement(Button, { onClick: () => p.showGroup(row.group, "add", row.modelId) }, t("sync.discover"))), expanded && /* @__PURE__ */ React.createElement(ModelDetails, { key: row.group.scopeId ?? row.group.groupId, ...p, group: row.group, library: !!p.library }));
  }
  function Filters(p) {
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement(Search, { label: p.t("app.findModel"), value: p.query, set: p.set }), /* @__PURE__ */ React.createElement("select", { className: "dmh-select", "aria-label": p.t("app.filter"), value: p.value, onChange: (e) => p.choose(e.target.value) }, ["all", ...p.discover ? ["available"] : ["favorites", "recent"], "image", "reasoning", "hidden"].map((f) => /* @__PURE__ */ React.createElement("option", { key: f, value: f }, p.t("app." + f)))));
  }
  function CatalogStatus({ catalogs, t, reload }) {
    if (!catalogs) return /* @__PURE__ */ React.createElement("small", { role: "status" }, t("busy"));
    return /* @__PURE__ */ React.createElement(React.Fragment, null, [...catalogs.errors].map(([route, error]) => /* @__PURE__ */ React.createElement(Banner, { key: route, kind: "err" }, route, " · ", errorText(t, error), " ", /* @__PURE__ */ React.createElement(Button, { onClick: reload }, t("retry")))), [...catalogs.byRoute].filter(([, c]) => !c.complete || !c.online).map(([route, c]) => /* @__PURE__ */ React.createElement(Banner, { kind: "warn", key: route }, route, " · ", t("reason.stale"), " · ", fmtTime(c.fetchedAt, t))));
  }
  function Library(p) {
    const { t, view, api } = p;
    const [discover, browse] = React.useState(false);
    const [combined, combine] = React.useState(true);
    const [query, set] = React.useState("");
    const [filter, choose] = React.useState("all");
    const [limit, more] = React.useState(30);
    const [provider, select] = React.useState("");
    const catalogs = useCatalogs(api, view);
    const rows = view.groups.filter((g) => !provider || provider === g.groupId).flatMap((g) => rowsFor(g, catalogs?.byRoute ?? /* @__PURE__ */ new Map(), discover));
    const entries = aggregate(filterRows(rows, query, filter, p.prefs), combined);
    const active = view.groups.find((g) => g.groupId === provider);
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-stack" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement(Tabs, { value: discover ? "discover" : "mine", set: (v) => {
      browse(v === "discover");
      more(30);
      choose("all");
    }, label: t("app.library"), items: [["mine", t("app.mine")], ["discover", t("app.discover")]] }), /* @__PURE__ */ React.createElement("div", { className: "dmh-seg" }, [true, false].map((value) => /* @__PURE__ */ React.createElement(
      Button,
      {
        key: String(value),
        "aria-pressed": combined === value,
        onClick: () => combine(value)
      },
      t(value ? "app.combined" : "app.separate")
    )))), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement(Filters, { t, query, set: (v) => {
      set(v);
      more(30);
    }, value: filter, choose, discover }), /* @__PURE__ */ React.createElement("select", { className: "dmh-select", "aria-label": t("app.groups"), value: provider, onChange: (e) => select(e.target.value) }, /* @__PURE__ */ React.createElement("option", { value: "" }, t("review.all")), view.groups.filter((g) => g.members.some((m) => m.configured || m.source)).map((g) => /* @__PURE__ */ React.createElement("option", { key: g.groupId, value: g.groupId }, g.name, " · ", g.members[0]?.routeId))), active && discover && /* @__PURE__ */ React.createElement(Button, { onClick: () => p.showGroup(active, "add", query) }, t("sync.discover"))), /* @__PURE__ */ React.createElement(CatalogStatus, { catalogs, t, reload: p.reload }), discover && /* @__PURE__ */ React.createElement("small", null, t("app.local")), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("small", null, t("app.rates")), entries.slice(0, limit).map((bucket) => {
      const first = bucket[0];
      if (bucket.length === 1) return /* @__PURE__ */ React.createElement(ModelLine, { ...p, library: true, row: first, key: modelKey(first) });
      return /* @__PURE__ */ React.createElement("details", { key: JSON.stringify(bucket.map(modelKey)) }, /* @__PURE__ */ React.createElement("summary", null, first.canonicalId, " · ", t("app.channels", { n: bucket.length })), bucket.map((row) => /* @__PURE__ */ React.createElement(ModelLine, { ...p, library: true, row, key: modelKey(row) })));
    }), /* @__PURE__ */ React.createElement(More, { t, shown: limit, total: entries.length, next: () => more(limit + 30) }), !entries.length && catalogs && /* @__PURE__ */ React.createElement("div", { className: "dmh-empty" }, t("app.noMatch"), /* @__PURE__ */ React.createElement(Button, { onClick: () => {
      set("");
      choose("all");
      select("");
    } }, t("app.clear")), /* @__PURE__ */ React.createElement(Button, { onClick: p.native }, t("app.native")))));
  }
  var drafts = /* @__PURE__ */ new WeakMap();
  function clearDrafts(api) {
    drafts.delete(api);
  }
  function useDraft(p) {
    const key = JSON.stringify([p.group.groupId, p.group.scopeId, p.discover]);
    const cache = drafts.get(p.api) ?? /* @__PURE__ */ new Map();
    drafts.set(p.api, cache);
    const [draft, set] = React.useState(() => {
      const saved = cache.get(key);
      return { selected: saved?.selected ?? /* @__PURE__ */ new Map(), batch: saved?.batch ?? false, query: p.initialQuery ?? saved?.query ?? "" };
    });
    const current2 = React.useRef(draft);
    React.useLayoutEffect(() => {
      cache.set(key, current2.current);
    }, [cache, key]);
    return [draft, (patch) => {
      if (cache.get(key) !== current2.current) return;
      const next = { ...current2.current, ...patch };
      current2.current = next;
      cache.set(key, next);
      set(next);
    }];
  }
  function Models(p) {
    const { api, group, t, discover, prefs } = p;
    const [draft, edit] = useDraft(p);
    const { query, selected: selected2, batch } = draft;
    const [filter, choose] = React.useState("all");
    const [limit, more] = React.useState(30);
    const [busy, setBusy] = React.useState(false);
    const [error, fail] = React.useState();
    const [diffs, setDiffs] = React.useState([]);
    const [browse, showPublic] = React.useState();
    const [preview, show] = React.useState();
    const [result, report] = React.useState();
    const controller = React.useRef();
    const catalogs = useCatalogs(api, p.view, group.groupId);
    const current2 = diffs.filter((d) => d.revision === p.view.llmRevision && d.policyRevision === p.view.revision);
    const data = new Map(browse ?? catalogs?.byRoute);
    if (!browse) {
      for (const d of current2) if (d.temporaryCatalog) data.set(d.route, d.temporaryCatalog);
    }
    const rows = filterRows(rowsFor(group, data, discover), query, filter, prefs);
    const page = rows.slice(0, limit);
    const { hidden, visible } = batchPage(page, selected2);
    const writable = group.members.some((m) => m.source && !m.readOnly);
    const focus = React.useRef(null);
    React.useLayoutEffect(() => () => controller.current?.abort(), []);
    const stale = !!preview && preview.plans.some((plan) => !current2.some((d) => d.planId === plan.planId));
    React.useLayoutEffect(() => {
      if (stale) {
        show(void 0);
        fail({ code: "models-helper/revision", message: "", details: {} });
      } else if (preview) focus.current?.focus();
    }, [preview, stale]);
    const execute = async (work) => {
      if (controller.current) return;
      const request = controller.current = new AbortController();
      setBusy(true);
      fail(void 0);
      report(void 0);
      try {
        await work(request.signal);
      } finally {
        controller.current = void 0;
        setBusy(false);
      }
    };
    const commit = async (changes, quick) => {
      const plans = changes.plans.map((plan) => quick ? { ...plan, quickAdd: true } : plan);
      const response = await writeUpdates(api, { plans });
      show(void 0);
      setDiffs([]);
      if (response.ok) {
        report(response.value);
        const ok = new Set(response.value.results.filter((r) => !r.errorCode && !r.skipped).map((r) => r.route));
        const remaining = new Map(selected2);
        for (const row of changes.entries) if (ok.has(row.routeId)) remaining.delete(modelKey(row));
        edit({ selected: remaining, batch: batch && remaining.size > 0 });
      } else fail(response.error);
      await p.reload();
    };
    const prepare = (refs) => execute(async (signal) => {
      let plans = current2;
      if (!refs || !plans.length || plans.some((d) => !!d.error)) {
        const r = await api.call("binding.diff", { ...scope(group), ...versions(p), discover: true }, signal);
        if (signal.aborted) return;
        if (!r.ok) {
          fail(r.error);
          setDiffs([]);
          return;
        }
        plans = r.value.results;
        setDiffs(plans);
        await p.reload();
        await loadPrices(api, true);
      }
      if (!refs || signal.aborted) return;
      const latest = workspace(api).snapshot().view;
      if (!latest || latest.revision !== p.view.revision || latest.llmRevision !== p.view.llmRevision || !latest.groups.some((g) => g.groupId === group.groupId && g.scopeId === group.scopeId)) {
        fail({ code: "models-helper/revision", message: "", details: {} });
        return;
      }
      const changes = previewAdd(group, refs, plans);
      if (group.confirmed && !batch && changes.entries.length === 1 && !changes.skipped.length && changes.entries[0]?.row.quickAdd)
        await commit(changes, true);
      else show(changes);
    });
    const publicList = () => execute(async (signal) => {
      const r = await api.call("catalog.public", target(p), signal);
      if (signal.aborted) return;
      if (r.ok) showPublic(new Map(r.value.map((c) => [c.routeId, c])));
      else fail(r.error);
    });
    const pick = (row) => {
      if (blocked(row)) return;
      if (!batch) void prepare([{ routeId: row.routeId, modelId: row.modelId }]);
      else edit({ selected: batchPage([row], selected2, !selected2.has(modelKey(row))).next });
    };
    const locked = busy || !!preview || p.busy;
    const canBatch = discover && writable && !browse;
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-stack" }, discover && writable && /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement("strong", null, t("sync." + (browse ? "go-public" : group.access))), !browse && /* @__PURE__ */ React.createElement(Button, { primary: true, disabled: locked, onClick: () => prepare() }, t("app.refreshCatalog")), group.access === "go-account" && /* @__PURE__ */ React.createElement(Button, { disabled: locked, onClick: () => browse ? showPublic(void 0) : publicList() }, t(browse ? "sync.go-account" : "app.publicSearch"))), /* @__PURE__ */ React.createElement("small", null, t(browse ? "reason.public" : "app.addHint"))), busy && /* @__PURE__ */ React.createElement("span", { role: "status" }, t("busy")), /* @__PURE__ */ React.createElement(Failure, { t, error }), !browse && /* @__PURE__ */ React.createElement(CatalogStatus, { catalogs, t, reload: p.reload }), browse && [...browse].filter(([, c]) => !c.complete || !c.online).map(([route, c]) => /* @__PURE__ */ React.createElement(Banner, { kind: "warn", key: route }, route, " · ", t("reason.stale"), " · ", fmtTime(c.fetchedAt, t), /* @__PURE__ */ React.createElement(Button, { disabled: locked, onClick: publicList }, t("retry")))), current2.filter((d) => d.error).map((d) => /* @__PURE__ */ React.createElement(Banner, { kind: "err", key: d.route }, d.route, " · ", diffErrorText(t, d), /* @__PURE__ */ React.createElement(Button, { disabled: locked, onClick: () => prepare() }, t("retry")))), result && /* @__PURE__ */ React.createElement("div", { role: "status" }, result.results.map((r) => /* @__PURE__ */ React.createElement(Banner, { key: r.route, kind: r.errorCode || r.skipped ? "warn" : "ok" }, t("sync.applied", { route: r.route, changed: r.changed, skipped: r.skipped }), r.errorCode && errorText(t, { code: r.errorCode, details: {}, message: "" }))), result.batchId && /* @__PURE__ */ React.createElement(UndoPreview, { api, t, batchId: result.batchId, reload: p.reload })), /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement(Filters, { t, query, set: (q) => {
      edit({ query: q });
      more(30);
    }, value: filter, choose, discover }), canBatch && /* @__PURE__ */ React.createElement(Button, { disabled: locked, onClick: () => edit({ batch: !batch, selected: /* @__PURE__ */ new Map() }) }, t(batch ? "app.exitBatch" : "app.batch"))), batch && canBatch && /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement(Button, { disabled: !visible || locked, onClick: () => edit({ selected: batchPage(page, selected2, true).next }) }, t("app.selectPage")), /* @__PURE__ */ React.createElement(Button, { disabled: locked, onClick: () => edit({ selected: /* @__PURE__ */ new Map() }) }, t("app.deselect")), /* @__PURE__ */ React.createElement("span", null, t("app.selected", { n: selected2.size, hidden })), /* @__PURE__ */ React.createElement(Button, { primary: true, disabled: locked || !selected2.size, onClick: () => prepare([...selected2.values()]) }, t("app.preview"))), preview && /* @__PURE__ */ React.createElement("div", { tabIndex: -1, ref: focus, className: "dmh-note dmh-stack", onKeyDown: (e) => {
      if (e.key === "Escape" && !busy) {
        e.stopPropagation();
        show(void 0);
      }
    } }, /* @__PURE__ */ React.createElement("b", null, t("app.plan", { n: preview.entries.length, skipped: preview.skipped.length })), /* @__PURE__ */ React.createElement("div", { className: "dmh-scroll" }, preview.entries.map((ref) => /* @__PURE__ */ React.createElement("details", { key: modelKey(ref) }, /* @__PURE__ */ React.createElement("summary", null, ref.routeId, " / ", ref.modelId, " · ", t(ref.row.requiresRouteChoice ? "app.routeChoice" : "app.confirm")), ref.row.fields.map((f) => /* @__PURE__ */ React.createElement("div", { key: f.field }, fieldLabel(t, f.field), " · ", fieldText(f.new), " ", /* @__PURE__ */ React.createElement(ProvenanceBadge, { t, provenance: f.provenance }))))), preview.skipped.map((ref) => /* @__PURE__ */ React.createElement("div", { key: modelKey(ref) }, t("app.skipped"), " · ", ref.routeId, " / ", ref.modelId))), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, /* @__PURE__ */ React.createElement(Button, { disabled: busy, onClick: () => show(void 0) }, t("cancel")), /* @__PURE__ */ React.createElement(Button, { primary: true, disabled: busy || p.busy || stale || !preview.entries.length, onClick: () => execute(() => commit(preview, false)) }, t("app.confirmAdd")))), /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("small", null, t("app.rates")), page.map((row) => /* @__PURE__ */ React.createElement(
      ModelLine,
      {
        ...p,
        key: modelKey(row),
        row,
        action: discover ? { selected: batch ? selected2 : void 0, busy: locked, pick } : void 0
      }
    )), /* @__PURE__ */ React.createElement(More, { shown: limit, total: rows.length, t, next: () => more(limit + 30) }), catalogs && !page.length && /* @__PURE__ */ React.createElement("div", { className: "dmh-empty" }, t(!data.size && discover ? "app.needCatalog" : "app.noMatch"), /* @__PURE__ */ React.createElement(Button, { onClick: () => {
      choose("all");
      edit({ query: "" });
    } }, t("app.clear")), !discover && /* @__PURE__ */ React.createElement(Button, { onClick: () => p.showGroup(group, "add") }, t("sync.discover")))));
  }

  // src/client/App.tsx
  function createNavigation() {
    let request;
    const listeners2 = /* @__PURE__ */ new Set();
    return {
      visit(route) {
        request = { route };
        for (const fn of listeners2) fn();
      },
      subscribe(fn) {
        listeners2.add(fn);
        return () => {
          listeners2.delete(fn);
        };
      },
      current: () => request,
      consume() {
        request = void 0;
      }
    };
  }
  function Application(props) {
    const { api, t, navigation, renderFactorySlot } = props;
    const [page, go] = React.useState(props.settings ? "settings" : "groups");
    const [position, move] = React.useState({ tab: "mine", detail: false });
    const [error, fail] = React.useState();
    const [saving, setSaving] = React.useState(false);
    const writing = React.useRef(false);
    const ws = useWorkspace(api);
    const { view } = ws;
    const state = useStatus(api);
    const reload = async () => {
      await Promise.all([state.reload(), ws.reload()]);
    };
    const updates = useUpdates({ api, t, view, reload, status: state.status });
    const [request, receive] = React.useState(() => props.route ? { route: props.route } : navigation?.current());
    React.useEffect(() => navigation?.subscribe(() => receive(navigation.current())), [navigation]);
    React.useEffect(() => {
      if (!view || !request) return;
      const group = view.groups.find((g) => g.members.some((m) => m.routeId === request.route));
      if (group) move({ id: group.groupId, tab: "advanced", detail: true });
      else move({ tab: "mine", detail: false });
      go("groups");
      receive(void 0);
      navigation?.consume();
    }, [request, view, navigation]);
    const save = async (action) => {
      if (writing.current) return false;
      writing.current = true;
      setSaving(true);
      fail(void 0);
      try {
        const result = await action();
        if (!result.ok) fail(result.error);
        await reload();
        return result.ok;
      } finally {
        writing.current = false;
        setSaving(false);
      }
    };
    const showGroup = (group, tab = "mine", query) => {
      go("groups");
      move({ id: group.groupId, tab, detail: true, query });
      if (group.groupId !== ws.prefs.lastGroup) void ws.prefer({ kind: "group", groupId: group.groupId });
    };
    const content = () => {
      if (!view) return null;
      const p = {
        view,
        api,
        t,
        reload,
        save,
        prefs: ws.prefs,
        prefer: ws.prefer,
        status: state.status,
        showGroup,
        busy: saving || updates.busy || ws.busy,
        native: () => go("native"),
        check: (args) => {
          go("updates");
          void updates.check(args);
        },
        bound: (diff) => {
          updates.accept(diff);
          go("updates");
        }
      };
      if (page === "native") return /* @__PURE__ */ React.createElement("div", { className: "dmh-pad" }, /* @__PURE__ */ React.createElement(Button, { onClick: () => go("groups") }, t("app.back")), /* @__PURE__ */ React.createElement("p", null, t("app.nativeHelp")), navigation && !props.settings && renderFactorySlot?.("settings.section.view", { id: "models", close: () => go("groups") }));
      if (page === "updates") return /* @__PURE__ */ React.createElement("div", { className: "dmh-pad" }, /* @__PURE__ */ React.createElement(Updates, { ...updates }));
      if (page === "settings") return /* @__PURE__ */ React.createElement("div", { className: "dmh-pad" }, /* @__PURE__ */ React.createElement(Settings, { ...p }));
      if (page === "library") return /* @__PURE__ */ React.createElement("div", { className: "dmh-pad" }, /* @__PURE__ */ React.createElement(Library, { ...p }));
      return /* @__PURE__ */ React.createElement(Providers, { ...p, position, move });
    };
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-app" + (props.settings || !navigation ? " dmh-inline" : "") }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("style", null, appStyles + updateStyles), /* @__PURE__ */ React.createElement("div", { className: "dmh-wrap" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread dmh-heading" }, /* @__PURE__ */ React.createElement("h2", null, t("title")), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, view && /* @__PURE__ */ React.createElement("span", { className: "dmh-badge" }, view.enabled ? t("app.every", { n: view.intervalHours }) : t("app.manual")), props.settings && props.open && /* @__PURE__ */ React.createElement(Button, { onClick: () => {
      if (props.open?.()) props.close?.();
      else go("groups");
    } }, t("app.manage")), /* @__PURE__ */ React.createElement(Button, { disabled: ws.busy || saving, onClick: () => {
      fail(void 0);
      void reload();
    } }, ws.busy ? t("busy") : ws.error || error ? t("retry") : t("app.reload")))), (!props.settings || page !== "settings") && /* @__PURE__ */ React.createElement(Tabs, { value: page, set: go, label: t("title"), items: [
      ["groups", t("app.groups")],
      ["library", t("app.library")],
      ["updates", /* @__PURE__ */ React.createElement(React.Fragment, null, t("app.updates"), updates.count > 0 && /* @__PURE__ */ React.createElement("span", { className: "dmh-badge" }, updates.count))],
      ["settings", t("app.settings")]
    ] }), /* @__PURE__ */ React.createElement("div", { role: "alert" }, /* @__PURE__ */ React.createElement(Failure, { t, error: ws.error ?? error ?? ws.preferenceError ?? state.error })), content()));
  }
  function Providers(p) {
    const { view, prefs, position, move, t } = p;
    const [query, filter] = React.useState("");
    const [limit, more] = React.useState(30);
    const [all, include] = React.useState(false);
    const trigger = React.useRef(null);
    const list = React.useRef(null);
    const scroll = React.useRef(0);
    const root = React.useRef(null);
    const [narrow, resize] = React.useState(true);
    React.useLayoutEffect(() => {
      const el = root.current;
      const observer = new ResizeObserver((entries) => resize(entries[0].contentRect.width < 760));
      observer.observe(el);
      return () => observer.disconnect();
    }, []);
    const { candidates, expanded, available, group } = providerList(view.groups, all, prefs.lastGroup, position.id);
    const groups = candidates.filter((g) => search(query, g.name, ...g.members.map((m) => m.routeId)));
    const single = narrow && position.detail && !!group;
    const back = () => {
      move({ ...position, detail: false });
      requestAnimationFrame(() => {
        if (list.current) list.current.scrollTop = scroll.current;
        if (trigger.current?.isConnected) trigger.current.focus({ preventScroll: true });
        else list.current?.focus();
      });
    };
    return /* @__PURE__ */ React.createElement(
      "div",
      {
        ref: root,
        className: "dmh-master" + (narrow ? " dmh-narrow" : ""),
        onKeyDown: (e) => {
          if (single && !e.defaultPrevented && e.key === "Escape" && !e.nativeEvent.isComposing) {
            e.stopPropagation();
            back();
          }
        }
      },
      /* @__PURE__ */ React.createElement("div", { className: "dmh-side", hidden: single }, /* @__PURE__ */ React.createElement(Search, { label: t("app.findGroup"), value: query, set: (v) => {
        filter(v);
        more(30);
      } }), /* @__PURE__ */ React.createElement("label", { className: "dmh-check" }, /* @__PURE__ */ React.createElement(
        "input",
        {
          type: "checkbox",
          checked: expanded,
          disabled: !available.length,
          onChange: (e) => {
            include(e.target.checked);
            if (!e.target.checked && group && !available.includes(group)) move({ tab: "mine", detail: false });
          }
        }
      ), t("app.include")), /* @__PURE__ */ React.createElement("div", { className: "dmh-providers", ref: list, tabIndex: -1 }, groups.slice(0, limit).map((g) => /* @__PURE__ */ React.createElement(
        "button",
        {
          className: "dmh-provider",
          key: g.groupId,
          type: "button",
          "aria-pressed": group === g && !narrow,
          onClick: (e) => {
            trigger.current = e.currentTarget;
            scroll.current = list.current?.scrollTop ?? 0;
            p.showGroup(g);
          }
        },
        /* @__PURE__ */ React.createElement("span", { className: "dmh-initial", "aria-hidden": "true" }, [...g.name][0]),
        /* @__PURE__ */ React.createElement("span", null, /* @__PURE__ */ React.createElement("b", null, g.name), /* @__PURE__ */ React.createElement("small", null, t("app.count", { n: count(g) }), " · ", g.members.every((m) => m.readOnly) ? t("app.readOnly") : policyLabel(t, g, view.enabled)), view.groups.some((peer) => peer !== g && peer.name === g.name) && /* @__PURE__ */ React.createElement("small", null, g.members[0]?.routeId))
      )), !groups.length && /* @__PURE__ */ React.createElement(Button, { onClick: () => filter("") }, t("app.clear")), /* @__PURE__ */ React.createElement(More, { shown: limit, total: groups.length, next: () => more(limit + 30), t })), !available.length && /* @__PURE__ */ React.createElement("p", null, t("app.none")), /* @__PURE__ */ React.createElement(Button, { onClick: p.native }, t("app.native"))),
      /* @__PURE__ */ React.createElement("div", { className: "dmh-pad", hidden: narrow && !single }, single && /* @__PURE__ */ React.createElement(Button, { onClick: back }, t("app.back")), group && /* @__PURE__ */ React.createElement(
        Detail,
        {
          ...p,
          group,
          key: group.groupId,
          narrow: single,
          tab: position.tab,
          query: position.query,
          setTab: (tab) => move({ id: group.groupId, detail: true, tab })
        }
      ))
    );
  }
  function Detail(p) {
    const { t, group, tab, status, view } = p;
    const title = React.useRef(null);
    React.useLayoutEffect(() => {
      if (p.narrow) title.current?.focus();
    }, [p.narrow]);
    const writable = group.members.some((m) => m.source && !m.readOnly);
    const last = status?.bindings.filter((b) => group.members.some((m) => m.routeId === b.route)).map((b) => b.lastSync ?? "").sort().at(-1);
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-stack" }, /* @__PURE__ */ React.createElement("div", { className: "dmh-row dmh-spread" }, /* @__PURE__ */ React.createElement("div", null, /* @__PURE__ */ React.createElement("h2", { ref: title, tabIndex: -1 }, group.name), /* @__PURE__ */ React.createElement("small", null, t("app.count", { n: count(group) }), " · ", policyLabel(t, group, view.enabled), " · ", t("app.checked", { time: fmtTime(last, t) }))), writable && /* @__PURE__ */ React.createElement(Button, { primary: true, disabled: p.busy, onClick: () => p.check(scope(group)) }, t("sync.check"))), /* @__PURE__ */ React.createElement(Tabs, { value: tab, set: p.setTab, label: group.name, items: [
      ["mine", t("app.mine")],
      ["add", t("sync.discover")],
      ["policy", t("app.policy")],
      ["advanced", t("app.advanced")]
    ] }), !writable && tab !== "advanced" && /* @__PURE__ */ React.createElement("div", { className: "dmh-note" }, group.members.map((m) => /* @__PURE__ */ React.createElement("div", { key: m.routeId }, m.routeId, " · ", t("reason." + (m.readOnly ?? "unbound")))), /* @__PURE__ */ React.createElement(Button, { onClick: () => p.setTab("advanced") }, t("app.setupRoute")), /* @__PURE__ */ React.createElement(Button, { onClick: p.native }, t("app.native"))), tab === "advanced" ? /* @__PURE__ */ React.createElement(Advanced, { ...p }) : tab === "policy" ? group.confirmed && writable ? /* @__PURE__ */ React.createElement(PolicyForm, { key: group.scopeId, ...p }) : /* @__PURE__ */ React.createElement(GroupEditor, { key: group.scopeId, ...p }) : /* @__PURE__ */ React.createElement(Models, { ...p, key: JSON.stringify([group.scopeId, tab, p.query]), discover: tab === "add", initialQuery: p.query }));
  }

  // src/client/picker-state.ts
  var selected = (value, ref) => value?.provider === ref.routeId && value.model === ref.modelId;
  function pickerSections(state, groups, prefs, query) {
    const byRoute = /* @__PURE__ */ new Map();
    for (const group of groups) {
      if (!group.confirmed) continue;
      for (const member of group.members) {
        if (member.configured && member.readOnly !== "detached") byRoute.set(member.routeId, group);
      }
    }
    const favorites = new Set(prefs.favorites.map(modelKey));
    const hidden = new Set(prefs.hidden.map(modelKey));
    const byKey = /* @__PURE__ */ new Map();
    const sections = /* @__PURE__ */ new Map();
    const searching = query.trim().length > 0;
    for (const provider of state.groups) {
      const group = byRoute.get(provider.id);
      const sectionKey = group ? "group:" + group.groupId : "route:" + provider.id;
      const label = group?.name ?? provider.name;
      for (const model of provider.models) {
        const ref = { routeId: provider.id, modelId: model.id };
        const key = modelKey(ref);
        const current2 = selected(state.current, ref);
        if (byKey.has(key) || !current2 && hidden.has(key)) continue;
        if (searching && !search(query, label, provider.name, provider.id, model.id, model.name)) continue;
        const row = { ref, key, name: model.name, group: label, current: current2, favorite: favorites.has(key) };
        byKey.set(key, row);
        const section = sections.get(sectionKey) ?? { key: sectionKey, label, open: searching, rows: [] };
        if (current2) section.open = true;
        if (current2 && !searching) section.rows.unshift(row);
        else section.rows.push(row);
        sections.set(sectionKey, section);
      }
    }
    const results = [];
    const shown = /* @__PURE__ */ new Set();
    function shortcut(key, refs) {
      const rows = [];
      for (const ref of refs) {
        const row = byKey.get(modelKey(ref));
        if (!row || shown.has(row.key) || hidden.has(row.key)) continue;
        rows.push(row);
        shown.add(row.key);
      }
      if (rows.length) results.push({ key, open: true, rows });
    }
    if (!searching) {
      shortcut("favorites", prefs.favorites);
      shortcut("recent", prefs.recent);
    }
    results.push(...sections.values());
    return results;
  }
  function findModel(state, { routeId, modelId }) {
    return state.groups.find((g) => g.id === routeId)?.models.find((m) => m.id === modelId);
  }
  function effortOptions(state) {
    if (!state.current) return;
    const { provider, model, reasoningEffort } = state.current;
    const ref = { routeId: provider, modelId: model };
    const reasoning = findModel(state, ref)?.reasoning;
    if (!reasoning) return;
    const hideOff = provider === "deepseek-account" || provider === "deepseek-official";
    const choices = reasoning.efforts.filter((e) => !hideOff || e.id !== "off" || reasoning.defaultEffort === "off");
    if (reasoning.defaultEffort === void 0) choices.unshift({ id: null });
    return { ref, choices, active: reasoningEffort ?? reasoning.defaultEffort ?? null };
  }
  function requestSelection(state, ref, effort) {
    if (state.status !== "ready" || state.pending) return;
    const model = findModel(state, ref);
    if (!model) return;
    const same = selected(state.current, ref);
    if (effort !== void 0 && (!same || !effortOptions(state)?.choices.some((e) => e.id === effort))) return;
    const active = state.current?.reasoningEffort ?? model.reasoning?.defaultEffort;
    const reasoningEffort = effort !== void 0 ? effort ?? void 0 : same ? active : model.reasoning?.defaultEffort;
    return {
      unchanged: same && active === reasoningEffort,
      value: {
        provider: ref.routeId,
        model: ref.modelId,
        ...reasoningEffort === void 0 ? {} : { reasoningEffort }
      }
    };
  }
  async function submitChoice(directory, live, locked, ref, effort) {
    if (locked || !live()) return;
    const request = requestSelection(directory.store.getSnapshot(), ref, effort);
    if (!request) return "unavailable";
    if (request.unchanged) return "unchanged";
    try {
      const result = await directory.select(request.value);
      if (!live()) return;
      if (result.ok) return "saved";
      return result.error.code === "session/writer-held" ? "busy" : "error";
    } catch {
      if (live()) return "error";
    }
  }

  // src/client/Picker.tsx
  var OPTION = "conversation.input.model.options";
  var PANE = "conversation.input.model.pane";
  var PAGE = 24;
  function registerPicker(ctx, api, open) {
    const optional = ctx;
    optional.inject?.(["modelDirectories", "sessions", "uiResponsive"], (scope2) => {
      let generation3 = 0;
      scope2.on("connection/reset", () => {
        generation3++;
      });
      scope2.effect(() => {
        const active = /* @__PURE__ */ new Set();
        let dispose;
        const stop = () => {
          generation3++;
          for (const dismiss of [...active]) dismiss();
          active.clear();
          dispose?.();
          dispose = void 0;
        };
        const unsubscribe = subscribeEnhanced(api, (enabled) => {
          if (!enabled) return stop();
          if (dispose) return;
          const detachPane = scope2.slots.inject(PANE, () => scope2.slots.register({
            name: PANE,
            key: NS,
            locale: NS,
            inject: (sessionId) => {
              const binding = scope2.sessions.binding(sessionId);
              const valid = () => {
                const address = scope2.sessions.subagentAddress(sessionId);
                return !!binding && scope2.sessions.binding(sessionId) === binding && (!address || address.mode === "continuable");
              };
              return {
                api,
                active,
                manage: open,
                valid,
                generation: () => generation3,
                directory: valid() ? scope2.modelDirectories.directoryFor(sessionId) : void 0
              };
            }
          }, PickerPane));
          try {
            const detachOption = scope2.slots.inject(OPTION, () => scope2.slots.register({
              name: OPTION,
              id: NS,
              locale: NS,
              order: 50
            }, PickerEntry));
            dispose = () => {
              detachOption();
              detachPane();
            };
          } catch (error) {
            detachPane();
            throw error;
          }
        });
        return () => {
          unsubscribe();
          stop();
        };
      }, "models-helper picker");
    });
  }
  function PickerEntry({ t, locked, openPane }) {
    return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("style", null, pickerStyles), /* @__PURE__ */ React.createElement(
      "button",
      {
        type: "button",
        role: "menuitem",
        className: "dmh-picker-entry",
        "data-model-menu-pane": NS,
        disabled: locked,
        onClick: () => openPane({ key: NS, title: t("picker.title") })
      },
      t("picker.title"),
      /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, "›")
    ));
  }
  function PickerPane(props) {
    const { active, dismiss, t, directory } = props;
    React.useLayoutEffect(() => {
      active.add(dismiss);
      return () => {
        active.delete(dismiss);
      };
    }, [active, dismiss]);
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-picker" }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("style", null, pickerStyles), directory && props.valid() ? /* @__PURE__ */ React.createElement(SessionPicker, { key: props.sessionId, ...props, directory }) : /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { role: "status" }, t("picker.disabled")), /* @__PURE__ */ React.createElement("button", { type: "button", onClick: dismiss }, t("picker.dismiss"))));
  }
  function SessionPicker(props) {
    const { api, t, directory, valid, generation: generation3, dismiss, reportFailure, locked, manage } = props;
    const mobile = props.useMobile();
    const { prefs, prefer, view, error, reload } = useWorkspace(api);
    const state = React.useSyncExternalStore(
      (fn) => directory.store.subscribe(fn),
      () => directory.store.getSnapshot()
    );
    const [query, setQuery] = React.useState("");
    const [expanded, setExpanded] = React.useState({});
    const [limits, setLimits] = React.useState({});
    const [saving, setSaving] = React.useState(false);
    const panel = React.useRef(null);
    const input = React.useRef(null);
    const composing = React.useRef(false);
    const mounted = React.useRef(false);
    React.useLayoutEffect(() => {
      mounted.current = true;
      if (mobile) panel.current?.focus({ preventScroll: true });
      return () => {
        mounted.current = false;
      };
    }, [directory, mobile]);
    const sections = React.useMemo(
      () => pickerSections(state, view?.groups ?? [], prefs, query),
      [state, view, prefs, query]
    );
    const searching = query.trim().length > 0;
    const efforts = effortOptions(state);
    const loading = state.status === "loading" || state.status === "idle";
    const pending = state.pending !== null || state.status === "selecting";
    const disabled = locked || pending || state.status !== "ready";
    async function choose(ref, effort) {
      if (!input.current?.matches(":focus")) panel.current?.focus({ preventScroll: true });
      const epoch = generation3();
      const live = () => mounted.current && generation3() === epoch && valid();
      const result = await submitChoice(directory, live, locked, ref, effort);
      if (!result || !live()) return;
      if (result !== "saved" && result !== "unchanged") return reportFailure(t("picker." + result));
      dismiss();
      if (result === "saved" && effort === void 0) void prefer({ kind: "recent", enabled: true, ref });
    }
    async function star(ref, enabled) {
      const epoch = generation3();
      if (!input.current?.matches(":focus")) panel.current?.focus({ preventScroll: true });
      setSaving(true);
      try {
        const saved = await prefer({ kind: "favorite", ref, enabled });
        if (!saved && mounted.current && generation3() === epoch) reportFailure(t("picker.preference"));
      } finally {
        if (mounted.current) setSaving(false);
      }
    }
    function navigate(event) {
      if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) {
        event.stopPropagation();
        return;
      }
      const searchEnter = event.target === input.current && event.key === "Enter";
      if (!searchEnter && event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.stopPropagation();
      event.preventDefault();
      if (searchEnter && searching && sections.length === 1 && sections[0].rows.length === 1 && !disabled) {
        void choose(sections[0].rows[0].ref);
        return;
      }
      const root = event.currentTarget;
      if (event.target === input.current && event.key !== "ArrowUp") {
        const first = root.querySelector(".dmh-picker-model:enabled");
        if (first) return first.focus();
      }
      const controls = Array.from(root.querySelectorAll("input:enabled,button:enabled"));
      const index = controls.indexOf(event.target);
      const delta = event.key === "ArrowUp" ? -1 : 1;
      const start = index < 0 && delta < 0 ? 0 : index;
      controls[(start + delta + controls.length) % controls.length]?.focus();
    }
    return /* @__PURE__ */ React.createElement("div", { ref: panel, tabIndex: -1, onKeyDown: navigate }, /* @__PURE__ */ React.createElement(
      "input",
      {
        className: "dmh-input",
        ref: input,
        type: "search",
        autoFocus: !mobile,
        "aria-label": t("picker.search"),
        placeholder: t("picker.search"),
        value: query,
        onCompositionStart: () => {
          composing.current = true;
        },
        onCompositionEnd: () => {
          composing.current = false;
        },
        onChange: (e) => {
          setQuery(e.target.value);
          setLimits({});
        }
      }
    ), loading || pending ? /* @__PURE__ */ React.createElement("div", { role: "status" }, t("busy")) : locked && /* @__PURE__ */ React.createElement("div", { role: "status" }, t("picker.locked")), error && /* @__PURE__ */ React.createElement("div", { role: "alert" }, t("picker.noGroups"), " ", /* @__PURE__ */ React.createElement("button", { type: "button", onClick: () => void reload() }, t("retry"))), state.failures.length > 0 && /* @__PURE__ */ React.createElement("div", { role: "status" }, t("picker.noCatalog", { names: state.failures.map((f) => f.name).join(", ") })), state.status === "error" && /* @__PURE__ */ React.createElement("div", { role: "alert" }, t("picker.error"), /* @__PURE__ */ React.createElement("button", { type: "button", onClick: () => void directory.load().catch(() => reportFailure(t("picker.error"))) }, t("retry"))), !loading && !sections.length && /* @__PURE__ */ React.createElement("div", { role: "status" }, t("picker.empty"), searching && /* @__PURE__ */ React.createElement("button", { type: "button", onClick: () => {
      setQuery("");
      input.current?.focus();
    } }, t("picker.clear"))), sections.map((section) => {
      const { key, rows } = section;
      const visible = searching || (expanded[key] ?? section.open);
      const limit = limits[key] ?? PAGE;
      const title = section.label ?? t("picker." + key);
      return /* @__PURE__ */ React.createElement("section", { key, "aria-label": title }, searching ? /* @__PURE__ */ React.createElement("div", { className: "dmh-picker-heading" }, title, " · ", rows.length) : /* @__PURE__ */ React.createElement(
        "button",
        {
          type: "button",
          className: "dmh-picker-heading",
          "aria-expanded": visible,
          onClick: () => setExpanded({ ...expanded, [key]: !visible })
        },
        title,
        " · ",
        rows.length,
        /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, visible ? "−" : "+")
      ), visible && rows.slice(0, limit).map((row) => /* @__PURE__ */ React.createElement("div", { className: "dmh-picker-line", key: row.key }, /* @__PURE__ */ React.createElement(
        "button",
        {
          type: "button",
          className: "dmh-picker-model",
          "aria-pressed": row.current,
          disabled,
          onClick: () => void choose(row.ref)
        },
        /* @__PURE__ */ React.createElement("span", null, row.name, /* @__PURE__ */ React.createElement("small", null, section.label === void 0 && row.group + " · ", row.ref.routeId, row.ref.modelId !== row.name && " / " + row.ref.modelId)),
        row.current && /* @__PURE__ */ React.createElement("span", { "aria-hidden": "true" }, "✓")
      ), /* @__PURE__ */ React.createElement(
        "button",
        {
          type: "button",
          className: "dmh-picker-star",
          disabled: saving || locked,
          "aria-pressed": row.favorite,
          "aria-label": t("picker.star", { route: row.ref.routeId, model: row.ref.modelId }),
          onClick: () => void star(row.ref, !row.favorite)
        },
        row.favorite ? "★" : "☆"
      ))), visible && rows.length > limit && /* @__PURE__ */ React.createElement("button", { type: "button", onClick: () => setLimits({ ...limits, [key]: limit + PAGE }) }, t("picker.more", { count: Math.min(PAGE, rows.length - limit) })));
    }), efforts && efforts.choices.length > 0 && /* @__PURE__ */ React.createElement("section", { "aria-label": t("picker.effort") }, /* @__PURE__ */ React.createElement("div", { className: "dmh-picker-heading" }, t("picker.effort"), " · ", efforts.ref.modelId), /* @__PURE__ */ React.createElement("div", { className: "dmh-row" }, efforts.choices.map((choice) => /* @__PURE__ */ React.createElement(
      "button",
      {
        key: JSON.stringify(choice.id),
        type: "button",
        "aria-pressed": choice.id === efforts.active,
        disabled,
        onClick: () => void choose(efforts.ref, choice.id)
      },
      choice.name ?? t("picker.default")
    )))), /* @__PURE__ */ React.createElement("section", null, /* @__PURE__ */ React.createElement("button", { type: "button", onClick: () => {
      dismiss();
      manage(state.current?.provider);
    } }, t("picker.manage")), /* @__PURE__ */ React.createElement("small", { className: "dmh-picker-footer" }, t("picker.compat"))));
  }

  // src/shared/cost.ts
  function emptyBuckets() {
    return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  }
  function addBuckets(left, right) {
    return {
      input: left.input + right.input,
      output: left.output + right.output,
      cacheRead: left.cacheRead + right.cacheRead,
      cacheWrite: left.cacheWrite + right.cacheWrite
    };
  }
  function promptTokens(buckets) {
    return buckets.input + buckets.cacheRead + buckets.cacheWrite;
  }
  function ratesFor(price, buckets) {
    const prompt = promptTokens(buckets);
    let tier;
    for (const candidate of price.tiers ?? []) {
      if (prompt > candidate.inputTokensAbove && (tier === void 0 || candidate.inputTokensAbove > tier.inputTokensAbove)) {
        tier = candidate;
      }
    }
    const input = tier?.input ?? price.input;
    const cacheRead = tier?.cacheRead ?? price.cacheRead ?? input;
    const cacheWrite = tier?.cacheWrite ?? price.cacheWrite ?? input;
    return { input, output: tier?.output ?? price.output, cacheRead, cacheWrite };
  }
  function usageCost(buckets, price) {
    const rates2 = ratesFor(price, buckets);
    return (buckets.input * rates2.input + buckets.output * rates2.output + buckets.cacheRead * rates2.cacheRead + buckets.cacheWrite * rates2.cacheWrite) / 1e6;
  }
  function formatUsd(value) {
    if (value === void 0 || !Number.isFinite(value)) return "—";
    if (value === 0) return "$0";
    if (value < 1e-4) return "<$0.0001";
    if (value < 1) return `$${value.toFixed(4)}`;
    return `$${value.toFixed(2)}`;
  }
  function findModelPrice(table, provider, model) {
    if (table === void 0) return void 0;
    const route = table.routes.find((row) => row.route === provider);
    return route?.models.find((row) => row.id === model);
  }
  function formatTokens(value) {
    if (value < 1e3) return String(value);
    if (value < 1e6) return `${(value / 1e3).toFixed(1)}K`;
    return `${(value / 1e6).toFixed(2)}M`;
  }

  // src/client/cost-view.ts
  function isRecord(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function totalsValue(value) {
    if (!isRecord(value) || !isRecord(value.totals)) return void 0;
    return value;
  }
  function turnsValue(value) {
    if (!isRecord(value) || !isRecord(value.turns)) return void 0;
    return value;
  }
  function summarize(routes, table) {
    const lines = [];
    let amount = 0;
    let priced = 0;
    let missing = 0;
    for (const [provider, models] of Object.entries(routes)) {
      for (const [model, buckets] of Object.entries(models)) {
        const price = findModelPrice(table, provider, model);
        const cost = price?.price === void 0 ? void 0 : usageCost(buckets, price.price);
        if (cost === void 0) missing += 1;
        else {
          amount += cost;
          priced += 1;
        }
        lines.push({ provider, model, buckets, ...cost === void 0 ? {} : { amount: cost }, ...price === void 0 ? {} : { price } });
      }
    }
    lines.sort((left, right) => (right.amount ?? -1) - (left.amount ?? -1));
    return { amount, priced, missing, lines };
  }
  function mergeRoutes(target2, source) {
    const next = { ...target2 };
    for (const [provider, models] of Object.entries(source)) {
      const providerRoutes = { ...next[provider] };
      for (const [model, buckets] of Object.entries(models)) {
        providerRoutes[model] = addBuckets(providerRoutes[model] ?? emptyBuckets(), buckets);
      }
      next[provider] = providerRoutes;
    }
    return next;
  }
  function descendantRows(list, root) {
    if (list === void 0 || root === void 0) return [];
    const byParent = /* @__PURE__ */ new Map();
    for (const row of Object.values(list.byId)) {
      if (row.parentId === void 0 || row.id === root) continue;
      const bucket = byParent.get(row.parentId) ?? [];
      bucket.push(row);
      byParent.set(row.parentId, bucket);
    }
    const out = [];
    const queue = [root];
    const seen = new Set(queue);
    while (queue.length > 0) {
      const parent = queue.shift();
      for (const child of byParent.get(parent) ?? []) {
        if (seen.has(child.id)) continue;
        seen.add(child.id);
        out.push(child);
        queue.push(child.id);
      }
    }
    return out;
  }

  // src/client/Cost.tsx
  function detailText(t, summary) {
    const lines = summary.lines.map((line) => t("cost.detailLine", {
      route: `${line.provider}/${line.model}`,
      input: formatTokens(line.buckets.input),
      output: formatTokens(line.buckets.output),
      cacheRead: formatTokens(line.buckets.cacheRead),
      cacheWrite: formatTokens(line.buckets.cacheWrite),
      amount: line.amount === void 0 ? t("cost.noPrice") : formatUsd(line.amount)
    }));
    if (summary.missing > 0) lines.push(t("cost.partial"));
    return lines.join("\n");
  }
  function Amount(props) {
    const { summary } = props;
    if (summary.priced === 0) return /* @__PURE__ */ React.createElement("span", { className: "dmh-cost-na" }, "—");
    return /* @__PURE__ */ React.createElement("span", null, formatUsd(summary.amount), summary.missing > 0 ? "*" : "");
  }
  function TurnCost(props) {
    const { t, api, turn, useProjection } = props;
    const usage = turnsValue(useProjection?.(USAGE_TURNS_KEY));
    const prices = usePriceTable(api);
    const turnNumber = turn?.turn;
    if (turnNumber === void 0 || usage === void 0) return null;
    const routes = usage.turns[String(turnNumber)];
    if (routes === void 0) return null;
    const summary = summarize(routes, prices.table);
    if (summary.lines.length === 0) return null;
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-cost-turn", title: detailText(t, summary) }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement("span", { className: "dmh-cost-label" }, t("cost.turn")), /* @__PURE__ */ React.createElement("span", { className: "dmh-cost-value" }, /* @__PURE__ */ React.createElement(Amount, { summary })), summary.missing > 0 ? /* @__PURE__ */ React.createElement("span", { className: "dmh-cost-na" }, t("cost.partial")) : null);
  }
  function SessionCost(props) {
    const { t, api, sessionId, useProjection, useSessions } = props;
    const own = totalsValue(useProjection?.(USAGE_TOTALS_KEY));
    const byId = useSessions?.((list) => list.byId);
    const prices = usePriceTable(api);
    if (own === void 0) return null;
    const children = descendantRows(byId && { byId }, sessionId);
    let routes = own.totals;
    let childValues = 0;
    for (const child of children) {
      const value = totalsValue(child.projectionValues?.[USAGE_TOTALS_KEY]);
      if (value === void 0) continue;
      childValues += 1;
      routes = mergeRoutes(routes, value.totals);
    }
    const summary = summarize(routes, prices.table);
    if (summary.lines.length === 0) return null;
    return /* @__PURE__ */ React.createElement(SessionAmount, { key: sessionId, t, summary, childCount: children.length, childValues });
  }
  function SessionAmount({ t, summary, childCount, childValues }) {
    const [open, setOpen] = React.useState(false);
    const [position, setPosition] = React.useState(void 0);
    const anchor = React.useRef(null);
    React.useEffect(() => {
      if (!open) return;
      const onKey = (event) => {
        if (event.key === "Escape") setOpen(false);
      };
      window.addEventListener("keydown", onKey);
      return () => {
        window.removeEventListener("keydown", onKey);
      };
    }, [open]);
    const toggle = () => {
      const rect = anchor.current?.getBoundingClientRect();
      if (rect !== void 0 && typeof window !== "undefined") {
        setPosition({ right: Math.max(8, window.innerWidth - rect.right), top: rect.bottom + 6 });
      }
      setOpen((value) => !value);
    };
    return /* @__PURE__ */ React.createElement("div", { className: "dmh-cost-session" }, /* @__PURE__ */ React.createElement(Styles, null), /* @__PURE__ */ React.createElement(
      "button",
      {
        ref: anchor,
        type: "button",
        className: "dmh-cost-button",
        title: detailText(t, summary),
        "aria-expanded": open,
        onClick: toggle
      },
      /* @__PURE__ */ React.createElement("span", { className: "dmh-cost-label" }, t("cost.session")),
      /* @__PURE__ */ React.createElement("span", { className: "dmh-cost-value" }, /* @__PURE__ */ React.createElement(Amount, { summary }))
    ), open && position !== void 0 ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { className: "dmh-cost-backdrop", onClick: () => setOpen(false) }), /* @__PURE__ */ React.createElement("div", { className: "dmh-cost-pop", role: "dialog", "aria-modal": "false", "aria-label": t("cost.breakdown"), style: { right: position.right, top: position.top } }, /* @__PURE__ */ React.createElement("div", { className: "dmh-cost-pop-title" }, t("cost.breakdown")), /* @__PURE__ */ React.createElement("ul", { className: "dmh-cost-lines" }, summary.lines.map((line) => /* @__PURE__ */ React.createElement("li", { key: `${line.provider}/${line.model}`, className: "dmh-cost-line" }, /* @__PURE__ */ React.createElement("span", { className: "dmh-mono dmh-cost-route" }, line.provider, "/", line.model), /* @__PURE__ */ React.createElement("span", { className: "dmh-cost-nums" }, t("cost.inOut", {
      input: formatTokens(line.buckets.input),
      output: formatTokens(line.buckets.output)
    })), /* @__PURE__ */ React.createElement("span", { className: "dmh-cost-line-amount" }, line.amount === void 0 ? "—" : formatUsd(line.amount))))), childCount === 0 ? null : /* @__PURE__ */ React.createElement("div", { className: "dmh-cost-note" }, childValues === childCount ? t("cost.subagents", { count: childCount }) : t("cost.subagentsPartial", { count: childCount, missing: childCount - childValues })), summary.missing > 0 ? /* @__PURE__ */ React.createElement("div", { className: "dmh-cost-note" }, t("cost.partial")) : null, /* @__PURE__ */ React.createElement("div", { className: "dmh-cost-note" }, t("cost.localHint")))) : null);
  }

  // src/client/index.tsx
  var OTHER_LOCALES = ["ja", "de", "es", "fr", "pt", "ru"];
  function apply(ctx) {
    ctx.effect(() => ctx.locale.register(NS, "zh", zh), "models-helper: zh");
    ctx.effect(() => ctx.locale.register(NS, "en", en), "models-helper: en");
    for (const locale of OTHER_LOCALES) {
      ctx.effect(() => ctx.locale.register(NS, locale, en), `models-helper: ${locale}`);
    }
    const api = createApi(ctx.connection);
    const navigation = createNavigation();
    const t = ctx.locale.bind(NS);
    let layout;
    ctx.inject?.(["layout"], (scoped) => {
      layout = scoped.layout;
      scoped.effect(() => () => {
        layout = void 0;
      }, "models-helper: panel navigation");
    });
    const open = (route) => {
      try {
        if (!layout) return false;
        layout.selectPanel(NS);
        navigation.visit(route);
        return true;
      } catch {
        return false;
      }
    };
    const clear = (reconnect) => {
      navigation.consume();
      clearDrafts(api);
      resetStatus(reconnect ? api : void 0);
      resetPrices(reconnect ? api : void 0);
      resetUpdates(api);
    };
    ctx.on?.("connection/reset", () => {
      clear(true);
      workspace(api).reset();
    });
    ctx.effect(() => () => clear(false), "models-helper: client snapshots");
    ctx.slots.inject("main", () => ctx.slots.register({
      name: "main",
      key: NS,
      locale: NS,
      inject: () => ({ api, navigation })
    }, Application));
    ctx.slots.inject("sidebar.panellist", () => ctx.slots.register({
      name: "sidebar.panellist",
      id: NS,
      order: 20,
      locale: NS,
      label: () => t("title")
    }, Icon));
    ctx.slots.inject("settings.section", () => ctx.slots.register({
      name: "settings.section",
      id: NS,
      order: 11,
      locale: NS,
      label: () => t("title"),
      inject: () => ({ api, settings: true, open })
    }, Application));
    ctx.slots.inject("settings.section.icon", () => ctx.slots.register({
      name: "settings.section.icon",
      id: NS
    }, Icon));
    registerPicker(ctx, api, open);
    ctx.slots.inject("settings.models.provider-card", () => ctx.slots.register({
      name: "settings.models.provider-card",
      key: "llm-pi-ai",
      locale: NS,
      inject: () => ({ api, open })
    }, Card));
    ctx.slots.inject("settings.models.footer", () => ctx.slots.register({
      name: "settings.models.footer",
      id: "dsh-models-helper",
      order: 50,
      locale: NS,
      inject: () => ({ api, open })
    }, Footer));
    ctx.slots.inject("conversation.chat.turnTail", () => ctx.slots.register({
      name: "conversation.chat.turnTail",
      id: "dsh-models-helper-turn-cost",
      order: 60,
      locale: NS,
      inject: () => ({ api })
    }, TurnCost));
    ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
      name: "conversation.session.header.utilities",
      id: "dsh-models-helper-session-cost",
      order: 60,
      locale: NS,
      inject: () => ({ api })
    }, SessionCost));
  }
  function Icon({ size }) {
    return /* @__PURE__ */ React.createElement(
      "svg",
      {
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeLinecap: "round",
        strokeLinejoin: "round",
        strokeWidth: "1.7",
        "aria-hidden": "true"
      },
      /* @__PURE__ */ React.createElement("path", { d: "m12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5" })
    );
  }
  window.__ModuleLoader__.load({
    id: PACKAGE_NAME,
    factory(require2) {
      setReact(require2("react"));
      return { inject: ["slots", "locale", "connection"], apply };
    }
  });
})();
