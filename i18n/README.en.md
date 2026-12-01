<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/logo-dark.svg">
    <img src="../assets/logo.svg" width="260" alt="Prumo — Drop the line. Nothing drifts. Production holds.">
  </picture>
</p>

<h1 align="center">Prumo</h1>

<p align="center">
  <em>Drop the line. Nothing drifts. Production holds.</em>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@luanpdd/prumo"><img src="https://img.shields.io/npm/v/@luanpdd/prumo?style=flat-square&color=14171F&label=npm" alt="npm"></a>
  <a href="https://github.com/luanpdd/prumo/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/luanpdd/prumo/ci.yml?branch=main&style=flat-square&color=14171F&label=CI" alt="CI"></a>
  <a href="../docs/agent-portability.md"><img src="https://img.shields.io/badge/works%20with-9%2B%20agents-14171F?style=flat-square" alt="Works with 9+ agents"></a>
  <a href="../SECURITY.md#7-strict-supply-chain-budget-req-infra-17-01"><img src="https://img.shields.io/badge/runtime%20deps-%E2%89%A46-C2541A?style=flat-square" alt="Runtime deps <= 6"></a>
  <a href="../LICENSE"><img src="https://img.shields.io/badge/license-MIT-14171F?style=flat-square" alt="MIT license"></a>
</p>

<p align="center">
  <sub><a href="../README.md">Português (BR)</a> &middot; <strong>English</strong> &middot; <a href="../INSTALL.md">Install</a> &middot; <a href="../benchmarks/README.md">Benchmarks</a> &middot; <a href="../docs/agent-portability.md">9 Hosts</a></sub>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/hero-banner-dark.svg">
    <img src="../assets/hero-banner.svg" width="900" alt="Prumo — 288 production blueprints, 6 modular Content Packs, 10-layer Supabase armor, zero-LLM codebase map, 24 deterministic gates">
  </picture>
</p>

<p align="center">
  <strong>Less wasted context: -91.5% with reference stubs &middot; -97.6% on <code>core</code> pack &middot; -72.2% on always-on <code>CLAUDE.md</code>.</strong><br>
  <strong>100% <code>cost_tier</code> coverage (189/189) &middot; 24 deterministic gates &middot; &le;6 runtime dependencies.</strong><br>
  <sub>Measured deterministically against this repository via <code>node benchmarks/run-eval.mjs</code>. Zero synthetic win-rates. <a href="#measured-numbers">Details</a>.</sub>
</p>

**Bundled workflow:** 86 agents · 99 commands · 103 skills · 24 gates

---

Before a master mason lays a single stone, he drops a brass weight on a taut string: gravity doesn't hallucinate, negotiate shortcuts, or sign off on crooked walls.

Raw coding agents rarely fail because they type slowly. They fail from **structural drift**: Row-Level Security policies that leak cross-tenant rows or trigger 200x sequential scans, payment webhooks without constant-time HMAC or idempotency keys, legacy refactors without characterization tests, and 300-line abstractions nobody asked for.

**Prumo** (*Portuguese for plumb line*) puts that brass weight inside your AI coding agent — distilling *Designing Data-Intensive Applications* (Kleppmann), *Working Effectively with Legacy Code* (Feathers), the *Google SRE Book*, *Observability Engineering*, and the entire official Supabase stack into **modular Content Packs**, **zero-LLM lifecycle hooks**, and **24 deterministic gates**.

---

## Measured Numbers

Every figure below comes directly from running [`node benchmarks/run-eval.mjs`](../benchmarks/README.md) on this repository — zero fabricated LLM win-rates:

