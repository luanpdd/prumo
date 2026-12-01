#!/usr/bin/env node
// Brand, version, plugin-manifest, hook-target, and SVG asset consistency gate.
// Inspired by Ponytail's `scripts/check-versions.js` + `scripts/check-rule-copies.js`.
//
// Verifies:
//   1. Valid JSON across package.json, all native host manifests, and kit/hooks/hooks.json
//   2. Pinned X.Y.Z semver parity across package.json, kit/framework/VERSION,
//      .claude-plugin/plugin.json, .claude-plugin/marketplace.json,
//      .codex-plugin/plugin.json, gemini-extension.json (+ GITHUB_REF_NAME on tag builds)
//   3. Brand & backwards-compatibility binary contract in package.json (prumo, prumo-mcp,
//      kit, kit-mcp) and <= 6 runtime dependency budget
//   4. Valid on-disk paths referenced in all plugin manifests (including 1:1 agent parity
//      in .claude-plugin/plugin.json and hook script paths in kit/hooks/hooks.json)
//   5. Presence & valid <svg>...</svg> structure for every relative SVG referenced in
//      README.md (and i18n/README.en.md when present)

import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT_DEFAULT = path.resolve(path.dirname(__filename), '..');
const PINNED_SEMVER = /^\d+\.\d+\.\d+(-[a-z0-9.-]+)?$/i;

const JSON_MANIFESTS = [
  'package.json',
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
  '.codex-plugin/plugin.json',
  'gemini-extension.json',
  'opencode.json',
  'kit/hooks/hooks.json',
];

const VERSION_JSON_FILES = [
  'package.json',
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
  '.codex-plugin/plugin.json',
  'gemini-extension.json',
];

async function readText(repoRoot, relPath) {
  const abs = path.join(repoRoot, ...relPath.split('/'));
  const raw = await fs.readFile(abs, 'utf8');
  return raw.replace(/^\uFEFF/, '');
}

