export const appStyles = `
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
`
