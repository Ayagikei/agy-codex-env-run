/**
 * Native-themed Sidecar Auxiliary Pane UI for Project Run.
 *
 * Features:
 * - Default language: English ("en"), switchable to Simplified Chinese ("zh")
 *   and persisted on disk via /api/settings.
 * - Git Worktree switcher & live rescan bar for switching between main repo
 *   and linked worktrees without leaving the conversation.
 * - Dedicated Settings view for language, worktree discovery/inheritance,
 *   external terminal preference, and console options.
 */

function escapeHtmlAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeInlineJson(value) {
  return JSON.stringify(value ?? {}).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
}

export function renderAppHtml({ version = "0.2.0", initialSettings = null } = {}) {
  const safeVersion = escapeHtmlAttr(version);
  const initialLang = initialSettings?.language === "zh" ? "zh" : "en";
  const initialJson = safeInlineJson(initialSettings || {
    language: "auto",
    discoverWorktrees: true,
    inheritMainEnvConfig: true,
    externalTerminal: "auto",
    autoScrollOutput: true,
    outputTailLimit: 16384,
    expandCommandDetails: false,
  });

  return `<!doctype html>
<html lang="${initialLang === "zh" ? "zh-CN" : "en"}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Project Run</title>
  <script src="/preload.js"></script>
  <style>
    :root {
      color-scheme: light dark;
      --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto,
        "Helvetica Neue", Helvetica, Arial,
        "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei",
        "Noto Sans CJK SC", "Noto Sans SC", sans-serif;
      --font-mono: "JetBrains Mono", "SF Mono", ui-monospace, Menlo, Consolas,
        "Liberation Mono", monospace;

      --ui-bg: var(--background, #f8fafc);
      --ui-fg: var(--foreground, #0f172a);
      --ui-card: var(--card, #ffffff);
      --ui-muted-bg: var(--muted, rgba(15, 23, 42, 0.045));
      --ui-muted-fg: var(--muted-foreground, #64748b);
      --ui-border: var(--border, rgba(15, 23, 42, 0.11));
      --ui-border-strong: rgba(15, 23, 42, 0.22);
      --ui-primary: var(--primary, #0f172a);
      --ui-primary-fg: var(--primary-foreground, #ffffff);
      --ui-ring: var(--ring, rgba(37, 99, 235, 0.35));

      --tone-running: #2563eb;
      --tone-running-bg: rgba(37, 99, 235, 0.1);
      --tone-warning: #d97706;
      --tone-warning-bg: rgba(217, 119, 6, 0.11);
      --tone-success: #16a34a;
      --tone-success-bg: rgba(22, 163, 74, 0.1);
      --tone-danger: #dc2626;
      --tone-danger-bg: rgba(220, 38, 38, 0.1);
      --console-bg: var(--muted, #f1f5f9);
      --console-fg: var(--foreground, #0f172a);
    }

    @media (prefers-color-scheme: dark) {
      :root {
        --ui-bg: var(--background, #0d1117);
        --ui-fg: var(--foreground, #e6edf3);
        --ui-card: var(--card, #161b22);
        --ui-muted-bg: var(--muted, rgba(255, 255, 255, 0.055));
        --ui-muted-fg: var(--muted-foreground, #8b949e);
        --ui-border: var(--border, rgba(240, 246, 252, 0.12));
        --ui-border-strong: rgba(240, 246, 252, 0.24);
        --ui-primary: var(--primary, #f0f6fc);
        --ui-primary-fg: var(--primary-foreground, #0d1117);
        --ui-ring: var(--ring, rgba(88, 166, 255, 0.4));

        --tone-running: #58a6ff;
        --tone-running-bg: rgba(88, 166, 255, 0.14);
        --tone-warning: #f59e0b;
        --tone-warning-bg: rgba(245, 158, 11, 0.15);
        --tone-success: #3fb950;
        --tone-success-bg: rgba(63, 185, 80, 0.14);
        --tone-danger: #f85149;
        --tone-danger-bg: rgba(248, 81, 73, 0.14);
        --console-bg: var(--muted, #090d12);
        --console-fg: var(--foreground, #e6edf3);
      }
    }

    * {
      box-sizing: border-box;
    }

    [hidden] {
      display: none !important;
    }

    html, body {
      height: 100%;
      margin: 0;
      padding: 0;
      background: var(--ui-bg);
      color: var(--ui-fg);
      font-family: var(--font-sans);
      font-size: 13px;
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    .shell {
      display: flex;
      flex-direction: column;
      height: 100%;
      padding: 12px;
      gap: 10px;
      min-width: 0;
    }

    /* Top header */
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
      flex-shrink: 0;
    }

    .ws-strip {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      overflow-x: auto;
      scrollbar-width: none;
      flex: 1;
    }
    .ws-strip::-webkit-scrollbar {
      display: none;
    }

    .ws-pill {
      appearance: none;
      border: 1px solid var(--ui-border);
      background: var(--ui-card);
      color: var(--ui-muted-fg);
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      padding: 4px 10px;
      border-radius: 999px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      transition: background-color 140ms ease-out, color 140ms ease-out, border-color 140ms ease-out;
    }
    .ws-pill:hover {
      color: var(--ui-fg);
      border-color: var(--ui-border-strong);
    }
    .ws-pill[aria-selected="true"] {
      background: var(--ui-fg);
      color: var(--ui-bg);
      border-color: var(--ui-fg);
    }

    .ws-label-single {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      font-size: 12.5px;
      font-weight: 600;
      color: var(--ui-fg);
    }
    .ws-label-single span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .top-actions {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    /* Searchable Worktree Picker */
    .wt-picker {
      position: relative;
      flex-shrink: 0;
      min-width: 0;
    }
    .wt-trigger {
      width: 100%;
      appearance: none;
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 6px 9px;
      border: 1px solid var(--ui-border);
      border-radius: 9px;
      background: var(--ui-card);
      color: var(--ui-fg);
      font: inherit;
      font-size: 12px;
      text-align: left;
      cursor: pointer;
      min-width: 0;
      transition: border-color 140ms ease-out, background-color 140ms ease-out, box-shadow 140ms ease-out;
    }
    .wt-trigger:hover:not(:disabled) {
      border-color: var(--ui-border-strong);
      background: var(--ui-muted-bg);
    }
    .wt-trigger:focus-visible {
      outline: none;
      border-color: var(--tone-running);
      box-shadow: 0 0 0 2px var(--ui-ring);
    }
    .wt-trigger:disabled {
      cursor: default;
      opacity: 1;
    }
    .wt-icon {
      color: var(--ui-muted-fg);
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }
    .wt-trigger-text {
      display: flex;
      align-items: baseline;
      gap: 6px;
      flex: 1;
      min-width: 0;
      overflow: hidden;
    }
    .wt-trigger-branch {
      font-weight: 600;
      color: var(--ui-fg);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .wt-trigger-sub {
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--ui-muted-fg);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex-shrink: 1;
    }
    .wt-trigger-chev {
      color: var(--ui-muted-fg);
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .wt-trigger[aria-expanded="true"] .wt-trigger-chev {
      transform: rotate(180deg);
    }
    .wt-tag {
      font-size: 10.5px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--ui-muted-bg);
      color: var(--ui-muted-fg);
      white-space: nowrap;
      flex-shrink: 0;
    }
    .wt-tag[data-tone="inherited"] {
      background: var(--tone-warning-bg);
      color: var(--tone-warning);
    }
    .wt-tag[data-tone="active"] {
      background: var(--tone-running-bg);
      color: var(--tone-running);
    }

    .wt-popover {
      position: absolute;
      left: 0;
      right: 0;
      top: calc(100% + 4px);
      z-index: 40;
      border: 1px solid var(--ui-border-strong);
      border-radius: 10px;
      background: var(--ui-card);
      box-shadow: 0 12px 28px rgba(0, 0, 0, 0.22), 0 2px 6px rgba(0, 0, 0, 0.1);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .wt-search-row {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 7px 9px;
      border-bottom: 1px solid var(--ui-border);
      background: var(--ui-card);
    }
    .wt-search-input {
      flex: 1;
      min-width: 0;
      border: 0;
      outline: none;
      background: transparent;
      color: var(--ui-fg);
      font: inherit;
      font-size: 12px;
      padding: 1px 0;
    }
    .wt-search-input::placeholder {
      color: var(--ui-muted-fg);
    }
    .wt-list {
      max-height: 224px;
      overflow-y: auto;
      padding: 4px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .wt-option {
      appearance: none;
      border: 0;
      width: 100%;
      text-align: left;
      background: transparent;
      color: var(--ui-fg);
      font: inherit;
      padding: 6px 8px;
      border-radius: 7px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    .wt-option:hover,
    .wt-option[data-highlighted="true"] {
      background: var(--ui-muted-bg);
    }
    .wt-option[aria-selected="true"] {
      background: var(--tone-running-bg);
    }
    .wt-option-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      min-width: 0;
    }
    .wt-option-name {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-size: 12px;
      font-weight: 600;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .wt-option-badges {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .wt-option-path {
      font-family: var(--font-mono);
      font-size: 11px;
      color: var(--ui-muted-fg);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .wt-empty {
      padding: 14px 10px;
      text-align: center;
      font-size: 12px;
      color: var(--ui-muted-fg);
    }
    .wt-popover-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 5px 8px;
      border-top: 1px solid var(--ui-border);
      background: var(--ui-muted-bg);
      font-size: 11px;
      color: var(--ui-muted-fg);
    }

    /* Action control bar */
    .control-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex-shrink: 0;
    }

    .select-wrap {
      position: relative;
      flex: 1;
      min-width: 0;
    }

    select.action-select,
    select.setting-select {
      width: 100%;
      height: 34px;
      appearance: none;
      -webkit-appearance: none;
      border: 1px solid var(--ui-border);
      border-radius: 8px;
      background: var(--ui-card);
      color: var(--ui-fg);
      font: inherit;
      font-size: 13px;
      font-weight: 500;
      padding: 0 30px 0 10px;
      cursor: pointer;
      text-overflow: ellipsis;
      white-space: nowrap;
      overflow: hidden;
      transition: border-color 140ms ease-out, box-shadow 140ms ease-out;
    }
    select.setting-select {
      height: 30px;
      font-size: 12px;
      width: auto;
      min-width: 122px;
    }
    select.action-select:hover:not(:disabled),
    select.setting-select:hover:not(:disabled) {
      border-color: var(--ui-border-strong);
    }
    select.action-select:focus-visible,
    select.setting-select:focus-visible {
      outline: none;
      border-color: var(--tone-running);
      box-shadow: 0 0 0 2px var(--ui-ring);
    }
    select.action-select:disabled,
    select.setting-select:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .select-chevron {
      position: absolute;
      right: 8px;
      top: 50%;
      transform: translateY(-50%);
      pointer-events: none;
      color: var(--ui-muted-fg);
      display: flex;
      align-items: center;
    }

    /* Buttons */
    .btn {
      appearance: none;
      border: 1px solid var(--ui-border);
      border-radius: 8px;
      height: 34px;
      padding: 0 12px;
      font: inherit;
      font-size: 12.5px;
      font-weight: 600;
      background: var(--ui-card);
      color: var(--ui-fg);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      flex-shrink: 0;
      white-space: nowrap;
      transition: transform 110ms ease-out, background-color 140ms ease-out, border-color 140ms ease-out, opacity 140ms ease-out;
    }
    .btn:hover:not(:disabled) {
      border-color: var(--ui-border-strong);
      background: var(--ui-muted-bg);
    }
    .btn:active:not(:disabled) {
      transform: translateY(1px);
    }
    .btn:focus-visible {
      outline: none;
      box-shadow: 0 0 0 2px var(--ui-ring);
    }
    .btn:disabled {
      opacity: 0.48;
      cursor: not-allowed;
    }

    .btn-icon {
      width: 34px;
      padding: 0;
    }
    .btn-sm {
      height: 26px;
      padding: 0 8px;
      border-radius: 6px;
      font-size: 12px;
      font-weight: 500;
    }
    .btn-sm.btn-icon {
      width: 26px;
      padding: 0;
    }
    .btn-ghost {
      border-color: transparent;
      background: transparent;
      color: var(--ui-muted-fg);
    }
    .btn-ghost:hover:not(:disabled) {
      border-color: transparent;
      background: var(--ui-muted-bg);
      color: var(--ui-fg);
    }
    .btn-ghost[aria-pressed="true"] {
      background: var(--ui-muted-bg);
      color: var(--ui-fg);
    }

    .btn-primary {
      background: var(--ui-primary);
      color: var(--ui-primary-fg);
      border-color: var(--ui-primary);
    }
    .btn-primary:hover:not(:disabled) {
      background: var(--ui-primary);
      opacity: 0.9;
    }

    .btn-danger {
      background: var(--tone-danger-bg);
      color: var(--tone-danger);
      border-color: rgba(220, 38, 38, 0.28);
    }
    .btn-danger:hover:not(:disabled) {
      background: rgba(220, 38, 38, 0.18);
      border-color: var(--tone-danger);
    }

    svg.ico {
      width: 15px;
      height: 15px;
      stroke-width: 1.65;
      flex-shrink: 0;
    }

    /* Alerts & validation */
    .alert {
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
      line-height: 1.45;
      border: 1px solid rgba(220, 38, 38, 0.28);
      background: var(--tone-danger-bg);
      color: var(--tone-danger);
      word-break: break-word;
      flex-shrink: 0;
    }
    .alert-warn {
      border-color: rgba(217, 119, 6, 0.28);
      background: var(--tone-warning-bg);
      color: var(--tone-warning);
    }

    /* Inspector */
    details.inspector {
      border: 1px solid var(--ui-border);
      border-radius: 10px;
      background: var(--ui-card);
      overflow: hidden;
      flex-shrink: 0;
    }
    details.inspector > summary {
      list-style: none;
      cursor: pointer;
      padding: 8px 10px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      user-select: none;
      font-size: 12px;
      color: var(--ui-muted-fg);
    }
    details.inspector > summary::-webkit-details-marker {
      display: none;
    }
    .summary-left {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
      flex: 1;
    }
    .summary-cmd-preview {
      font-family: var(--font-mono);
      font-size: 11.5px;
      color: var(--ui-fg);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }
    .chev {
      transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1);
      flex-shrink: 0;
    }
    details.inspector[open] .chev {
      transform: rotate(90deg);
    }
    .inspector-body {
      padding: 9px 10px 10px 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      border-top: 1px solid var(--ui-border);
    }
    .cmd-box {
      position: relative;
      border-radius: 6px;
      background: var(--console-bg);
      border: 1px solid var(--ui-border);
      padding: 8px 34px 8px 9px;
      font-family: var(--font-mono);
      font-size: 11.5px;
      line-height: 1.45;
      color: var(--console-fg);
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 112px;
      overflow-y: auto;
    }
    .cmd-copy {
      position: absolute;
      top: 5px;
      right: 5px;
    }
    .meta-grid {
      display: grid;
      grid-template-columns: auto 1fr;
      gap: 4px 10px;
      font-size: 11.5px;
      align-items: baseline;
    }
    .meta-key {
      color: var(--ui-muted-fg);
      white-space: nowrap;
    }
    .meta-val {
      font-family: var(--font-mono);
      color: var(--ui-fg);
      word-break: break-all;
    }

    /* Output console card */
    .console-card {
      flex: 1;
      min-height: 150px;
      display: flex;
      flex-direction: column;
      border: 1px solid var(--ui-border);
      border-radius: 10px;
      background: var(--ui-card);
      overflow: hidden;
      position: relative;
    }
    .console-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 10px;
      border-bottom: 1px solid var(--ui-border);
      min-width: 0;
    }
    .status-group {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
      flex: 1;
    }
    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 999px;
      background: var(--ui-muted-fg);
      flex-shrink: 0;
    }
    .status-dot[data-status="running"] {
      background: var(--tone-running);
      animation: pulse 1.5s ease-in-out infinite;
    }
    .status-dot[data-status="stopping"] {
      background: var(--tone-warning);
    }
    .status-dot[data-status="done"] {
      background: var(--tone-success);
    }
    .status-dot[data-status="failed"] {
      background: var(--tone-danger);
    }
    .status-dot[data-status="stopped"] {
      background: var(--ui-muted-fg);
    }
    .run-title {
      font-size: 12px;
      font-weight: 600;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .meta-badges {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
      font-variant-numeric: tabular-nums;
    }
    .pill-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: var(--ui-muted-bg);
      color: var(--ui-muted-fg);
      font-family: var(--font-mono);
      font-variant-numeric: tabular-nums;
    }
    .pill-badge[data-tone="running"] {
      background: var(--tone-running-bg);
      color: var(--tone-running);
    }
    .pill-badge[data-tone="success"] {
      background: var(--tone-success-bg);
      color: var(--tone-success);
    }
    .pill-badge[data-tone="danger"] {
      background: var(--tone-danger-bg);
      color: var(--tone-danger);
    }
    .pill-badge[data-tone="warning"] {
      background: var(--tone-warning-bg);
      color: var(--tone-warning);
    }
    pre.console-body {
      flex: 1;
      margin: 0;
      padding: 10px;
      background: var(--console-bg);
      color: var(--console-fg);
      font-family: var(--font-mono);
      font-size: 11.5px;
      line-height: 1.5;
      overflow: auto;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .console-placeholder {
      color: var(--ui-muted-fg);
      font-family: var(--font-sans);
      font-size: 12px;
    }
    .jump-bottom {
      position: absolute;
      right: 12px;
      bottom: 46px;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
    }
    .failure-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 10px;
      border-top: 1px solid rgba(220, 38, 38, 0.22);
      background: var(--tone-danger-bg);
      font-size: 12px;
      color: var(--tone-danger);
    }

    /* Empty states */
    .empty-state {
      border: 1px solid var(--ui-border);
      border-radius: 10px;
      background: var(--ui-card);
      padding: 18px 14px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .empty-title {
      margin: 0;
      font-size: 13px;
      font-weight: 600;
      color: var(--ui-fg);
    }
    .empty-desc {
      margin: 0;
      font-size: 12px;
      color: var(--ui-muted-fg);
      line-height: 1.55;
    }

    /* Dedicated Settings Page */
    .settings-page {
      display: flex;
      flex-direction: column;
      gap: 12px;
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding-bottom: 8px;
    }
    .settings-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-bottom: 6px;
      border-bottom: 1px solid var(--ui-border);
    }
    .settings-header-left {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .settings-title {
      margin: 0;
      font-size: 13.5px;
      font-weight: 600;
    }
    .settings-group {
      border: 1px solid var(--ui-border);
      border-radius: 10px;
      background: var(--ui-card);
      overflow: hidden;
    }
    .settings-group-title {
      padding: 8px 12px;
      font-size: 11px;
      font-weight: 600;
      letter-spacing: 0.04em;
      text-transform: uppercase;
      color: var(--ui-muted-fg);
      background: var(--ui-muted-bg);
      border-bottom: 1px solid var(--ui-border);
    }
    .setting-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 10px 12px;
      border-bottom: 1px solid var(--ui-border);
    }
    .setting-row:last-child {
      border-bottom: 0;
    }
    .setting-copy {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      flex: 1;
    }
    .setting-label {
      font-size: 12.5px;
      font-weight: 500;
      color: var(--ui-fg);
    }
    .setting-desc {
      font-size: 11.5px;
      color: var(--ui-muted-fg);
      line-height: 1.45;
    }

    /* Native accessible switch */
    .switch {
      position: relative;
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
      cursor: pointer;
    }
    .switch input {
      position: absolute;
      opacity: 0;
      width: 34px;
      height: 20px;
      margin: 0;
      cursor: pointer;
    }
    .switch-track {
      width: 34px;
      height: 20px;
      border-radius: 999px;
      background: var(--ui-border-strong);
      transition: background-color 150ms ease-out;
      position: relative;
    }
    .switch-track::after {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 16px;
      height: 16px;
      border-radius: 999px;
      background: #ffffff;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
      transition: transform 150ms cubic-bezier(0.22, 1, 0.36, 1);
    }
    .switch input:checked + .switch-track {
      background: var(--tone-running);
    }
    .switch input:checked + .switch-track::after {
      transform: translateX(14px);
    }
    .switch input:focus-visible + .switch-track {
      box-shadow: 0 0 0 2px var(--ui-ring);
    }

    .settings-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 2px 2px 0 2px;
      font-size: 11.5px;
      color: var(--ui-muted-fg);
    }
    .settings-saved {
      color: var(--tone-success);
      font-weight: 500;
    }

    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.42; }
    }
    @keyframes spin {
      to { transform: rotate(360deg); }
    }
    .spin {
      animation: spin 0.8s linear infinite;
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body data-version="${safeVersion}">
  <main class="shell" id="app">
    <!-- Runner View -->
    <div id="runnerView" style="display:flex;flex-direction:column;gap:10px;flex:1;min-height:0;">
      <header class="topbar">
        <div class="ws-strip" id="wsStrip" role="tablist" aria-label="Workspaces"></div>
        <div class="top-actions">
          <button type="button" class="btn btn-sm btn-icon btn-ghost" id="refreshBtn" aria-label="Refresh">
            <svg class="ico" id="refreshIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
              <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
              <path d="M16 16h5v5" />
            </svg>
          </button>
          <button type="button" class="btn btn-sm btn-icon btn-ghost" id="settingsBtn" aria-label="Settings">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="3" />
              <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z" />
            </svg>
          </button>
        </div>
      </header>

      <!-- Searchable Git Worktree Switcher -->
      <div id="wtBar" class="wt-picker" hidden>
        <button type="button" id="wtTrigger" class="wt-trigger" aria-haspopup="listbox" aria-expanded="false">
          <span class="wt-icon" aria-hidden="true">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <line x1="6" y1="3" x2="6" y2="15" />
              <circle cx="18" cy="6" r="3" />
              <circle cx="6" cy="18" r="3" />
              <path d="M18 9a9 9 0 0 1-9 9" />
            </svg>
          </span>
          <span class="wt-trigger-text">
            <span id="wtTriggerBranch" class="wt-trigger-branch"></span>
            <span id="wtTriggerSub" class="wt-trigger-sub"></span>
          </span>
          <span id="wtBadge" class="wt-tag" hidden></span>
          <span id="wtTriggerChev" class="wt-trigger-chev" aria-hidden="true">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="m6 9 6 6 6-6" />
            </svg>
          </span>
        </button>

        <div id="wtPopover" class="wt-popover" hidden>
          <div class="wt-search-row">
            <span class="wt-icon" aria-hidden="true">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="11" cy="11" r="7" />
                <path d="m21 21-4.3-4.3" />
              </svg>
            </span>
            <input type="text" id="wtSearchInput" class="wt-search-input" autocomplete="off" spellcheck="false" />
            <button type="button" id="wtClearSearch" class="btn btn-sm btn-icon btn-ghost" hidden aria-label="Clear search">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="M18 6 6 18" />
                <path d="m6 6 12 12" />
              </svg>
            </button>
          </div>
          <div id="wtList" class="wt-list" role="listbox"></div>
          <div class="wt-popover-foot">
            <span id="wtCountHint"></span>
            <button type="button" id="wtRescanBtn" class="btn btn-sm btn-ghost"></button>
          </div>
        </div>
      </div>

      <div id="alertBox" class="alert" role="alert" hidden></div>
      <div id="issuesBox" class="alert alert-warn" hidden></div>

      <section id="emptyBox" class="empty-state" hidden>
        <h2 class="empty-title" id="emptyTitle"></h2>
        <p class="empty-desc" id="emptyDesc"></p>
      </section>

      <section id="runnerSection" style="display:flex;flex-direction:column;gap:10px;flex:1;min-height:0;" hidden>
        <div class="control-row">
          <div class="select-wrap">
            <select id="actionSelect" class="action-select" aria-label="Run action"></select>
            <span class="select-chevron" aria-hidden="true">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </div>

          <button type="button" class="btn btn-primary" id="runBtn">
            <svg class="ico" viewBox="0 0 24 24" fill="currentColor" stroke="none">
              <path d="M7 5.5c0-1.1 1.2-1.8 2.1-1.2l10.2 6.5c.9.6.9 1.8 0 2.4L9.1 19.7c-.9.6-2.1-.1-2.1-1.2v-13Z" />
            </svg>
            <span id="runBtnLabel">Run</span>
          </button>

          <button type="button" class="btn btn-danger" id="stopBtn" hidden>
            <svg class="ico" viewBox="0 0 24 24" fill="currentColor" stroke="none">
              <rect x="6" y="6" width="12" height="12" rx="2" />
            </svg>
            <span id="stopBtnLabel">Stop</span>
          </button>

          <button type="button" class="btn btn-icon" id="termBtn" title="Run in external terminal" aria-label="Run in external terminal">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="4 17 10 11 4 5" />
              <line x1="12" y1="19" x2="20" y2="19" />
            </svg>
          </button>
        </div>

        <details class="inspector" id="inspector">
          <summary>
            <span class="summary-left">
              <svg class="ico chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="m9 18 6-6-6-6" />
              </svg>
              <span id="summaryCmd" class="summary-cmd-preview"></span>
            </span>
            <span id="summarySource" style="font-size:11px;flex-shrink:0;"></span>
          </summary>
          <div class="inspector-body">
            <div class="cmd-box">
              <span id="fullCmd"></span>
              <button type="button" class="btn btn-sm btn-ghost cmd-copy" id="copyCmdBtn" aria-label="Copy command">
                <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                  <rect x="9" y="9" width="13" height="13" rx="2" />
                  <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                </svg>
              </button>
            </div>
            <div class="meta-grid">
              <span class="meta-key" id="cwdLabel">Working dir</span>
              <span class="meta-val" id="cwdVal"></span>
              <span class="meta-key" id="fileLabel">Source file</span>
              <span class="meta-val" id="fileVal"></span>
            </div>
          </div>
        </details>

        <div class="console-card">
          <div class="console-head">
            <div class="status-group">
              <span class="status-dot" id="statusDot" data-status="idle"></span>
              <span class="run-title" id="runTitle"></span>
            </div>
            <div class="meta-badges">
              <span class="pill-badge" id="statusBadge" hidden></span>
              <span class="pill-badge" id="elapsedBadge" hidden></span>
              <button type="button" class="btn btn-sm btn-ghost" id="copyOutBtn" hidden></button>
            </div>
          </div>

          <pre class="console-body" id="consoleOut"></pre>

          <button type="button" class="btn btn-sm jump-bottom" id="jumpBottomBtn" hidden></button>

          <div class="failure-bar" id="failureBar" hidden>
            <span id="failureHint"></span>
            <button type="button" class="btn btn-sm btn-danger" id="sendChatBtn"></button>
          </div>
        </div>
      </section>
    </div>

    <!-- Dedicated Settings View -->
    <section id="settingsView" class="settings-page" hidden aria-label="Settings">
      <div class="settings-header">
        <div class="settings-header-left">
          <button type="button" class="btn btn-sm btn-ghost" id="backBtn">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
              <path d="m15 18-6-6 6-6" />
            </svg>
            <span id="backBtnLabel">Back</span>
          </button>
          <h2 class="settings-title" id="settingsTitle">Settings</h2>
        </div>
        <span id="settingsSavedBadge" class="settings-saved" hidden></span>
      </div>

      <div id="settingsErrorBox" class="alert" role="alert" hidden></div>

      <div class="settings-group">
        <div class="settings-group-title" id="groupGeneralTitle">General</div>
        <div class="setting-row">
          <div class="setting-copy">
            <label class="setting-label" for="settingLanguage" id="lblLanguage">Language</label>
            <span class="setting-desc" id="descLanguage">Interface language for the Project Run panel.</span>
          </div>
          <div class="select-wrap" style="flex:0 0 auto;">
            <select id="settingLanguage" class="setting-select">
              <option value="auto" id="optLangAuto">Auto (System)</option>
              <option value="en">English</option>
              <option value="zh">简体中文</option>
            </select>
            <span class="select-chevron" aria-hidden="true">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </div>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title" id="groupWorktreesTitle">Git Worktrees</div>
        <div class="setting-row">
          <div class="setting-copy">
            <label class="setting-label" for="settingDiscoverWorktrees" id="lblDiscoverWorktrees">Discover Git worktrees</label>
            <span class="setting-desc" id="descDiscoverWorktrees">Scan git worktree list so you can switch and run actions in any worktree.</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="settingDiscoverWorktrees" />
            <span class="switch-track"></span>
          </label>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <label class="setting-label" for="settingInheritMain" id="lblInheritMain">Inherit main repo config</label>
            <span class="setting-desc" id="descInheritMain">Use main worktree .codex/environments/*.toml when a linked worktree has none, while still executing inside the selected worktree.</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="settingInheritMain" />
            <span class="switch-track"></span>
          </label>
        </div>
      </div>

      <div class="settings-group">
        <div class="settings-group-title" id="groupExecutionTitle">Execution & Console</div>
        <div class="setting-row">
          <div class="setting-copy">
            <label class="setting-label" for="settingTerminal" id="lblTerminal">External terminal</label>
            <span class="setting-desc" id="descTerminal">Terminal app launched by the external terminal button.</span>
          </div>
          <div class="select-wrap" style="flex:0 0 auto;">
            <select id="settingTerminal" class="setting-select">
              <option value="auto">Auto</option>
              <option value="ghostty">Ghostty</option>
              <option value="iterm">iTerm</option>
              <option value="terminal">Terminal</option>
            </select>
            <span class="select-chevron" aria-hidden="true">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <label class="setting-label" for="settingTailLimit" id="lblTailLimit">Output buffer</label>
            <span class="setting-desc" id="descTailLimit">Maximum characters kept in the live output console.</span>
          </div>
          <div class="select-wrap" style="flex:0 0 auto;">
            <select id="settingTailLimit" class="setting-select">
              <option value="16384">16 KB</option>
              <option value="32768">32 KB</option>
              <option value="65536">64 KB</option>
            </select>
            <span class="select-chevron" aria-hidden="true">
              <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
                <path d="m6 9 6 6 6-6" />
              </svg>
            </span>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <label class="setting-label" for="settingAutoScroll" id="lblAutoScroll">Auto-scroll live output</label>
            <span class="setting-desc" id="descAutoScroll">Keep the console pinned to the latest line while an action is running.</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="settingAutoScroll" />
            <span class="switch-track"></span>
          </label>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <label class="setting-label" for="settingExpandDetails" id="lblExpandDetails">Expand command details</label>
            <span class="setting-desc" id="descExpandDetails">Open the command and working directory inspector by default.</span>
          </div>
          <label class="switch">
            <input type="checkbox" id="settingExpandDetails" />
            <span class="switch-track"></span>
          </label>
        </div>
      </div>

      <div class="settings-footer">
        <span id="settingsVersion">v${safeVersion}</span>
        <button type="button" class="btn btn-sm" id="resetSettingsBtn">Reset defaults</button>
      </div>
    </section>
  </main>

  <script>
    (() => {
      const COPY = {
        en: {
          run: "Run",
          stop: "Stop",
          stopping: "Stopping…",
          openTerminal: "Run in external terminal (for interactive scripts)",
          refresh: "Refresh workspaces & worktrees",
          settings: "Settings",
          back: "Back",
          cwd: "Working dir",
          file: "Source file",
          idleTitle: "Run output",
          idlePlaceholder: "Select an action above and click Run to stream live output here.",
          noOutputYet: "Process started, waiting for output…",
          copyOut: "Copy",
          copied: "Copied",
          jumpBottom: "Jump to latest",
          statusRunning: "Running",
          statusStopping: "Stopping",
          statusDone: "Succeeded",
          statusFailed: "Exit ",
          statusStopped: "Stopped",
          loadingTitle: "Loading workspace actions…",
          loadingDesc: "Syncing active workspace, git worktrees, and .codex/environments configuration.",
          noWorkspaceTitle: "No active workspace",
          noWorkspaceDesc: "Open a project folder in Antigravity to load actions from .codex/environments/*.toml.",
          noEnvTitle: "No Codex run actions found",
          noEnvDesc: "No [[actions]] entries were found in .codex/environments/*.toml for this worktree. Use /run in chat to add one.",
          failedBanner: "Action failed",
          sendToChat: "Send failure to chat",
          sendingToChat: "Sending…",
          sentToChat: "Sent to chat",
          issuesPrefix: "Config notice: ",
          wtMain: "main",
          wtInherited: "inherited",
          wtRunning: "running",
          wtLabel: "Git worktree",
          wtSearchPlaceholder: "Search branch, folder, or path…",
          wtNoMatches: "No matching worktrees",
          wtRescan: "Rescan",
          wtCount: " worktrees",
          groupGeneral: "General",
          groupWorktrees: "Git Worktrees",
          groupExecution: "Execution & Console",
          lblLanguage: "Language",
          descLanguage: "Follow browser/system language by default, or pin a specific language.",
          langAuto: "Auto (System)",
          lblDiscoverWorktrees: "Discover Git worktrees",
          descDiscoverWorktrees: "Scan git worktree list so you can switch and run actions in any worktree.",
          lblInheritMain: "Inherit main repo config",
          descInheritMain: "Use main worktree .codex/environments/*.toml when a linked worktree has none, while executing in the selected worktree.",
          lblTerminal: "External terminal",
          descTerminal: "Terminal application launched by the external terminal button.",
          termAuto: "Auto",
          lblTailLimit: "Output buffer",
          descTailLimit: "Maximum characters retained in the live output console.",
          lblAutoScroll: "Auto-scroll live output",
          descAutoScroll: "Keep the console pinned to the latest line while an action runs.",
          lblExpandDetails: "Expand command details",
          descExpandDetails: "Open the command and working directory inspector by default.",
          resetDefaults: "Reset defaults",
          saved: "Saved",
        },
        zh: {
          run: "运行",
          stop: "停止",
          stopping: "停止中…",
          openTerminal: "在外部终端中运行（适合交互式命令）",
          refresh: "刷新工作区与工作树",
          settings: "设置",
          back: "返回",
          cwd: "工作目录",
          file: "来源文件",
          idleTitle: "运行输出",
          idlePlaceholder: "选择上方动作并点击“运行”，实时输出会显示在这里。",
          noOutputYet: "进程已启动，正在等待输出…",
          copyOut: "复制",
          copied: "已复制",
          jumpBottom: "回到底部",
          statusRunning: "运行中",
          statusStopping: "正在停止",
          statusDone: "已完成",
          statusFailed: "退出码 ",
          statusStopped: "已停止",
          loadingTitle: "正在读取项目动作…",
          loadingDesc: "正在同步当前会话工作区、Git 工作树与 .codex/environments 配置。",
          noWorkspaceTitle: "当前未打开工作区",
          noWorkspaceDesc: "请先在 Antigravity 中打开一个项目目录，面板会自动扫描 .codex/environments/*.toml。",
          noEnvTitle: "未检测到 Codex 运行动作",
          noEnvDesc: "当前工作树下没有 .codex/environments/*.toml，或文件中尚未定义 [[actions]]。可在对话中输入 /run 让 Agent 自动创建。",
          failedBanner: "命令执行失败",
          sendToChat: "发送报错到当前对话",
          sendingToChat: "发送中…",
          sentToChat: "已发送到对话",
          issuesPrefix: "配置提示：",
          wtMain: "主仓",
          wtInherited: "继承主仓配置",
          wtRunning: "运行中",
          wtLabel: "Git 工作树",
          wtSearchPlaceholder: "搜索分支、目录名或路径…",
          wtNoMatches: "没有匹配的工作树",
          wtRescan: "重新扫描",
          wtCount: " 个工作树",
          groupGeneral: "通用",
          groupWorktrees: "Git 工作树",
          groupExecution: "运行与控制台",
          lblLanguage: "界面语言",
          descLanguage: "默认跟随系统/浏览器语言自动切换，也可手动固定语言。",
          langAuto: "跟随系统",
          lblDiscoverWorktrees: "自动扫描 Git 工作树",
          descDiscoverWorktrees: "扫描当前仓库的 git worktree list，支持在面板内切换任意工作树并运行。",
          lblInheritMain: "继承主仓运行配置",
          descInheritMain: "当子工作树无独立 .codex/environments/*.toml 时，复用主仓配置并在所选工作树目录内执行。",
          lblTerminal: "外部终端",
          descTerminal: "点击外部终端按钮时优先拉起的终端应用。",
          termAuto: "自动检测",
          lblTailLimit: "输出缓冲上限",
          descTailLimit: "实时输出控制台保留的最大字符长度。",
          lblAutoScroll: "自动滚动输出",
          descAutoScroll: "动作运行时自动保持控制台滚动在最新一行。",
          lblExpandDetails: "默认展开命令详情",
          descExpandDetails: "打开面板时自动展开命令、工作目录与来源文件信息。",
          resetDefaults: "恢复默认",
          saved: "已保存",
        },
      };

      const ICON_PREFIX = {
        run: "▶",
        test: "◆",
        debug: "●",
        build: "▲",
        deploy: "↗",
        start: "▶",
        stop: "■",
        reset: "↺",
        e2e: "◈",
      };

      const INITIAL_SETTINGS = ${initialJson};
      let settings = { ...INITIAL_SETTINGS };
      let settingsMeta = null;
      let view = "runner"; // "runner" | "settings"

      const pageParams = new URLSearchParams(window.location.search);
      const conversationId = window.sidecar?.conversationId || pageParams.get("conversationId") || "";
      let workspaceUris = [];
      let selectedCwd = null;
      let chosenActionId = null;
      let state = null;
      let initialLoading = true;
      let switching = false;
      let syncSeq = 0;
      let requestError = "";
      let settingsError = "";
      let pending = false;
      let stickToBottom = settings.autoScrollOutput !== false;
      let sentRunId = null;
      let pollTimer = null;
      let savedTimer = null;
      let inspectorTouchedByUser = false;

      const $ = (id) => document.getElementById(id);
      const runnerView = $("runnerView");
      const settingsView = $("settingsView");
      const wsStrip = $("wsStrip");
      const refreshBtn = $("refreshBtn");
      const refreshIcon = $("refreshIcon");
      const settingsBtn = $("settingsBtn");
      const backBtn = $("backBtn");
      const backBtnLabel = $("backBtnLabel");
      const settingsTitle = $("settingsTitle");
      const settingsSavedBadge = $("settingsSavedBadge");
      const settingsErrorBox = $("settingsErrorBox");
      const wtBar = $("wtBar");
      const wtTrigger = $("wtTrigger");
      const wtTriggerBranch = $("wtTriggerBranch");
      const wtTriggerSub = $("wtTriggerSub");
      const wtTriggerChev = $("wtTriggerChev");
      const wtBadge = $("wtBadge");
      const wtPopover = $("wtPopover");
      const wtSearchInput = $("wtSearchInput");
      const wtClearSearch = $("wtClearSearch");
      const wtList = $("wtList");
      const wtCountHint = $("wtCountHint");
      const wtRescanBtn = $("wtRescanBtn");
      const optLangAuto = $("optLangAuto");
      let wtOpen = false;
      let wtQuery = "";
      let wtHighlightIndex = 0;
      const alertBox = $("alertBox");
      const issuesBox = $("issuesBox");
      const emptyBox = $("emptyBox");
      const emptyTitle = $("emptyTitle");
      const emptyDesc = $("emptyDesc");
      const runnerSection = $("runnerSection");
      const actionSelect = $("actionSelect");
      const runBtn = $("runBtn");
      const runBtnLabel = $("runBtnLabel");
      const stopBtn = $("stopBtn");
      const stopBtnLabel = $("stopBtnLabel");
      const termBtn = $("termBtn");
      const inspector = $("inspector");
      const summaryCmd = $("summaryCmd");
      const summarySource = $("summarySource");
      const fullCmd = $("fullCmd");
      const copyCmdBtn = $("copyCmdBtn");
      const cwdLabel = $("cwdLabel");
      const cwdVal = $("cwdVal");
      const fileLabel = $("fileLabel");
      const fileVal = $("fileVal");
      const statusDot = $("statusDot");
      const runTitle = $("runTitle");
      const statusBadge = $("statusBadge");
      const elapsedBadge = $("elapsedBadge");
      const copyOutBtn = $("copyOutBtn");
      const consoleOut = $("consoleOut");
      const jumpBottomBtn = $("jumpBottomBtn");
      const failureBar = $("failureBar");
      const failureHint = $("failureHint");
      const sendChatBtn = $("sendChatBtn");

      // Settings controls
      const settingLanguage = $("settingLanguage");
      const settingDiscoverWorktrees = $("settingDiscoverWorktrees");
      const settingInheritMain = $("settingInheritMain");
      const settingTerminal = $("settingTerminal");
      const settingTailLimit = $("settingTailLimit");
      const settingAutoScroll = $("settingAutoScroll");
      const settingExpandDetails = $("settingExpandDetails");
      const resetSettingsBtn = $("resetSettingsBtn");
      const settingsVersion = $("settingsVersion");

      function resolveLang() {
        if (settings.language === "zh") return "zh";
        if (settings.language === "en") return "en";
        return (navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en";
      }
      const t = () => COPY[resolveLang()];
      const baseName = (p) => String(p || "").replace(/[\\\\/]+$/, "").split(/[\\\\/]/).pop() || p;

      function shortWorktreePath(wt, repoRoot) {
        if (!wt?.cwd) return "";
        if (repoRoot && wt.cwd === repoRoot) return baseName(repoRoot);
        if (repoRoot && wt.cwd.startsWith(repoRoot + "/")) return wt.cwd.slice(repoRoot.length + 1);
        if (repoRoot && wt.cwd.startsWith(repoRoot + "\\\\")) return wt.cwd.slice(repoRoot.length + 1);
        const parts = wt.cwd.split(/[\\\\/]/).filter(Boolean);
        return parts.length > 3 ? "…/" + parts.slice(-3).join("/") : wt.cwd;
      }

      function filterWorktrees(worktrees, query) {
        const tokens = String(query || "").trim().toLowerCase().split(/\\s+/).filter(Boolean);
        if (!tokens.length) return worktrees;
        return worktrees.filter((wt) => {
          const hay = [wt.branch || "", wt.name || "", wt.cwd || "", wt.head || ""].join(" ").toLowerCase();
          return tokens.every((tok) => hay.includes(tok));
        });
      }

      function formatDuration(ms) {
        const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        if (h > 0) return h + "h " + m + "m";
        if (m > 0) return m + "m " + s + "s";
        return s + "s";
      }

      async function rawFetch(path, options = {}) {
        const fetcher = window.sidecar?.fetch
          ? window.sidecar.fetch.bind(window.sidecar)
          : (url, opts) => fetch(url, { ...opts, headers: { "Content-Type": "application/json", ...(opts?.headers || {}) } });
        const res = await fetcher(path, options);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          if (data && data.state) {
            state = data.state;
            if (state.selectedCwd) selectedCwd = state.selectedCwd;
          }
          throw new Error(data?.error || ("HTTP " + res.status));
        }
        return data;
      }

      function apiCall(path, body = {}) {
        return rawFetch(path, {
          method: "POST",
          body: JSON.stringify({
            conversationId,
            workspaceUris,
            selectedCwd,
            ...body,
          }),
        });
      }

      function applySettingsFromServer(nextSettings) {
        if (!nextSettings || typeof nextSettings !== "object") return;
        const prevExpand = settings.expandCommandDetails;
        settings = { ...settings, ...nextSettings };
        document.documentElement.lang = resolveLang() === "zh" ? "zh-CN" : "en";
        if (!inspectorTouchedByUser && prevExpand !== settings.expandCommandDetails) {
          inspector.open = Boolean(settings.expandCommandDetails);
        }
      }

      function getActiveRepoWorkspace() {
        const workspaces = state?.workspaces || [];
        if (!workspaces.length) return null;
        const currentCwd = state?.selectedCwd || selectedCwd;
        return (
          workspaces.find((w) => w.cwd === currentCwd || (w.worktrees || []).some((wt) => wt.cwd === currentCwd)) ||
          workspaces[0]
        );
      }

      function getSelectedAction() {
        const actions = state?.actions || [];
        return (
          actions.find((a) => a.id === chosenActionId) ||
          actions.find((a) => a.id === state?.run?.actionId) ||
          actions[0] ||
          null
        );
      }

      function buildActionLabels(actions) {
        const counts = new Map();
        for (const a of actions) counts.set(a.name, (counts.get(a.name) || 0) + 1);
        const map = new Map();
        for (const a of actions) {
          const prefix = ICON_PREFIX[a.icon || "run"] || "▶";
          const suffix = (counts.get(a.name) || 0) > 1 ? " (" + baseName(a.file) + ")" : "";
          map.set(a.id, prefix + " " + a.name + suffix);
        }
        return map;
      }

      function closeWorktreePicker() {
        if (!wtOpen) return;
        wtOpen = false;
        wtQuery = "";
        wtHighlightIndex = 0;
        wtSearchInput.value = "";
        wtPopover.hidden = true;
        wtTrigger.setAttribute("aria-expanded", "false");
      }

      function selectWorktreeCwd(cwd) {
        closeWorktreePicker();
        if (!cwd || cwd === state?.selectedCwd) return;
        selectedCwd = cwd;
        chosenActionId = null;
        switching = true;
        requestError = "";
        render();
        void syncState(true);
      }

      function renderWorktreeList(worktrees, repoRoot, activeWtCwd, activeRunsByCwd, copy) {
        const filtered = filterWorktrees(worktrees, wtQuery);
        if (wtHighlightIndex >= filtered.length) wtHighlightIndex = Math.max(0, filtered.length - 1);
        wtClearSearch.hidden = !wtQuery;
        wtSearchInput.placeholder = copy.wtSearchPlaceholder;
        wtRescanBtn.textContent = copy.wtRescan;
        wtCountHint.textContent =
          (wtQuery ? filtered.length + " / " : "") + worktrees.length + copy.wtCount;

        wtList.innerHTML = "";
        if (!filtered.length) {
          const empty = document.createElement("div");
          empty.className = "wt-empty";
          empty.textContent = copy.wtNoMatches;
          wtList.appendChild(empty);
          return;
        }

        filtered.forEach((wt, idx) => {
          const opt = document.createElement("button");
          opt.type = "button";
          opt.className = "wt-option";
          opt.setAttribute("role", "option");
          opt.setAttribute("aria-selected", String(wt.cwd === activeWtCwd));
          opt.dataset.highlighted = String(idx === wtHighlightIndex);
          opt.title = wt.cwd;

          const top = document.createElement("div");
          top.className = "wt-option-top";

          const left = document.createElement("span");
          left.className = "wt-option-name";
          if (activeRunsByCwd.has(wt.cwd) || wt.isRunning) {
            const dot = document.createElement("span");
            dot.className = "status-dot";
            dot.dataset.status = "running";
            left.appendChild(dot);
          }
          const branchText = document.createElement("span");
          branchText.textContent = wt.branch || wt.head || baseName(wt.cwd);
          left.appendChild(branchText);
          top.appendChild(left);

          const badges = document.createElement("span");
          badges.className = "wt-option-badges";
          if (wt.isMain) {
            const b = document.createElement("span");
            b.className = "wt-tag";
            b.textContent = copy.wtMain;
            badges.appendChild(b);
          }
          if (wt.configSource === "inherited") {
            const b = document.createElement("span");
            b.className = "wt-tag";
            b.dataset.tone = "inherited";
            b.textContent = copy.wtInherited;
            badges.appendChild(b);
          }
          top.appendChild(badges);

          const pathLine = document.createElement("div");
          pathLine.className = "wt-option-path";
          pathLine.textContent = shortWorktreePath(wt, repoRoot);

          opt.appendChild(top);
          opt.appendChild(pathLine);
          opt.addEventListener("mouseenter", () => {
            wtHighlightIndex = idx;
            Array.from(wtList.children).forEach((el, i) => {
              el.dataset.highlighted = String(i === wtHighlightIndex);
            });
          });
          opt.addEventListener("click", () => selectWorktreeCwd(wt.cwd));
          wtList.appendChild(opt);
        });
      }

      function renderSettingsPage() {
        const copy = t();
        backBtnLabel.textContent = copy.back;
        settingsTitle.textContent = copy.settings;
        $("groupGeneralTitle").textContent = copy.groupGeneral;
        $("groupWorktreesTitle").textContent = copy.groupWorktrees;
        $("groupExecutionTitle").textContent = copy.groupExecution;
        $("lblLanguage").textContent = copy.lblLanguage;
        $("descLanguage").textContent = copy.descLanguage;
        $("lblDiscoverWorktrees").textContent = copy.lblDiscoverWorktrees;
        $("descDiscoverWorktrees").textContent = copy.descDiscoverWorktrees;
        $("lblInheritMain").textContent = copy.lblInheritMain;
        $("descInheritMain").textContent = copy.descInheritMain;
        $("lblTerminal").textContent = copy.lblTerminal;
        $("descTerminal").textContent = copy.descTerminal;
        $("lblTailLimit").textContent = copy.lblTailLimit;
        $("descTailLimit").textContent = copy.descTailLimit;
        $("lblAutoScroll").textContent = copy.lblAutoScroll;
        $("descAutoScroll").textContent = copy.descAutoScroll;
        $("lblExpandDetails").textContent = copy.lblExpandDetails;
        $("descExpandDetails").textContent = copy.descExpandDetails;
        resetSettingsBtn.textContent = copy.resetDefaults;
        settingsSavedBadge.textContent = copy.saved;

        settingsErrorBox.hidden = !settingsError;
        settingsErrorBox.textContent = settingsError;

        optLangAuto.textContent = copy.langAuto;
        settingLanguage.value = ["auto", "en", "zh"].includes(settings.language) ? settings.language : "auto";
        settingDiscoverWorktrees.checked = settings.discoverWorktrees !== false;
        settingInheritMain.checked = settings.inheritMainEnvConfig !== false;

        // Populate terminal choices respecting detected platform options if available
        const termOpts = settingsMeta?.terminals?.options || ["auto", "ghostty", "iterm", "terminal"];
        const currentTermSig = Array.from(settingTerminal.options).map((o) => o.value + ":" + o.textContent).join("|");
        const nextTermList = termOpts.map((val) => ({
          val,
          label: val === "auto" ? copy.termAuto : val === "ghostty" ? "Ghostty" : val === "iterm" ? "iTerm" : "Terminal",
        }));
        const nextTermSig = nextTermList.map((x) => x.val + ":" + x.label).join("|");
        if (currentTermSig !== nextTermSig) {
          settingTerminal.innerHTML = "";
          for (const item of nextTermList) {
            const opt = document.createElement("option");
            opt.value = item.val;
            opt.textContent = item.label;
            settingTerminal.appendChild(opt);
          }
        }
        settingTerminal.value = termOpts.includes(settings.externalTerminal) ? settings.externalTerminal : "auto";

        settingTailLimit.value = String(settings.outputTailLimit || 16384);
        settingAutoScroll.checked = settings.autoScrollOutput !== false;
        settingExpandDetails.checked = Boolean(settings.expandCommandDetails);

        const ver = settingsMeta?.version || document.body.dataset.version || "0.2.0";
        settingsVersion.textContent = "agy-codex-env-run v" + ver;
      }

      function render() {
        const copy = t();
        runnerView.hidden = view !== "runner";
        settingsView.hidden = view !== "settings";
        settingsBtn.setAttribute("aria-pressed", String(view === "settings"));
        settingsBtn.title = copy.settings;
        refreshBtn.title = copy.refresh;

        if (view === "settings") {
          renderSettingsPage();
          return;
        }

        termBtn.title = copy.openTerminal;
        cwdLabel.textContent = copy.cwd;
        fileLabel.textContent = copy.file;
        jumpBottomBtn.textContent = copy.jumpBottom;
        wtTrigger.setAttribute("aria-label", copy.wtLabel);

        // Workspaces header (distinct repos)
        wsStrip.innerHTML = "";
        const workspaces = state?.workspaces || [];
        const activeRepo = getActiveRepoWorkspace();
        const activeRunsByCwd = new Map((state?.activeRuns || []).map((r) => [r.cwd, r]));

        if (workspaces.length > 1) {
          for (const ws of workspaces) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "ws-pill";
            btn.setAttribute("role", "tab");
            const isSelectedRepo = activeRepo && activeRepo.repoRoot === ws.repoRoot;
            btn.setAttribute("aria-selected", String(Boolean(isSelectedRepo)));
            const runningInRepo = (ws.worktrees || []).some((wt) => activeRunsByCwd.has(wt.cwd)) || activeRunsByCwd.has(ws.cwd);
            if (runningInRepo) {
              const dot = document.createElement("span");
              dot.className = "status-dot";
              dot.dataset.status = "running";
              btn.appendChild(dot);
            }
            const label = document.createElement("span");
            label.textContent = ws.name;
            btn.appendChild(label);
            btn.addEventListener("click", () => {
              selectedCwd = ws.cwd;
              chosenActionId = null;
              switching = true;
              render();
              void syncState(true);
            });
            wsStrip.appendChild(btn);
          }
        } else if (workspaces.length === 1) {
          const wrap = document.createElement("div");
          wrap.className = "ws-label-single";
          const span = document.createElement("span");
          span.textContent = workspaces[0].name;
          wrap.appendChild(span);
          wsStrip.appendChild(wrap);
        }

        // Searchable worktree picker (shown when repo has worktrees or git branch info)
        const worktrees = activeRepo?.worktrees || [];
        const selectedMeta = state?.selectedWorkspace || null;
        if (worktrees.length > 1 || (worktrees.length === 1 && worktrees[0].branch)) {
          wtBar.hidden = false;
          const activeWtCwd = state?.selectedCwd || worktrees[0]?.cwd;
          const activeWt = worktrees.find((w) => w.cwd === activeWtCwd) || worktrees[0];
          const primaryBranch = activeWt?.branch || activeWt?.head || baseName(activeWt?.cwd);
          const subPath = shortWorktreePath(activeWt, activeRepo?.repoRoot);
          wtTriggerBranch.textContent = primaryBranch;
          wtTriggerSub.textContent = subPath && subPath !== primaryBranch ? subPath : "";
          wtTrigger.title = activeWt?.cwd || "";
          wtTrigger.disabled = worktrees.length <= 1;
          wtTriggerChev.hidden = worktrees.length <= 1;
          wtTrigger.setAttribute("aria-expanded", String(wtOpen && worktrees.length > 1));

          if (selectedMeta?.configSource === "inherited") {
            wtBadge.hidden = false;
            wtBadge.dataset.tone = "inherited";
            wtBadge.textContent = copy.wtInherited;
          } else if (worktrees.length > 1) {
            wtBadge.hidden = false;
            wtBadge.dataset.tone = activeRunsByCwd.has(activeWtCwd) ? "active" : "neutral";
            wtBadge.textContent = worktrees.length + " wt";
          } else {
            wtBadge.hidden = true;
          }

          if (wtOpen && worktrees.length > 1) {
            wtPopover.hidden = false;
            renderWorktreeList(worktrees, activeRepo?.repoRoot, activeWtCwd, activeRunsByCwd, copy);
          } else {
            wtPopover.hidden = true;
          }
        } else {
          wtBar.hidden = true;
          closeWorktreePicker();
        }

        // Alerts & validation notices
        const combinedError = [requestError, state?.error].filter(Boolean).join("\\n");
        alertBox.hidden = !combinedError;
        alertBox.textContent = combinedError;

        const issues = state?.issues || [];
        if (issues.length > 0) {
          issuesBox.hidden = false;
          issuesBox.textContent =
            copy.issuesPrefix +
            issues.slice(0, 2).map((i) => i.message).join(" | ") +
            (issues.length > 2 ? " (+" + (issues.length - 2) + ")" : "");
        } else {
          issuesBox.hidden = true;
        }

        if (initialLoading && !state) {
          emptyBox.hidden = false;
          runnerSection.hidden = true;
          emptyTitle.textContent = copy.loadingTitle;
          emptyDesc.textContent = copy.loadingDesc;
          return;
        }

        if (!workspaces.length && !workspaceUris.length) {
          emptyBox.hidden = false;
          runnerSection.hidden = true;
          emptyTitle.textContent = copy.noWorkspaceTitle;
          emptyDesc.textContent = copy.noWorkspaceDesc;
          return;
        }

        const actions = state?.actions || [];
        if (!actions.length) {
          emptyBox.hidden = false;
          runnerSection.hidden = true;
          emptyTitle.textContent = copy.noEnvTitle;
          emptyDesc.textContent = copy.noEnvDesc;
          return;
        }

        emptyBox.hidden = true;
        runnerSection.hidden = false;

        // Action selector
        const selected = getSelectedAction();
        const labels = buildActionLabels(actions);
        const currentOptionsSig = Array.from(actionSelect.options).map((o) => o.value + ":" + o.textContent).join("|");
        const nextOptionsSig = actions.map((a) => a.id + ":" + labels.get(a.id)).join("|");
        if (currentOptionsSig !== nextOptionsSig) {
          actionSelect.innerHTML = "";
          for (const a of actions) {
            const opt = document.createElement("option");
            opt.value = a.id;
            opt.textContent = labels.get(a.id);
            actionSelect.appendChild(opt);
          }
        }
        if (selected && actionSelect.value !== selected.id) {
          actionSelect.value = selected.id;
        }

        const run = state?.run || null;
        const isRunning = run && (run.status === "running" || run.status === "stopping");
        runBtn.hidden = Boolean(isRunning);
        stopBtn.hidden = !isRunning;
        runBtnLabel.textContent = copy.run;
        stopBtnLabel.textContent = run?.status === "stopping" ? copy.stopping : copy.stop;

        const isStaleSelection = Boolean(selectedCwd && state?.selectedCwd && state.selectedCwd !== selectedCwd);
        runBtn.disabled = pending || switching || isStaleSelection || !selected || Boolean(isRunning);
        stopBtn.disabled = pending || run?.status === "stopping" || !run?.runId;
        termBtn.disabled = pending || switching || isStaleSelection || !selected;

        if (selected) {
          const singleLine = selected.command.replace(/\\s+/g, " ").trim();
          summaryCmd.textContent = singleLine;
          summarySource.textContent =
            selected.configSource === "inherited"
              ? baseName(selected.file) + " (" + copy.wtInherited + ")"
              : baseName(selected.file);
          fullCmd.textContent = selected.command;
          cwdVal.textContent = selected.cwd;
          fileVal.textContent = selected.file;
        }

        // Console header & output
        if (!run) {
          statusDot.dataset.status = "idle";
          runTitle.textContent = copy.idleTitle;
          statusBadge.hidden = true;
          elapsedBadge.hidden = true;
          copyOutBtn.hidden = true;
          failureBar.hidden = true;
          consoleOut.dataset.rawOutput = "";
          consoleOut.innerHTML = "";
          const ph = document.createElement("span");
          ph.className = "console-placeholder";
          ph.textContent = copy.idlePlaceholder;
          consoleOut.appendChild(ph);
          jumpBottomBtn.hidden = true;
          return;
        }

        statusDot.dataset.status = run.status;
        runTitle.textContent = run.name;

        statusBadge.hidden = false;
        if (run.status === "running") {
          statusBadge.dataset.tone = "running";
          statusBadge.textContent = copy.statusRunning;
        } else if (run.status === "stopping") {
          statusBadge.dataset.tone = "warning";
          statusBadge.textContent = copy.statusStopping;
        } else if (run.status === "done") {
          statusBadge.dataset.tone = "success";
          statusBadge.textContent = copy.statusDone;
        } else if (run.status === "failed") {
          statusBadge.dataset.tone = "danger";
          statusBadge.textContent = copy.statusFailed + (run.code ?? 1);
        } else {
          statusBadge.dataset.tone = "neutral";
          statusBadge.textContent = copy.statusStopped;
        }

        elapsedBadge.hidden = false;
        elapsedBadge.dataset.tone = isRunning ? "running" : "neutral";
        elapsedBadge.textContent = formatDuration(run.elapsedMs);

        copyOutBtn.hidden = !run.output;
        if (!copyOutBtn.dataset.copied) {
          copyOutBtn.textContent = copy.copyOut;
        }

        if (run.output) {
          if (consoleOut.dataset.rawOutput !== run.output) {
            consoleOut.dataset.rawOutput = run.output;
            consoleOut.textContent = run.output;
            if (stickToBottom && settings.autoScrollOutput !== false) {
              consoleOut.scrollTop = consoleOut.scrollHeight;
            }
          }
        } else {
          consoleOut.dataset.rawOutput = "";
          consoleOut.innerHTML = "";
          const ph = document.createElement("span");
          ph.className = "console-placeholder";
          ph.textContent = isRunning ? copy.noOutputYet : copy.idlePlaceholder;
          consoleOut.appendChild(ph);
        }

        jumpBottomBtn.hidden = stickToBottom || !run.output;

        const canSendChat = Boolean(window.sidecar?.agent?.sendMessage && window.sidecar?.conversationId);
        if (run.status === "failed" && canSendChat) {
          failureBar.hidden = false;
          failureHint.textContent = copy.failedBanner + " (exit " + (run.code ?? 1) + ")";
          const alreadySent = sentRunId === run.runId;
          sendChatBtn.disabled = alreadySent || sendChatBtn.dataset.sending === "1";
          if (sendChatBtn.dataset.sending === "1") {
            sendChatBtn.textContent = copy.sendingToChat;
          } else {
            sendChatBtn.textContent = alreadySent ? copy.sentToChat : copy.sendToChat;
          }
        } else {
          failureBar.hidden = true;
        }
      }

      function schedulePoll() {
        clearTimeout(pollTimer);
        if (document.visibilityState === "hidden") return;
        const isRunning = state?.run && (state.run.status === "running" || state.run.status === "stopping");
        const delay = isRunning ? 600 : 4000;
        pollTimer = setTimeout(() => {
          void pollStatus();
        }, delay);
      }

      async function syncState(rescan = true) {
        const ticket = ++syncSeq;
        refreshIcon.classList.add("spin");
        try {
          const next = await apiCall(rescan ? "/api/sync" : "/api/status");
          if (ticket !== syncSeq) return;
          state = next;
          if (next.settings) applySettingsFromServer(next.settings);
          if (next.selectedCwd) selectedCwd = next.selectedCwd;
          requestError = "";
        } catch (err) {
          if (ticket !== syncSeq) return;
          requestError = String(err?.message || err);
        } finally {
          if (ticket === syncSeq) {
            initialLoading = false;
            switching = false;
            refreshIcon.classList.remove("spin");
            render();
            schedulePoll();
          }
        }
      }

      async function pollStatus() {
        if (view === "settings" || switching) {
          schedulePoll();
          return;
        }
        const ticket = syncSeq;
        try {
          const next = await apiCall("/api/status");
          if (ticket !== syncSeq) return;
          state = next;
          if (next.settings) applySettingsFromServer(next.settings);
          if (next.selectedCwd) selectedCwd = next.selectedCwd;
          render();
        } catch {
          // Keep existing view on transient poll error.
        } finally {
          schedulePoll();
        }
      }

      function flashSaved() {
        clearTimeout(savedTimer);
        settingsSavedBadge.hidden = false;
        savedTimer = setTimeout(() => {
          settingsSavedBadge.hidden = true;
        }, 1600);
      }

      async function loadSettingsView() {
        settingsError = "";
        try {
          const data = await rawFetch("/api/settings", { method: "GET" });
          if (data.settings) applySettingsFromServer(data.settings);
          if (data.meta) settingsMeta = data.meta;
        } catch (err) {
          settingsError = String(err?.message || err);
        }
        render();
      }

      async function updateSetting(patch, rescanAfter = false) {
        settingsError = "";
        try {
          const data = await rawFetch("/api/settings", {
            method: "POST",
            body: JSON.stringify(patch),
          });
          if (data.settings) applySettingsFromServer(data.settings);
          if (data.meta) settingsMeta = data.meta;
          if (typeof patch.autoScrollOutput === "boolean") {
            stickToBottom = patch.autoScrollOutput;
          }
          if (typeof patch.expandCommandDetails === "boolean") {
            inspectorTouchedByUser = false;
            inspector.open = patch.expandCommandDetails;
          }
          flashSaved();
          render();
          if (rescanAfter) void syncState(true);
        } catch (err) {
          settingsError = String(err?.message || err);
          render();
        }
      }

      // Event listeners
      refreshBtn.addEventListener("click", () => {
        void syncState(true);
      });

      settingsBtn.addEventListener("click", () => {
        view = view === "settings" ? "runner" : "settings";
        render();
        if (view === "settings") void loadSettingsView();
        else void syncState(true);
      });

      backBtn.addEventListener("click", () => {
        view = "runner";
        render();
        void syncState(true);
      });

      wtTrigger.addEventListener("click", () => {
        if (wtTrigger.disabled) return;
        if (wtOpen) {
          closeWorktreePicker();
          return;
        }
        wtOpen = true;
        wtQuery = "";
        wtHighlightIndex = 0;
        wtSearchInput.value = "";
        render();
        setTimeout(() => wtSearchInput.focus(), 0);
      });

      wtSearchInput.addEventListener("input", () => {
        wtQuery = wtSearchInput.value;
        wtHighlightIndex = 0;
        const activeRepo = getActiveRepoWorkspace();
        const worktrees = activeRepo?.worktrees || [];
        const activeRunsByCwd = new Map((state?.activeRuns || []).map((r) => [r.cwd, r]));
        renderWorktreeList(worktrees, activeRepo?.repoRoot, state?.selectedCwd || worktrees[0]?.cwd, activeRunsByCwd, t());
      });

      wtSearchInput.addEventListener("keydown", (e) => {
        const activeRepo = getActiveRepoWorkspace();
        const filtered = filterWorktrees(activeRepo?.worktrees || [], wtQuery);
        if (e.key === "Escape") {
          e.preventDefault();
          closeWorktreePicker();
          wtTrigger.focus();
        } else if (e.key === "ArrowDown" && filtered.length) {
          e.preventDefault();
          wtHighlightIndex = (wtHighlightIndex + 1) % filtered.length;
          Array.from(wtList.children).forEach((el, i) => {
            el.dataset.highlighted = String(i === wtHighlightIndex);
            if (i === wtHighlightIndex) el.scrollIntoView({ block: "nearest" });
          });
        } else if (e.key === "ArrowUp" && filtered.length) {
          e.preventDefault();
          wtHighlightIndex = (wtHighlightIndex - 1 + filtered.length) % filtered.length;
          Array.from(wtList.children).forEach((el, i) => {
            el.dataset.highlighted = String(i === wtHighlightIndex);
            if (i === wtHighlightIndex) el.scrollIntoView({ block: "nearest" });
          });
        } else if (e.key === "Enter" && filtered[wtHighlightIndex]) {
          e.preventDefault();
          selectWorktreeCwd(filtered[wtHighlightIndex].cwd);
        }
      });

      wtClearSearch.addEventListener("click", () => {
        wtQuery = "";
        wtSearchInput.value = "";
        wtHighlightIndex = 0;
        wtSearchInput.focus();
        const activeRepo = getActiveRepoWorkspace();
        const worktrees = activeRepo?.worktrees || [];
        const activeRunsByCwd = new Map((state?.activeRuns || []).map((r) => [r.cwd, r]));
        renderWorktreeList(worktrees, activeRepo?.repoRoot, state?.selectedCwd || worktrees[0]?.cwd, activeRunsByCwd, t());
      });

      wtRescanBtn.addEventListener("click", () => {
        void syncState(true);
      });

      document.addEventListener("click", (e) => {
        if (wtOpen && !wtBar.contains(e.target)) {
          closeWorktreePicker();
        }
      });

      actionSelect.addEventListener("change", () => {
        chosenActionId = actionSelect.value;
        render();
      });

      inspector.addEventListener("toggle", () => {
        inspectorTouchedByUser = true;
      });

      settingLanguage.addEventListener("change", () => {
        void updateSetting({ language: settingLanguage.value });
      });
      settingDiscoverWorktrees.addEventListener("change", () => {
        void updateSetting({ discoverWorktrees: settingDiscoverWorktrees.checked }, true);
      });
      settingInheritMain.addEventListener("change", () => {
        void updateSetting({ inheritMainEnvConfig: settingInheritMain.checked }, true);
      });
      settingTerminal.addEventListener("change", () => {
        void updateSetting({ externalTerminal: settingTerminal.value });
      });
      settingTailLimit.addEventListener("change", () => {
        void updateSetting({ outputTailLimit: Number(settingTailLimit.value) });
      });
      settingAutoScroll.addEventListener("change", () => {
        void updateSetting({ autoScrollOutput: settingAutoScroll.checked });
      });
      settingExpandDetails.addEventListener("change", () => {
        void updateSetting({ expandCommandDetails: settingExpandDetails.checked });
      });

      resetSettingsBtn.addEventListener("click", async () => {
        settingsError = "";
        try {
          const data = await rawFetch("/api/settings/reset", { method: "POST", body: "{}" });
          if (data.settings) applySettingsFromServer(data.settings);
          if (data.meta) settingsMeta = data.meta;
          stickToBottom = settings.autoScrollOutput !== false;
          inspectorTouchedByUser = false;
          inspector.open = Boolean(settings.expandCommandDetails);
          flashSaved();
          render();
          void syncState(true);
        } catch (err) {
          settingsError = String(err?.message || err);
          render();
        }
      });

      runBtn.addEventListener("click", async () => {
        const selected = getSelectedAction();
        if (!selected || pending) return;
        pending = true;
        stickToBottom = settings.autoScrollOutput !== false;
        requestError = "";
        render();
        try {
          const next = await apiCall("/api/run", {
            id: selected.id,
            command: selected.command,
            cwd: selected.cwd,
          });
          state = next;
          if (next.selectedCwd) selectedCwd = next.selectedCwd;
        } catch (err) {
          requestError = String(err?.message || err);
        } finally {
          pending = false;
          render();
          schedulePoll();
        }
      });

      stopBtn.addEventListener("click", async () => {
        const run = state?.run;
        if (!run || pending) return;
        pending = true;
        requestError = "";
        render();
        try {
          const next = await apiCall("/api/stop", {
            runId: run.runId,
            cwd: run.cwd,
          });
          state = next;
        } catch (err) {
          requestError = String(err?.message || err);
        } finally {
          pending = false;
          render();
          schedulePoll();
        }
      });

      termBtn.addEventListener("click", async () => {
        const selected = getSelectedAction();
        if (!selected || pending) return;
        pending = true;
        requestError = "";
        render();
        try {
          await apiCall("/api/open-terminal", {
            id: selected.id,
            command: selected.command,
            cwd: selected.cwd,
          });
        } catch (err) {
          requestError = String(err?.message || err);
        } finally {
          pending = false;
          render();
        }
      });

      consoleOut.addEventListener("scroll", () => {
        const gap = consoleOut.scrollHeight - consoleOut.scrollTop - consoleOut.clientHeight;
        stickToBottom = gap < 28;
        jumpBottomBtn.hidden = stickToBottom || !(state?.run?.output);
      });

      jumpBottomBtn.addEventListener("click", () => {
        stickToBottom = true;
        consoleOut.scrollTop = consoleOut.scrollHeight;
        jumpBottomBtn.hidden = true;
      });

      copyCmdBtn.addEventListener("click", async () => {
        const selected = getSelectedAction();
        if (!selected) return;
        try {
          await navigator.clipboard.writeText(selected.command);
        } catch {}
      });

      copyOutBtn.addEventListener("click", async () => {
        const out = state?.run?.output;
        if (!out) return;
        try {
          await navigator.clipboard.writeText(out);
          copyOutBtn.dataset.copied = "1";
          copyOutBtn.textContent = t().copied;
          setTimeout(() => {
            delete copyOutBtn.dataset.copied;
            render();
          }, 1400);
        } catch {}
      });

      sendChatBtn.addEventListener("click", async () => {
        const run = state?.run;
        if (!run || !window.sidecar?.agent?.sendMessage) return;
        sendChatBtn.dataset.sending = "1";
        render();
        try {
          const tailLines = String(run.output || "").trim().split("\\n").slice(-80).join("\\n");
          const bt = String.fromCharCode(96);
          const fence = bt + bt + bt;
          const msg = [
            "Project Run action failed:",
            "- Action: " + bt + run.name + bt,
            "- Working directory: " + bt + run.cwd + bt,
            "- Command: " + bt + run.command + bt,
            "- Exit code: " + bt + (run.code ?? 1) + bt,
            "",
            "Output tail:",
            fence + "text",
            tailLines || "(no output)",
            fence,
            "",
            "Please diagnose the failure and suggest or apply a fix.",
          ].join("\\n");
          await window.sidecar.agent.sendMessage(msg);
          sentRunId = run.runId;
        } catch (err) {
          requestError = String(err?.message || err);
        } finally {
          delete sendChatBtn.dataset.sending;
          render();
        }
      });

      window.addEventListener("focus", () => {
        if (!pending && view === "runner") void pollStatus();
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "hidden" && !pending && view === "runner") void pollStatus();
      });

      // Apply initial persisted preferences before first render
      inspector.open = Boolean(settings.expandCommandDetails);
      render();

      if (window.sidecar?.onWorkspaceChange) {
        window.sidecar.onWorkspaceChange((uris) => {
          const next = Array.isArray(uris) ? uris : [];
          if (JSON.stringify(next) !== JSON.stringify(workspaceUris)) {
            workspaceUris = next;
            // When Antigravity changes the conversation workspace, follow the new workspace
            selectedCwd = null;
            chosenActionId = null;
            switching = true;
            render();
            void syncState(true);
          }
        });
      }

      async function bootAfterLoad() {
        if (window.sidecar?.getWorkspaceUris && !workspaceUris.length) {
          try {
            const resolved = await Promise.race([
              window.sidecar.getWorkspaceUris(),
              new Promise((resolve) => setTimeout(() => resolve(null), 250)),
            ]);
            if (Array.isArray(resolved) && resolved.length) {
              workspaceUris = resolved;
            }
          } catch {}
        }
        await syncState(true);
      }

      if (document.readyState === "complete") {
        setTimeout(() => void bootAfterLoad(), 0);
      } else {
        window.addEventListener("load", () => setTimeout(() => void bootAfterLoad(), 0), { once: true });
      }
    })();
  </script>
</body>
</html>`;
}