function resolveRelCheck(repoRoot, relPath) {
  const cleaned = String(relPath || '').replace(/^\.\//, '').replace(/\/+$/, '');
  return path.join(repoRoot, ...cleaned.split('/'));
}

function extractSvgRefs(markdown) {
  const refs = new Set();
  // Markdown image/link: ![alt](path.svg) or [label](path.svg)
  for (const m of markdown.matchAll(/\]\(([^)\s"']+\.svg)\)/gi)) {
    const ref = m[1];
    if (!/^https?:\/\//i.test(ref) && !ref.startsWith('data:')) refs.add(ref);
  }
  // HTML src / srcset attributes: src="assets/logo.svg" or srcset="assets/logo-dark.svg"
  for (const m of markdown.matchAll(/\bsrc(?:set)?=["']([^"']+\.svg)["']/gi)) {
    const ref = m[1].trim().split(/\s+/)[0];
    if (!/^https?:\/\//i.test(ref) && !ref.startsWith('data:')) refs.add(ref);
  }
  return [...refs].sort();
}

export async function checkBrandConsistency(repoRoot = REPO_ROOT_DEFAULT, env = process.env) {
  const errors = [];
  const parsed = {};

  // 1. Parse all required JSON manifests
  for (const rel of JSON_MANIFESTS) {
    try {
      const raw = await readText(repoRoot, rel);
      parsed[rel] = JSON.parse(raw);
    } catch (e) {
      errors.push(`${rel}: invalid or missing JSON (${e.message})`);
    }
  }

  // 2. Version parity across JSON manifests + kit/framework/VERSION (+ tag push)
  const versions = [];
  for (const rel of VERSION_JSON_FILES) {
    const obj = parsed[rel];
    if (!obj) continue;
    const v = obj.version;
    if (typeof v !== 'string' || !PINNED_SEMVER.test(v)) {
      errors.push(`${rel}: version must be a valid semver, got ${JSON.stringify(v)}`);
    } else {
      versions.push([rel, v]);
    }
    if (rel === '.claude-plugin/marketplace.json' && Array.isArray(obj.plugins)) {
      obj.plugins.forEach((entry, idx) => {
        if (entry?.version !== undefined && entry.version !== v) {
          errors.push(`${rel}: plugins[${idx}].version (${entry.version}) !== top-level version (${v})`);
        }
      });
    }
  }

  try {
    const fwVersion = (await readText(repoRoot, 'kit/framework/VERSION')).trim();
    if (!PINNED_SEMVER.test(fwVersion)) {
      errors.push(`kit/framework/VERSION: invalid semver ${JSON.stringify(fwVersion)}`);
    } else {
      versions.push(['kit/framework/VERSION', fwVersion]);
    }
  } catch (e) {
    errors.push(`kit/framework/VERSION: ${e.message}`);
  }

  const distinctVersions = [...new Set(versions.map(([, v]) => v))];
  if (distinctVersions.length > 1) {
    const detail = versions.map(([f, v]) => `${f}=${v}`).join(', ');
    errors.push(`version drift across manifests: ${detail}`);
  }
  const sharedVersion = distinctVersions.length === 1 ? distinctVersions[0] : null;

  if (sharedVersion && env.GITHUB_REF_TYPE === 'tag') {
    const tag = String(env.GITHUB_REF_NAME || '');
    const tagVersion = tag.replace(/^v/, '');
    if (PINNED_SEMVER.test(tagVersion) && tagVersion !== sharedVersion) {
      errors.push(`release tag ${tag} does not match manifest version ${sharedVersion}`);
    }
  }

  // 3. Brand & backwards-compatibility contract in package.json
  const pkg = parsed['package.json'];
  if (pkg) {
    if (pkg.name !== '@luanpdd/prumo') {
      errors.push(`package.json: expected name "@luanpdd/prumo", got ${JSON.stringify(pkg.name)}`);
    }
    const bins = pkg.bin || {};
    for (const requiredBin of ['prumo', 'prumo-mcp', 'kit', 'kit-mcp']) {
      if (!bins[requiredBin]) {
        errors.push(`package.json: missing required CLI binary "${requiredBin}" in bin map`);
      } else if (!existsSync(resolveRelCheck(repoRoot, bins[requiredBin]))) {
        errors.push(`package.json: bin.${requiredBin} target does not exist: ${bins[requiredBin]}`);
      }
    }
    const depTotal =
      Object.keys(pkg.dependencies || {}).length +
      Object.keys(pkg.optionalDependencies || {}).length;
    if (depTotal > 6) {
      errors.push(`package.json: runtime dependency budget exceeded (${depTotal} > 6)`);
    }
  }

  // 4. Validate component paths in native plugin manifests
  const claudePlugin = parsed['.claude-plugin/plugin.json'];
  if (claudePlugin) {
    if (claudePlugin.name !== 'prumo') {
      errors.push(`.claude-plugin/plugin.json: expected name "prumo", got ${JSON.stringify(claudePlugin.name)}`);
    }
    for (const key of ['skills', 'commands', 'workflows']) {
      const list = Array.isArray(claudePlugin[key]) ? claudePlugin[key] : [claudePlugin[key]].filter(Boolean);
      for (const p of list) {
        if (!String(p).startsWith('./')) {
          errors.push(`.claude-plugin/plugin.json: ${key} path "${p}" must start with "./"`);
        }
        if (!existsSync(resolveRelCheck(repoRoot, p))) {
          errors.push(`.claude-plugin/plugin.json: ${key} path not found on disk: ${p}`);
        }
      }
    }
    if (claudePlugin.hooks) {
      const hookPaths = Array.isArray(claudePlugin.hooks) ? claudePlugin.hooks : [claudePlugin.hooks];
      for (const hp of hookPaths) {
        if (!existsSync(resolveRelCheck(repoRoot, hp))) {
          errors.push(`.claude-plugin/plugin.json: hooks path not found: ${hp}`);
        }
      }
    }
    const claudeMcpArgs = claudePlugin.mcpServers?.prumo?.args;
    if (!Array.isArray(claudeMcpArgs) || !claudeMcpArgs.includes('${CLAUDE_PLUGIN_ROOT}/bin/mcp.js')) {
      errors.push(
        '.claude-plugin/plugin.json: mcpServers.prumo.args must include "${CLAUDE_PLUGIN_ROOT}/bin/mcp.js"',
      );
    }
    // Check 1:1 parity between kit/agents/*.md and .claude-plugin/plugin.json#agents
    try {
      const diskAgents = (await fs.readdir(path.join(repoRoot, 'kit', 'agents')))
        .filter((f) => f.endsWith('.md'))
        .sort((a, b) => a.localeCompare(b))
        .map((f) => `./kit/agents/${f}`);
      const declaredAgents = Array.isArray(claudePlugin.agents) ? claudePlugin.agents : [];
      if (JSON.stringify(declaredAgents) !== JSON.stringify(diskAgents)) {
        errors.push(
          `.claude-plugin/plugin.json: agents[] (${declaredAgents.length}) out of sync with kit/agents/*.md (${diskAgents.length})`,
        );
      }
    } catch (e) {
      errors.push(`kit/agents scan failed: ${e.message}`);
    }
  }

  const codexPlugin = parsed['.codex-plugin/plugin.json'];
  if (codexPlugin) {
    if (codexPlugin.name !== 'prumo') {
      errors.push(`.codex-plugin/plugin.json: expected name "prumo", got ${JSON.stringify(codexPlugin.name)}`);
    }
    for (const p of [
      codexPlugin.skills,
      codexPlugin.hooks,
      codexPlugin.interface?.logo,
      codexPlugin.interface?.composerIcon,
    ].filter(Boolean)) {
      if (!existsSync(resolveRelCheck(repoRoot, p))) {
        errors.push(`.codex-plugin/plugin.json: referenced path not found: ${p}`);
      }
    }
  }

  const geminiExt = parsed['gemini-extension.json'];
  if (geminiExt) {
    if (geminiExt.name !== 'prumo') {
      errors.push(`gemini-extension.json: expected name "prumo", got ${JSON.stringify(geminiExt.name)}`);
    }
    const geminiMcpArgs = geminiExt.mcpServers?.prumo?.args;
    if (!Array.isArray(geminiMcpArgs) || !geminiMcpArgs.includes('${extensionPath}/bin/mcp.js')) {
      errors.push(
        'gemini-extension.json: mcpServers.prumo.args must include "${extensionPath}/bin/mcp.js"',
      );
    }
    if (geminiExt.contextFileName) {
      if (!existsSync(resolveRelCheck(repoRoot, geminiExt.contextFileName))) {
        errors.push(`gemini-extension.json: contextFileName not found: ${geminiExt.contextFileName}`);
      } else if (existsSync(path.join(repoRoot, '.git'))) {
        const gi = spawnSync('git', ['check-ignore', '-q', '--', geminiExt.contextFileName], {
          cwd: repoRoot,
          stdio: 'ignore',
        });
        if (gi.status === 0) {
          errors.push(
            `gemini-extension.json: contextFileName "${geminiExt.contextFileName}" is gitignored and will fail on clean CI checkouts`,
          );
        }
      }
    }
  }

  const openCodeCfg = parsed['opencode.json'];
  if (openCodeCfg) {
    for (const p of [...(openCodeCfg.skills || []), ...(openCodeCfg.plugins || [])]) {
      if (!existsSync(resolveRelCheck(repoRoot, p))) {
        errors.push(`opencode.json: referenced path not found: ${p}`);
      }
    }
  }

  // 5. Validate kit/hooks/hooks.json command script paths
  const hooksJson = parsed['kit/hooks/hooks.json'];
  if (hooksJson?.hooks && typeof hooksJson.hooks === 'object') {
    for (const [eventName, matchers] of Object.entries(hooksJson.hooks)) {
      if (!Array.isArray(matchers)) {
        errors.push(`kit/hooks/hooks.json: hooks.${eventName} must be an array`);
        continue;
      }
      for (const m of matchers) {
        for (const h of m?.hooks || []) {
          const cmd = String(h?.command || '');
          if (!cmd) {
            errors.push(`kit/hooks/hooks.json: empty command in ${eventName}`);
            continue;
          }
          if (cmd.includes('\\')) {
            errors.push(`kit/hooks/hooks.json: literal backslash in ${eventName} command breaks cross-platform quoting`);
          }
          const scriptMatches = [...cmd.matchAll(/['"](kit\/hooks\/[^'"]+\.(?:cjs|mjs|js))['"]/g)];
          if (scriptMatches.length === 0) {
            errors.push(`kit/hooks/hooks.json: ${eventName} command does not reference a kit/hooks/* script`);
          }
          for (const sm of scriptMatches) {
            if (!existsSync(resolveRelCheck(repoRoot, sm[1]))) {
              errors.push(`kit/hooks/hooks.json: ${eventName} script missing on disk: ${sm[1]}`);
            }
          }
        }
      }
    }
  }

  // 6. Validate SVG assets referenced in README.md (and i18n/README.en.md if present)
  const docCandidates = [
    ['README.md', repoRoot],
    ['i18n/README.en.md', path.join(repoRoot, 'i18n')],
  ];
  let checkedSvgs = 0;
  for (const [docRel, baseDir] of docCandidates) {
    const docAbs = path.join(repoRoot, ...docRel.split('/'));
    if (!existsSync(docAbs)) continue;
    const md = await readText(repoRoot, docRel);
    for (const svgRef of extractSvgRefs(md)) {
      const svgAbs = path.resolve(baseDir, svgRef);
      if (!existsSync(svgAbs)) {
        errors.push(`${docRel}: referenced SVG asset does not exist: ${svgRef}`);
        continue;
      }
      const svgText = await fs.readFile(svgAbs, 'utf8');
      if (!/<svg[\s>]/i.test(svgText) || !/<\/svg>\s*$/i.test(svgText.trim())) {
        errors.push(`${docRel}: malformed SVG XML in ${svgRef}`);
      }
      checkedSvgs += 1;
    }
  }

  return {
    ok: errors.length === 0,
    version: sharedVersion,
    checkedManifests: JSON_MANIFESTS.length,
    checkedSvgs,
    errors,
  };
}

const argvUrl = 'file:///' + (process.argv[1] || '').replace(/\\/g, '/');
const isMain =
  import.meta.url === argvUrl ||
  import.meta.url === argvUrl.replace('file:////', 'file:///') ||
  process.argv[1] === __filename;

if (isMain) {
  const result = await checkBrandConsistency();
  if (!result.ok) {
    process.stderr.write('[check-brand-consistency] FAILED:\n');
    for (const err of result.errors) {
      process.stderr.write(`  - ${err}\n`);
    }
    process.exit(1);
  }
  process.stdout.write(
    `[check-brand-consistency] OK — ${result.checkedManifests} manifests pinned at v${result.version}, ${result.checkedSvgs} README SVG ref(s) verified.\n`,
  );
}