```text
  Prumo — measured context footprint & guardrails · 288 md resources (+2 workflows)

  all packs (copy)        ████████████████████  100.0%   (801,821 est. tokens · 3220.1 KiB)
  core + supabase* (copy) █████████████████···   83.2%   ▼ 16.8%  (240 res)
  core + obs (copy)       ███████·············   33.8%   ▼ 66.2%  (141 res)
  core only (copy)        ███·················   17.0%   ▼ 83.0%  (88 res)
  all packs (ref stubs)   ██··················    8.5%   ▼ 91.5%  (default projection)
  core only (ref stubs)   ····················    2.4%   ▼ 97.6%  (leanest install)

  Always-on CLAUDE.md index (core vs all):  2,286 vs 8,209 est. tokens  (▼ 72.2%)
  MCP tools/list hydration (warm / cold):   p50 0.18 ms / 20.97 ms      (16/16 tools ≤1024 chars)
  cost_tier declared (agents + skills):     189/189 (100.0%)
  Frontmatter quality gate pass rate:       288/288 (100.0%, 0 violations)
  Workflow & security gates shipped:        24 gates (17 blocking, 7 consultive)
  Runtime dependency footprint:             3 required + 3 optional (6 max)
```

| Install Profile (`syncTo`) | Mode | Active Resources | Catalog Bytes | Est. Tokens (`chars/4`) | Context Saved vs Full Copy | Always-On `CLAUDE.md` Index |
|---|---|---:|---:|---:|---:|---:|
| `all` packs (full baseline) | `copy` | 288 (+2 wf) | 3,297,389 B (3,220.1 KiB) | 801,821 | **0.0% (base)** | 8,209 tok |
| `core + supabase*` | `copy` | 240 (+2 wf) | 2,740,973 B (2,676.7 KiB) | 667,157 | **-16.8%** | 6,849 tok (-16.6%) |
| `core + observability` | `copy` | 141 (+2 wf) | 1,117,980 B (1,091.8 KiB) | 271,304 | **-66.2%** | 3,832 tok (-53.3%) |
| `core` only | `copy` | 88 (+1 wf) | 560,063 B (546.9 KiB) | 136,416 | **-83.0%** | 2,286 tok (-72.2%) |
| `all` packs (reference stubs — default) | `reference` | 288 (+2 wf) | 274,984 B (268.5 KiB) | 67,908 | **-91.5%** | 8,209 tok |
| `core` only (reference stubs) | `reference` | 88 (+1 wf) | 77,145 B (75.3 KiB) | 19,046 | **-97.6%** | 2,286 tok (-72.2%) |

- **Measured cold/warm latency** *(15-iteration local snapshot on Node v26 / `win32-x64`; full table in [`benchmarks/results/latest.md`](../benchmarks/results/latest.md))*: warm `listKit()` (30s TTL cache) resolves in **`p50 0 ms`** (`p95 0.01 ms`; cold `stubsOnly` **`p50 19.55 ms`** vs cold full **`p50 28.42 ms`** — **`1.45x`** faster), cold `applyPackFilter` in **`p50 14.37 ms`**, cold `syncTo` dry-run in **`p50 22.93 ms`**, and `MCP createServer + tools/list` in **`p50 0.18 ms`** warm (**`20.97 ms`** cold).
- **Honesty boundary:** byte counts, `Math.ceil(chars / 4)` token estimates, and guardrail pass rates are 100% deterministic across OSes. Reproduce everything locally via [`benchmarks/README.md`](../benchmarks/README.md).

---

## Before / After

Prompt: *"Create a multi-tenant `invoices` table and the payment webhook Edge Function."*

<table>
<tr>
<th width="50%">Raw coding agent (no Prumo)</th>
<th width="50%">With Prumo (<code>core + supabase</code>)</th>
</tr>
<tr>
<td>

```sql
-- ❌ Leaky & slow RLS: re-evaluates auth.uid() per row,
-- missing GRANT before ENABLE RLS, unindexed subquery
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_access" ON invoices
  USING (org_id IN (
    SELECT org_id FROM members
    WHERE user_id = auth.uid()
  ));
```

```ts
// ❌ Parses JSON directly: no raw-body HMAC check,
// no idempotency key (double-charges on webhook retry)
Deno.serve(async (req) => {
  const event = await req.json();
  await markInvoicePaid(event.invoice_id);
  return new Response("ok");
});
// ❌ Zero cross-tenant isolation tests.
```

</td>
<td>

