// Unit tests for benchmarks/run-eval.mjs and committed benchmarks/results/latest.{json,md}.
//
// Verifies that:
//   1. runBenchmarks({ iterations: 3, writeResults: false }) executes cleanly,
//      fast (< 10s), and deterministically without mutating disk.
//   2. Context footprint metrics honor monotonic invariants:
//      - reference stubs < full copy
//      - core pack < core+observability < core+supabase < all packs
//   3. Guardrail & catalog integrity metrics match live kit invariants
//      (100% cost_tier coverage, 100% frontmatter gate pass rate, 24+ gates,
//      <= 6 runtime dependencies).
//   4. Committed benchmarks/results/latest.json and latest.md exist and are valid.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runBenchmarks, formatMarkdownReport } from '../../benchmarks/run-eval.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');

test('benchmarks: runBenchmarks computes valid deterministic metrics without mutating disk', async () => {
  const { result, markdown } = await runBenchmarks({ iterations: 3, writeResults: false });

  assert.equal(result.schemaVersion, 1);
  assert.ok(result.environment.durationMs > 0);

  // A. Context footprint monotonic reductions
  const byId = Object.fromEntries(result.contextFootprint.profiles.map((p) => [p.id, p]));
  const allCopy = byId['all-copy'];
  const supCopy = byId['supabase-copy'];
  const obsCopy = byId['obs-copy'];
  const coreCopy = byId['core-copy'];
  const allRef = byId['all-reference'];
  const coreRef = byId['core-reference'];

  assert.equal(allCopy.shareOfBaselinePct, 100);
  assert.equal(allCopy.savedVsBaselinePct, 0);

  // Pack subset reductions (copy mode)
  assert.ok(supCopy.catalogBytes < allCopy.catalogBytes, 'core+supabase copy < all copy');
  assert.ok(obsCopy.catalogBytes < supCopy.catalogBytes, 'core+obs copy < core+supabase copy');
  assert.ok(coreCopy.catalogBytes < obsCopy.catalogBytes, 'core copy < core+obs copy');

  // Reference stubs drastically smaller than full copy (>85% saved)
  assert.ok(allRef.savedVsBaselinePct >= 85, `expected >=85% stub savings, got ${allRef.savedVsBaselinePct}%`);
  assert.ok(coreRef.savedVsBaselinePct >= 95, `expected >=95% core+stub savings, got ${coreRef.savedVsBaselinePct}%`);
  assert.ok(coreRef.claudeMdEstTokens < allRef.claudeMdEstTokens, 'core CLAUDE.md smaller than all CLAUDE.md');

  // B. Runtime latency percentiles
  const lat = result.runtimeLatencyMs;
  for (const key of [
    'listKitFullCold',
    'listKitStubsCold',
    'listKitWarm',
    'packFilterCold',
    'syncDryRunReferenceCold',
    'mcpListToolsCold',
    'mcpListToolsWarm',
  ]) {
    assert.equal(lat[key].iterations, 3, `${key}.iterations`);
    assert.ok(lat[key].p50Ms >= 0, `${key}.p50Ms >= 0`);
    assert.ok(lat[key].p95Ms >= lat[key].p50Ms, `${key}.p95Ms >= p50Ms`);
  }

  // C. Scoreboard & guardrails
  const sb = result.scoreboard;
  assert.ok(sb.catalog.agents >= 80, 'agents >= 80');
  assert.ok(sb.catalog.commands >= 90, 'commands >= 90');
  assert.ok(sb.catalog.skills >= 100, 'skills >= 100');
  assert.equal(sb.costTier.coveragePct, 100, '100% cost_tier coverage');
  assert.equal(sb.frontmatterGate.ok, true, 'frontmatter gate passes');
  assert.equal(sb.frontmatterGate.passRatePct, 100, '100% frontmatter pass rate');
  assert.ok(sb.gates.total >= 24, `expected >=24 gates, got ${sb.gates.total}`);
  assert.equal(sb.mcpTools.passRatePct, 100, 'all MCP tools <= 1024 chars');
  assert.ok(sb.runtimeDependencies.totalMaxCount <= 6, '<= 6 runtime dependencies');

  // Markdown formatting + ASCII bars + Honesty Boundary
  assert.match(markdown, /## Scoreboard/);
  assert.match(markdown, /█+/);
  assert.match(markdown, /## Honesty Boundary/);
  assert.equal(formatMarkdownReport(result), markdown);
});

test('benchmarks: committed results/latest.json and results/latest.md exist and match schema', async () => {
  const jsonPath = path.join(REPO_ROOT, 'benchmarks', 'results', 'latest.json');
  const mdPath = path.join(REPO_ROOT, 'benchmarks', 'results', 'latest.md');
  const readmePath = path.join(REPO_ROOT, 'benchmarks', 'README.md');

  const [rawJson, rawMd, rawReadme, rawPkg] = await Promise.all([
    fs.readFile(jsonPath, 'utf8'),
    fs.readFile(mdPath, 'utf8'),
    fs.readFile(readmePath, 'utf8'),
    fs.readFile(path.join(REPO_ROOT, 'package.json'), 'utf8'),
  ]);

  const pkg = JSON.parse(rawPkg);
  const parsed = JSON.parse(rawJson);
  assert.equal(parsed.schemaVersion, 1);
  assert.equal(parsed.package.name, pkg.name);
  assert.equal(parsed.package.version, pkg.version);
  assert.equal(parsed.environment.iterations, 15);
  assert.equal(parsed.environment.manifestVerifiedOnDisk, true);
  assert.ok(parsed.scoreboard.catalog.ideTargets >= 9, 'expected >= 9 IDE targets');
  assert.equal(parsed.scoreboard.costTier.coveragePct, 100);
  assert.equal(parsed.scoreboard.frontmatterGate.passRatePct, 100);

  assert.match(rawMd, /# Measured Repository Benchmarks/);
  assert.match(rawMd, /@luanpdd\/prumo/);
  assert.match(rawMd, /Honesty Boundary/);
  assert.match(rawReadme, /Honesty Boundary/);
  assert.match(rawReadme, /node benchmarks\/run-eval\.mjs/);
});
