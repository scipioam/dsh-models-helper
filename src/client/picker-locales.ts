export const pickerZh = {
  'picker.title': '按供应商选模',
  'picker.compat': '兼容模式',
  'picker.search': '搜索供应商、模型或 ID',
  'picker.empty': '没有可选的匹配模型。',
  'picker.clear': '清除搜索',
  'picker.favorites': '收藏',
  'picker.recent': '最近选择',
  'picker.star': '收藏 {route} 的 {model}',
  'picker.default': '供应商默认',
  'picker.effort': '当前模型的推理档位',
  'picker.more': '再显示 {count} 项',
  'picker.manage': '在模型助手中管理',
  'picker.error': '无法读取会话目录或保存选择，请重试。',
  'picker.busy': '此会话正由其他 DSH 写入，请关闭其他实例后重试。',
  'picker.unavailable': '此选择已不可用，请重新查看会话目录。',
  'picker.noCatalog': '目录暂不可用 · {names}',
  'picker.noGroups': '无法读取供应商分组，按会话目录显示。',
  'picker.preference': '无法保存选模偏好，请重试。',
  'picker.locked': '当前会话暂时不允许切换模型。',
  'picker.disabled': '当前会话无法使用增强选模，请返回原生菜单。',
  'picker.dismiss': '关闭菜单',
}

export const pickerEn: Record<keyof typeof pickerZh, string> = {
  'picker.title': 'Choose by provider',
  'picker.compat': 'Compatibility mode',
  'picker.search': 'Provider, model or ID',
  'picker.empty': 'No available models match.',
  'picker.clear': 'Clear search',
  'picker.favorites': 'Favorites',
  'picker.recent': 'Recently selected',
  'picker.star': 'Favorite {model} on {route}',
  'picker.default': 'Provider default',
  'picker.effort': 'Current reasoning effort',
  'picker.more': 'Show {count} more',
  'picker.manage': 'Manage in Model Helper',
  'picker.error': 'Could not load models or save your selection. Try again.',
  'picker.busy': 'Another DSH instance is writing to this session. Close it and try again.',
  'picker.unavailable': 'That choice is unavailable. Check the session model list again.',
  'picker.noCatalog': 'Models unavailable · {names}',
  'picker.noGroups': 'Provider groups are unavailable. Showing the session model list.',
  'picker.preference': 'Could not save your preference. Try again.',
  'picker.locked': 'Model selection is locked in this session.',
  'picker.disabled': 'Enhanced selection is unavailable here. Return to the native menu.',
  'picker.dismiss': 'Close menu',
}

export const pickerStyles = `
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
`
