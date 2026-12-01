// Unit & subprocess tests for Ponytail-grade lifecycle hooks:
//   - kit/hooks/codebase-map.cjs
//   - kit/hooks/session-activate.cjs
//   - kit/hooks/subagent-guard.cjs
//   - kit/hooks/hooks.json

import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const HOOKS_DIR = path.join(REPO_ROOT, 'kit', 'hooks');

const CODEBASE_MAP_PATH = path.join(HOOKS_DIR, 'codebase-map.cjs');
const SESSION_ACTIVATE_PATH = path.join(HOOKS_DIR, 'session-activate.cjs');
const SUBAGENT_GUARD_PATH = path.join(HOOKS_DIR, 'subagent-guard.cjs');
const HOOKS_JSON_PATH = path.join(HOOKS_DIR, 'hooks.json');

const require = createRequire(import.meta.url);
const {
  buildCodebaseMap,
  extractSymbols,
  MAX_FILES,
  DEFAULT_MAX_CHARS,
} = require(CODEBASE_MAP_PATH);
const { buildSessionContext } = require(SESSION_ACTIVATE_PATH);
const { SUBAGENT_GUARD_CONTEXT } = require(SUBAGENT_GUARD_PATH);

function runNodeScript(scriptPath, { input = '{}', env = {}, cwd = REPO_ROOT, args = [] } = {}) {
  const res = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd,
    input,
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: 8000,
    windowsHide: true,
  });
  return {
    code: res.status,
    stdout: res.stdout || '',
    stderr: res.stderr || '',
  };
}

// --- 1. codebase-map.cjs: symbol extraction across languages -----------------

test('codebase-map — extracts JS, TS, CJS, Python, Go, Rust, and SQL symbols', () => {
  // JS / TS ESM
  const tsSyms = extractSymbols(
    'src/auth.ts',
    [
      'export interface UserClaims { sub: string }',
      'export type OrgRole = "owner" | "admin" | "member";',
      'export enum PlanTier { Free, Pro }',
      'export async function verifyJwt(token: string) {}',
      'export class SessionManager {}',
      'export const TOKEN_TTL = 3600;',
      'export { internalHelper as publicHelper, type RawRow as CleanRow, secret as _hidden };',
    ].join('\n'),
  );
  assert.deepEqual(tsSyms, [
    'UserClaims',
    'OrgRole',
    'PlanTier',
    'verifyJwt',
    'SessionManager',
    'TOKEN_TTL',
    'publicHelper',
    'CleanRow',
  ]);

  // CommonJS (.cjs)
  const cjsSyms = extractSymbols(
    'hooks/helper.cjs',
    [
      'function buildMap() {}',
      'function parseArgs() {}',
      'exports.extraUtil = () => {};',
      'module.exports = { buildMap, aliasName: parseArgs };',
    ].join('\n'),
  );
  assert.deepEqual(cjsSyms, ['buildMap', 'aliasName', 'extraUtil']);

  // Python (.py)
  const pySyms = extractSymbols(
    'services/billing.py',
    [
      'class InvoiceProcessor:',
      '    def method_ignored(self): pass',
      'async def charge_customer(org_id: str):',
      '    pass',
      'def _private_helper():',
      '    pass',
    ].join('\n'),
  );
  assert.deepEqual(pySyms, ['InvoiceProcessor', 'charge_customer']);

  // Go (.go)
  const goSyms = extractSymbols(
    'server/handler.go',
    [
      'package server',
      'type WebhookServer struct {}',
      'func NewWebhookServer() *WebhookServer { return nil }',
      'func (s *WebhookServer) HandleStripe() {}',
      'func unexportedHelper() {}',
    ].join('\n'),
  );
  assert.deepEqual(goSyms, ['HandleStripe', 'NewWebhookServer', 'WebhookServer'].sort((a, b) =>
    goSyms.indexOf(a) - goSyms.indexOf(b),
  ));
  assert.ok(!goSyms.includes('unexportedHelper'));

  // Rust (.rs)
  const rsSyms = extractSymbols(
    'src/lib.rs',
    [
      'pub struct TenantContext {}',
      'pub enum GuardError { Forbidden }',
      'pub trait PolicyEngine {}',
      'pub async fn evaluate_policy() {}',
      'pub(crate) fn parse_claim() {}',
      'fn private_fn() {}',
    ].join('\n'),
  );
  assert.deepEqual(rsSyms, [
    'TenantContext',
    'GuardError',
    'PolicyEngine',
    'evaluate_policy',
    'parse_claim',
  ]);

  // SQL (.sql — Supabase migrations: tables, RPC functions, views)
  const sqlSyms = extractSymbols(
    'supabase/migrations/20260701000000_init.sql',
    [
      '--CREATE TABLE commented_out_table (id int);',
      '/* CREATE FUNCTION commented_out_fn() RETURNS void; */',
      'CREATE TABLE IF NOT EXISTS public.organizations (id uuid primary key);',
      'create table "public"."org_members" (org_id uuid, user_id uuid);',
      'CREATE OR REPLACE FUNCTION public.accept_org_invite(p_token text) RETURNS uuid AS $$ BEGIN END; $$ LANGUAGE plpgsql;',
      'CREATE FUNCTION private.user_org_ids() RETURNS SETOF uuid AS $$ SELECT 1; $$ LANGUAGE sql;',
      'CREATE MATERIALIZED VIEW IF NOT EXISTS tenant_daily_usage AS SELECT 1;',
      'CREATE TEMP TABLE scratch_rows (id int);',
    ].join('\n'),
  );
  assert.deepEqual(sqlSyms, [
    'organizations',
    'org_members',
    'accept_org_invite',
    'user_org_ids',
    'tenant_daily_usage',
  ]);
});

