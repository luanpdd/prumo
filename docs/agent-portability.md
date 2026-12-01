# Agent Portability

Prumo is an agent-portable engineering harness. The canonical blueprints live once in [`kit/`](../kit/) (`86` agents, `99` commands, `103` skills, `2` Dynamic Workflows, `6` Content Packs, `3` lifecycle hooks) and [`gates/`](../gates/) (`24` gates). Host-specific plugin manifests, sync targets in [`src/core/registry.js`](../src/core/registry.js), and the stdio MCP server in [`src/mcp-server/index.js`](../src/mcp-server/index.js) project that single source of truth into **9 supported AI coding hosts** without duplicating prompt prose.

Step-by-step setup commands for every host: **[`INSTALL.md`](../INSTALL.md)**.

---

## Capability Matrix (9 Supported Hosts)

| Host (`target` id) | Native Plugin / Extension | Live MCP Config | Lifecycle Hooks | Rules (Always-On) | Named Subagents | Skills (`SKILL.md`) | Slash Commands | Dynamic Workflows |
|---|---|---|---|---|---|---|---|---|
| **Claude Code** (`claude-code`) | `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json` | `.mcp.json` / `~/.claude.json` (`mcpServers`) | `SessionStart`, `SubagentStart`, `UserPromptSubmit` (`kit/hooks/hooks.json`) | `CLAUDE.md` (single, bundle-aware) | `.claude/agents/*.md` | `.claude/skills/*/SKILL.md` | `.claude/commands/*.md` | `.claude/workflows/*.workflow.js` |
| **OpenAI Codex** (`codex`) | `.codex-plugin/plugin.json` | `~/.codex/config.toml` (`[mcp_servers.*]`) | `SessionStart`, `SubagentStart`, `UserPromptSubmit` (`kit/hooks/hooks.json`) | `AGENTS.md` (single, bundle-aware) | — | `.codex/skills/*/SKILL.md` | Via `$prumo:<skill>` plugin skills | — |
| **Cursor** (`cursor`) | — | `.cursor/mcp.json` / `~/.cursor/mcp.json` (`mcpServers`) | — | `.cursor/rules/*.mdc` (multi) | `.cursor/agents/*.md` | — (surfaced as `.mdc` rules + MCP `kit` tool) | — | — |
| **Google Antigravity** (`antigravity`) | — (`agy` reads workspace `.agents/`) | `~/.gemini/config/mcp_config.json` (`mcpServers`) | — | `.agents/rules/*.md` (multi) | — (fixed team persona model) | `.agents/skills/*/SKILL.md` | `.agents/workflows/*.md` (`/command`) | — |
| **Windsurf** (`windsurf`) | — | `.windsurf/mcp_config.json` (`mcpServers`) | — | `.windsurf/rules/*.md` (multi) | `.windsurf/agents/*.md` | `.windsurf/skills/*/SKILL.md` | — | — |
| **GitHub Copilot** (`copilot`) | — | — (IDE extension MCP settings) | — | `.github/copilot-instructions.md` (single) | `.github/agents/*.agent` | `.github/skills/*/SKILL.md` | — | — |
| **OpenCode** (`opencode`) | `opencode.json`, `.opencode/plugins/prumo.mjs` | `opencode.json` / `~/.config/opencode/opencode.json` (`mcp`) | — (plugin turn hook via `prumo.mjs`) | `AGENTS.md` (single) | — | `.opencode/skills/*/SKILL.md` | `.opencode/command/*.md` | — |
| **Gemini CLI** (`gemini-cli`) | `gemini-extension.json` | `.gemini/settings.json` / `~/.gemini/settings.json` (`mcpServers`) | — (omits root `hooks/hooks.json` by design) | `GEMINI.md` (single) | — | `.gemini/skills/*/SKILL.md` | — (`.toml`-only; use skills + MCP) | — |
| **Trae** (`trae`) | — | — | — | `.trae/rules/*.md` (multi) | `.trae/agents/*.md` | — | — | — |

---

## Host Details & Trade-Offs

### 1. Claude Code (`claude-code`) — Full Reference Tier
- **Files:** `.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`, `CLAUDE.md`, `.claude/{agents,commands,skills,workflows,framework,hooks}/`, `.mcp.json`, `~/.claude.json`.
- **Capabilities:** Supports every surface Prumo ships: Marketplace plugin install (`/plugin marketplace add luanpdd/prumo`), selective Content Packs (`prumo sync install claude-code --packs core,supabase`), all 3 lifecycle hooks (`SessionStart` discipline + zero-LLM `codebase-map`, `SubagentStart` scope/security propagation, `UserPromptSubmit` bundle-aware `kit-router`), `statusLine` live USD telemetry, Dynamic Workflows (`.workflow.js`), and all 16 stdio MCP tools.
- **Trade-offs:** Marketplace plugin install loads the full repository plugin manifest; if you want a trimmed subset of Content Packs (for example `core,observability` with `-66.2%` copy / `-97.6%` `core` reference footprint), use `npx -y @luanpdd/prumo init --ide claude-code --packs core,observability`.