```sql
-- ✓ Explicit GRANT + STABLE helper wrapped in (SELECT ...)
-- initPlan + composite index + per-operation policies
GRANT SELECT, INSERT, UPDATE ON public.invoices TO authenticated;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_invoices_org_status ON public.invoices (org_id, status);

CREATE POLICY "invoices_select_member" ON public.invoices
  FOR SELECT TO authenticated
  USING (org_id = ANY ((SELECT private.user_org_ids())));
```

```ts
// ✓ Raw body + constant-time HMAC-SHA256 verification
// + atomic event_id deduplication on retry
const raw = await req.text();
if (!verifyHmacTimingSafe(raw, req.headers.get("x-signature"), secret)) {
  return new Response("invalid signature", { status: 401 });
}
// + pgTAP test proving Tenant A cannot read Tenant B.
```

</td>
</tr>
</table>

The model didn't get smarter — it loaded verified production invariants (`supabase-rls-policies`, `supabase-rls-defense-in-depth`, `supabase-pgtap-testing`, and webhook HMAC/idempotency patterns) **before** writing line one.

---

## Zero-Step Install

### Claude Code (Native Marketplace)

Send as **two separate prompts** inside Claude Code:

```text
/plugin marketplace add luanpdd/prumo
```

```text
/plugin install prumo@prumo
```

### OpenAI Codex (Native Plugin)

```bash
codex plugin marketplace add luanpdd/prumo
codex plugin add prumo@prumo
```

Open `/hooks` in Codex once to trust the lifecycle hooks, then start a new thread.

### Guided CLI Onboarding (All 9 Hosts)

```bash
npx -y @luanpdd/prumo init
# 1. pick your host (claude-code, cursor, codex, antigravity, windsurf, copilot, opencode, gemini-cli, trae)
# 2. select only the Content Packs your stack needs (interactive checkboxes)
# 3. registers the MCP server + projects files + runs prumo doctor
```

### Pure Stdio MCP (`.mcp.json`)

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

Step-by-step setup and clean uninstall for **Claude Code, Cursor, Codex, Google Antigravity, Windsurf, GitHub Copilot, OpenCode, Gemini CLI, and Trae**: **[`INSTALL.md`](../INSTALL.md)** and adapter trade-offs in **[`docs/agent-portability.md`](../docs/agent-portability.md)**.

> **100% Backwards Compatible with `@luanpdd/kit-mcp`:** primary `prumo` / `prumo-mcp` binaries ship alongside `kit` / `kit-mcp` aliases, preserving every `KIT_MCP_*` env var, `.kit-mcp-packs.json` lockfile, and all 16 MCP tool names.

---

## Modular Content Packs — Install Only What You Ship

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/packs-grid-dark.svg">
    <img src="../assets/packs-grid.svg" width="900" alt="Prumo 6 Modular Content Packs: core, supabase, observability, legacy, ui, cost-workflow">
  </picture>
</p>

`core` is always installed; domain packs are opt-in and tracked per IDE in `<stateDir>/.kit-mcp-packs.json`. Not building on Supabase? Skip `supabase` and zero Supabase files touch your workspace:

| Pack | Kind | Resources | What It Ships |
|---|---|---|---|
| `core` | **Required** | `20a · 64c · 4s · 1wf` | Phase workflow engine (`discuss → plan → execute → verify`), scientific debugging, and codebase mapping. |
| `supabase` | Optional *(req: `observability`)* | `39a · 3c · 57s` | 10-layer defense-in-depth (RLS, Column-Level, Custom Claims, Postgres Roles, Audit Log, LGPD, Super-admin, Realtime, Branching, CI/CD) + multi-tenant B2B + distributed data invariants. |
| `observability` | Optional | `15a · 18c · 20s · 1wf` | OpenTelemetry, Four Golden Signals, event-based SLOs, burn-rate alerting, toil elimination, blameless postmortems, and PRR. |
| `legacy` | Optional | `7a · 8c · 13s` | Characterization tests, object/link seams, sprout/wrap techniques, monster method refactoring, and shotgun-surgery detection (Feathers). |
| `ui` | Optional | `4a · 2c · 7s` | `MARCA.md`/`DESIGN.md` product context, typographic scale, OKLCH 60/30/10 color tokens, base-4 spatial rhythm, and 18 AI-slop anti-patterns. |
| `cost-workflow` | Optional | `1a · 4c · 2s` | Auditable USD/token cost tracking (`ccusage` parity) + Dynamic Workflow (`.workflow.js`) authoring. |

