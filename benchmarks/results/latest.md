# Measured Repository Benchmarks (`latest`)

> Generated deterministically by `node benchmarks/run-eval.mjs` on Node `v26.13.1` (`win32/x64`, 15 timed iterations per operation, completed in `6891.9 ms`).
> See [`benchmarks/README.md`](../README.md) for reproduction commands and strict honesty boundaries.

## Scoreboard

```text
  @luanpdd/prumo measured footprint & guardrails · v1.46.0 · 288 md resources (+2 workflows)

  all packs (copy)        ████████████████████  100.0%   (801,821 est. tokens · 3220.1 KiB)
  core + supabase* (copy) █████████████████···   83.2%   ▼ 16.8%  (240 res)
  core + obs (copy)       ███████·············   33.8%   ▼ 66.2%  (141 res)
  core only (copy)        ███·················   17.0%   ▼ 83.0%  (88 res)
  all packs (ref stubs)   ██··················    8.5%   ▼ 91.5%  (stub projection)
  core only (ref stubs)   ····················    2.4%   ▼ 97.6%  (leanest install)

  Always-on CLAUDE.md index (core vs all):  2,286 vs 8,209 est. tokens  (▼ 72.2%)
  Cold listKit(stubsOnly) vs full read:     p50 19.55 ms vs 28.42 ms  (1.45x faster)
  cost_tier declared (agents + skills):     189/189 (100.0%)
  Frontmatter quality gate pass rate:       288/288 (100.0%)
  Workflow & security gates shipped:        24 gates (17 blocking, 7 consultive)
  Runtime dependency footprint:             3 required + 3 optional (6 max)
```

\* _Selecting `supabase` transitively resolves `core + observability + supabase` via `kit/packs/supabase/pack.json` (`requires: ["observability"]`)._

---

## 1. Context Footprint Reduction (Content Packs & Reference Stubs)

Measured by running real `syncTo('claude-code', { mode, packs })` projections into isolated temporary directories and summing the UTF-8 bytes and characters (`Math.ceil(chars / 4)` estimated tokens) of all projected catalog files (`CLAUDE.md` + `.claude/{agents,commands,skills,workflows}`), plus the always-loaded `CLAUDE.md` session index:

| Install Profile | Sync Mode | Active Resources | Catalog Bytes | Est. Catalog Tokens (`chars/4`) | Context Saved vs Full Copy | Always-On `CLAUDE.md` Index |
|---|---|---:|---:|---:|---:|---:|
| `all packs (copy — full baseline)` | `copy` | 288 (+2 wf) | 3,297,389 B (3220.1 KiB) | 801,821 | **0.0% (base)** | 8,209 tok (base) |
| `core + supabase* (copy)` | `copy` | 240 (+2 wf) | 2,740,973 B (2676.7 KiB) | 667,157 | **-16.8%** | 6,849 tok (-16.6%) |
| `core + observability (copy)` | `copy` | 141 (+2 wf) | 1,117,980 B (1091.8 KiB) | 271,304 | **-66.2%** | 3,832 tok (-53.3%) |
| `core only (copy)` | `copy` | 88 (+1 wf) | 560,063 B (546.9 KiB) | 136,416 | **-83.0%** | 2,286 tok (-72.2%) |
| `all packs (reference stubs)` | `reference` | 288 (+2 wf) | 274,984 B (268.5 KiB) | 67,908 | **-91.5%** | 8,209 tok (base) |
| `core only (reference stubs)` | `reference` | 88 (+1 wf) | 77,145 B (75.3 KiB) | 19,046 | **-97.6%** | 2,286 tok (-72.2%) |

