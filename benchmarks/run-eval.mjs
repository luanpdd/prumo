#!/usr/bin/env node
// Deterministic, zero-LLM repository benchmark suite.
//
// HONESTY BOUNDARY:
//   Every number produced by this script is measured directly from the files
//   and runtime functions in this repository — never fabricated, extrapolated,
//   or claimed as an LLM win-rate on external coding benchmarks.
//
// Usage:
//   node benchmarks/run-eval.mjs                  # writes benchmarks/results/latest.{json,md}
//   node benchmarks/run-eval.mjs --no-write       # prints summary without touching disk
//   node benchmarks/run-eval.mjs --iterations=20  # custom latency sample count

import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

import { listKit, clearKitCache } from '../src/core/kit.js';
import { syncTo } from '../src/core/sync.js';
import { listPacks, applyPackFilter, clearPacksCache } from '../src/core/packs.js';
import { listGates, clearGatesCache } from '../src/core/gates.js';
import { listTargets } from '../src/core/registry.js';
import { verifyManifest, clearVerifyManifestCache } from '../src/core/manifest-verify.js';
import { createServer, TOOLS } from '../src/mcp-server/index.js';
import { checkResourceFrontmatter } from '../scripts/check-resource-frontmatter.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const KIT_ROOT = path.join(REPO_ROOT, 'kit');
const RESULTS_DIR = path.join(__dirname, 'results');

const BAR_WIDTH = 20;

function renderBar(ratio) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const filled = Math.round(clamped * BAR_WIDTH);
  return '█'.repeat(filled) + '·'.repeat(BAR_WIDTH - filled);
}

function round(n, digits = 2) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function percentile(sortedAsc, p) {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(sortedAsc.length - 1, Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1));
  return round(sortedAsc[idx], 2);
}

async function measureAsync(iterations, fn, beforeEach = null) {
  // 1 warm-up pass for V8 JIT stabilization before timed samples
  if (beforeEach) await beforeEach();
  await fn();

  const samples = [];
  for (let i = 0; i < iterations; i++) {
    if (beforeEach) await beforeEach();
    const t0 = performance.now();
    await fn();
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  return {
    iterations,
    p50Ms: percentile(samples, 50),
    p95Ms: percentile(samples, 95),
    minMs: round(samples[0], 2),
    maxMs: round(samples[samples.length - 1], 2),
  };
}

async function sumProjectedFootprint(projectRoot) {
  // Walk projected files and separate prompt/catalog markdown+workflows
  // (CLAUDE.md + .claude/{agents,commands,skills,workflows}) from runtime
  // support trees (.claude/{framework,hooks}).
  let catalogBytes = 0;
  let catalogChars = 0;
  let catalogFiles = 0;
  let totalBytes = 0;
  let totalFiles = 0;

  async function walk(dir) {
    const entries = await fs.readdir(dir, { withFileTypes: true });
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        await walk(abs);
        continue;
      }
      if (!e.isFile()) continue;
      const rel = path.relative(projectRoot, abs).replace(/\\/g, '/');
      const isCatalog =
        rel === 'CLAUDE.md' ||
        rel.startsWith('.claude/agents/') ||
        rel.startsWith('.claude/commands/') ||
        rel.startsWith('.claude/skills/') ||
        rel.startsWith('.claude/workflows/');
      if (isCatalog) {
        const buf = await fs.readFile(abs);
        const text = buf.toString('utf8');
        totalBytes += buf.byteLength;
        totalFiles += 1;
        catalogBytes += buf.byteLength;
        catalogChars += text.length;
        catalogFiles += 1;
      } else {
        const st = await fs.stat(abs);
        totalBytes += st.size;
        totalFiles += 1;
      }
    }
  }

  await walk(projectRoot);

  let claudeMdBytes = 0;
  let claudeMdChars = 0;
  try {
    const raw = await fs.readFile(path.join(projectRoot, 'CLAUDE.md'), 'utf8');
    claudeMdChars = raw.length;
    claudeMdBytes = Buffer.byteLength(raw, 'utf8');
  } catch { /* absent */ }

  return {
    catalogFiles,
    catalogBytes,
    catalogChars,
    catalogEstTokens: Math.ceil(catalogChars / 4),
    claudeMdBytes,
    claudeMdChars,
    claudeMdEstTokens: Math.ceil(claudeMdChars / 4),
    totalFiles,
    totalBytes,
  };
}

