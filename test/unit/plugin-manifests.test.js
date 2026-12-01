import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { getTarget, listTargets } from '../../src/core/registry.js';
import { installMcp, listInstallTargets } from '../../src/mcp-server/install.js';
import { checkBrandConsistency } from '../../scripts/check-brand-consistency.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

async function withTmpRepoFixture(fn) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-brand-gate-'));
  try {
    await fs.mkdir(path.join(tmp, '.claude-plugin'), { recursive: true });
    await fs.mkdir(path.join(tmp, '.codex-plugin'), { recursive: true });
    await fs.mkdir(path.join(tmp, '.opencode', 'plugins'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'kit', 'framework'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'kit', 'skills', 's1'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'kit', 'commands'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'kit', 'agents'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'kit', 'workflows'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'kit', 'hooks'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'bin'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'assets'), { recursive: true });

    await fs.writeFile(path.join(tmp, 'bin', 'cli.js'), '#!/usr/bin/env node\n');
    await fs.writeFile(path.join(tmp, 'bin', 'mcp.js'), '#!/usr/bin/env node\n');
    await fs.writeFile(path.join(tmp, 'CLAUDE.md'), '# Context\n');
    await fs.writeFile(path.join(tmp, 'kit', 'framework', 'VERSION'), '1.46.0\n');
    await fs.writeFile(path.join(tmp, 'kit', 'agents', 'alpha.md'), '---\nname: alpha\ndescription: a\n---\n');
    await fs.writeFile(path.join(tmp, 'kit', 'hooks', 'session-activate.cjs'), '// ok\n');
    await fs.writeFile(path.join(tmp, '.opencode', 'plugins', 'prumo.mjs'), 'export default {};\n');
    await fs.writeFile(path.join(tmp, 'assets', 'logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>\n');
    await fs.writeFile(path.join(tmp, 'README.md'), '<img src="assets/logo.svg" alt="logo">\n');

    await fs.writeFile(
      path.join(tmp, 'package.json'),
      JSON.stringify({
        name: '@luanpdd/prumo',
        version: '1.46.0',
        bin: { prumo: 'bin/cli.js', 'prumo-mcp': 'bin/mcp.js', kit: 'bin/cli.js', 'kit-mcp': 'bin/mcp.js' },
        dependencies: { commander: '^15.0.0' },
      }, null, 2),
    );
    await fs.writeFile(
      path.join(tmp, '.claude-plugin', 'plugin.json'),
      JSON.stringify({
        name: 'prumo',
        version: '1.46.0',
        skills: ['./kit/skills/'],
        commands: ['./kit/commands/'],
        agents: ['./kit/agents/alpha.md'],
        workflows: ['./kit/workflows/'],
        hooks: './kit/hooks/hooks.json',
        mcpServers: { prumo: { command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/bin/mcp.js'] } },
      }, null, 2),
    );
    await fs.writeFile(
      path.join(tmp, '.claude-plugin', 'marketplace.json'),
      JSON.stringify({
        name: 'prumo',
        version: '1.46.0',
        owner: { name: 'luanpdd' },
        plugins: [{ name: 'prumo', version: '1.46.0', source: './' }],
      }, null, 2),
    );
    await fs.writeFile(
      path.join(tmp, '.codex-plugin', 'plugin.json'),
      JSON.stringify({
        name: 'prumo',
        version: '1.46.0',
        skills: './kit/skills/',
        hooks: './kit/hooks/hooks.json',
        interface: { logo: './assets/logo.svg', composerIcon: './assets/logo.svg' },
      }, null, 2),
    );
    await fs.writeFile(
      path.join(tmp, 'gemini-extension.json'),
      JSON.stringify({
        name: 'prumo',
        version: '1.46.0',
        mcpServers: { prumo: { command: 'node', args: ['${extensionPath}/bin/mcp.js'], cwd: '${extensionPath}' } },
      }, null, 2),
    );
    await fs.writeFile(
      path.join(tmp, 'opencode.json'),
      JSON.stringify({
        skills: ['./kit/skills'],
        plugins: ['./.opencode/plugins/prumo.mjs'],
      }, null, 2),
    );
    await fs.writeFile(
      path.join(tmp, 'kit', 'hooks', 'hooks.json'),
      JSON.stringify({
        hooks: {
          SessionStart: [{
            hooks: [{
              type: 'command',
              command: "node -e \"require('kit/hooks/session-activate.cjs')\"",
            }],
          }],
        },
      }, null, 2),
    );

    return await fn(tmp);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
}

test('native plugin manifests exist, parse cleanly, and share package.json version', () => {
  const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  const claude = JSON.parse(readFileSync(path.join(REPO_ROOT, '.claude-plugin/plugin.json'), 'utf8'));
  const market = JSON.parse(readFileSync(path.join(REPO_ROOT, '.claude-plugin/marketplace.json'), 'utf8'));
  const codex = JSON.parse(readFileSync(path.join(REPO_ROOT, '.codex-plugin/plugin.json'), 'utf8'));
  const gemini = JSON.parse(readFileSync(path.join(REPO_ROOT, 'gemini-extension.json'), 'utf8'));
  const opencode = JSON.parse(readFileSync(path.join(REPO_ROOT, 'opencode.json'), 'utf8'));

  assert.equal(pkg.name, '@luanpdd/prumo');
  for (const m of [claude, market, codex, gemini]) {
    assert.equal(m.name, 'prumo');
    assert.equal(m.version, pkg.version);
  }
  assert.equal(market.plugins[0].name, 'prumo');
  assert.equal(market.plugins[0].version, pkg.version);
  assert.equal(market.renames['kit-mcp'], 'prumo');

  assert.deepEqual(claude.mcpServers.prumo.args, ['${CLAUDE_PLUGIN_ROOT}/bin/mcp.js']);
  assert.deepEqual(gemini.mcpServers.prumo.args, ['${extensionPath}/bin/mcp.js']);
  assert.equal(gemini.contextFileName, undefined);
  assert.ok(opencode.mcp.prumo);
});

test('opencode and gemini-cli targets are registered and installMcp writes valid configs', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-opencode-mcp-'));
  try {
    const oc = getTarget('opencode');
    assert.equal(oc.label, 'OpenCode');
    assert.equal(oc.rules.path, 'AGENTS.md');
    assert.equal(oc.commands.path, '.opencode/command/');
    assert.equal(oc.skills.path, '.opencode/skills/');

    const gm = getTarget('gemini-cli');
    assert.equal(gm.label, 'Gemini CLI');
    assert.equal(gm.rules.path, 'GEMINI.md');
    assert.equal(gm.skills.path, '.gemini/skills/');

    assert.equal(listTargets().length, 9);
    assert.equal(listInstallTargets().length, 7);

    // OpenCode dry-run + write + conflict + --force + env
    const dry = await installMcp('opencode', {
      scope: 'project',
      projectRoot: tmp,
      via: 'npx',
      name: 'prumo',
      env: { PRUMO_NO_UI: '1' },
      dryRun: true,
    });
    assert.equal(dry.ok, true);
    assert.deepEqual(dry.preview.mcp.prumo, {
      type: 'local',
      command: ['npx', '-y', '@luanpdd/prumo'],
      enabled: true,
      environment: { PRUMO_NO_UI: '1' },
    });

    const written = await installMcp('opencode', {
      scope: 'project',
      projectRoot: tmp,
      via: 'npx',
      name: 'prumo',
    });
    assert.equal(written.ok, true);
    assert.ok(existsSync(path.join(tmp, 'opencode.json')));

    const conflict = await installMcp('opencode', {
      scope: 'project',
      projectRoot: tmp,
      via: 'npx',
      name: 'prumo',
    });
    assert.equal(conflict.ok, false);
    assert.match(conflict.reason, /already exists/);

    const forced = await installMcp('opencode', {
      scope: 'project',
      projectRoot: tmp,
      via: 'global',
      name: 'prumo',
      force: true,
    });
    assert.equal(forced.ok, true);
    assert.deepEqual(forced.entry.command, ['prumo-mcp']);

    // Gemini CLI project settings
    const gemWrite = await installMcp('gemini-cli', {
      scope: 'project',
      projectRoot: tmp,
      via: 'npx',
      pkg: '@luanpdd/kit-mcp', // explicit backwards-compat override
    });
    assert.equal(gemWrite.ok, true);
    const gemCfg = JSON.parse(await fs.readFile(path.join(tmp, '.gemini/settings.json'), 'utf8'));
    assert.deepEqual(gemCfg.mcpServers.kit.args, ['-y', '@luanpdd/kit-mcp']);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('OpenCode zero-dep plugin adapter supports both V2 setup() and V1 server()', async () => {
  const { default: adapter } = await import('../../.opencode/plugins/prumo.mjs');
  assert.equal(adapter.id, 'prumo');

  // V2 shape
  const addedSkills = [];
  const addedCommands = [];
  const hookedEvents = [];
  await adapter.setup({
    skill: { transform: async (fn) => fn({ add: (s) => addedSkills.push(s) }) },
    command: { transform: async (fn) => fn({ add: (c) => addedCommands.push(c) }) },
    session: { hook: async (ev, fn) => hookedEvents.push([ev, fn]) },
  });
  assert.ok(addedSkills.length >= 100, `expected >=100 skills, got ${addedSkills.length}`);
  assert.ok(addedCommands.length >= 90, `expected >=90 commands, got ${addedCommands.length}`);
  assert.equal(hookedEvents.length, 2);

  // V1 shape
  const v1 = await adapter.server();
  const cfg = {};
  await v1.config(cfg);
  assert.ok(Object.keys(cfg.command).length >= 90);
  assert.equal(cfg.skills.paths.length, 1);

  const prevNoMap = process.env.PRUMO_NO_MAP;
  process.env.PRUMO_NO_MAP = '1';
  try {
    const out = { system: [] };
    await v1['experimental.chat.system.transform']({}, out);
    assert.equal(out.system.length, 1);
    assert.match(out.system[0], /Prumo engineering discipline/);
  } finally {
    if (prevNoMap === undefined) delete process.env.PRUMO_NO_MAP;
    else process.env.PRUMO_NO_MAP = prevNoMap;
  }
});

test('backwards-compatible CLI binaries and PRUMO_* env aliases work', async () => {
  const pkg = JSON.parse(readFileSync(path.join(REPO_ROOT, 'package.json'), 'utf8'));
  assert.deepEqual(pkg.bin, {
    prumo: 'bin/cli.js',
    'prumo-mcp': 'bin/mcp.js',
    kit: 'bin/cli.js',
    'kit-mcp': 'bin/mcp.js',
  });

  // PRUMO_KIT_ROOT env alias resolves identically to KIT_MCP_KIT_ROOT
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'prumo-env-alias-'));
  try {
    await fs.mkdir(path.join(tmp, 'agents'), { recursive: true });
    await fs.writeFile(
      path.join(tmp, 'agents', 'alias-agent.md'),
      '---\nname: alias-agent\ndescription: via PRUMO_KIT_ROOT\n---\nbody\n',
    );
    const env = { ...process.env, PRUMO_KIT_ROOT: tmp, PRUMO_NO_UI: '1', CI: '1' };
    delete env.KIT_MCP_KIT_ROOT;
    const r = spawnSync(process.execPath, [path.join(REPO_ROOT, 'bin/cli.js'), '--json', 'kit', 'list-agents'], {
      cwd: REPO_ROOT,
      encoding: 'utf8',
      env,
    });
    assert.equal(r.status, 0, r.stderr);
    const list = JSON.parse(r.stdout);
    assert.ok(list.some((a) => a.name === 'alias-agent'));

    // Bare non-TTY `bin/cli.js` (how `npx -y @luanpdd/prumo` is launched by MCP hosts) boots stdio cleanly
    const child = spawn(process.execPath, [path.join(REPO_ROOT, 'bin/cli.js')], {
      cwd: REPO_ROOT,
      env: { ...process.env, PRUMO_NO_UI: '1', CI: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    const early = await new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), 600);
      child.on('exit', (code) => { clearTimeout(timer); resolve(code); });
    });
    if (early !== null) assert.equal(early, 0);
    child.kill();
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('checkBrandConsistency passes on real repo and catches drift/broken refs on fixtures', async () => {
  const real = await checkBrandConsistency(REPO_ROOT);
  assert.equal(real.ok, true, `real repo errors: ${real.errors.join('; ')}`);

  await withTmpRepoFixture(async (tmp) => {
    const clean = await checkBrandConsistency(tmp, {});
    assert.equal(clean.ok, true, clean.errors.join('; '));

    // Tag mismatch
    const badTag = await checkBrandConsistency(tmp, { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v9.9.9' });
    assert.equal(badTag.ok, false);
    assert.ok(badTag.errors.some((e) => e.includes('release tag v9.9.9')));

    // Version drift + missing ${extensionPath} + missing SVG + literal backslash in hook command
    await fs.writeFile(
      path.join(tmp, 'gemini-extension.json'),
      JSON.stringify({ name: 'prumo', version: '2.0.0', mcpServers: { prumo: { command: 'node', args: ['/bin/mcp.js'] } } }),
    );
    await fs.writeFile(path.join(tmp, 'README.md'), '![missing](assets/missing.svg)\n');
    await fs.writeFile(
      path.join(tmp, 'kit', 'hooks', 'hooks.json'),
      JSON.stringify({
        hooks: {
          SessionStart: [{ hooks: [{ type: 'command', command: "node C:\\bad\\path 'kit/hooks/missing.cjs'" }] }],
        },
      }),
    );

    const drifted = await checkBrandConsistency(tmp, {});
    assert.equal(drifted.ok, false);
    assert.ok(drifted.errors.some((e) => e.includes('version drift')));
    assert.ok(drifted.errors.some((e) => e.includes('${extensionPath}/bin/mcp.js')));
    assert.ok(drifted.errors.some((e) => e.includes('missing.svg')));
    assert.ok(drifted.errors.some((e) => e.includes('literal backslash')));
    assert.ok(drifted.errors.some((e) => e.includes('missing.cjs')));

    // Invalid JSON, bad package name/bins/deps, bad plugin names & missing paths, malformed SVG
    await fs.writeFile(path.join(tmp, 'assets', 'bad.svg'), '<div>not svg</div>\n');
    await fs.writeFile(path.join(tmp, 'README.md'), '<picture><source srcset="assets/bad.svg"></picture>\n');
    await fs.writeFile(
      path.join(tmp, 'package.json'),
      JSON.stringify({
        name: '@wrong/pkg',
        version: 'bad-semver',
        bin: { prumo: 'bin/missing.js' },
        dependencies: { a: '1', b: '1', c: '1', d: '1' },
        optionalDependencies: { e: '1', f: '1', g: '1' },
      }),
    );
    await fs.writeFile(
      path.join(tmp, '.claude-plugin', 'plugin.json'),
      JSON.stringify({
        name: 'wrong',
        version: '1.47.0',
        skills: ['kit/skills/'],
        commands: ['./kit/missing-cmds/'],
        agents: [],
        hooks: './kit/hooks/missing-hooks.json',
        mcpServers: {},
      }),
    );
    await fs.writeFile(
      path.join(tmp, '.claude-plugin', 'marketplace.json'),
      JSON.stringify({
        name: 'prumo',
        version: '1.47.0',
        owner: { name: 'luanpdd' },
        plugins: [{ name: 'prumo', version: '0.0.1', source: './' }],
      }),
    );
    await fs.writeFile(
      path.join(tmp, '.codex-plugin', 'plugin.json'),
      JSON.stringify({ name: 'wrong', version: '1.47.0', skills: './missing-skills/' }),
    );
    await fs.writeFile(path.join(tmp, 'opencode.json'), '{ invalid json');

    const broken = await checkBrandConsistency(tmp, {});
    assert.equal(broken.ok, false);
    assert.ok(broken.errors.length >= 10, `expected >=10 validation errors, got ${broken.errors.length}`);
  });
});