// --- 2. codebase-map.cjs: non-git fallback, skipped dirs, priority & Windows paths ---

test('codebase-map — non-git fallback skips ignored dirs, prioritizes core dirs, and normalizes paths', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'kit-ponytail-map-'));
  try {
    // High-priority directories
    await fs.mkdir(path.join(tmp, 'src', 'services'), { recursive: true });
    await fs.mkdir(path.join(tmp, 'supabase', 'migrations'), { recursive: true });
    // Low-priority directory (alphabetically earlier than src/supabase, should still sort AFTER priority dirs)
    await fs.mkdir(path.join(tmp, 'aaa_misc'), { recursive: true });
    // Ignored directories that MUST NOT appear
    for (const ignored of ['node_modules', 'dist', 'build', '.next', 'coverage', '.planning', 'vendor']) {
      await fs.mkdir(path.join(tmp, ignored), { recursive: true });
      await fs.writeFile(
        path.join(tmp, ignored, 'leaked.js'),
        `export function leakedFrom_${ignored.replace(/\W/g, '_')}() {}\n`,
        'utf8',
      );
    }

    await fs.writeFile(
      path.join(tmp, 'src', 'services', 'auth.ts'),
      'export function verifySession() {}\nexport class TenantGuard {}\n',
      'utf8',
    );
    // Test file inside src/ must also be skipped
    await fs.writeFile(
      path.join(tmp, 'src', 'services', 'auth.test.ts'),
      'export function testOnlyHelper() {}\n',
      'utf8',
    );
    await fs.writeFile(
      path.join(tmp, 'supabase', 'migrations', '001_init.sql'),
      'CREATE TABLE public.tenants (id uuid);\nCREATE OR REPLACE FUNCTION public.claim_job() RETURNS void AS $$ $$ LANGUAGE sql;\n',
      'utf8',
    );
    await fs.writeFile(
      path.join(tmp, 'aaa_misc', 'extra.py'),
      'def misc_script_fn():\n    return 1\n',
      'utf8',
    );

    // Verify native OS path resolution AND Windows-style backslash normalization
    // (works on win32 natively and on POSIX via resolveRootDir backslash fallback)
    const nativeMap = buildCodebaseMap(tmp);
    const winStyleRoot = tmp.replace(/\//g, '\\');
    const map = buildCodebaseMap(winStyleRoot);
    assert.equal(map, nativeMap);
    assert.deepEqual(
      extractSymbols('C:\\repo.with.dots\\src\\services\\auth.ts', 'export function winPathFn() {}\n'),
      ['winPathFn'],
    );

    assert.ok(
      map.startsWith('Codebase map (reuse existing modules before creating new files):\n'),
      `unexpected header: ${map.slice(0, 100)}`,
    );
    assert.ok(!map.includes('\\'), `map must use POSIX forward slashes only: ${map}`);
    assert.match(map, /src\/services\/: verifySession, TenantGuard/);
    assert.match(map, /supabase\/migrations\/: tenants, claim_job/);
    assert.match(map, /aaa_misc\/: misc_script_fn/);

    // Verify priority ordering: src/services and supabase/migrations appear BEFORE aaa_misc
    const idxSrc = map.indexOf('src/services/:');
    const idxSupa = map.indexOf('supabase/migrations/:');
    const idxMisc = map.indexOf('aaa_misc/:');
    assert.ok(idxSrc < idxSupa && idxSupa < idxMisc, `expected src < supabase < aaa_misc, got ${idxSrc}, ${idxSupa}, ${idxMisc}`);

    // Verify ignored dirs & test files never leak
    assert.ok(!map.includes('leakedFrom_'), 'ignored directories must be excluded');
    assert.ok(!map.includes('testOnlyHelper'), '*.test.ts files must be excluded');
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

// --- 3. codebase-map.cjs: git ls-files mode + 250-file cap + ~3200-char budget ---

test('codebase-map — enforces strict char budget and 250-file cap', async () => {
  assert.equal(MAX_FILES, 250);
  assert.equal(DEFAULT_MAX_CHARS, 3200);

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'kit-ponytail-budget-'));
  try {
    // Generate 45 folders so unfiltered output would easily exceed 3200 chars,
    // plus >250 total files to exercise MAX_FILES capping.
    for (let d = 0; d < 45; d++) {
      const dirName = d < 5 ? path.join('src', `mod_${String(d).padStart(2, '0')}`) : `folder_${String(d).padStart(2, '0')}`;
      const absDir = path.join(tmp, dirName);
      await fs.mkdir(absDir, { recursive: true });
      for (let f = 0; f < 7; f++) {
        await fs.writeFile(
          path.join(absDir, `file_${f}.js`),
          `export function exportedSymbol_${d}_${f}_withDescriptiveName() {}\n`,
          'utf8',
        );
      }
    }

    const defaultMap = buildCodebaseMap(tmp);
    assert.ok(defaultMap.length > 0);
    assert.ok(
      defaultMap.length <= DEFAULT_MAX_CHARS,
      `expected map length <= ${DEFAULT_MAX_CHARS}, got ${defaultMap.length}`,
    );
    assert.match(defaultMap, /src\/mod_00\/:/, 'priority src/ dirs must survive 250-file cap and budget');
    assert.match(defaultMap, /\(\+\d+ more folders omitted\)$/, 'expected omitted-folders footer when truncated');

    // Tight custom budget via opts and via env var
    const tightMap = buildCodebaseMap(tmp, { maxChars: 260 });
    assert.ok(tightMap.length <= 260, `expected <= 260 chars, got ${tightMap.length}`);
    assert.ok(tightMap.startsWith('Codebase map (reuse existing modules before creating new files):'));

    // CLI execution with KIT_MCP_MAP_CHARS env override
    const cliRes = runNodeScript(CODEBASE_MAP_PATH, {
      args: [tmp],
      env: { KIT_MCP_MAP_CHARS: '400' },
      input: '',
    });
    assert.equal(cliRes.code, 0);
    assert.ok(cliRes.stdout.trim().length <= 400);
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

test('codebase-map — uses git ls-files in git repos and fails open silently on bad paths', async () => {
  // Non-existent path -> returns '' and exits 0 cleanly
  assert.equal(buildCodebaseMap(path.join(os.tmpdir(), 'definitely-missing-dir-999999')), '');
  const badCli = runNodeScript(CODEBASE_MAP_PATH, {
    args: [path.join(os.tmpdir(), 'definitely-missing-dir-999999')],
    input: '',
  });
  assert.equal(badCli.code, 0);
  assert.equal(badCli.stdout, '');

  // Real temporary git repo: tracked file included, untracked gitignored file excluded
  const gitTmp = await fs.mkdtemp(path.join(os.tmpdir(), 'kit-ponytail-git-'));
  try {
    execFileSync('git', ['init'], { cwd: gitTmp, stdio: 'ignore', windowsHide: true });
    await fs.mkdir(path.join(gitTmp, 'lib'), { recursive: true });
    await fs.writeFile(path.join(gitTmp, '.gitignore'), 'ignored.js\n', 'utf8');
    await fs.writeFile(path.join(gitTmp, 'lib', 'tracked.js'), 'export function trackedHelper() {}\n', 'utf8');
    await fs.writeFile(path.join(gitTmp, 'lib', 'ignored.js'), 'export function untrackedSecret() {}\n', 'utf8');
    execFileSync('git', ['add', '.gitignore', 'lib/tracked.js'], { cwd: gitTmp, stdio: 'ignore', windowsHide: true });

    const map = buildCodebaseMap(gitTmp);
    assert.match(map, /lib\/: trackedHelper/);
    assert.ok(!map.includes('untrackedSecret'), 'git ls-files must ignore untracked files when repo has tracked files');
  } finally {
    await fs.rm(gitTmp, { recursive: true, force: true });
  }
});

// --- 4. session-activate.cjs (SessionStart) ----------------------------------

test('session-activate — emits SessionStart JSON with engineering discipline + codebase map', async () => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'kit-session-activate-'));
  try {
    await fs.mkdir(path.join(tmp, 'src'), { recursive: true });
    await fs.writeFile(path.join(tmp, 'src', 'billing.ts'), 'export function chargeTenant() {}\n', 'utf8');

    const t0 = Date.now();
    const res = runNodeScript(SESSION_ACTIVATE_PATH, {
      cwd: tmp,
      input: JSON.stringify({ cwd: tmp, source: 'startup' }),
      env: { KIT_MCP_NO_ACTIVATE: '', KIT_MCP_NO_MAP: '' },
    });
    const elapsed = Date.now() - t0;

    assert.equal(res.code, 0, `stderr: ${res.stderr}`);
    assert.ok(elapsed < 4000, `SessionStart hook took too long: ${elapsed}ms`);

    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.hookSpecificOutput.hookEventName, 'SessionStart');
    const ctx = parsed.hookSpecificOutput.additionalContext;
    assert.match(ctx, /Smallest complete change/i);
    assert.match(ctx, /Reuse existing codebase first/i);
    assert.match(ctx, /RLS/);
    assert.match(ctx, /cost_tier/);
    assert.match(ctx, /Codebase map \(reuse existing modules before creating new files\):/);
    assert.match(ctx, /src\/: chargeTenant/);

    // KIT_MCP_NO_MAP=1 skips codebase map but keeps discipline rules
    const noMapRes = runNodeScript(SESSION_ACTIVATE_PATH, {
      cwd: tmp,
      input: '\uFEFFnot-valid-json', // also tests BOM + malformed stdin soft-fail recovery
      env: { KIT_MCP_NO_ACTIVATE: '', KIT_MCP_NO_MAP: '1' },
    });
    assert.equal(noMapRes.code, 0);
    const noMapParsed = JSON.parse(noMapRes.stdout);
    assert.equal(noMapParsed.hookSpecificOutput.hookEventName, 'SessionStart');
    assert.ok(!noMapParsed.hookSpecificOutput.additionalContext.includes('Codebase map'));
    assert.match(noMapParsed.hookSpecificOutput.additionalContext, /Smallest complete change/i);

    // KIT_MCP_NO_ACTIVATE=1 and PRUMO_NO_ACTIVATE=1 skip activation completely
    const disabledRes = runNodeScript(SESSION_ACTIVATE_PATH, {
      cwd: tmp,
      env: { KIT_MCP_NO_ACTIVATE: '1' },
    });
    assert.equal(disabledRes.code, 0);
    assert.equal(disabledRes.stdout, '');

    const prumoDisabledRes = runNodeScript(SESSION_ACTIVATE_PATH, {
      cwd: tmp,
      env: { KIT_MCP_NO_ACTIVATE: '', PRUMO_NO_ACTIVATE: '1' },
    });
    assert.equal(prumoDisabledRes.code, 0);
    assert.equal(prumoDisabledRes.stdout, '');

    // Pure helper verification
    assert.ok(!buildSessionContext(tmp, { KIT_MCP_NO_MAP: '1' }).includes('Codebase map'));
    assert.ok(!buildSessionContext(tmp, { PRUMO_NO_MAP: '1' }).includes('Codebase map'));
  } finally {
    await fs.rm(tmp, { recursive: true, force: true });
  }
});