```bash
prumo pack list                                              # full catalog with per-pack counts
prumo sync install claude-code --packs core,observability    # project only selected packs (-66.2% copy)
prumo pack store                                             # interactive terminal checkbox picker
prumo pack add legacy ui                                     # add packs incrementally across IDEs
prumo pack remove supabase                                   # safely remove pack stubs (preserves user edits)
prumo pack doctor                                            # inspect active packs per IDE
```

---

## Lifecycle Hooks (`kit/hooks/`)

On hook-capable hosts (Claude Code and OpenAI Codex via [`kit/hooks/hooks.json`](../kit/hooks/hooks.json)), three **zero-dependency** Node.js hooks enforce discipline from turn one — failing open (`exit 0`) on any unexpected error:

1. **`SessionStart` (`session-activate.cjs` + `codebase-map.cjs`):** injects smallest-complete-change discipline (read before writing, reuse existing modules, never cut validation/RLS/error handling, check `cost_tier`) **plus a zero-LLM codebase map** (`git ls-files`, up to 250 tracked files in `< 2.5s`, strict `~3,200`-char budget extracting exported symbols across JS/TS, Python, Go, Rust, and SQL tables/RPCs) so the agent reuses your real helpers instead of inventing duplicates.
2. **`SubagentStart` (`subagent-guard.cjs`):** because `SessionStart` context does not propagate to spawned `Task()` subagents, this hook injects strict file-scope boundaries, helper reuse, and RLS/security invariants into every subagent.
3. **`UserPromptSubmit` (`kit-router.cjs`):** bundle-aware domain router that matches user intent strictly against the Content Packs installed in `.kit-mcp-packs.json` — never routing to un-installed packs.

---

## Cost Tracking (`ccusage` &le; 0.5% Parity)

