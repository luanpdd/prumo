// Unit tests for Onda 1: Effort Scaling, verifier parity, inherit order, and cost_tier fallback.
// Covers:
//   - kit/framework/bin/lib/model-profiles.cjs
//   - kit/framework/bin/lib/core.cjs (resolveModelInternal, getAgentCostTier)
//   - kit/framework/bin/lib/commands.cjs (cmdResolveModel via tools.cjs)
//   - kit/framework/references/model-profiles.md (table parity with MODEL_PROFILES)

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const LIB_DIR = path.join(REPO_ROOT, 'kit', 'framework', 'bin', 'lib');
const TOOLS_PATH = path.join(REPO_ROOT, 'kit', 'framework', 'bin', 'tools.cjs');
const DOC_PATH = path.join(REPO_ROOT, 'kit', 'framework', 'references', 'model-profiles.md');

const require = createRequire(import.meta.url);
const {
  MODEL_PROFILES,
  VALID_PROFILES,
  COST_TIER_PROFILES,
} = require(path.join(LIB_DIR, 'model-profiles.cjs'));
const {
  resolveModelInternal,
  getAgentCostTier,
  MODEL_ALIAS_MAP,
} = require(path.join(LIB_DIR, 'core.cjs'));

async function withTempProject(configObj, fn) {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-model-profiles-'));
  try {
    if (configObj !== null) {
      await fs.mkdir(path.join(tmpDir, '.planning'), { recursive: true });
      await fs.writeFile(
        path.join(tmpDir, '.planning', 'config.json'),
        JSON.stringify(configObj, null, 2),
        'utf8'
      );
    }
    return await fn(tmpDir);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
}

test('MODEL_PROFILES keeps exact 15 core agents and aligns verifier >= executor', () => {
  assert.equal(Object.keys(MODEL_PROFILES).length, 15);
  assert.deepEqual(VALID_PROFILES, ['quality', 'balanced', 'budget']);

  assert.deepEqual(MODEL_PROFILES.verifier, {
    quality: 'opus',
    balanced: 'sonnet',
    budget: 'sonnet',
  });

  const rank = { haiku: 1, sonnet: 2, opus: 3 };
  for (const profile of VALID_PROFILES) {
    assert.ok(
      rank[MODEL_PROFILES.verifier[profile]] >= rank[MODEL_PROFILES.executor[profile]],
      `verifier (${MODEL_PROFILES.verifier[profile]}) must be >= executor (${MODEL_PROFILES.executor[profile]}) in ${profile}`
    );
  }
});

test('model-profiles.md main table matches MODEL_PROFILES 100%', async () => {
  const md = await fs.readFile(DOC_PATH, 'utf8');
  const tableSection = md.split('## Definições de Perfil')[1]?.split('### Agents Especializados')[0] || '';
  const rows = new Map();

  for (const line of tableSection.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cols = trimmed.split('|').slice(1, -1).map((c) => c.trim());
    if (cols.length !== 5) continue;
    const [agent, quality, balanced, budget, inheritCol] = cols;
    if (agent === 'Agente' || /^-+$/.test(agent)) continue;
    rows.set(agent, { quality, balanced, budget, inherit: inheritCol });
  }

  for (const [agent, profiles] of Object.entries(MODEL_PROFILES)) {
    assert.ok(rows.has(agent), `Missing agent "${agent}" in model-profiles.md table`);
    const docRow = rows.get(agent);
    assert.equal(docRow.quality, profiles.quality, `${agent} quality mismatch in doc`);
    assert.equal(docRow.balanced, profiles.balanced, `${agent} balanced mismatch in doc`);
    assert.equal(docRow.budget, profiles.budget, `${agent} budget mismatch in doc`);
    assert.equal(docRow.inherit, 'inherit', `${agent} inherit column mismatch in doc`);
  }
  assert.equal(rows.size, Object.keys(MODEL_PROFILES).length);
});

test('getAgentCostTier reads real specialist agents and rejects traversal or invalid frontmatter', async () => {
  assert.equal(getAgentCostTier('refactor-safety-auditor'), 'leve');
  assert.equal(getAgentCostTier('supabase-rls-writer'), 'medio');
  assert.equal(getAgentCostTier('supabase-migration-writer'), 'pesado');

  assert.equal(getAgentCostTier('non-existent-agent-xyz'), null);
  assert.equal(getAgentCostTier('../../package'), null);
  assert.equal(getAgentCostTier('../README'), null);
  assert.equal(getAgentCostTier('a/b'), null);
  assert.equal(getAgentCostTier(''), null);
  assert.equal(getAgentCostTier(null), null);

  const tmpAgents = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-agents-dir-'));
  try {
    await fs.writeFile(path.join(tmpAgents, 'no-fm.md'), '# No frontmatter\n', 'utf8');
    await fs.writeFile(
      path.join(tmpAgents, 'bad-tier.md'),
      '---\nname: bad-tier\ncost_tier: extreme\n---\n',
      'utf8'
    );
    await fs.writeFile(
      path.join(tmpAgents, 'quoted-tier.md'),
      '---\nname: quoted-tier\ncost_tier: "pesado"\n---\n',
      'utf8'
    );

    assert.equal(getAgentCostTier('no-fm', tmpAgents), null);
    assert.equal(getAgentCostTier('bad-tier', tmpAgents), null);
    assert.equal(getAgentCostTier('quoted-tier', tmpAgents), 'pesado');
  } finally {
    await fs.rm(tmpAgents, { recursive: true, force: true });
  }
});

test('resolveModelInternal resolves verifier, specialist cost_tier, inherit, and omit precedence', async () => {
  await withTempProject({ model_profile: 'quality' }, (cwd) => {
    assert.equal(resolveModelInternal(cwd, 'verifier'), 'opus');
    assert.equal(resolveModelInternal(cwd, 'supabase-migration-writer'), 'opus'); // pesado
    assert.equal(resolveModelInternal(cwd, 'supabase-rls-writer'), 'sonnet'); // medio
    assert.equal(resolveModelInternal(cwd, 'refactor-safety-auditor'), 'sonnet'); // leve
    assert.equal(resolveModelInternal(cwd, 'unknown-agent-xyz'), 'sonnet');
  });

  await withTempProject({ model_profile: 'balanced' }, (cwd) => {
    assert.equal(resolveModelInternal(cwd, 'verifier'), 'sonnet');
    assert.equal(resolveModelInternal(cwd, 'supabase-migration-writer'), 'sonnet');
    assert.equal(resolveModelInternal(cwd, 'supabase-rls-writer'), 'sonnet');
    assert.equal(resolveModelInternal(cwd, 'refactor-safety-auditor'), 'haiku');
  });

  await withTempProject({ model_profile: 'budget' }, (cwd) => {
    assert.equal(resolveModelInternal(cwd, 'verifier'), 'sonnet');
    assert.equal(resolveModelInternal(cwd, 'supabase-migration-writer'), 'sonnet');
    assert.equal(resolveModelInternal(cwd, 'supabase-rls-writer'), 'sonnet');
    assert.equal(resolveModelInternal(cwd, 'refactor-safety-auditor'), 'haiku');
  });

  // Bug fix: inherit MUST apply before MODEL_PROFILES/cost_tier lookup (including unknown/specialists)
  await withTempProject({ model_profile: 'inherit' }, (cwd) => {
    assert.equal(resolveModelInternal(cwd, 'verifier'), 'inherit');
    assert.equal(resolveModelInternal(cwd, 'supabase-migration-writer'), 'inherit');
    assert.equal(resolveModelInternal(cwd, 'supabase-rls-writer'), 'inherit');
    assert.equal(resolveModelInternal(cwd, 'refactor-safety-auditor'), 'inherit');
    assert.equal(resolveModelInternal(cwd, 'unknown-agent-xyz'), 'inherit');
    assert.equal(resolveModelInternal(cwd, '../../package'), 'inherit');
  });

  // resolve_model_ids: 'omit' returns empty string; model_overrides still wins over omit and profile
  await withTempProject({
    model_profile: 'quality',
    resolve_model_ids: 'omit',
    model_overrides: { 'supabase-rls-writer': 'openai/gpt-5.4' },
  }, (cwd) => {
    assert.equal(resolveModelInternal(cwd, 'verifier'), '');
    assert.equal(resolveModelInternal(cwd, 'supabase-migration-writer'), '');
    assert.equal(resolveModelInternal(cwd, 'supabase-rls-writer'), 'openai/gpt-5.4');
  });

  // resolve_model_ids: true maps aliases via MODEL_ALIAS_MAP
  await withTempProject({ model_profile: 'quality', resolve_model_ids: true }, (cwd) => {
    assert.equal(resolveModelInternal(cwd, 'verifier'), MODEL_ALIAS_MAP.opus);
    assert.equal(resolveModelInternal(cwd, 'supabase-migration-writer'), MODEL_ALIAS_MAP.opus);
    assert.equal(resolveModelInternal(cwd, 'refactor-safety-auditor'), MODEL_ALIAS_MAP.sonnet);
    assert.equal(resolveModelInternal(cwd, 'unknown-agent-xyz'), MODEL_ALIAS_MAP.sonnet);
  });

  // Verify COST_TIER_PROFILES keys match supported cost tiers
  assert.deepEqual(Object.keys(COST_TIER_PROFILES).sort(), ['leve', 'medio', 'pesado']);
});

test('tools.cjs resolve-model reports cost_tier for specialist agents and unknown_agent only for missing', async () => {
  // Explicitly clear NODE_V8_COVERAGE for the subprocess so tools.cjs's eager require
  // of all 15 kit/framework/bin/lib/*.cjs modules does not enter the repo-wide coverage denominator.
  const childEnv = { ...process.env, NODE_V8_COVERAGE: '' };

  await withTempProject({ model_profile: 'quality' }, (cwd) => {
    const run = (agent) => JSON.parse(
      execFileSync(process.execPath, [TOOLS_PATH, 'resolve-model', agent, '--cwd', cwd], {
        encoding: 'utf8',
        env: childEnv,
      })
    );

    assert.deepEqual(run('verifier'), { model: 'opus', profile: 'quality' });
    assert.deepEqual(run('supabase-migration-writer'), {
      model: 'opus',
      profile: 'quality',
      cost_tier: 'pesado',
    });
    assert.deepEqual(run('unknown-agent-xyz'), {
      model: 'sonnet',
      profile: 'quality',
      unknown_agent: true,
    });
  });
});
