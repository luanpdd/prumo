# Install Prumo

Pick your coding agent or IDE below. Every install method requires **Node.js `>= 20`** on your `PATH` (for Nix, `nvm`, `fnm`, or Scoop users, ensure `node` is also reachable from non-interactive shells so lifecycle hooks and stdio MCP spawn cleanly).

For exact file mappings and host capability trade-offs, see **[`docs/agent-portability.md`](docs/agent-portability.md)**.

> **100% Backwards Compatible:** Upgrading from `@luanpdd/kit-mcp`? Existing `.mcp.json` configs, `kit` / `kit-mcp` CLI commands, `KIT_MCP_*` environment variables, and `.kit-mcp-packs.json` lockfiles continue working unchanged.

---

## Quick Pick: Which Install Mode Fits You?

| Mode | Command | Best When |
|---|---|---|
| **Native Plugin** *(Claude Code / Codex / Gemini CLI / OpenCode)* | `/plugin marketplace add luanpdd/prumo` | Zero per-repo files; instant updates + lifecycle hooks |
| **Guided Onboarding (`init`)** | `npx -y @luanpdd/prumo init` | Registers live MCP server + lets you pick Content Packs + runs `doctor` |
| **Selective Static Sync (`sync`)** | `npx -y @luanpdd/prumo sync install <host> --packs core,supabase` | Offline-first workspace rules/skills with up to **97.6%** smaller catalog footprint |
| **Pure Stdio MCP** | Add `@luanpdd/prumo` to `.mcp.json` | Zero files written to disk until you ask for `auto-install` |

---

## 1. Claude Code (`claude-code`)

### Option A: Marketplace Plugin (Zero-Step)

Run as **two separate prompts** inside Claude Code (CLI or Desktop Code tab):

```text
/plugin marketplace add luanpdd/prumo
```

```text
/plugin install prumo@prumo
```

This registers the skills, agents, slash commands, and all three lifecycle hooks (`SessionStart` discipline + zero-LLM `codebase-map`, `SubagentStart` guardrails, and `UserPromptSubmit` router).

### Option B: Guided Project Onboarding + Selective Content Packs

If you want only the packs your stack uses (for example, skipping `supabase` on a Go/Python service) plus the live 16-tool MCP server:

```bash
# Interactive wizard (registers MCP + checkboxes for Content Packs + runs doctor)
npx -y @luanpdd/prumo init --ide claude-code

# Or non-interactive with explicit packs:
npx -y @luanpdd/prumo sync install claude-code --packs core,observability,legacy
npx -y @luanpdd/prumo install write claude-code --scope project --via npx --pkg @luanpdd/prumo --yes
```

### Option C: `.mcp.json` Only + Optional Live USD Statusline

Add to `<project>/.mcp.json`:

```json
{
  "mcpServers": {
    "prumo": {
      "command": "npx",
      "args": ["-y", "@luanpdd/prumo"]
    }
  }
}
```

Optional live cost statusline in `~/.claude/settings.json` (`$0.42 sess | $1.20 day | $0.18 5h`):

```json
{
  "statusLine": {
    "type": "command",
    "command": "npx -y @luanpdd/prumo cost statusline"
  }
}
```

---

## 2. Cursor (`cursor`)

```bash
# Guided setup: merges .cursor/mcp.json (or ~/.cursor/mcp.json) + syncs .cursor/{rules,agents}/ + runs doctor
npx -y @luanpdd/prumo init --ide cursor

# Or sync specific Content Packs directly into the current repo:
npx -y @luanpdd/prumo sync install cursor --packs core,supabase,ui
```

Reload the Cursor window (`Developer: Reload Window`) so Cursor picks up `.cursor/rules/*.mdc`, `.cursor/agents/*.md`, and the `prumo` MCP server.

---

## 3. OpenAI Codex (`codex`)

### Option A: Native Codex Plugin (CLI & Desktop App)

```bash
codex plugin marketplace add luanpdd/prumo
codex plugin add prumo@prumo
```

Open `codex`, run `/hooks` once to review and trust the lifecycle hooks (`SessionStart`, `SubagentStart`, `UserPromptSubmit`), and start a new thread. Skills are available under `$prumo:<skill-name>`.

### Option B: Workspace `AGENTS.md` + Skills + `~/.codex/config.toml` MCP