Offline telemetry for real **USD and token spend** in Claude Code, verified against [`ccusage`](https://github.com/ryoppippi/ccusage) golden fixtures (**delta &le; 0.5%**) and correlated directly with `.planning/phases/<n>/`:

```bash
prumo cost today                          # today's spend (UTC default; --tz override)
prumo cost session                        # active session auto-deduced or --session-id <uuid>
prumo cost blocks --since 2026-06-01      # 5-hour sliding windows with gap detection
prumo cost phase --phase 172              # USD/tokens correlated to a framework phase
prumo cost estimate "refactor auth flow"  # ex-ante heuristic estimate (chars/4 ± 30%)
prumo cost statusline                     # compact live bar for ~/.claude/settings.json
```

Before execution even starts, **`189/189` agents and skills** declare `cost_tier: leve | medio | pesado` in YAML frontmatter (`111` light · `47` medium · `31` heavy) for pre-flight budget visibility. Models not yet in the embedded LiteLLM snapshot return `usd: null` + `unknown_models[]` — never a silent `$0`.

---

## Dual Architecture: Static Sync + Live Stdio MCP

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="../assets/architecture-dark.svg">
    <img src="../assets/architecture.svg" width="900" alt="Prumo Dual Architecture: Static Sync & Native Plugins + Live Stdio MCP Server">
  </picture>
</p>

- **Flow A — Static Sync & Native Plugins (`prumo sync` / Marketplace):** writes lightweight reference stubs (`-91.5%`) or standalone copies into each host's native directories (`.claude/`, `.cursor/`, `.codex/`, `.agents/`, `.windsurf/`, `.github/`, `.opencode/`, `.gemini/`, `.trae/`). Works 100% offline with zero background processes.
- **Flow B — Live Stdio MCP Server (`prumo-mcp`):** on-demand JSON-RPC subprocess exposing **16 tools** (`kit`, `sync`, `reverse-sync`, `pack`, `gates`, `forensics`, `projects`, `install`, `metrics-snapshot`, `auto-install`, `ack-restart`, and the 5 `cost-*` tools), backed by structured JSONL logs and an optional loopback-only viewer (`127.0.0.1`).

> **Language note:** The CLI, MCP schemas, hooks, and documentation work natively in English; bundled Markdown prompts inside `kit/{agents,commands,skills}` are authored in technical PT-BR while keeping canonical English engineering identifiers (`RLS`, `SLO`, `characterization tests`, `idempotency`, `traceparent`) intact — modern frontier LLMs execute them fluently across codebases in any language.

---

## Daily Commands & Environment Variables

| Command (`prumo` or `kit` alias) | Purpose |
|---|---|
| `prumo init` | Guided onboarding: registers MCP + selects Content Packs + runs `doctor` |
| `prumo doctor` | Full diagnostic (version, hooks, `settings.json`, sync drift, logs, sidecar) |
| `prumo status` | Live MCP tool latency (`p50`/`p95`/`p99`) + error rate |
| `prumo logs --follow` | Stream JSONL MCP tool invocations (`~/.kit-mcp/logs/`) |
| `prumo inspect` | Live TUI request/response mirror (`KIT_MCP_INSPECT=1`) |
| `prumo gates list` · `gates run <id>` | List or execute the 24 deterministic workflow gates (TTY-confirmed) |
| `prumo replay list` · `replay show <id>` | Inspect recorded subagent `Task()` payloads in `.planning/replays/` |

| Variable (`KIT_MCP_*` or `PRUMO_*` alias) | Default | Effect |
|---|---|---|
| `PRUMO_NO_ACTIVATE` / `KIT_MCP_NO_ACTIVATE` | unset | `=1` skips the `SessionStart` lifecycle hook |
| `PRUMO_NO_MAP` / `KIT_MCP_NO_MAP` | unset | `=1` keeps `SessionStart` discipline active, skips `codebase-map` scan |
| `PRUMO_NO_SUBAGENT_GUARD` / `KIT_MCP_NO_SUBAGENT_GUARD` | unset | `=1` skips the `SubagentStart` lifecycle hook |
| `KIT_MCP_NO_UI` (`PRUMO_NO_UI`) | unset | `=1` disables localhost UI sidecar auto-spawn (`127.0.0.1:7100-7199`) |
| `KIT_MCP_LOG_DIR` | `~/.kit-mcp/logs` | Override directory for JSONL MCP logs |
| `KIT_MCP_LOG_RETENTION_DAYS` | `7` | Automatic log retention in days (`0` = keep forever) |
| `KIT_MCP_INSPECT` | unset | `=1` attaches redacted `args`/`result` payloads to log events |

---

## Kit Layout

```text
kit/
├── agents/      86 executable agents (planner, executor, debugger, supabase-rls-hardener, …) — each with cost_tier
├── commands/    99 slash-commands (/discutir-fase, /planejar-fase, /executar-fase, …)
├── skills/      103 reference skills (supabase-rls-policies, supabase-edge-functions-auth, …) — each with cost_tier
├── packs/       6 Content Pack manifests (core, supabase, observability, legacy, ui, cost-workflow)
├── framework/   phase orchestration workflows and templates
└── hooks/       zero-dep lifecycle hooks (session-activate, codebase-map, subagent-guard, kit-router)
```

---

## Security, Contributing & License

- **Security:** zero `stdout` writes outside JSON-RPC (`REQ SEC-04`), SHA-256 `kit/file-manifest.json` verification before every `sync`, centralized secret/path redaction (`src/core/error-redaction.js`), and a strict `&le; 6` runtime dependency cap in CI. Full threat model and private disclosure in **[`SECURITY.md`](../SECURITY.md)**.
- **Contributing:** frontmatter gates, adding skills/agents/gates, and running the test suite in **[`CONTRIBUTING.md`](../CONTRIBUTING.md)**.
- **License:** **[MIT](../LICENSE)** — use, modify, and fork freely.

---

Created by **[Luan PDD](https://github.com/luanpdd)**. Inspired by the lean senior-dev discipline of [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) and [vinilana/dotcontext](https://github.com/vinilana/dotcontext).