### 2. OpenAI Codex (`codex`) — Plugin + Lifecycle Hooks Tier
- **Files:** `.codex-plugin/plugin.json`, `kit/hooks/hooks.json`, `AGENTS.md`, `.codex/skills/*/SKILL.md`, `~/.codex/config.toml`.
- **Capabilities:** Native plugin install (`codex plugin marketplace add luanpdd/prumo` + `codex plugin add prumo@prumo`) registers bundled skills and runs the exact same `SessionStart`, `SubagentStart`, and `UserPromptSubmit` Node.js hooks via `CODEX_PLUGIN_ROOT`. Static sync (`prumo sync install codex`) projects bundle-aware `AGENTS.md` + `.codex/skills/`.
- **Trade-offs:** Codex has no separate `.claude/agents/*.md` directory; specialized personas are invoked via skills (`$prumo:<name>`) or fetched live through the `kit` MCP tool in `~/.codex/config.toml`. After installing the plugin, open `/hooks` once in Codex to trust the lifecycle hooks.

### 3. Cursor (`cursor`) — Rules + Subagents + MCP Tier
- **Files:** `.cursor/rules/*.mdc`, `.cursor/agents/*.md`, `.cursor/mcp.json`, `~/.cursor/mcp.json`, `.cursor/.kit-mcp-packs.json`.
- **Capabilities:** Projects `.mdc` workspace rules and named subagents per selected Content Pack, plus merges the live `prumo-mcp` server into Cursor's `mcp.json` so Cursor can search and load all `103` skills and `99` commands on demand via MCP (`kit` `action=search|get`).
- **Trade-offs:** Cursor's `subagentStart` hook API does not support arbitrary `additionalContext` injection across cloud/background agents, so Prumo relies on `.cursor/rules/*.mdc` + `.cursor/agents/*.md` for deterministic context.

### 4. Google Antigravity (`antigravity`) — Workspace Rules + Skills + Slash Workflows + MCP Tier
- **Files:** `.agents/rules/*.md`, `.agents/workflows/*.md`, `.agents/skills/*/SKILL.md`, `~/.gemini/config/mcp_config.json`, `.agents/.kit-mcp-packs.json`.
- **Capabilities:** Antigravity 2.0 (IDE & `agy` CLI) natively discovers `.agents/skills/*/SKILL.md` and exposes `.agents/workflows/*.md` directly as `/<command>` slash workflows. MCP server registration writes to the shared user config `~/.gemini/config/mcp_config.json` (`mcpServers`).
- **Trade-offs:** `agents` is `null` by design — Antigravity's `.agents/agents.md` defines a fixed persona roster rather than a drop-in folder of 86 standalone `.md` subagents. Project-scoped MCP config is skipped in favor of user-scoped `~/.gemini/config/mcp_config.json` for reliability across IDE and CLI sessions.

### 5. Windsurf (`windsurf`) — Rules + Agents + Skills + MCP Tier
- **Files:** `.windsurf/rules/*.md`, `.windsurf/agents/*.md`, `.windsurf/skills/*/SKILL.md`, `.windsurf/mcp_config.json`, `.windsurf/.kit-mcp-packs.json`.
- **Capabilities:** Full static sync of rules, agents, and skill folders with Content Pack filtering, plus project MCP server registration in `.windsurf/mcp_config.json`.
- **Trade-offs:** No native slash-command directory or `SessionStart` lifecycle hook; commands and gates are accessed via skills or the live MCP `kit` / `gates` tools.

### 6. GitHub Copilot (`copilot`) — Repository Instructions + `.agent` + Skills Tier
- **Files:** `.github/copilot-instructions.md`, `.github/agents/*.agent`, `.github/skills/*/SKILL.md`, `.github/.kit-mcp-packs.json`.
- **Capabilities:** Generates a bundle-aware `.github/copilot-instructions.md` index alongside `.github/agents/*.agent` definitions and `.github/skills/*/SKILL.md` directories respected by GitHub Copilot Coding Agent, VS Code Copilot Chat, and Copilot CLI.
- **Trade-offs:** Copilot has no single cross-editor workspace MCP JSON path in `registry.js` (`mcpConfig: null`); wire `@luanpdd/prumo` into VS Code `.vscode/mcp.json` manually if you also want the live stdio tools.

