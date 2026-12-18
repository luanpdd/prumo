# Measured Repository Benchmarks (`latest`)

> Generated deterministically by `node benchmarks/run-eval.mjs` on Node `v22.23.2` (`linux/x64`, 15 timed iterations per operation, completed in `2726.8 ms`).
> See [`benchmarks/README.md`](../README.md) for reproduction commands and strict honesty boundaries.

## Scoreboard

```text
  @luanpdd/prumo measured footprint & guardrails · v1.47.0 · 282 md resources (+2 workflows)

  all packs (copy)        ████████████████████  100.0%   (770,142 est. tokens · 3091.3 KiB)
  core + supabase* (copy) █████████████████···   82.5%   ▼ 17.5%  (234 res)
  core + obs (copy)       ███████·············   34.9%   ▼ 65.1%  (141 res)
  core only (copy)        ███·················   17.4%   ▼ 82.6%  (88 res)
  all packs (ref stubs)   ██··················    9.4%   ▼ 90.6%  (stub projection)
  core only (ref stubs)   █···················    2.7%   ▼ 97.3%  (leanest install)

  Always-on CLAUDE.md index (core vs all):  2,286 vs 8,023 est. tokens  (▼ 71.5%)
  Cold listKit(stubsOnly) vs full read:     p50 18.86 ms vs 31.33 ms  (1.66x faster)
  cost_tier declared (agents + skills):     183/183 (100.0%)
  Frontmatter quality gate pass rate:       282/282 (100.0%)
  Workflow & security gates shipped:        24 gates (17 blocking, 7 consultive)
  Runtime dependency footprint:             3 required + 3 optional (6 max)
```

\* _Selecting `supabase` transitively resolves `core + observability + supabase` via `kit/packs/supabase/pack.json` (`requires: ["observability"]`)._

---

## 1. Context Footprint Reduction (Content Packs & Reference Stubs)

Measured by running real `syncTo('claude-code', { mode, packs })` projections into isolated temporary directories and summing the UTF-8 bytes and characters (`Math.ceil(chars / 4)` estimated tokens) of all projected catalog files (`CLAUDE.md` + `.claude/{agents,commands,skills,workflows}`), plus the always-loaded `CLAUDE.md` session index:

| Install Profile | Sync Mode | Active Resources | Catalog Bytes | Est. Catalog Tokens (`chars/4`) | Context Saved vs Full Copy | Always-On `CLAUDE.md` Index |
|---|---|---:|---:|---:|---:|---:|
| `all packs (copy — full baseline)` | `copy` | 282 (+2 wf) | 3,165,523 B (3091.3 KiB) | 770,142 | **0.0% (base)** | 8,023 tok (base) |
| `core + supabase* (copy)` | `copy` | 234 (+2 wf) | 2,609,840 B (2548.7 KiB) | 635,661 | **-17.5%** | 6,663 tok (-17.0%) |
| `core + observability (copy)` | `copy` | 141 (+2 wf) | 1,108,883 B (1082.9 KiB) | 269,095 | **-65.1%** | 3,832 tok (-52.2%) |
| `core only (copy)` | `copy` | 88 (+1 wf) | 551,676 B (538.7 KiB) | 134,384 | **-82.6%** | 2,286 tok (-71.5%) |
| `all packs (reference stubs)` | `reference` | 282 (+2 wf) | 291,449 B (284.6 KiB) | 72,036 | **-90.6%** | 8,023 tok (base) |
| `core only (reference stubs)` | `reference` | 88 (+1 wf) | 83,981 B (82.0 KiB) | 20,755 | **-97.3%** | 2,286 tok (-71.5%) |

