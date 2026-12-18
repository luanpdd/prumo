# Benchmarks — Measured Footprint, Latency & Guardrail Integrity

This directory contains the deterministic, zero-LLM benchmark suite for this repository. Every figure in [`results/latest.md`](./results/latest.md) and [`results/latest.json`](./results/latest.json) is produced directly by running `node benchmarks/run-eval.mjs` against the live codebase.

---

## Quick Reproduction

Requirements: **Node.js ≥ 20** (zero external benchmark dependencies).

```bash
# Run full suite (15 timed iterations per operation) and update results/latest.{json,md}
node benchmarks/run-eval.mjs

# Dry-run to stdout without modifying results/latest.{json,md}
node benchmarks/run-eval.mjs --no-write

# Emit machine-readable JSON to stdout
node benchmarks/run-eval.mjs --no-write --json

# Run unit verification suite
node test/run.mjs test/unit
```

---

## What Is Measured

### 1. Context Footprint Reduction (`contextFootprint`)
Projects the kit into temporary isolated workspaces via `syncTo('claude-code', { mode, packs })` and counts exact UTF-8 bytes, characters, and estimated tokens (`Math.ceil(chars / 4)`) across:
- **`all` packs (`mode: 'copy'`)** — baseline `100%` (all 288 markdown resources + 2 workflows + `CLAUDE.md` copied in full).
- **`core + supabase` (`mode: 'copy'`)** — selecting `supabase` (which transitively pulls `core + observability + supabase` per `kit/packs/supabase/pack.json`).
- **`core + observability` (`mode: 'copy'`)** — `core + observability` packs.
- **`core` only (`mode: 'copy'`)** — minimal stack-agnostic workflow engine.
- **`all` packs (`mode: 'reference'`)** — default lightweight stub projection (`<!-- kit-mcp:reference -->`) across all 288 markdown resources.
- **`core` only (`mode: 'reference'`)** — leanest installation combining domain pack selection with reference stubs.
- **Always-on `CLAUDE.md` index** — exact character and estimated token cost of the aggregated session index loaded on every turn per pack selection.

### 2. Runtime Performance & Cold-Start (`runtimeLatencyMs`)
Measures `p50`, `p95`, `min`, and `max` latency (`performance.now()`) over 15 iterations (preceded by 1 V8 JIT warm-up pass):
- `listKit({ stubsOnly: false })` (cold — `clearKitCache()` before each sample)
- `listKit({ stubsOnly: true })` (cold — 4 KiB `fd.read` head-read optimization)
- `listKit()` (warm — 30s in-memory TTL cache hit)
- `applyPackFilter(['supabase'])` (cold — `clearPacksCache()` + DAG dependency closure + glob filter)
- `syncTo('claude-code', { mode: 'reference', dryRun: true })` (cold — end-to-end projection planning & stub rendering)
- `MCP createServer() + tools/list` (cold & warm — server bootstrap + live `{{AGENTS}}/{{COMMANDS}}/{{SKILLS}}` placeholder hydration across all 16 MCP tools)

### 3. Guardrail & Catalog Integrity Scoreboard (`scoreboard`)
Counts verified invariants directly on disk:
- Catalog size (`agents`, `commands`, `skills`, `workflows`, `packs`, `ideTargets`)
- `cost_tier` coverage across all agents and skills (`leve` / `medio` / `pesado`)
- Frontmatter quality gate pass rate (`scripts/check-resource-frontmatter.mjs`: ≤200 chars & ≤200 UTF-8 bytes, zero `…`, YAML-safe colons, valid `cost_tier`, valid `tools`)
- Workflow & security/architecture gates (`gates/*.md`, blocking vs consultive)
- MCP tool description budget (`≤ 1024` chars per tool, total `tools/list` schema tokens)
- Runtime dependency footprint (`dependencies` + `optionalDependencies` in `package.json`)

---

## Codebase-Map Ablation Protocol

To evaluate empirically whether `kit/hooks/codebase-map.cjs` (`PRUMO_NO_MAP=0` vs `PRUMO_NO_MAP=1`) improves real task outcomes without inflating token usage (see ETH Zurich, `arXiv:2602.11988`), use:
- [`ablation-codebase-map.md`](./ablation-codebase-map.md) — full reproducible A/B protocol across 2 real repositories, task matrix, metrics (`prumo cost session --json` + search tool calls), and explicit keep-or-invert decision rule.
- [`ablation-codebase-map.mjs`](./ablation-codebase-map.mjs) — zero-LLM helper measuring deterministic `SessionStart` char/token delta and `p50` latency (`node benchmarks/ablation-codebase-map.mjs . --json`).

---

## Honesty Boundary

Inspired by [Ponytail's Honesty Boundary](https://github.com/DietrichGebert/ponytail):

1. **Zero fabricated LLM win-rates:** We never invent or extrapolate "X% higher coding accuracy" or synthetic LLM pass-rate numbers. Every metric in `results/latest.{json,md}` is computed deterministically from repository files and in-process Node execution.
2. **Token heuristic transparency:** Token figures use the standard deterministic `Math.ceil(chars / 4)` approximation so runs require zero API keys, zero network calls, and zero external tokenizer dependencies. Ratios (`% saved`) are invariant to linear scaling.
3. **Platform variance disclosure:** Byte counts, token estimates, resource counts, and guardrail pass rates are platform-invariant (CRLF normalized where applicable). Millisecond latencies (`p50`/`p95`) depend on host CPU and filesystem I/O (e.g., Windows NTFS vs Linux ext4/tmpfs) and are recorded alongside exact `node`, `platform`, and `arch` metadata in `results/latest.json`.
