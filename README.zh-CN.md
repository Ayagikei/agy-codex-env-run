<div align="center">
  <img src="assets/logo.svg" width="76" height="76" alt="agy-codex-env-run logo" />
  <h1>agy-codex-env-run</h1>
  <p><strong>在 Google Antigravity 中复用、运行与管理 Codex 项目动作（<code>.codex/environments/*.toml</code>）</strong></p>
  <p><a href="README.md">English</a> | <strong>简体中文</strong></p>
</div>

让同一份 `.codex/environments/*.toml` 配置文件在 **OpenAI Codex**、**Pi**（[pi-codex-env-run](https://github.com/Ayagikei/pi-codex-env-run)）、**Pilo** 与 **Google Antigravity 2.0** 之间直接通用。纯 Node.js 标准库实现，零第三方依赖，基于 Antigravity 官方原生 `sidecar_sdk`、MCP 与 Skill 扩展点构建，无需 CDP 注入或修改客户端安装文件。

## 核心能力

- **原生右侧图形运行面板（`Project Run` Sidecar Aux Pane）**
  - 通过官方 `sidecar_sdk` 自动监听当前会话工作区切换（`workspace-change`）与深浅色主题变量（`theme-change`），支持多工作区标签切换。
  - **可搜索的 Git Worktree 工作树切换与扫描**：自动扫描同仓 `git worktree list`（新拉取的工作树优先置顶），支持按分支名、目录名或路径实时搜索与键盘上下键切换主仓与任意子工作树；当子工作树没有独立 `.codex/environments/*.toml` 时自动继承主仓配置，并严格在**所选工作树目录**内执行命令。
  - **独立设置页面**：点击面板右上角齿轮即可进入设置页，支持持久化切换界面语言（默认 `跟随系统` 自动匹配浏览器语言，也可手动固定为 `English` 或 `简体中文`）、工作树自动发现与主仓配置继承、外部终端偏好（`Auto` / `Ghostty` / `iTerm` / `Terminal`）、输出缓冲上限、自动滚动与命令详情默认展开等选项。
  - 提供动作选择器、可折叠命令与来源文件查看、实时流式输出、等宽计时器以及整组进程树终止（`-pid` 先 `SIGTERM`，超时升级 `SIGKILL`）。
  - **外部终端一键拉起**：针对需要交互式 `stdin` 输入或重启宿主客户端的脚本，可一键拉起 `Ghostty`、`iTerm` 或系统终端执行。
  - **失败一键发回对话**：动作非零退出时，面板底部提供**“发送报错到当前对话”**按钮，点击后才将命令、退出码和尾部日志发给当前会话排查，平时零 Token 消耗。
- **MCP 工具集（`agy-codex-env-run_runner`）**
  - `run_env_action`、`status_env_action`、`stop_env_action`：支持前台等待完成或 `background: true` 后台运行；当 Sidecar 面板在线时自动通过本地回环桥接共享运行态（Agent 启动的任务在右侧面板实时可见并可手动停止），Sidecar 未开启时自动降级为独立运行。
  - `manage_env_action`：支持 `list`、`list_worktrees`、`validate`、`add`、`update`、`remove` 六种操作，采用块级精确重写，完整保留文件中原有的注释、空行与顺序。
- **`/run` 斜杠命令（Skill）**
  - 在对话中输入 `/run` 或 `/run 模拟器`，引导 Agent 直接复用项目已有运行脚本或打开 `[Project Run](sidecar://agy-codex-env-run/runner/)` 面板。
- **维持 1x 标准额度**
  - 仅打包 `sidecars/`、`mcp_config.json` 与 `skills/`，不包含插件自定义 Agent（`agents/*.md`），不触发高倍率额度消耗。

## 配置文件格式示例

插件从工作区目录向上查找 `.codex/environments/*.toml`（与 Codex 官方解析规则一致）：

```toml
version = 1
name = "my-mobile-app"

[setup]
script = ""

[[actions]]
name = "模拟器"
icon = "run"
command = "./scripts/run-ios-target.sh simulator"

[[actions]]
name = "Android 真机"
icon = "run"
command = "./scripts/run-dev.sh --android --select-physical-device"

[[actions]]
name = "Test"
icon = "test"
command = '''
cd frontend
npm test
'''
```

支持双引号转义字符串（`"..."`）、单行字面量字符串（`'...'`）、多行三引号字符串（`'''...'''` 与 `"""..."""`）、`[setup]`/`[cleanup]` 表及行尾 `#` 注释。

## 安装与使用

环境要求：**Antigravity 2.0+** 或 **Antigravity CLI (`agy`)**（优先使用本机 Node.js `>= 22`，未安装时自动回退至 Antigravity 内置的 `agy-node`）。

### 方式一：使用 Antigravity CLI 一键安装（推荐）

```bash
agy plugin install https://github.com/Ayagikei/agy-codex-env-run
```

### 方式二：发给 Antigravity 自动安装

把下面这段话发给 Antigravity：

> 请帮我安装 `https://github.com/Ayagikei/agy-codex-env-run`（执行 `agy plugin install https://github.com/Ayagikei/agy-codex-env-run`，或克隆仓库后运行 `./install.sh` / `.\install.ps1`），完成后给我插件设置页链接以便开启 Project Run 面板。

### 方式三：终端脚本安装

**macOS / Linux：**

```bash
git clone https://github.com/Ayagikei/agy-codex-env-run.git
cd agy-codex-env-run
./install.sh
```

**Windows (PowerShell)：**

```powershell
git clone https://github.com/Ayagikei/agy-codex-env-run.git
cd agy-codex-env-run
.\install.ps1
```

本地开发调试可使用软链接模式安装：

```bash
./install.sh --link
```

### 在客户端中启用

1. 打开 **Skills & Customizations -> Plugins -> Codex Env Run**（或在聊天中点击 `customization://agy-codex-env-run`），确保插件与 **Project Run** Sidecar 处于开启状态。
2. 点击聊天右侧辅助面板顶部的 `+` 号选择 **Project Run**，或在输入框中使用 `/run`。

### 卸载

```bash
agy plugin uninstall agy-codex-env-run
# 或通过脚本卸载：
./uninstall.sh
# Windows: .\uninstall.ps1
```

## 安全机制

- **仅监听本地回环 + 常量时间鉴权**：Sidecar HTTP 服务固定绑定 `127.0.0.1`，所有状态与控制接口均通过 `timingSafeEqual` 校验 `X-Sidecar-Token`。
- **磁盘二次核对防篡改**：面板与外部终端接口均不执行客户端直接传入的任意 shell 命令；启动前会重新读取磁盘 `.codex/environments/*.toml`，校验动作 ID 与展示的完整命令一致后才放行。
- **不触碰全局配置文件**：安装与卸载脚本绝不直接读写 `~/.gemini/config/config.json`。

## 开发与校验

```bash
npm test
agy plugin validate --strict .
```

## 许可证

[MIT + NO CLAUDE（MITNC-1.0）](LICENSE) 是源码可见许可，不是标准 MIT。它排除 Anthropic 及第 2(a) 条定义的相关方。根据第 2(c) 条，独立用户为自身而非 Anthropic 的目的使用本项目时，可以自行选择工具。
