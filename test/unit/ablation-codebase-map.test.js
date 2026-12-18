// Unit tests for benchmarks/ablation-codebase-map.mjs, ablation-codebase-map.md,
// and the README reference (Onda 4 — codebase-map ablation protocol).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { measureCodebaseMapOverhead } from '../../benchmarks/ablation-codebase-map.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const SCRIPT_PATH = path.join(REPO_ROOT, 'benchmarks', 'ablation-codebase-map.mjs');
const PROTOCOL_PATH = path.join(REPO_ROOT, 'benchmarks', 'ablation-codebase-map.md');
const README_PATH = path.join(REPO_ROOT, 'benchmarks', 'README.md');

const require = createRequire(import.meta.url);
const {
  DISCIPLINE_CONTEXT,
  buildSessionContext,
} = require(path.join(REPO_ROOT, 'kit', 'hooks', 'session-activate.cjs'));

async function createGitJsFixture() {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-ablation-git-'));
  execFileSync('git', ['init'], { cwd: dir, stdio: 'ignore', windowsHide: true });
  await fs.mkdir(path.join(dir, 'src'), { recursive: true });
  await fs.mkdir(path.join(dir, 'lib'), { recursive: true });
  await fs.writeFile(
    path.join(dir, 'src', 'billing.js'),
    'export function chargeTenant(orgId) { return orgId; }\nexport const DEFAULT_CURRENCY = "USD";\n',
    'utf8',
  );
  await fs.writeFile(
    path.join(dir, 'lib', 'format.js'),
    'export function formatCents(cents) { return String(cents); }\n',
    'utf8',
  );
  execFileSync('git', ['add', 'src/billing.js', 'lib/format.js'], {
    cwd: dir,
    stdio: 'ignore',
    windowsHide: true,
  });
  return dir;
}

test('ablation-codebase-map: measureCodebaseMapOverhead measures git/JS fixture and preserves default hook behavior', async () => {
  const tmpGit = await createGitJsFixture();
  try {
    // Default behavior of session-activate.cjs remains unchanged (map enabled by default).
    const defaultCtx = buildSessionContext(tmpGit, {});
    assert.match(defaultCtx, /Codebase map \(reuse existing modules before creating new files\):/);
    assert.match(defaultCtx, /src\/: chargeTenant/);

    const metrics = measureCodebaseMapOverhead(tmpGit, { iterations: 3 });
    assert.equal(metrics.targetDir, path.resolve(tmpGit));
    assert.equal(metrics.iterations, 3);
    assert.equal(metrics.withoutMapChars, DISCIPLINE_CONTEXT.length);
    assert.ok(metrics.withMapChars > metrics.withoutMapChars, 'withMapChars must exceed withoutMapChars');
    assert.equal(metrics.deltaChars, metrics.withMapChars - metrics.withoutMapChars);
    assert.equal(metrics.deltaEstTokens, Math.ceil(metrics.deltaChars / 4));
    assert.equal(metrics.mapIncluded, true);
    assert.equal(typeof metrics.p50WithMapMs, 'number');
    assert.equal(typeof metrics.p50WithoutMapMs, 'number');
    assert.ok(metrics.p50WithMapMs >= 0);
    assert.ok(metrics.p50WithoutMapMs >= 0);

    // Empty dir boundary: zero delta without -0 or negative counts.
    const emptyDir = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-ablation-empty-'));
    try {
      const emptyRes = measureCodebaseMapOverhead(emptyDir, { iterations: 2 });
      assert.equal(emptyRes.deltaChars, 0);
      assert.equal(emptyRes.deltaEstTokens, 0);
      assert.equal(emptyRes.mapIncluded, false);
    } finally {
      await fs.rm(emptyDir, { recursive: true, force: true });
    }

    assert.throws(
      () => measureCodebaseMapOverhead(path.join(os.tmpdir(), 'prumo-missing-dir-999999')),
      /does not exist/,
    );
    assert.throws(
      () => measureCodebaseMapOverhead(tmpGit, { iterations: 0 }),
      /positive integer/,
    );
  } finally {
    await fs.rm(tmpGit, { recursive: true, force: true });
  }
});

test('ablation-codebase-map: CLI --json emits valid JSON metrics on git/JS fixture', async () => {
  const tmpGit = await createGitJsFixture();
  try {
    const res = spawnSync(
      process.execPath,
      [SCRIPT_PATH, tmpGit, '--iterations=2', '--json'],
      { encoding: 'utf8', timeout: 8000, windowsHide: true },
    );
    assert.equal(res.status, 0, `stderr: ${res.stderr}`);
    const parsed = JSON.parse(res.stdout);

    for (const key of [
      'targetDir',
      'iterations',
      'withMapChars',
      'withoutMapChars',
      'deltaChars',
      'deltaEstTokens',
      'p50WithMapMs',
      'p50WithoutMapMs',
    ]) {
      assert.ok(key in parsed, `missing CLI JSON field: ${key}`);
    }
    assert.equal(parsed.targetDir, path.resolve(tmpGit));
    assert.equal(parsed.iterations, 2);
    assert.ok(parsed.deltaChars > 0);
    assert.equal(parsed.deltaEstTokens, Math.ceil(parsed.deltaChars / 4));
  } finally {
    await fs.rm(tmpGit, { recursive: true, force: true });
  }
});

test('ablation-codebase-map: protocol doc and README contain required sections, tasks, metrics, and decision rule', async () => {
  const [protocol, readme] = await Promise.all([
    fs.readFile(PROTOCOL_PATH, 'utf8'),
    fs.readFile(README_PATH, 'utf8'),
  ]);

  // Required hypothesis, arms, and paper reference
  assert.match(protocol, /arXiv:2602\.11988/);
  assert.match(protocol, /ETH Zurich/i);
  assert.match(protocol, /PRUMO_NO_MAP=0/);
  assert.match(protocol, /PRUMO_NO_MAP=1/);

  // Task matrix with 5-10 tasks covering all 5 required archetypes across 2 real repos
  const taskIds = [...protocol.matchAll(/\|\s*\*\*(T\d+)\*\*\s*\|/g)].map((m) => m[1]);
  assert.ok(taskIds.length >= 5 && taskIds.length <= 10, `expected 5..10 tasks, got ${taskIds.length}`);
  assert.match(protocol, /2 [Rr]eposit[óo]rios/);
  assert.match(protocol, /Bug fix cir[úu]rgico/i);
  assert.match(protocol, /Feature multi-arquivo/i);
  assert.match(protocol, /Refactor com seams/i);
  assert.match(protocol, /Migration \/ RLS/i);
  assert.match(protocol, /Investiga[çc][ãa]o de incidente/i);

  // Required execution metrics
  assert.match(protocol, /Taxa de sucesso/i);
  assert.match(protocol, /prumo cost session --json/);
  assert.match(protocol, /kit cost session --json/);
  assert.match(protocol, /Glob.*Grep.*Read/i);
  assert.match(protocol, /Tempo total/i);

  // Explicit decision rule + Honesty Boundary + runnable helper command
  assert.match(protocol, /kit\/hooks\/session-activate\.cjs/);
  assert.match(protocol, /PRUMO_WITH_MAP=1/);
  assert.match(protocol, /node benchmarks\/ablation-codebase-map\.mjs/);
  assert.match(protocol, /## Honesty Boundary/);

  // Short reference added to benchmarks/README.md
  assert.match(readme, /ablation-codebase-map\.md/);
  assert.match(readme, /ablation-codebase-map\.mjs/);
});