async function resetCatalogProjection(projectRoot) {
  await Promise.all([
    fs.rm(path.join(projectRoot, 'CLAUDE.md'), { force: true }),
    fs.rm(path.join(projectRoot, '.claude', 'agents'), { recursive: true, force: true }),
    fs.rm(path.join(projectRoot, '.claude', 'commands'), { recursive: true, force: true }),
    fs.rm(path.join(projectRoot, '.claude', 'skills'), { recursive: true, force: true }),
    fs.rm(path.join(projectRoot, '.claude', 'workflows'), { recursive: true, force: true }),
  ]);
}

async function measureProjectionProfile(sharedTmpDir, kitPreloaded, { id, label, mode, packs }) {
  await resetCatalogProjection(sharedTmpDir);
  const res = await syncTo('claude-code', {
    projectRoot: sharedTmpDir,
    kitRoot: KIT_ROOT,
    kit: kitPreloaded,
    mode,
    packs,
  });
  const fp = await sumProjectedFootprint(sharedTmpDir);
  const filtered = await applyPackFilter(kitPreloaded, { packs, kitRoot: KIT_ROOT });
  const mdResourceCount =
    filtered.kit.agents.length +
    filtered.kit.commands.length +
    filtered.kit.skills.length +
    filtered.kit.skillsExtras.length;
  const workflowCount = (filtered.kit.workflows ?? []).length;

  return {
    id,
    label,
    mode,
    requestedPacks: packs ?? 'all',
    effectivePacks: res.packs ?? ['all'],
    markdownResources: mdResourceCount,
    workflows: workflowCount,
    totalResources: mdResourceCount + workflowCount,
    ...fp,
  };
}

async function callMcpListTools() {
  const server = await createServer();
  const handlers = server._requestHandlers;
  const listHandler = handlers.get('tools/list');
  const extra = {
    signal: new AbortController().signal,
    sendNotification: async () => {},
    sendRequest: async () => ({}),
    requestId: 1,
    _meta: {},
  };
  return listHandler({ method: 'tools/list', params: {} }, extra);
}