```bash
# Project bundle-aware AGENTS.md and .codex/skills/
npx -y @luanpdd/prumo sync install codex --packs core,observability,legacy

# Append [mcp_servers.prumo] to ~/.codex/config.toml
npx -y @luanpdd/prumo install write codex --name prumo --via npx --pkg @luanpdd/prumo --yes
```

---

## 4. Google Antigravity (`antigravity`)

Supports both **Antigravity IDE** and **Antigravity CLI (`agy`)**:

```bash
# Registers MCP in ~/.gemini/config/mcp_config.json + syncs .agents/{rules,workflows,skills}/
npx -y @luanpdd/prumo init --ide antigravity

# Or sync specific Content Packs into .agents/:
npx -y @luanpdd/prumo sync install antigravity --packs core,supabase,ui
```

Antigravity automatically discovers skills in `.agents/skills/<name>/SKILL.md` and exposes commands in `.agents/workflows/<name>.md` as `/<command>` slash workflows.

---

## 5. Windsurf (`windsurf`)

```bash
# Registers MCP in .windsurf/mcp_config.json + syncs .windsurf/{rules,agents,skills}/
npx -y @luanpdd/prumo init --ide windsurf

# Or selective static sync only:
npx -y @luanpdd/prumo sync install windsurf --packs core,legacy,ui
```

---

## 6. GitHub Copilot (`copilot`)

Projects a bundle-aware `.github/copilot-instructions.md` file alongside `.github/agents/*.agent` and `.github/skills/*/SKILL.md` (used by GitHub Copilot Coding Agent, VS Code Copilot Chat, and Copilot CLI):

```bash
npx -y @luanpdd/prumo sync install copilot

# Or install a focused subset of packs:
npx -y @luanpdd/prumo sync install copilot --packs core,observability,legacy
```

To use the live stdio MCP server in VS Code Copilot Chat as well, add `@luanpdd/prumo` (`command: "npx"`, `args: ["-y", "@luanpdd/prumo"]`) to `.vscode/mcp.json`.

---

## 7. OpenCode (`opencode`)

### Option A: OpenCode Plugin

```bash
opencode plugin add @luanpdd/prumo
```

Or add `"plugins": ["@luanpdd/prumo"]` to your project's `opencode.json` (Kilo Code also supports `"plugin": ["@luanpdd/prumo"]` in `kilo.jsonc`).

### Option B: Static Sync + `opencode.json` MCP

```bash
npx -y @luanpdd/prumo sync install opencode --packs core,supabase
npx -y @luanpdd/prumo install write opencode --scope project --name prumo --via npx --pkg @luanpdd/prumo --yes
```

Projects `AGENTS.md`, `.opencode/command/`, `.opencode/skills/`, and merges the live MCP server into `opencode.json`.

---

## 8. Gemini CLI (`gemini-cli`)

### Option A: Gemini Extension

```bash
gemini extensions install https://github.com/luanpdd/prumo
```

Loads `gemini-extension.json` and registers the live `prumo` stdio MCP server (`16` tools, giving on-demand access to all `86` agents, `99` commands, and `103` skills). *(Qwen Code can install the same manifest via `qwen extensions install luanpdd/prumo:prumo`.)*

### Option B: Static Sync (`GEMINI.md` + `.gemini/skills/`) + `settings.json` MCP

```bash
npx -y @luanpdd/prumo sync install gemini-cli --packs core,observability
npx -y @luanpdd/prumo install write gemini-cli --name prumo --via npx --pkg @luanpdd/prumo --yes
```

Projects bundle-aware `GEMINI.md` rules and `.gemini/skills/*/SKILL.md` directories (Gemini CLI custom commands use `.toml`, so Prumo projects skills as `SKILL.md` and exposes slash workflows via MCP).

---

## 9. Trae (`trae`)

Projects modular rules into `.trae/rules/*.md` and subagents into `.trae/agents/*.md`:

```bash
npx -y @luanpdd/prumo sync install trae

# Or with specific Content Packs:
npx -y @luanpdd/prumo sync install trae --packs core,supabase,ui
```

---

## Selecting & Managing Content Packs

`core` is always installed; domain packs (`supabase`, `observability`, `legacy`, `ui`, `cost-workflow`) are opt-in and stored in `<stateDir>/.kit-mcp-packs.json` so future `sync` runs remember your choice:

