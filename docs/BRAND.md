# BRAND.md — Canonical Brand & Rebrand Contract (`Prumo`)

> **Status:** LOCKED — Single source of truth for `@packager`, `@docs-showcase`, and all downstream contributors.
> **Replaces display identity of:** `@luanpdd/kit-mcp` (preserving 100% runtime, CLI, env, lockfile, and MCP tool backwards compatibility).

---

## 1. Locked Canonical Identifiers

| Field | Locked Value | Notes |
|---|---|---|
| **`brandName`** | `Prumo` | Capitalized noun. Never all-caps (`PRUMO`) in prose. |
| **`slug`** | `prumo` | 5 letters, ASCII-only, zero accents, effortless on EN & PT-BR keyboards. |
| **`npmPackage`** | `@luanpdd/prumo` | Primary scoped package (unscoped `prumo` is also HTTP 404 / available on npm). |
| **`legacyNpmPackage`** | `@luanpdd/kit-mcp` | Referenced in migration/compat notes; all existing configs keep working. |
| **`githubRepo`** | `luanpdd/prumo` | `https://github.com/luanpdd/prumo` (`git+https://github.com/luanpdd/prumo.git`). |
| **`primaryCli`** | `prumo` | Maps to `bin/cli.js` (`prumo init`, `prumo sync`, `prumo pack`, `prumo cost`). |
| **`primaryMcpBin`** | `prumo-mcp` | Maps to `bin/mcp.js` (stdio MCP server + `logs`, `status`, `doctor`, `inspect`, `replay`). |
| **`legacyCliAliases`** | `kit`, `kit-mcp` | **MUST remain in `package.json#bin`** mapped to `bin/cli.js` and `bin/mcp.js`. |

### Exact `package.json` Binary Contract (for `@packager`)

```json
{
  "name": "@luanpdd/prumo",
  "bin": {
    "prumo": "bin/cli.js",
    "prumo-mcp": "bin/mcp.js",
    "kit": "bin/cli.js",
    "kit-mcp": "bin/mcp.js"
  }
}
```

---

## 2. Backwards-Compatibility Contract (Zero Breaking Changes)

Every existing user project, CI pipeline, `.mcp.json`, and test in `test/` MUST continue passing without modification:

1. **CLI Binaries:** Both `prumo` / `prumo-mcp` (primary in docs & UX) and `kit` / `kit-mcp` (100% supported aliases) invoke the exact same entrypoints (`bin/cli.js` and `bin/mcp.js`).
2. **State Files, Lockfiles & Stub Markers (DO NOT RENAME):**
   - Keep `<stateDir>/.kit-mcp-packs.json` intact so `pack add`, `pack remove`, `pack store`, and `pack doctor` preserve existing user selections.
   - Keep default log directory `~/.kit-mcp/logs/` and generated stub ownership markers (`.kit-mcp-*` / `kit-router`) intact so safe uninstall/remove logic never orphans or overwrites user-edited files.
3. **Environment Variables:**
   - Keep all `KIT_MCP_*` variables as canonical (`KIT_MCP_NO_UI`, `KIT_MCP_LOG_DIR`, `KIT_MCP_LOG_RETENTION_DAYS`, `KIT_MCP_INSPECT`, `KIT_MCP_NOTIFY`, `KIT_MCP_STATUSLINE_FORMAT`).
   - Optional `PRUMO_*` aliases (`PRUMO_NO_UI`, `PRUMO_LOG_DIR`, `PRUMO_LOG_RETENTION_DAYS`, `PRUMO_INSPECT`, `PRUMO_NOTIFY`, `PRUMO_STATUSLINE_FORMAT`) may resolve via `process.env.PRUMO_<KEY> ?? process.env.KIT_MCP_<KEY>`, never removing `KIT_MCP_*`.
4. **MCP Server Surface (16 Tools Unchanged):**
   - Preserve exact tool identifiers: `kit`, `pack`, `projects`, `sync`, `reverse-sync`, `gates`, `forensics`, `install`, `metrics-snapshot`, `auto-install`, `ack-restart`, `cost-today`, `cost-session`, `cost-blocks`, `cost-phase`, `cost-estimate`.
