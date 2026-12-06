---
name: run
description: Run, inspect, validate, or manage Codex project environment actions (.codex/environments/*.toml) in the active workspace, and surface the Project Run sidecar panel. Activate when the user invokes /run, asks to run a project target/simulator/build defined in .codex/environments, or wants to add/update/remove/validate environment.toml actions.
---

# Codex Project Environment Runner (`/run`)

Use this skill to execute or maintain project-local actions stored in `.codex/environments/*.toml` — sharing one canonical configuration across OpenAI Codex, Pi (`pi-codex-env-run`), Pilo, and Google Antigravity.

## Available MCP Tools (`agy-codex-env-run_runner`)

Always pass the workspace directory path explicitly as `cwd` (because global plugin MCP servers do not run inside the project working directory).

1. **`manage_env_action`** — Inspect or edit `.codex/environments/*.toml` safely without clobbering comments or unrelated blocks:
   - `operation: "list"` (`cwd`): List every discovered `[[actions]]` entry, its source `.toml` file, icon, and shell command (inherits main worktree config when a linked git worktree has none of its own).
   - `operation: "list_worktrees"` (`cwd`): List all Git worktrees for the repository (branch, path, `isMain`, config source, action count) so you can target a specific worktree cleanly.
   - `operation: "validate"` (`cwd`): Statically check syntax, required fields, intra-file/cross-file duplicate names, and known icons (`run`, `test`, `debug`, `build`, `deploy`, `start`, `stop`, `reset`, `e2e`). Never executes commands.
   - `operation: "add"` (`cwd`, `name`, `command`, optional `icon`, optional `file`): Append a new `[[actions]]` block (initializes `.codex/environments/environment.toml` automatically if missing).
   - `operation: "update"` (`cwd`, `name`, `command`, optional `icon`, optional `file`): Block-precise update by action name (case-insensitive).
   - `operation: "remove"` (`cwd`, `name`, optional `file`): Block-precise removal by action name.

2. **`run_env_action`** — Execute a configured action in the project root:
   - Parameters: `cwd`, `action` (action name, case-insensitive), optional `background` (boolean), optional `openInTerminal` (boolean), optional `timeoutSeconds` (number).
   - **Foreground tasks** (builds, tests, one-shot deployment scripts): leave `background: false` so you receive the exit code, duration, and output tail directly.
   - **Long-lived dev servers / watchers**: pass `background: true` so it starts in the shared Project Run runner and returns `runId` immediately.
   - **Interactive TTY scripts** (commands that read from `stdin` or restart the host app): pass `openInTerminal: true` to launch in an external terminal (`Ghostty` / `iTerm` / `Terminal`).

3. **`status_env_action` & `stop_env_action`** — Check live output/elapsed time or terminate the entire process group (`SIGTERM` -> `SIGKILL`) of a running action for `cwd`.

## Workflow Guidelines

1. **Resolve the action first**:
   - If the user invokes `/run` with no arguments, call `manage_env_action` (`operation: "list"`) for the active workspace, present the available actions concisely, and offer the Project Run panel pill if enabled.
   - If the user gives a partial or translated target name (e.g. `/run sim`, "跑一下模拟器", "跑 Android 真机"), list actions first if needed, match the closest configured action in `.codex/environments/*.toml`, and run it via `run_env_action` instead of guessing raw shell scripts.
2. **Validate after edits**:
   - Whenever you `add`, `update`, or `remove` an action with `manage_env_action`, ensure validation passes with zero errors before reporting completion.
3. **Surface the Project Run Sidecar Pill when helpful**:
   - When starting a background action or when the user asks to open the graphical runner panel, include the clickable pill link if the `agy-codex-env-run/runner` sidecar is enabled:
     `[Project Run](sidecar://agy-codex-env-run/runner/)`
   - If the user has just installed the plugin and needs to enable its Sidecar or MCP server, point them to `[Codex Env Run](customization://agy-codex-env-run)`.