**Key takeaways:**
- **Reference stubs (`mode: 'reference'`, the default):** shrinks projected catalog disk/prompt payload across all 288 markdown resources from **3220.1 KiB (801,821 est. tokens)** down to **268.5 KiB (67,908 est. tokens)** — a **91.5% reduction** while keeping canonical files 1-hop away on demand.
- **Domain Content Packs:** installing `core` only cuts the always-loaded `CLAUDE.md` session index from **8,209 est. tokens** to **2,286 est. tokens (-72.2%)**, and combined with reference stubs reduces total projected catalog payload by **97.6%**.

---

## 2. Runtime Performance & Cold-Start Latency

Measured in-process with `performance.now()` over **15 iterations** (after 1 JIT warm-up pass). Cold measurements clear internal TTL caches (`clearKitCache()`, `clearPacksCache()`) before every single sample:

| Operation | p50 (ms) | p95 (ms) | Min (ms) | Max (ms) | Notes |
|---|---:|---:|---:|---:|---|
| `listKit({ stubsOnly: false })` (cold) | **28.42** | 35.28 | 19.93 | 35.28 | Full UTF-8 read + YAML parse of 290 resources |
| `listKit({ stubsOnly: true })` (cold) | **19.55** | 29.47 | 16.69 | 29.47 | 4 KiB head-read optimization (**1.45x** vs full cold) |
| `listKit()` (warm 30s TTL cache) | **0** | 0.01 | 0 | 0.01 | In-memory Map hit during active MCP session |
| `applyPackFilter(['supabase'])` (cold) | **14.37** | 15.66 | 13.77 | 15.66 | Pack manifest load + DAG closure + glob filter |
| `syncTo('claude-code', { dryRun: true })` (cold) | **22.93** | 31.62 | 20.29 | 31.62 | Full stub render + `CLAUDE.md` aggregation + tree walk |
| `MCP createServer + tools/list` (cold) | **20.97** | 32.53 | 17.25 | 32.53 | Server bootstrap + live `{{AGENTS}}/{{COMMANDS}}/{{SKILLS}}` hydration |
| `MCP createServer + tools/list` (warm) | **0.18** | 0.46 | 0.15 | 0.46 | Schema hydration with pre-warmed catalog cache |

---

## 3. Guardrail & Catalog Integrity Scoreboard

Measured directly against `kit/`, `gates/`, `src/mcp-server/index.js`, and `package.json`:

| Metric | Measured Value | Details |
|---|---:|---|
| **Catalog size** | **288 md + 2 wf** | 86 agents · 99 commands · 103 skills · 6 content packs · 9 IDE targets |
| **`cost_tier` coverage** | **189 / 189 (100.0%)** | `leve`: 111 · `medio`: 47 · `pesado`: 31 · missing: 0 |
| **Frontmatter quality gate** | **288 / 288 (100.0%)** | ≤200 chars & ≤200 UTF-8 bytes, zero `…`, YAML-safe colons, valid `tools` (0 violations) |
| **Workflow & security gates** | **24 gates** | 17 blocking + 7 consultive across `pre-plan`, `pre-execute`, `pre-verify`, `post-verify` |
| **MCP tool schema budget** | **16 / 16 (100.0%)** | All tool descriptions ≤1024 chars; full `tools/list` JSON = 13,257 chars (~3,315 est. tokens) |
| **Runtime dependency budget** | **3 req + 3 opt (6 max)** | Required: `@modelcontextprotocol/sdk`, `commander`, `picocolors` · Optional: `@inquirer/prompts`, `chokidar`, `open` (vs 50+ in heavy agent frameworks) |

---

## Honesty Boundary

- **Deterministic repo metrics only:** Every byte count, token estimate (`Math.ceil(chars / 4)`), latency percentile, and gate count above comes from executing `node benchmarks/run-eval.mjs` against this repository.
- **No fabricated LLM win-rates:** This suite intentionally does **not** claim synthetic "X% fewer bugs" or unverified LLM pass-rate numbers. Latency figures reflect local hardware/OS I/O (`win32/x64`, Node `v26.13.1`) and will vary slightly across machines; byte, token, and guardrail counts are 100% deterministic across platforms.