// --- 5. subagent-guard.cjs (SubagentStart) -----------------------------------

test('subagent-guard — emits SubagentStart JSON with scope, reuse, RLS & concise output invariants', () => {
  const res = runNodeScript(SUBAGENT_GUARD_PATH, {
    input: JSON.stringify({ agent_type: 'executor', session_id: 'sub-1' }),
    env: { KIT_MCP_NO_SUBAGENT_GUARD: '' },
  });
  assert.equal(res.code, 0, `stderr: ${res.stderr}`);

  const parsed = JSON.parse(res.stdout);
  assert.equal(parsed.hookSpecificOutput.hookEventName, 'SubagentStart');
  const ctx = parsed.hookSpecificOutput.additionalContext;
  assert.equal(ctx, SUBAGENT_GUARD_CONTEXT);
  assert.match(ctx, /Stay strictly within assigned scope/i);
  assert.match(ctx, /Reuse existing helpers/i);
  assert.match(ctx, /RLS/);
  assert.match(ctx, /concise and actionable/i);

  // Malformed stdin still soft-fails open with valid SubagentStart envelope
  const badStdin = runNodeScript(SUBAGENT_GUARD_PATH, {
    input: '{broken-json',
    env: { KIT_MCP_NO_SUBAGENT_GUARD: '' },
  });
  assert.equal(badStdin.code, 0);
  assert.equal(JSON.parse(badStdin.stdout).hookSpecificOutput.hookEventName, 'SubagentStart');

  // KIT_MCP_NO_SUBAGENT_GUARD=1 disables output cleanly
  const disabled = runNodeScript(SUBAGENT_GUARD_PATH, {
    env: { KIT_MCP_NO_SUBAGENT_GUARD: '1' },
  });
  assert.equal(disabled.code, 0);
  assert.equal(disabled.stdout, '');
});