### 7. OpenCode (`opencode`) — Plugin / Commands + Skills + `AGENTS.md` + MCP Tier
- **Files:** `opencode.json`, `.opencode/plugins/prumo.mjs`, `AGENTS.md`, `.opencode/command/*.md`, `.opencode/skills/*/SKILL.md`, `~/.config/opencode/opencode.json`, `.opencode/.kit-mcp-packs.json`.
- **Capabilities:** Zero-dep V1/V2 plugin adapter (`.opencode/plugins/prumo.mjs`) registers `kit/skills` and `kit/commands` and injects `codebase-map` discipline, while static sync writes `AGENTS.md`, `.opencode/command/`, `.opencode/skills/`, and `opencode.json` (`mcp`) entries (compatible with Kilo Code as well).
- **Trade-offs:** Dynamic `.workflow.js` scripts remain Claude Code-specific; use OpenCode slash commands and MCP tools instead.

### 8. Gemini CLI (`gemini-cli`) — Extension Manifest + `GEMINI.md` + Skills + MCP Tier
- **Files:** `gemini-extension.json`, `GEMINI.md`, `.gemini/skills/*/SKILL.md`, `.gemini/settings.json`, `~/.gemini/settings.json`, `.gemini/.kit-mcp-packs.json`.
- **Capabilities:** Installs in one command via `gemini extensions install https://github.com/luanpdd/prumo` (launching the live `prumo` stdio MCP server via `gemini-extension.json`; also compatible with Qwen Code's extension loader), or per-project via `prumo sync install gemini-cli` (`GEMINI.md` + `.gemini/skills/*/SKILL.md`) + `prumo install write gemini-cli --via npx`.
- **Trade-offs:** `commands` is `null` in `registry.js` because Gemini CLI custom slash commands require `.toml` files (Markdown workflows are delivered natively through `.gemini/skills/*/SKILL.md` and the `kit` MCP tool). Prumo also places its Claude/Codex hook map at `kit/hooks/hooks.json` rather than root `hooks/hooks.json` to avoid colliding with Gemini CLI's auto-discovered hook schema.

### 9. Trae (`trae`) — Instruction + Subagent Tier
- **Files:** `.trae/rules/*.md`, `.trae/agents/*.md`, `.trae/.kit-mcp-packs.json`.
- **Capabilities:** Projects modular rules and subagent personas into `.trae/`, filtered by your chosen Content Packs (`--packs`).
- **Trade-offs:** Instruction-and-agent tier (`commands: null`, `skills: null`, `mcpConfig: null`).

---

## Other `AGENTS.md`-Compatible Agents (Zero-Config Fallback)

Any coding agent that reads `AGENTS.md` or standard `SKILL.md` directories (including **Cline**, **Amp**, **Zed**, **Aider**, **Goose**, **Devin CLI**, **JetBrains Junie**, **Google Jules**, and **Kiro**) can use Prumo immediately:

1. Run `npx -y @luanpdd/prumo sync install codex --packs core,supabase` to generate a tailored `AGENTS.md` + `.codex/skills/` (or copy any `kit/skills/<name>/SKILL.md` directly into your agent's skills folder).
2. If the host speaks stdio MCP, point it at `npx -y @luanpdd/prumo` to unlock all `16` runtime tools (`kit`, `sync`, `pack`, `gates`, `forensics`, `projects`, `cost-*`, `metrics-snapshot`).

---

## Two Sync Modes: `reference` vs `copy`

Every `prumo sync install <target>` target supports two projection modes:

| Mode | Flag | Disk / Prompt Footprint (`all` packs) | How It Works |
|---|---|---|---|
| **Reference stubs** *(default)* | `--mode reference` | **268.5 KiB** (`~67,908` est. tokens, **`-91.5%`**) | Writes compact frontmatter + a 1-line pointer (`<!-- kit-mcp:reference -->`) to the canonical file in `kit/`. Ideal on local workstations where Node/npm cache stays warm. |
| **Standalone copy** | `--mode copy` | **3,220.1 KiB** (`~801,821` est. tokens, or **`546.9 KiB`** for `core` only) | Copies full Markdown bodies into `.claude/`, `.cursor/`, `.agents/`, etc. Ideal when committing projected rules into a repository for teammates or cloud sandboxes without `npx`. |

---

## Adapter Design Rule

Keep adapters thin and declarative:

1. **Never fork prompt prose per IDE.** Edit canonical files in `kit/{agents,commands,skills,hooks}/` once; let `src/core/sync.js` and `src/core/registry.js` project them.
2. **Preserve safe ownership markers.** Reference stubs carry `kit-mcp:reference` and pack selections live in `<stateDir>/.kit-mcp-packs.json`, ensuring `prumo sync remove <target>` and `prumo pack remove <pack>` never touch user-authored files.