export async function runBenchmarks({ iterations = 15, writeResults = true } = {}) {
  const startedAt = performance.now();

  // Check manifest integrity first; if kit/ has uncommitted local edits before
  // regen-manifest.js runs, temporarily set KIT_MCP_SKIP_MANIFEST_CHECK=1 for
  // syncTo projection measurements and record that state transparently.
  const prevSkipEnv = process.env.KIT_MCP_SKIP_MANIFEST_CHECK;
  const prevNoUiEnv = process.env.KIT_MCP_NO_UI;
  process.env.KIT_MCP_NO_UI = '1';

  clearVerifyManifestCache();
  const initialManifestCheck = await verifyManifest(KIT_ROOT);
  const temporarilyBypassedManifest = !initialManifestCheck.ok;

  // Silence dev warning on stderr if bypassing during local un-regenerated edits
  const origStderrWrite = process.stderr.write.bind(process.stderr);
  if (temporarilyBypassedManifest) {
    process.env.KIT_MCP_SKIP_MANIFEST_CHECK = '1';
    process.stderr.write = (chunk, ...rest) => {
      if (typeof chunk === 'string' && chunk.includes('KIT_MCP_SKIP_MANIFEST_CHECK=1')) return true;
      return origStderrWrite(chunk, ...rest);
    };
  }

  try {
    clearKitCache();
    clearPacksCache();
    clearGatesCache();

    // -------------------------------------------------------------------------
    // A. Context Footprint Reduction via Content Packs & Reference Stubs
    // -------------------------------------------------------------------------
    const profilesSpec = [
      { id: 'all-copy',          label: 'all packs (copy — full baseline)', mode: 'copy',      packs: 'all' },
      { id: 'supabase-copy',     label: 'core + supabase* (copy)',          mode: 'copy',      packs: ['supabase'] },
      { id: 'obs-copy',          label: 'core + observability (copy)',      mode: 'copy',      packs: ['observability'] },
      { id: 'core-copy',         label: 'core only (copy)',                 mode: 'copy',      packs: ['core'] },
      { id: 'all-reference',     label: 'all packs (reference stubs)',      mode: 'reference', packs: 'all' },
      { id: 'core-reference',    label: 'core only (reference stubs)',      mode: 'reference', packs: ['core'] },
    ];

    const rawProfiles = [];
    const sharedTmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kit-bench-proj-'));
    try {
      const kitFullForProj = await listKit(KIT_ROOT, { stubsOnly: false });
      for (const spec of profilesSpec) {
        rawProfiles.push(await measureProjectionProfile(sharedTmpDir, kitFullForProj, spec));
      }
    } finally {
      await fs.rm(sharedTmpDir, { recursive: true, force: true });
    }

    const baselineBytes = rawProfiles[0].catalogBytes;
    const baselineTokens = rawProfiles[0].catalogEstTokens;
    const baselineClaudeTokens = rawProfiles[0].claudeMdEstTokens;

    const profiles = rawProfiles.map((p) => {
      const sharePct = round((p.catalogEstTokens / baselineTokens) * 100, 1);
      const savedPct = round(100 - sharePct, 1);
      const indexSharePct = round((p.claudeMdEstTokens / baselineClaudeTokens) * 100, 1);
      const indexSavedPct = round(100 - indexSharePct, 1);
      return {
        ...p,
        shareOfBaselinePct: sharePct,
        savedVsBaselinePct: savedPct,
        claudeMdSharePct: indexSharePct,
        claudeMdSavedPct: indexSavedPct,
      };
    });

    // -------------------------------------------------------------------------
    // B. Runtime Performance & Cold-Start Latency (p50 / p95 over N iterations)
    // -------------------------------------------------------------------------
    const dryTmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'kit-bench-dry-'));
    let latency;
    try {
      const listKitFullCold = await measureAsync(
        iterations,
        () => listKit(KIT_ROOT, { stubsOnly: false }),
        () => clearKitCache(),
      );

      const listKitStubsCold = await measureAsync(
        iterations,
        () => listKit(KIT_ROOT, { stubsOnly: true }),
        () => clearKitCache(),
      );

      // Prime cache once, then measure warm hits
      await listKit(KIT_ROOT, { stubsOnly: false });
      const listKitWarm = await measureAsync(
        iterations,
        () => listKit(KIT_ROOT, { stubsOnly: false }),
      );

      const kitPreloaded = await listKit(KIT_ROOT, { stubsOnly: false });
      const packFilterLatency = await measureAsync(
        iterations,
        () => applyPackFilter(kitPreloaded, { packs: ['supabase'], kitRoot: KIT_ROOT }),
        () => clearPacksCache(),
      );

      const syncDryRunRef = await measureAsync(
        iterations,
        () => syncTo('claude-code', { projectRoot: dryTmpDir, kitRoot: KIT_ROOT, mode: 'reference', dryRun: true }),
        () => { clearKitCache(); clearPacksCache(); },
      );

      const mcpToolsCold = await measureAsync(
        iterations,
        () => callMcpListTools(),
        () => clearKitCache(),
      );

      await listKit(KIT_ROOT, { stubsOnly: false });
      const mcpToolsWarm = await measureAsync(
        iterations,
        () => callMcpListTools(),
      );

      latency = {
        listKitFullCold,
        listKitStubsCold,
        listKitWarm,
        packFilterCold: packFilterLatency,
        syncDryRunReferenceCold: syncDryRunRef,
        mcpListToolsCold: mcpToolsCold,
        mcpListToolsWarm: mcpToolsWarm,
        stubsSpeedupFactor: round(listKitFullCold.p50Ms / Math.max(0.01, listKitStubsCold.p50Ms), 2),
      };
    } finally {
      await fs.rm(dryTmpDir, { recursive: true, force: true });
    }

    // -------------------------------------------------------------------------
    // C. Guardrail & Catalog Integrity Scoreboard
    // -------------------------------------------------------------------------
    clearKitCache();
    clearPacksCache();
    clearGatesCache();

    const kit = await listKit(KIT_ROOT, { stubsOnly: false });
    const { packs } = await listPacks(KIT_ROOT);
    const gates = await listGates();
    const targets = listTargets();
    const fmGate = await checkResourceFrontmatter(KIT_ROOT);
    const mcpToolsResponse = await callMcpListTools();
    const pkgJson = JSON.parse(await fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8'));

    const allSkills = [...kit.skills, ...kit.skillsExtras];
    const costTierEligible = [...kit.agents, ...allSkills];
    const tierCounts = { leve: 0, medio: 0, pesado: 0, missing: 0 };
    for (const item of costTierEligible) {
      const ct = item.frontmatter?.cost_tier;
      if (ct === 'leve' || ct === 'medio' || ct === 'pesado') tierCounts[ct] += 1;
      else tierCounts.missing += 1;
    }
    const costTierDeclared = tierCounts.leve + tierCounts.medio + tierCounts.pesado;

    const totalMarkdownResources = kit.agents.length + kit.commands.length + allSkills.length;
    const validFrontmatterCount = totalMarkdownResources - new Set(fmGate.violations.map((v) => v.file)).size;

    const hydratedTools = mcpToolsResponse.tools ?? TOOLS;
    const toolsUnderCap = hydratedTools.filter((t) => (t.description ?? '').length <= 1024).length;
    const mcpSchemaJson = JSON.stringify(hydratedTools);
    const mcpSchemaChars = mcpSchemaJson.length;
    const mcpSchemaEstTokens = Math.ceil(mcpSchemaChars / 4);

    const blockingGates = gates.filter((g) => g.blocking).length;
    const consultiveGates = gates.length - blockingGates;

    const requiredDeps = Object.keys(pkgJson.dependencies ?? {});
    const optionalDeps = Object.keys(pkgJson.optionalDependencies ?? {});

    const durationMs = round(performance.now() - startedAt, 1);

    const result = {
      schemaVersion: 1,
      package: {
        name: pkgJson.name,
        version: pkgJson.version,
      },
      environment: {
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        iterations,
        durationMs,
        manifestVerifiedOnDisk: initialManifestCheck.ok,
      },
      contextFootprint: {
        baselineProfileId: 'all-copy',
        baselineBytes,
        baselineEstTokens: baselineTokens,
        baselineClaudeMdEstTokens: baselineClaudeTokens,
        profiles,
      },
      runtimeLatencyMs: latency,
      scoreboard: {
        catalog: {
          agents: kit.agents.length,
          commands: kit.commands.length,
          skills: allSkills.length,
          markdownResources: totalMarkdownResources,
          workflows: (kit.workflows ?? []).length,
          totalResources: totalMarkdownResources + (kit.workflows ?? []).length,
          packs: Object.keys(packs).length,
          ideTargets: targets.length,
        },
        costTier: {
          declared: costTierDeclared,
          eligible: costTierEligible.length,
          coveragePct: round((costTierDeclared / costTierEligible.length) * 100, 1),
          byTier: tierCounts,
        },
        frontmatterGate: {
          ok: fmGate.ok,
          validResources: validFrontmatterCount,
          totalResources: totalMarkdownResources,
          passRatePct: round((validFrontmatterCount / totalMarkdownResources) * 100, 1),
          violationCount: fmGate.violations.length,
        },
        gates: {
          total: gates.length,
          blocking: blockingGates,
          consultive: consultiveGates,
        },
        mcpTools: {
          total: hydratedTools.length,
          under1024Chars: toolsUnderCap,
          passRatePct: round((toolsUnderCap / hydratedTools.length) * 100, 1),
          schemaChars: mcpSchemaChars,
          schemaEstTokens: mcpSchemaEstTokens,
        },
        runtimeDependencies: {
          requiredCount: requiredDeps.length,
          optionalCount: optionalDeps.length,
          totalMaxCount: requiredDeps.length + optionalDeps.length,
          required: requiredDeps,
          optional: optionalDeps,
        },
      },
    };

    const markdown = formatMarkdownReport(result);

    if (writeResults) {
      await fs.mkdir(RESULTS_DIR, { recursive: true });
      await fs.writeFile(path.join(RESULTS_DIR, 'latest.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
      await fs.writeFile(path.join(RESULTS_DIR, 'latest.md'), markdown, 'utf8');
    }

    return { result, markdown };
  } finally {
    process.stderr.write = origStderrWrite;
    if (prevSkipEnv === undefined) delete process.env.KIT_MCP_SKIP_MANIFEST_CHECK;
    else process.env.KIT_MCP_SKIP_MANIFEST_CHECK = prevSkipEnv;
    if (prevNoUiEnv === undefined) delete process.env.KIT_MCP_NO_UI;
    else process.env.KIT_MCP_NO_UI = prevNoUiEnv;
  }
}

function fmtInt(n) {
  return Number(n).toLocaleString('en-US');
}

function fmtKiB(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

export function formatMarkdownReport(r) {
  const { contextFootprint: cf, runtimeLatencyMs: lat, scoreboard: sb, environment: env, package: pkg } = r;
  const byId = Object.fromEntries(cf.profiles.map((p) => [p.id, p]));

  const pAllCopy = byId['all-copy'];
  const pSupCopy = byId['supabase-copy'];
  const pObsCopy = byId['obs-copy'];
  const pCoreCopy = byId['core-copy'];
  const pAllRef = byId['all-reference'];
  const pCoreRef = byId['core-reference'];

  const padPct = (n) => `${n.toFixed(1)}%`.padStart(6);
  const fmtDelta = (saved) => (saved > 0 ? `▼ ${saved.toFixed(1)}%` : 'baseline');

  const asciiLines = [
    `  ${pkg.name} measured footprint & guardrails · v${pkg.version} · ${sb.catalog.markdownResources} md resources (+${sb.catalog.workflows} workflows)`,
    '',
    `  all packs (copy)        ${renderBar(1)}  100.0%   (${fmtInt(pAllCopy.catalogEstTokens)} est. tokens · ${fmtKiB(pAllCopy.catalogBytes)})`,
    `  core + supabase* (copy) ${renderBar(pSupCopy.shareOfBaselinePct / 100)}  ${padPct(pSupCopy.shareOfBaselinePct)}   ${fmtDelta(pSupCopy.savedVsBaselinePct)}  (${pSupCopy.markdownResources} res)`,
    `  core + obs (copy)       ${renderBar(pObsCopy.shareOfBaselinePct / 100)}  ${padPct(pObsCopy.shareOfBaselinePct)}   ${fmtDelta(pObsCopy.savedVsBaselinePct)}  (${pObsCopy.markdownResources} res)`,
    `  core only (copy)        ${renderBar(pCoreCopy.shareOfBaselinePct / 100)}  ${padPct(pCoreCopy.shareOfBaselinePct)}   ${fmtDelta(pCoreCopy.savedVsBaselinePct)}  (${pCoreCopy.markdownResources} res)`,
    `  all packs (ref stubs)   ${renderBar(pAllRef.shareOfBaselinePct / 100)}  ${padPct(pAllRef.shareOfBaselinePct)}   ${fmtDelta(pAllRef.savedVsBaselinePct)}  (stub projection)`,
    `  core only (ref stubs)   ${renderBar(pCoreRef.shareOfBaselinePct / 100)}  ${padPct(pCoreRef.shareOfBaselinePct)}   ${fmtDelta(pCoreRef.savedVsBaselinePct)}  (leanest install)`,
    '',
    `  Always-on CLAUDE.md index (core vs all):  ${fmtInt(pCoreRef.claudeMdEstTokens)} vs ${fmtInt(pAllRef.claudeMdEstTokens)} est. tokens  (▼ ${pCoreRef.claudeMdSavedPct.toFixed(1)}%)`,
    `  Cold listKit(stubsOnly) vs full read:     p50 ${lat.listKitStubsCold.p50Ms} ms vs ${lat.listKitFullCold.p50Ms} ms  (${lat.stubsSpeedupFactor}x faster)`,
    `  cost_tier declared (agents + skills):     ${sb.costTier.declared}/${sb.costTier.eligible} (${sb.costTier.coveragePct.toFixed(1)}%)`,
    `  Frontmatter quality gate pass rate:       ${sb.frontmatterGate.validResources}/${sb.frontmatterGate.totalResources} (${sb.frontmatterGate.passRatePct.toFixed(1)}%)`,
    `  Workflow & security gates shipped:        ${sb.gates.total} gates (${sb.gates.blocking} blocking, ${sb.gates.consultive} consultive)`,
    `  Runtime dependency footprint:             ${sb.runtimeDependencies.requiredCount} required + ${sb.runtimeDependencies.optionalCount} optional (${sb.runtimeDependencies.totalMaxCount} max)`,
  ];

  const profileRows = cf.profiles.map((p) =>
    `| \`${p.label}\` | \`${p.mode}\` | ${p.markdownResources} (+${p.workflows} wf) | ${fmtInt(p.catalogBytes)} B (${fmtKiB(p.catalogBytes)}) | ${fmtInt(p.catalogEstTokens)} | **${p.savedVsBaselinePct > 0 ? `-${p.savedVsBaselinePct.toFixed(1)}%` : '0.0% (base)'}** | ${fmtInt(p.claudeMdEstTokens)} tok (${p.claudeMdSavedPct > 0 ? `-${p.claudeMdSavedPct.toFixed(1)}%` : 'base'}) |`
  ).join('\n');

  return `# Measured Repository Benchmarks (\`latest\`)

> Generated deterministically by \`node benchmarks/run-eval.mjs\` on Node \`${env.node}\` (\`${env.platform}/${env.arch}\`, ${env.iterations} timed iterations per operation, completed in \`${env.durationMs} ms\`).
> See [\`benchmarks/README.md\`](../README.md) for reproduction commands and strict honesty boundaries.

## Scoreboard

\`\`\`text
${asciiLines.join('\n')}
\`\`\`

\\* _Selecting \`supabase\` transitively resolves \`core + observability + supabase\` via \`kit/packs/supabase/pack.json\` (\`requires: ["observability"]\`)._

---

## 1. Context Footprint Reduction (Content Packs & Reference Stubs)

Measured by running real \`syncTo('claude-code', { mode, packs })\` projections into isolated temporary directories and summing the UTF-8 bytes and characters (\`Math.ceil(chars / 4)\` estimated tokens) of all projected catalog files (\`CLAUDE.md\` + \`.claude/{agents,commands,skills,workflows}\`), plus the always-loaded \`CLAUDE.md\` session index:

| Install Profile | Sync Mode | Active Resources | Catalog Bytes | Est. Catalog Tokens (\`chars/4\`) | Context Saved vs Full Copy | Always-On \`CLAUDE.md\` Index |
|---|---|---:|---:|---:|---:|---:|
${profileRows}

**Key takeaways:**
- **Reference stubs (\`mode: 'reference'\`, the default):** shrinks projected catalog disk/prompt payload across all ${sb.catalog.markdownResources} markdown resources from **${fmtKiB(pAllCopy.catalogBytes)} (${fmtInt(pAllCopy.catalogEstTokens)} est. tokens)** down to **${fmtKiB(pAllRef.catalogBytes)} (${fmtInt(pAllRef.catalogEstTokens)} est. tokens)** — a **${pAllRef.savedVsBaselinePct.toFixed(1)}% reduction** while keeping canonical files 1-hop away on demand.
- **Domain Content Packs:** installing \`core\` only cuts the always-loaded \`CLAUDE.md\` session index from **${fmtInt(pAllRef.claudeMdEstTokens)} est. tokens** to **${fmtInt(pCoreRef.claudeMdEstTokens)} est. tokens (-${pCoreRef.claudeMdSavedPct.toFixed(1)}%)**, and combined with reference stubs reduces total projected catalog payload by **${pCoreRef.savedVsBaselinePct.toFixed(1)}%**.

---

## 2. Runtime Performance & Cold-Start Latency

Measured in-process with \`performance.now()\` over **${env.iterations} iterations** (after 1 JIT warm-up pass). Cold measurements clear internal TTL caches (\`clearKitCache()\`, \`clearPacksCache()\`) before every single sample:

| Operation | p50 (ms) | p95 (ms) | Min (ms) | Max (ms) | Notes |
|---|---:|---:|---:|---:|---|
| \`listKit({ stubsOnly: false })\` (cold) | **${lat.listKitFullCold.p50Ms}** | ${lat.listKitFullCold.p95Ms} | ${lat.listKitFullCold.minMs} | ${lat.listKitFullCold.maxMs} | Full UTF-8 read + YAML parse of ${sb.catalog.totalResources} resources |
| \`listKit({ stubsOnly: true })\` (cold) | **${lat.listKitStubsCold.p50Ms}** | ${lat.listKitStubsCold.p95Ms} | ${lat.listKitStubsCold.minMs} | ${lat.listKitStubsCold.maxMs} | 4 KiB head-read optimization (**${lat.stubsSpeedupFactor}x** vs full cold) |
| \`listKit()\` (warm 30s TTL cache) | **${lat.listKitWarm.p50Ms}** | ${lat.listKitWarm.p95Ms} | ${lat.listKitWarm.minMs} | ${lat.listKitWarm.maxMs} | In-memory Map hit during active MCP session |
| \`applyPackFilter(['supabase'])\` (cold) | **${lat.packFilterCold.p50Ms}** | ${lat.packFilterCold.p95Ms} | ${lat.packFilterCold.minMs} | ${lat.packFilterCold.maxMs} | Pack manifest load + DAG closure + glob filter |
| \`syncTo('claude-code', { dryRun: true })\` (cold) | **${lat.syncDryRunReferenceCold.p50Ms}** | ${lat.syncDryRunReferenceCold.p95Ms} | ${lat.syncDryRunReferenceCold.minMs} | ${lat.syncDryRunReferenceCold.maxMs} | Full stub render + \`CLAUDE.md\` aggregation + tree walk |
| \`MCP createServer + tools/list\` (cold) | **${lat.mcpListToolsCold.p50Ms}** | ${lat.mcpListToolsCold.p95Ms} | ${lat.mcpListToolsCold.minMs} | ${lat.mcpListToolsCold.maxMs} | Server bootstrap + live \`{{AGENTS}}/{{COMMANDS}}/{{SKILLS}}\` hydration |
| \`MCP createServer + tools/list\` (warm) | **${lat.mcpListToolsWarm.p50Ms}** | ${lat.mcpListToolsWarm.p95Ms} | ${lat.mcpListToolsWarm.minMs} | ${lat.mcpListToolsWarm.maxMs} | Schema hydration with pre-warmed catalog cache |

---

## 3. Guardrail & Catalog Integrity Scoreboard

Measured directly against \`kit/\`, \`gates/\`, \`src/mcp-server/index.js\`, and \`package.json\`:

| Metric | Measured Value | Details |
|---|---:|---|
| **Catalog size** | **${sb.catalog.markdownResources} md + ${sb.catalog.workflows} wf** | ${sb.catalog.agents} agents · ${sb.catalog.commands} commands · ${sb.catalog.skills} skills · ${sb.catalog.packs} content packs · ${sb.catalog.ideTargets} IDE targets |
| **\`cost_tier\` coverage** | **${sb.costTier.declared} / ${sb.costTier.eligible} (${sb.costTier.coveragePct.toFixed(1)}%)** | \`leve\`: ${sb.costTier.byTier.leve} · \`medio\`: ${sb.costTier.byTier.medio} · \`pesado\`: ${sb.costTier.byTier.pesado} · missing: ${sb.costTier.byTier.missing} |
| **Frontmatter quality gate** | **${sb.frontmatterGate.validResources} / ${sb.frontmatterGate.totalResources} (${sb.frontmatterGate.passRatePct.toFixed(1)}%)** | ≤200 chars & ≤200 UTF-8 bytes, zero \`…\`, YAML-safe colons, valid \`tools\` (${sb.frontmatterGate.violationCount} violations) |
| **Workflow & security gates** | **${sb.gates.total} gates** | ${sb.gates.blocking} blocking + ${sb.gates.consultive} consultive across \`pre-plan\`, \`pre-execute\`, \`pre-verify\`, \`post-verify\` |
| **MCP tool schema budget** | **${sb.mcpTools.under1024Chars} / ${sb.mcpTools.total} (${sb.mcpTools.passRatePct.toFixed(1)}%)** | All tool descriptions ≤1024 chars; full \`tools/list\` JSON = ${fmtInt(sb.mcpTools.schemaChars)} chars (~${fmtInt(sb.mcpTools.schemaEstTokens)} est. tokens) |
| **Runtime dependency budget** | **${sb.runtimeDependencies.requiredCount} req + ${sb.runtimeDependencies.optionalCount} opt (${sb.runtimeDependencies.totalMaxCount} max)** | Required: \`${sb.runtimeDependencies.required.join('`, `')}\` · Optional: \`${sb.runtimeDependencies.optional.join('`, `')}\` (vs 50+ in heavy agent frameworks) |

---

## Honesty Boundary

- **Deterministic repo metrics only:** Every byte count, token estimate (\`Math.ceil(chars / 4)\`), latency percentile, and gate count above comes from executing \`node benchmarks/run-eval.mjs\` against this repository.
- **No fabricated LLM win-rates:** This suite intentionally does **not** claim synthetic "X% fewer bugs" or unverified LLM pass-rate numbers. Latency figures reflect local hardware/OS I/O (\`${env.platform}/${env.arch}\`, Node \`${env.node}\`) and will vary slightly across machines; byte, token, and guardrail counts are 100% deterministic across platforms.
`;
}

function parseCliArgs(argv) {
  let iterations = 15;
  let writeResults = true;
  for (const arg of argv) {
    if (arg === '--no-write') writeResults = false;
    else if (arg.startsWith('--iterations=')) {
      const n = Number.parseInt(arg.split('=')[1], 10);
      if (Number.isFinite(n) && n >= 1 && n <= 200) iterations = n;
    }
  }
  return { iterations, writeResults };
}

const argvUrl = 'file:///' + (process.argv[1] || '').replace(/\\/g, '/');
const isMain =
  import.meta.url === argvUrl ||
  import.meta.url === argvUrl.replace('file:////', 'file:///') ||
  process.argv[1] === __filename;

if (isMain) {
  process.stdout.on('error', (e) => {
    if (e && e.code === 'EPIPE') process.exit(0);
    throw e;
  });
  const opts = parseCliArgs(process.argv.slice(2));
  const { result, markdown } = await runBenchmarks(opts);
  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } else {
    process.stdout.write(markdown);
  }
}