**Key takeaways:**
- **Reference stubs (`mode: 'reference'`, the default):** shrinks projected catalog disk/prompt payload across all 282 markdown resources from **3091.3 KiB (770,142 est. tokens)** down to **284.6 KiB (72,036 est. tokens)** — a **90.6% reduction** while keeping canonical files 1-hop away on demand.
- **Domain Content Packs:** installing `core` only cuts the always-loaded `CLAUDE.md` session index from **8,023 est. tokens** to **2,286 est. tokens (-71.5%)**, and combined with reference stubs reduces total projected catalog payload by **97.3%**.

---

## 2. Runtime Performance & Cold-Start Latency

Measured in-process with `performance.now()` over **15 iterations** (after 1 JIT warm-up pass). Cold measurements clear internal TTL caches (`clearKitCache()`, `clearPacksCache()`) before every single sample:

| Operation | p50 (ms) | p95 (ms) | Min (ms) | Max (ms) | Notes |
|---|---:|---:|---:|---:|---|
| `listKit({ stubsOnly: false })` (cold) | **31.33** | 43.56 | 19.9 | 43.56 | Full UTF-8 read + YAML parse of 284 resources |
| `listKit({ stubsOnly: true })` (cold) | **18.86** | 32.05 | 15.43 | 32.05 | 4 KiB head-read optimization (**1.66x** vs full cold) |
| `listKit()` (warm 30s TTL cache) | **0** | 0.02 | 0 | 0.02 | In-memory Map hit during active MCP session |
| `applyPackFilter(['supabase'])` (cold) | **19.65** | 28.25 | 13.58 | 28.25 | Pack manifest load + DAG closure + glob filter |
| `syncTo('claude-code', { dryRun: true })` (cold) | **25.46** | 29.34 | 19.07 | 29.34 | Full stub render + `CLAUDE.md` aggregation + tree walk |
| `MCP createServer + tools/list` (cold) | **32.1** | 42.64 | 22.85 | 42.64 | Server bootstrap + live `{{AGENTS}}/{{COMMANDS}}/{{SKILLS}}` hydration |
| `MCP createServer + tools/list` (warm) | **0.37** | 0.77 | 0.16 | 0.77 | Schema hydration with pre-warmed catalog cache |

---

## 3. Guardrail & Catalog Integrity Scoreboard

Measured directly against `kit/`, `gates/`, `src/mcp-server/index.js`, and `package.json`:

| Metric | Measured Value | Details |
|---|---:|---|
| **Catalog size** | **282 md + 2 wf** | 78 agents · 99 commands · 105 skills · 6 content packs · 9 IDE targets |
| **`cost_tier` coverage** | **183 / 183 (100.0%)** | `leve`: 111 · `medio`: 41 · `pesado`: 31 · missing: 0 |
| **Frontmatter quality gate** | **282 / 282 (100.0%)** | ≤200 chars & ≤200 UTF-8 bytes, zero `…`, YAML-safe colons, valid `tools` (0 violations) |
| **Workflow & security gates** | **24 gates** | 17 blocking + 7 consultive across `pre-plan`, `pre-execute`, `pre-verify`, `post-verify` |
| **MCP tool schema budget** | **16 / 16 (100.0%)** | All tool descriptions ≤1024 chars; full `tools/list` JSON = 13,257 chars (~3,315 est. tokens) |
| **Runtime dependency budget** | **3 req + 3 opt (6 max)** | Required: `@modelcontextprotocol/sdk`, `commander`, `picocolors` · Optional: `@inquirer/prompts`, `chokidar`, `open` (vs 50+ in heavy agent frameworks) |

---

## Honesty Boundary

- **Deterministic repo metrics only:** Every byte count, token estimate (`Math.ceil(chars / 4)`), latency percentile, and gate count above comes from executing `node benchmarks/run-eval.mjs` against this repository.
- **No fabricated LLM win-rates:** This suite intentionally does **not** claim synthetic "X% fewer bugs" or unverified LLM pass-rate numbers. Latency figures reflect local hardware/OS I/O (`linux/x64`, Node `v22.23.2`) and will vary slightly across machines; byte, token, and guardrail counts are 100% deterministic across platforms.