// --- 6. kit/hooks/hooks.json manifest validity & Windows CLAUDE_PLUGIN_ROOT E2E ---

test('hooks.json — valid Claude Code / Codex schema and executes cleanly with Windows backslashes in CLAUDE_PLUGIN_ROOT', async () => {
  const raw = await fs.readFile(HOOKS_JSON_PATH, 'utf8');
  const manifest = JSON.parse(raw);

  assert.ok(manifest && typeof manifest.hooks === 'object', 'hooks.json must declare top-level "hooks" object');

  const expectedWiring = [
    ['SessionStart', 'kit/hooks/session-activate.cjs'],
    ['SubagentStart', 'kit/hooks/subagent-guard.cjs'],
    ['UserPromptSubmit', 'kit/hooks/kit-router.cjs'],
  ];

  const windowsPluginRoot = REPO_ROOT.replace(/\//g, '\\');

  for (const [eventName, relTarget] of expectedWiring) {
    const groups = manifest.hooks[eventName];
    assert.ok(Array.isArray(groups) && groups.length > 0, `missing event ${eventName} in hooks.json`);
    const hookEntry = groups[0].hooks?.[0];
    assert.ok(hookEntry, `${eventName} must contain a hook command entry`);
    assert.equal(hookEntry.type, 'command');
    assert.ok(hookEntry.command.includes('CLAUDE_PLUGIN_ROOT'), `${eventName} command must use CLAUDE_PLUGIN_ROOT`);
    assert.ok(
      hookEntry.command.includes('String.fromCharCode(92)'),
      `${eventName} command must normalize Windows backslashes via String.fromCharCode(92)`,
    );
    assert.ok(hookEntry.command.includes(relTarget), `${eventName} must wire ${relTarget}`);

    // Confirm referenced script exists on disk
    await fs.access(path.join(REPO_ROOT, relTarget));

    // Execute the exact command string (replacing leading `node ` with `process.execPath`)
    // while passing a Windows-backslash CLAUDE_PLUGIN_ROOT to prove cross-platform execution.
    const evalMatch = hookEntry.command.match(/^node -e "(.+)"$/);
    assert.ok(evalMatch, `unexpected command format: ${hookEntry.command}`);
    const inlineJs = evalMatch[1].replace(/\\"/g, '"');

    const stdinPayload =
      eventName === 'UserPromptSubmit'
        ? JSON.stringify({ prompt: 'preciso configurar rls no supabase' })
        : JSON.stringify({ cwd: REPO_ROOT });

    const execRes = spawnSync(process.execPath, ['-e', inlineJs], {
      cwd: os.tmpdir(), // intentionally NOT REPO_ROOT so CLAUDE_PLUGIN_ROOT resolution is proven!
      input: stdinPayload,
      encoding: 'utf8',
      env: {
        ...process.env,
        CLAUDE_PLUGIN_ROOT: windowsPluginRoot,
        KIT_MCP_NO_ACTIVATE: '',
        KIT_MCP_NO_MAP: '1',
        KIT_MCP_NO_SUBAGENT_GUARD: '',
        KIT_MCP_NO_ROUTER: '',
      },
      timeout: 8000,
      windowsHide: true,
    });

    assert.equal(execRes.status, 0, `${eventName} failed with stderr: ${execRes.stderr}`);
    const out = JSON.parse(execRes.stdout);
    assert.equal(out.hookSpecificOutput.hookEventName, eventName);
    assert.ok(out.hookSpecificOutput.additionalContext.length > 20);
  }
});