5. **Native IDE Plugin Manifests (`.claude-plugin/`, `.cursor-plugin/`, etc.):**
   - Plugin slug: `prumo`
   - Display name: `Prumo`
   - Tagline/description (EN): `"Put your AI coding agent dead plumb: 288 production blueprints (Supabase, SRE, Legacy, UI), modular Content Packs, lifecycle hooks, and 24 deterministic gates."`

---

## 3. Verbal Identity, Persona & Story

### The Archetype — The Plumb Line (*O Fio de Prumo*)
Where *Ponytail* is the laconic greybeard who deletes 300 lines down to 1, **Prumo** is the master builder's brass plumb bob: a heavy machined weight on a taut line that exposes crooked architecture before a single stone ships to production. An AI model's worst failure mode isn't typing speed—it's **structural drift** (silent RLS holes, unsafe migrations, untested legacy edits, context bloat, unmeasured token burn). Gravity doesn't hallucinate.

### One-Line Hook
- **PT-BR:** *Ele solta o prumo. Nada entorta. Produção aguenta.*
- **EN:** *Drop the line. Nothing drifts. Production holds.*

### Subtitle / Elevator Pitch (1 Sentence)
- **PT-BR:** O kit modular de engenharia agêntica para Claude Code, Cursor, Codex, Antigravity, Windsurf, Copilot, OpenCode, Gemini CLI e Trae — 288 blueprints de produção (Supabase, SRE, Legado, UI), Content Packs sob medida, hooks de ciclo de vida e 24 gates determinísticos.
- **EN:** Modular production engineering harness for 9 AI coding agents & IDEs — 288 battle-tested blueprints (Supabase, SRE, Legacy, UI), zero-LLM codebase mapping, modular Content Packs, and 24 deterministic gates.

### 2-Sentence Origin / Persona Story
- **PT-BR:** Antes de assentar a primeira pedra, o mestre de obras solta um peso de latão num fio: a gravidade não alucina, não negocia atalho e não aprova parede fora de esquadro. O **Prumo** coloca esse fio de prumo dentro do seu agente de IA — destilando Kleppmann, Feathers, Google SRE e a documentação inteira do Supabase em packs modulares e gates determinísticos que mantêm cada diff no prumo.
- **EN:** Before a master mason lays a single stone, he drops a brass weight on a string—gravity doesn't hallucinate, negotiate shortcuts, or sign off on crooked walls. **Prumo** puts that unforgiving plumb line inside your AI coding agent, distilling Kleppmann, Feathers, Google SRE, and the full Supabase stack into modular packs and deterministic gates that keep every diff dead true.

### Voice Rules
- **Tone:** Calm, mechanical, opinionated, craftsman-direct. Zero hype.
- **Banned words:** *revolutionary*, *magical*, *supercharge*, *next-gen*, *seamless*, *unleash*, *AI-powered magic*.
- **Honesty boundary (Ponytail parity):** Every number cited in `README.md` or `benchmarks/` comes from deterministic local measurement (`node benchmarks/run-eval.mjs` or repository gates), never fabricated win-rates.

---

## 4. Visual System & Color Palette Tokens (60 / 30 / 10)

**Visual World:** Architectural Draftsman & Precision Brass Foundry. Warm technical paper in light mode, deep foundry graphite in dark mode, and a single forged brass-terracotta accent (`--primary`) reserved strictly for the plumb bob mark, primary datum line, and active focus/CTA indicators. Zero purple/indigo gradients, zero neon AI slop, WCAG AA contrast (`>= 4.5:1`) verified across every text/surface pair.

### Semantic Tokens (Light & Dark)