```bash
# Inspect all 6 packs and resource counts
npx -y @luanpdd/prumo pack list
npx -y @luanpdd/prumo pack info supabase

# Interactive checkbox store (spacebar toggles, enter applies)
npx -y @luanpdd/prumo pack store

# Incremental add / remove across installed IDEs
npx -y @luanpdd/prumo pack add observability legacy
npx -y @luanpdd/prumo pack remove supabase

# Check which packs are active per IDE in this repo
npx -y @luanpdd/prumo pack doctor
```

> **Note:** Selecting `supabase` automatically pulls `observability` (`requires: ["observability"]` in `kit/packs/supabase/pack.json`). Pass `--mode copy` to `sync install` if you want standalone Markdown copies committed to git instead of lightweight `reference` stubs.

---

## Verification & Diagnostics (`doctor`)

Verify your installation at any time:

```bash
# Full environment & drift check (version, hooks, settings.json, log dir, sidecar, sync state)
npx -y @luanpdd/prumo doctor

# Check per-target sync drift
npx -y @luanpdd/prumo sync status claude-code

# Inspect MCP server latency (p50/p95/p99) and tail live JSON-RPC calls
npx -y @luanpdd/prumo status
npx -y @luanpdd/prumo logs --follow
```

---

## Environment Toggles (Optional)

| Variable (`PRUMO_*` or canonical `KIT_MCP_*`) | Default | Effect |
|---|---|---|
| `PRUMO_NO_ACTIVATE=1` / `KIT_MCP_NO_ACTIVATE=1` | unset | Skip `SessionStart` engineering discipline & codebase map injection |
| `PRUMO_NO_MAP=1` / `KIT_MCP_NO_MAP=1` | unset | Keep `SessionStart` discipline active, skip `codebase-map` scan |
| `PRUMO_NO_SUBAGENT_GUARD=1` / `KIT_MCP_NO_SUBAGENT_GUARD=1` | unset | Skip `SubagentStart` guardrail injection into `Task()` subagents |
| `KIT_MCP_NO_UI=1` (`PRUMO_NO_UI=1`) | unset | Disable automatic localhost UI sidecar spawn |
| `KIT_MCP_LOG_DIR` | `~/.kit-mcp/logs` | Custom directory for JSONL MCP call logs |
| `KIT_MCP_STATUSLINE_FORMAT` | `compact` | `compact` \| `verbose` \| `json` for `cost statusline` |

---

## Clean Uninstall

`sync remove <target>` safely deletes **only** Prumo-generated reference stubs (`kit-mcp:reference`) inside capability directories (`agents`, `commands`, `skills`, `framework`, `hooks`). Hand-edited files and shared workspace rule files (`CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`) are never deleted automatically.

| Host | Uninstall Command |
|---|---|
| **Claude Code** *(Plugin)* | `/plugin remove prumo` |
| **Claude Code** *(Synced files)* | `npx -y @luanpdd/prumo sync remove claude-code` (and remove `"prumo"` from `.mcp.json` / `~/.claude.json`) |
| **Cursor** | `npx -y @luanpdd/prumo sync remove cursor` (and remove `.cursor/rules/` stubs + `"prumo"` from `.cursor/mcp.json`) |
| **OpenAI Codex** *(Plugin)* | `codex plugin remove prumo` |
| **OpenAI Codex** *(Synced files)* | `npx -y @luanpdd/prumo sync remove codex` (and remove `[mcp_servers.prumo]` from `~/.codex/config.toml`) |
| **Google Antigravity** | `npx -y @luanpdd/prumo sync remove antigravity` (and remove `"prumo"` from `~/.gemini/config/mcp_config.json`) |
| **Windsurf** | `npx -y @luanpdd/prumo sync remove windsurf` (and remove `"prumo"` from `.windsurf/mcp_config.json`) |
| **GitHub Copilot** | `npx -y @luanpdd/prumo sync remove copilot` |
| **OpenCode** | `opencode plugin remove @luanpdd/prumo` or `npx -y @luanpdd/prumo sync remove opencode` |
| **Gemini CLI** | `gemini extensions uninstall prumo` or `npx -y @luanpdd/prumo sync remove gemini-cli` |
| **Trae** | `npx -y @luanpdd/prumo sync remove trae` |

Optional local logs and UI lockfiles live in `~/.kit-mcp/` and can be removed with `rm -rf ~/.kit-mcp` (`Remove-Item -Recurse -Force ~/.kit-mcp` on PowerShell).
