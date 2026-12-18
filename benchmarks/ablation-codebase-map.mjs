#!/usr/bin/env node
// Deterministic zero-LLM overhead benchmark for kit/hooks/codebase-map.cjs.
//
// Measures the exact SessionStart payload size (chars & estimated tokens) and
// execution latency added by `buildCodebaseMap` comparing PRUMO_NO_MAP='0'
// against PRUMO_NO_MAP='1' via `buildSessionContext` in session-activate.cjs.
//
// Usage:
//   node benchmarks/ablation-codebase-map.mjs [repoPath] [--iterations=5] [--json]

import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const require = createRequire(import.meta.url);
const { buildSessionContext } = require(path.join(REPO_ROOT, 'kit', 'hooks', 'session-activate.cjs'));

const ENV_WITH_MAP = Object.freeze({ PRUMO_NO_MAP: '0' });
const ENV_WITHOUT_MAP = Object.freeze({ PRUMO_NO_MAP: '1' });

function round(n, digits = 3) {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

function percentile(sortedAsc, p) {
  if (sortedAsc.length === 0) return 0;
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.ceil((p / 100) * sortedAsc.length) - 1),
  );
  return round(sortedAsc[idx], 3);
}

function measureSync(iterations, fn) {
  // 1 warm-up pass for V8 JIT stabilization before timed samples.
  fn();

  const samples = [];
  let output = '';
  for (let i = 0; i < iterations; i++) {
    const t0 = performance.now();
    output = fn();
    samples.push(performance.now() - t0);
  }
  samples.sort((a, b) => a - b);
  return {
    output,
    p50Ms: percentile(samples, 50),
    p95Ms: percentile(samples, 95),
  };
}

/**
 * Measure SessionStart context size and latency overhead of codebase-map.cjs
 * on a target repository by comparing PRUMO_NO_MAP='0' vs PRUMO_NO_MAP='1'.
 *
 * @param {string} [targetDir=process.cwd()] - Directory of the repository to inspect.
 * @param {{ iterations?: number }} [options] - Measurement options.
 * @returns {{
 *   targetDir: string,
 *   iterations: number,
 *   withMapChars: number,
 *   withoutMapChars: number,
 *   deltaChars: number,
 *   deltaEstTokens: number,
 *   withMapEstTokens: number,
 *   withoutMapEstTokens: number,
 *   mapIncluded: boolean,
 *   p50WithMapMs: number,
 *   p50WithoutMapMs: number,
 *   p95WithMapMs: number,
 *   p95WithoutMapMs: number,
 * }} Deterministic size and p50/p95 latency metrics.
 */
export function measureCodebaseMapOverhead(targetDir = process.cwd(), { iterations = 5 } = {}) {
  const resolvedDir = path.resolve(String(targetDir || process.cwd()));
  let stat;
  try {
    stat = fs.statSync(resolvedDir);
  } catch (err) {
    throw new Error(`Target directory does not exist: ${resolvedDir} (${err.message})`);
  }
  if (!stat.isDirectory()) {
    throw new Error(`Target path is not a directory: ${resolvedDir}`);
  }

  const runs = Number(iterations);
  if (!Number.isInteger(runs) || runs < 1) {
    throw new RangeError(`iterations must be a positive integer (got ${iterations})`);
  }

  const withMap = measureSync(runs, () => buildSessionContext(resolvedDir, ENV_WITH_MAP));
  const withoutMap = measureSync(runs, () => buildSessionContext(resolvedDir, ENV_WITHOUT_MAP));

  const withMapChars = withMap.output.length;
  const withoutMapChars = withoutMap.output.length;
  const deltaChars = Math.max(0, withMapChars - withoutMapChars);
  const deltaEstTokens = deltaChars === 0 ? 0 : Math.ceil(deltaChars / 4);

  return {
    targetDir: resolvedDir,
    iterations: runs,
    withMapChars,
    withoutMapChars,
    deltaChars,
    deltaEstTokens,
    withMapEstTokens: Math.ceil(withMapChars / 4),
    withoutMapEstTokens: Math.ceil(withoutMapChars / 4),
    mapIncluded: deltaChars > 0,
    p50WithMapMs: withMap.p50Ms,
    p50WithoutMapMs: withoutMap.p50Ms,
    p95WithMapMs: withMap.p95Ms,
    p95WithoutMapMs: withoutMap.p95Ms,
  };
}

function formatHumanReport(m) {
  const pct = m.withoutMapChars > 0 ? ((m.deltaChars / m.withoutMapChars) * 100).toFixed(1) : '0.0';
  return [
    `Codebase-map SessionStart overhead — ${m.targetDir} (${m.iterations} iterations)`,
    `  PRUMO_NO_MAP=0 (with map):    ${m.withMapChars} chars (~${m.withMapEstTokens} est. tokens) · p50 ${m.p50WithMapMs} ms (p95 ${m.p95WithMapMs} ms)`,
    `  PRUMO_NO_MAP=1 (without map): ${m.withoutMapChars} chars (~${m.withoutMapEstTokens} est. tokens) · p50 ${m.p50WithoutMapMs} ms (p95 ${m.p95WithoutMapMs} ms)`,
    `  Delta (map overhead):         +${m.deltaChars} chars (+${m.deltaEstTokens} est. tokens, +${pct}%) · mapIncluded=${m.mapIncluded}`,
  ].join('\n') + '\n';
}

function parseCliArgs(argv) {
  let targetDir = process.cwd();
  let hasTarget = false;
  let iterations = 5;
  let json = false;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--json') {
      json = true;
    } else if (arg.startsWith('--iterations=')) {
      iterations = Number(arg.slice('--iterations='.length));
    } else if (arg === '--iterations' && i + 1 < argv.length) {
      iterations = Number(argv[++i]);
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!hasTarget) {
      targetDir = arg;
      hasTarget = true;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  return { targetDir, iterations, json, help };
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

  try {
    const opts = parseCliArgs(process.argv.slice(2));
    if (opts.help) {
      process.stdout.write(
        'Usage: node benchmarks/ablation-codebase-map.mjs [repoPath] [--iterations=5] [--json]\n',
      );
      process.exit(0);
    }
    const result = measureCodebaseMapOverhead(opts.targetDir, { iterations: opts.iterations });
    if (opts.json) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      process.stdout.write(formatHumanReport(result));
    }
  } catch (err) {
    process.stderr.write(`[ablation-codebase-map] ${err.message}\n`);
    process.exit(err instanceof RangeError ? 2 : 1);
  }
}