| Role (Split) | Token | Light Mode (OKLCH) | Light HEX | Dark Mode (OKLCH) | Dark HEX | Usage |
|---|---|---|---|---|---|---|
| **Surface (60%)** | `--background` | `oklch(0.982 0.006 75)` | `#FAF8F4` | `oklch(0.165 0.008 255)` | `#0E1116` | Main canvas / blueprint sheet |
| **Card Lift** | `--card` | `oklch(0.995 0.003 75)` | `#FFFFFF` | `oklch(0.205 0.010 255)` | `#151A22` | Spec panels & pack modules |
| **Secondary (30%)** | `--muted` | `oklch(0.945 0.009 75)` | `#F1EDE6` | `oklch(0.240 0.012 255)` | `#1D232E` | Terminal strips, code wells, pills |
| **Border** | `--border` | `oklch(0.875 0.012 75)` | `#DFD9CE` | `oklch(0.300 0.014 255)` | `#2B3342` | 1px technical hairlines & grids |
| **Foreground** | `--foreground` | `oklch(0.195 0.012 255)` | `#14171F` | `oklch(0.955 0.006 75)` | `#F4F1EA` | Primary headings & body (`>13:1` contrast) |
| **Muted Text** | `--muted-foreground` | `oklch(0.435 0.014 255)` | `#4E5563` | `oklch(0.715 0.012 255)` | `#9BA4B4` | Captions, metadata (`>= 5.8:1` contrast) |
| **Accent (10%)** | `--primary` | `oklch(0.560 0.165 45)` | `#C2541A` | `oklch(0.720 0.155 52)` | `#E8863A` | Plumb bob mark, datum line, primary badge |
| **Accent Text** | `--primary-foreground` | `oklch(0.990 0.004 75)` | `#FFFDF9` | `oklch(0.165 0.008 255)` | `#0E1116` | Text on primary accent (`>= 4.6:1` contrast) |
| ** Brass Secondary** | `--brass` | `oklch(0.640 0.125 78)` | `#9E7422` | `oklch(0.790 0.130 82)` | `#DFB04B` | Datum crosshair ticks & locked-core seal |
| **Success (Gate OK)** | `--success` | `oklch(0.510 0.135 152)` | `#1E7A46` | `oklch(0.720 0.145 152)` | `#47C47B` | Deterministic gate pass / verified status |

### Typography Stack (Self-Contained SVG & Web)
- **Display / Headings:** `'Inter Display', -apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif` (`font-weight: 700`, `letter-spacing: -0.02em`)
- **Body:** `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif` (`font-weight: 400 | 600`, `line-height: 1.5`)
- **Mono (CLI, counts, gates, paths):** `'JetBrains Mono', ui-monospace, 'SFMono-Regular', 'Cascadia Code', Consolas, monospace` (`font-weight: 500 | 600`)

---

## 5. Official SVG Asset Inventory (`assets/`)

All SVGs in `assets/` are 100% self-contained vector files (valid XML, zero external fonts/images, crisp on GitHub light & dark themes via `<picture>`):

| Asset Path | Dimensions | Purpose |
|---|---|---|
| `assets/logo.svg` | `320×96` | Light-mode header lockup (brass-terracotta plumb bob + datum crosshair + `Prumo` wordmark) |
| `assets/logo-dark.svg` | `320×96` | Dark-mode header lockup for `<source media="(prefers-color-scheme: dark)">` |
| `assets/hero-banner.svg` | `960×440` | Light-mode hero blueprint card (5 core pillars + `npx -y @luanpdd/prumo init` strip) |
| `assets/hero-banner-dark.svg` | `960×440` | Dark-mode hero blueprint card |
| `assets/architecture.svg` | `960×480` | Light-mode dual-flow architecture diagram (Static Sync / Native Plugins + Live Stdio MCP Server) |
| `assets/architecture-dark.svg` | `960×480` | Dark-mode dual-flow architecture diagram |
| `assets/packs-grid.svg` | `960×470` | Light-mode 6 Content Packs blueprint matrix (`core`, `supabase`, `observability`, `legacy`, `ui`, `cost-workflow`) |
| `assets/packs-grid-dark.svg` | `960×470` | Dark-mode 6 Content Packs blueprint matrix |

### Ready-to-Paste GitHub `<picture>` Snippets (for `@docs-showcase`)

