/**
 * Native-themed Sidecar Auxiliary Pane UI for Project Run.
 *
 * Aligns with Pilo's ProjectRunView interaction contract and Antigravity's
 * sidecar_sdk host CSS variables (`theme-change` + `workspace-change`).
 */

function escapeHtmlAttr(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function renderAppHtml({ version = "0.1.0" } = {}) {
  const safeVersion = escapeHtmlAttr(version);
  return `<!doctype html>
<html lang="en">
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
      --ui-border-strong: rgba(15, 23, 42, 0.2);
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

    /* Workspace header / switcher */
    .topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      min-width: 0;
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
      font-size: 12px;
      font-weight: 600;
      color: var(--ui-muted-fg);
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

    /* Control bar */
    .control-row {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }

    .select-wrap {
      position: relative;
      flex: 1;
      min-width: 0;
    }

    select.action-select {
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
    select.action-select:hover:not(:disabled) {
      border-color: var(--ui-border-strong);
    }
    select.action-select:focus-visible {
      outline: none;
      border-color: var(--tone-running);
      box-shadow: 0 0 0 2px var(--ui-ring);
    }
    select.action-select:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .select-chevron {
      position: absolute;
      right: 9px;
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

    /* Alerts & validation issues */
    .alert {
      border-radius: 8px;
      padding: 8px 10px;
      font-size: 12px;
      line-height: 1.45;
      border: 1px solid rgba(220, 38, 38, 0.28);
      background: var(--tone-danger-bg);
      color: var(--tone-danger);
      word-break: break-word;
    }
    .alert-warn {
      border-color: rgba(217, 119, 6, 0.28);
      background: var(--tone-warning-bg);
      color: var(--tone-warning);
    }

    /* Command & source collapsible card (concentric radius: outer 10px, pad 10px -> inner 6px) */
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
      padding: 0 10px 10px 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      border-top: 1px solid var(--ui-border);
      padding-top: 9px;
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
      min-height: 160px;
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
    .code-inline {
      font-family: var(--font-mono);
      font-size: 11.5px;
      padding: 1px 5px;
      border-radius: 4px;
      background: var(--ui-muted-bg);
      color: var(--ui-fg);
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
    <header class="topbar">
      <div class="ws-strip" id="wsStrip" role="tablist" aria-label="Workspaces"></div>
      <div class="top-actions">
        <button type="button" class="btn btn-sm btn-ghost" id="langBtn" title="Switch language"></button>
        <button type="button" class="btn btn-sm btn-ghost" id="refreshBtn" aria-label="Refresh">
          <svg class="ico" id="refreshIcon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
            <path d="M3 3v5h5" />
            <path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16" />
            <path d="M16 16h5v5" />
          </svg>
        </button>
      </div>
    </header>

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
  </main>

  <script>
    (() => {
      const COPY = {
        zh: {
          langSwitch: "EN",
          run: "运行",
          stop: "停止",
          stopping: "停止中…",
          openTerminal: "在外部终端中运行（适合交互式命令）",
          terminalOpened: "已在外部终端启动",
          refresh: "刷新配置",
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
          loadingDesc: "正在同步当前会话工作区与 .codex/environments 配置。",
          noWorkspaceTitle: "当前未打开工作区",
          noWorkspaceDesc: "请先在 Antigravity 中打开一个项目目录，面板会自动扫描 .codex/environments/*.toml。",
          noEnvTitle: "未检测到 Codex 运行动作",
          noEnvDesc: "当前项目下没有 .codex/environments/*.toml，或文件中尚未定义 [[actions]]。可在对话中输入 /run 让 Agent 自动创建。",
          failedBanner: "命令执行失败",
          sendToChat: "发送报错到当前对话",
          sendingToChat: "发送中…",
          sentToChat: "已发送到对话",
          issuesPrefix: "配置提示：",
        },
        en: {
          langSwitch: "中文",
          run: "Run",
          stop: "Stop",
          stopping: "Stopping…",
          openTerminal: "Run in external terminal (for interactive scripts)",
          terminalOpened: "Launched in external terminal",
          refresh: "Refresh actions",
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
          loadingDesc: "Syncing active workspace and .codex/environments configuration.",
          noWorkspaceTitle: "No active workspace",
          noWorkspaceDesc: "Open a project folder in Antigravity to load actions from .codex/environments/*.toml.",
          noEnvTitle: "No Codex run actions found",
          noEnvDesc: "No [[actions]] entries were found in .codex/environments/*.toml for this project. Use /run in chat to add one.",
          failedBanner: "Action failed",
          sendToChat: "Send failure to chat",
          sendingToChat: "Sending…",
          sentToChat: "Sent to chat",
          issuesPrefix: "Config notice: ",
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

      let lang = (navigator.language || "").toLowerCase().startsWith("zh") ? "zh" : "en";
      const pageParams = new URLSearchParams(window.location.search);
      const conversationId = window.sidecar?.conversationId || pageParams.get("conversationId") || "";
      let workspaceUris = [];
      let selectedCwd = null;
      let chosenActionId = null;
      let state = null;
      let initialLoading = true;
      let requestError = "";
      let pending = false;
      let stickToBottom = true;
      let sentRunId = null;
      let pollTimer = null;

      const $ = (id) => document.getElementById(id);
      const wsStrip = $("wsStrip");
      const langBtn = $("langBtn");
      const refreshBtn = $("refreshBtn");
      const refreshIcon = $("refreshIcon");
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

      const t = () => COPY[lang];
      const baseName = (p) => String(p || "").replace(/[\\\\/]+$/, "").split(/[\\\\/]/).pop() || p;

      function formatDuration(ms) {
        const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
        const h = Math.floor(total / 3600);
        const m = Math.floor((total % 3600) / 60);
        const s = total % 60;
        if (h > 0) return h + "h " + m + "m";
        if (m > 0) return m + "m " + s + "s";
        return s + "s";
      }

      async function apiCall(path, body = {}) {
        const payload = {
          conversationId,
          workspaceUris,
          selectedCwd,
          ...body,
        };
        const fetcher = window.sidecar?.fetch
          ? window.sidecar.fetch.bind(window.sidecar)
          : (url, opts) => fetch(url, { ...opts, headers: { "Content-Type": "application/json", ...(opts?.headers || {}) } });
        const res = await fetcher(path, {
          method: "POST",
          body: JSON.stringify(payload),
        });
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

      function render() {
        const copy = t();
        langBtn.textContent = copy.langSwitch;
        refreshBtn.title = copy.refresh;
        termBtn.title = copy.openTerminal;
        cwdLabel.textContent = copy.cwd;
        fileLabel.textContent = copy.file;
        jumpBottomBtn.textContent = copy.jumpBottom;

        // Workspaces header
        wsStrip.innerHTML = "";
        const workspaces = state?.workspaces || [];
        const activeRunsByCwd = new Map(
          (state?.activeRuns || []).map((r) => [r.cwd, r]),
        );

        if (workspaces.length > 1) {
          for (const ws of workspaces) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "ws-pill";
            btn.setAttribute("role", "tab");
            btn.setAttribute("aria-selected", String(ws.cwd === state?.selectedCwd));
            const runningHere = activeRunsByCwd.has(ws.cwd);
            if (runningHere) {
              const dot = document.createElement("span");
              dot.className = "status-dot";
              dot.dataset.status = "running";
              btn.appendChild(dot);
            }
            const label = document.createElement("span");
            label.textContent = ws.name + (ws.actionCount ? " (" + ws.actionCount + ")" : "");
            btn.appendChild(label);
            btn.addEventListener("click", () => {
              selectedCwd = ws.cwd;
              chosenActionId = null;
              void syncState(false);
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

        // Error & validation banners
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

        // Initial loading vs Empty vs Active runner state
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

        runBtn.disabled = pending || !selected || Boolean(isRunning);
        stopBtn.disabled = pending || run?.status === "stopping" || !run?.runId;
        termBtn.disabled = pending || !selected;

        // Inspector details
        if (selected) {
          const singleLine = selected.command.replace(/\\s+/g, " ").trim();
          summaryCmd.textContent = singleLine;
          summarySource.textContent = baseName(selected.file);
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
            if (stickToBottom) {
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

        // Failure handoff to active Antigravity conversation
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
        refreshIcon.classList.add("spin");
        try {
          const next = await apiCall(rescan ? "/api/sync" : "/api/status");
          state = next;
          if (next.selectedCwd) selectedCwd = next.selectedCwd;
          requestError = "";
        } catch (err) {
          requestError = String(err?.message || err);
        } finally {
          initialLoading = false;
          refreshIcon.classList.remove("spin");
          render();
          schedulePoll();
        }
      }

      async function pollStatus() {
        try {
          const next = await apiCall("/api/status");
          state = next;
          if (next.selectedCwd) selectedCwd = next.selectedCwd;
          render();
        } catch {
          // Keep existing view on transient poll error; next sync will surface persistent errors.
        } finally {
          schedulePoll();
        }
      }

      // Event bindings
      langBtn.addEventListener("click", () => {
        lang = lang === "zh" ? "en" : "zh";
        render();
      });

      refreshBtn.addEventListener("click", () => {
        void syncState(true);
      });

      actionSelect.addEventListener("change", () => {
        chosenActionId = actionSelect.value;
        render();
      });

      runBtn.addEventListener("click", async () => {
        const selected = getSelectedAction();
        if (!selected || pending) return;
        pending = true;
        stickToBottom = true;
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
        if (!pending) void pollStatus();
      });
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState !== "hidden" && !pending) void pollStatus();
      });

      // Boot sequence:
      // IMPORTANT: Do NOT open long-lived requests (like EventSource) or block before
      // window.load fires — Antigravity's Aux Pane waits for <iframe onLoad> to hide
      // its native Loading overlay and push workspace-change!
      render();

      if (window.sidecar?.onWorkspaceChange) {
        window.sidecar.onWorkspaceChange((uris) => {
          const next = Array.isArray(uris) ? uris : [];
          if (JSON.stringify(next) !== JSON.stringify(workspaceUris)) {
            workspaceUris = next;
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
