<div align="center">
  <img src="assets/logo.svg" width="76" height="76" alt="agy-codex-env-run logo" />
  <h1>agy-codex-env-run</h1>
  <p><strong>Run and manage Codex <code>.codex/environments/*.toml</code> project actions in Google Antigravity</strong></p>
  <p><strong>English</strong> | <a href="README.zh-CN.md">简体中文</a></p>
</div>

Reuse the same `.codex/environments/*.toml` configuration across **OpenAI Codex**, **Pi** ([pi-codex-env-run](https://github.com/Ayagikei/pi-codex-env-run)), **Pilo**, and **Google Antigravity 2.0** — zero external dependencies, pure Node.js standard library, and native official Antigravity extension APIs (no client DOM patching or CDP flags required).

## Features

- **Native Project Run Sidecar Panel (`SIDECAR_UI_ENTRYPOINT_AUX_PANE`)**
  - Automatically tracks active workspace folders via `sidecar_sdk` (`workspace-change`) and adapts to light/dark themes (`theme-change`).
  - **Searchable Git Worktree Switcher & Live Rescan**: Automatically enumerates `git worktree list` for the active repository with instant branch/path search & keyboard navigation so you can switch between the main repo and any linked worktree (newest worktrees surface first), inherit main `.codex/environments/*.toml` when a linked worktree has none, and always execute inside the selected worktree's own directory.
  - **Dedicated Settings Page**: Persisted preferences (`settings.json`) for UI language (`Auto` following browser/system locale by default, or pinned to `English` / `简体中文`), Git worktree discovery & config inheritance, preferred external terminal (`Auto` / `Ghostty` / `iTerm` / `Terminal`), console buffer limit, auto-scroll, and default command inspector state.
  - Action selector, collapsible command & source `.toml` inspector, live streaming output with `tabular-nums` elapsed timer, and process-group termination (`-pid` `SIGTERM` -> `SIGKILL`).
  - **External Terminal Launch**: One-click launch in `Ghostty`, `iTerm`, or `Terminal` for interactive TTY scripts or host-restarting workflows.
  - **One-Click Chat Handoff**: When an action exits non-zero, click **Send failure to chat** to send the command, exit code, and output tail straight to the active Antigravity conversation (consumes zero tokens until clicked).
- **MCP Tools (`agy-codex-env-run_runner`)**
  - `run_env_action`, `status_env_action`, `stop_env_action`: Foreground or background execution synced with the Sidecar UI panel over a local authenticated loopback bridge (with automatic standalone fallback when the Sidecar is disabled).
  - `manage_env_action`: `list`, `list_worktrees`, `validate`, `add`, `update`, and `remove` actions with lossless block-level TOML editing that leaves comments and surrounding formatting intact.
- **`/run` Slash Command Skill**
  - Invoke `/run <action>` in chat to execute or maintain workspace actions without re-explaining build scripts.
- **Standard 1x Quota Footprint**
  - Ships only `sidecars/`, `mcp_config.json`, and `skills/` — no custom plugin subagents (`agents/*.md`).

## Supported `.codex/environments/*.toml` Format

Scans all `*.toml` files under `.codex/environments/` (walking up from the workspace path to the repository root, matching Codex resolution):

```toml
version = 1
name = "my-app"

[setup]
script = ""

[[actions]]
name = "Simulator"
icon = "run"
command = "./scripts/run-ios-target.sh simulator"

[[actions]]
name = "Test"
icon = "test"
command = '''
cd frontend
npm test
'''
```

Supports double-quoted strings (`"..."`), single-line literal strings (`'...'`), multi-line triple-quoted strings (`'''...'''` and `"""..."""`), `[setup]`/`[cleanup]` sections, and inline `#` comments.

## Installation

Requires **Antigravity 2.0+** or **Antigravity CLI (`agy`)** (uses system Node.js `>= 22` if installed, or automatically falls back to Antigravity's bundled `agy-node`).

### Option 1: Antigravity CLI (Recommended)

```bash
agy plugin install https://github.com/Ayagikei/agy-codex-env-run
```

### Option 2: Ask Antigravity Agent to Install

Paste into Antigravity:

> Install `https://github.com/Ayagikei/agy-codex-env-run` using `agy plugin install https://github.com/Ayagikei/agy-codex-env-run` (or clone and run `./install.sh` / `.\install.ps1`), then give me the Customizations link to enable the Project Run sidecar.

### Option 3: Manual Script Install

**macOS / Linux:**

```bash
git clone https://github.com/Ayagikei/agy-codex-env-run.git
cd agy-codex-env-run
./install.sh
```

**Windows (PowerShell):**

```powershell
git clone https://github.com/Ayagikei/agy-codex-env-run.git
cd agy-codex-env-run
.\install.ps1
```

For local symlinked development, pass `--link`:

```bash
./install.sh --link
```

### Enabling in Antigravity

1. Open **Skills & Customizations -> Plugins -> Codex Env Run** (`customization://agy-codex-env-run`) and ensure the plugin and **Project Run** sidecar are toggled on.
2. Open the right-hand Auxiliary Pane `+` menu and select **Project Run**, or run `/run` in chat.

### Uninstall

```bash
agy plugin uninstall agy-codex-env-run
# Or if installed via script:
./uninstall.sh
# Windows: .\uninstall.ps1
```

## Security Model

- **Loopback-only & Token-authenticated**: The Sidecar server binds strictly to `127.0.0.1` and verifies `X-Sidecar-Token` using constant-time `timingSafeEqual`.
- **Anti-Tamper Command Verification**: Neither `/api/run` nor `/api/open-terminal` accepts arbitrary shell commands from the client. Before spawning, the backend re-reads `.codex/environments/*.toml` from disk and verifies both the action ID and exact command text match.
- **Clean Config Boundary**: Installer scripts never modify `~/.gemini/config/config.json`.

## Development & Validation

```bash
npm test
agy plugin validate --strict .
```

## License

[MIT + NO CLAUDE (MITNC-1.0)](LICENSE) is a source-available license, not standard MIT. It excludes Anthropic and the other parties defined in Section 2(a). Under Section 2(c), independent users may choose their own tools for their own non-Anthropic purposes.