```html
<!-- Logo Header -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" width="260" alt="Prumo — Drop the line. Nothing drifts. Production holds.">
  </picture>
</p>

<!-- Hero Banner -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/hero-banner-dark.svg">
    <img src="assets/hero-banner.svg" width="900" alt="Prumo — 288 production blueprints, 6 modular Content Packs, 10-layer Supabase armor, zero-LLM codebase map, 24 deterministic gates">
  </picture>
</p>

<!-- Dual-Flow Architecture -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/architecture-dark.svg">
    <img src="assets/architecture.svg" width="900" alt="Prumo Dual Architecture: Static Sync & Native Plugins + Live Stdio MCP Server">
  </picture>
</p>

<!-- Content Packs Matrix -->
<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/packs-grid-dark.svg">
    <img src="assets/packs-grid.svg" width="900" alt="Prumo Modular Content Packs: core, supabase, observability, legacy, ui, cost-workflow">
  </picture>
</p>
```

---

## 6. Live Registry & Namespace Verification Log (2026-11-30)

All 12 candidates below were verified via live HTTP requests against `https://registry.npmjs.org/<name>`, `https://registry.npmjs.org/@luanpdd%2F<name>`, and `https://api.github.com/repos/luanpdd/<name>`, plus audited for developer `$PATH` binary collisions:

| Rank | Candidate | `npmjs.org/<name>` | `npmjs.org/@luanpdd/<name>` | `github.com/luanpdd/<name>` | `$PATH` Collision Audit & Verdict |
|---|---|---|---|---|---|
| **#1 (LOCKED)** | **`prumo`** | **HTTP 404 (Free!)** | **HTTP 404 (Free!)** | **HTTP 404 (Free!)** | **WINNER.** 5 letters, triple-404, zero `$PATH` collisions, phonetically crisp in EN (`PROO-moh`, like *Turso/Bruno/Hono*) & iconic in PT-BR (*"no prumo"*). |
| #2 | `bigorna` | HTTP 404 | HTTP 404 | HTTP 404 | Strong PT-BR ("anvil"), triple-404, 7 letters; slightly heavier for international CLI typing than 5-letter `prumo`. |
| #3 | `cinzel` | HTTP 404 | HTTP 404 | HTTP 404 | Triple-404 ("chisel" in PT-BR), 6 letters; `c`/`z` pronunciation diverges for EN speakers. |
| #4 | `baluarte` | HTTP 404 | HTTP 404 | HTTP 404 | Triple-404 ("bulwark"), strong armor metaphor, 8 letters (longer CLI verb). |
| #5 | `malho` | HTTP 404 | HTTP 404 | HTTP 404 | Triple-404 ("sledgehammer"), 5 letters; Portuguese `lh` digraph is unfamiliar in EN. |
| #6 | `kensei` | HTTP 200 (taken) | HTTP 404 | HTTP 404 | Memorable ("sword saint"), zero `$PATH` conflict, but unscoped npm is taken and less tied to PT-BR engineering craft. |
| #7 | `bastion` | HTTP 200 (taken) | HTTP 404 | HTTP 404 | Crisp EN/PT cognate, unscoped npm taken (`v1.8.1`), overloaded by AWS Bastion hosts. |
| #8 | `trench` | HTTP 200 (taken) | HTTP 404 | HTTP 404 | Gritty SRE tone, unscoped npm taken, harder pronunciation for PT-BR speakers. |
| #9 | `sherpa` | HTTP 200 (taken) | HTTP 404 | HTTP 404 | Clear guide persona, unscoped npm taken, softer guardrail connotation. |
| #10 | `forja` | HTTP 200 (taken) | HTTP 404 | HTTP 404 | 5 letters, unscoped npm taken; Spanish/PT `j` vs EN `j` phonetic split. |
| #11 | `anvil` | HTTP 200 (taken) | HTTP 404 | HTTP 404 | **Rejected:** Direct `$PATH` binary collision with Foundry's `anvil` local EVM node. |
| #12 | `chisel` | HTTP 200 (taken) | HTTP 404 | HTTP 404 | **Rejected:** Direct `$PATH` binary collision with Foundry `chisel` and `jpillora/chisel`. |
