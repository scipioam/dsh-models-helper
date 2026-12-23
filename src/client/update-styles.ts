export const updateStyles = `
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
`
