#!/usr/bin/env node
// hook-version: 1.46.0
// SEC-13-05: flush-before-exit category = A (stdout.write + callback exit)
// SessionStart lifecycle hook (Claude Code & Codex compatible):
//   1. Emits concise engineering discipline into SessionStart additionalContext.
//   2. Appends zero-LLM codebase map within a strict 2.5s budget (unless KIT_MCP_NO_MAP=1).
//   3. Soft-fails (exit 0) on any error; skips completely if KIT_MCP_NO_ACTIVATE=1.

'use strict';

const { buildCodebaseMap } = require('./codebase-map.cjs');

const MAP_BUDGET_MS = 2500;

const DISCIPLINE_CONTEXT = [
  'Engineering discipline (active session invariants):',
  '- Smallest complete change: solve the full task with the minimum new code; skip unrequested abstractions, wrappers, options, and speculative boilerplate. Update affected callers, tests, and fixtures; add a focused test or assert check for non-trivial logic, and mark deliberate trade-offs with `shortcut: <limit>, <when to upgrade>`.',
  '- Reuse existing codebase first: inspect existing modules, helpers, services, and conventions before creating new files; prefer house utilities and stdlib over new dependencies.',
  '- Never cut safety boundaries: preserve trust-boundary validation, RLS / tenant isolation, auth checks, secret redaction, and error handling that prevents data loss.',
  '- Cost-aware orchestration: check agent/skill `cost_tier` (`leve` | `medio` | `pesado`) before heavy `Task()` fan-out; resolve trivial 1-step edits inline.',
].join('\n');

function isFlagOn(val) {
  return val === '1' || val === 'true';
}

function buildSessionContext(cwd = process.cwd(), env = process.env) {
  if (isFlagOn(env.PRUMO_NO_MAP) || isFlagOn(env.KIT_MCP_NO_MAP)) {
    return DISCIPLINE_CONTEXT;
  }
  let map = '';
  try {
    map = buildCodebaseMap(cwd, { timeoutMs: MAP_BUDGET_MS });
  } catch {
    map = '';
  }
  return map ? `${DISCIPLINE_CONTEXT}\n\n${map}` : DISCIPLINE_CONTEXT;
}

function buildHookEnvelope(additionalContext) {
  return {
    hookSpecificOutput: {
      hookEventName: 'SessionStart',
      additionalContext,
    },
  };
}

function runSessionActivate() {
  try {
    if (isFlagOn(process.env.PRUMO_NO_ACTIVATE) || isFlagOn(process.env.KIT_MCP_NO_ACTIVATE)) {
      process.exit(0);
    }

    process.stdout.on('error', () => process.exit(0));

    let input = '';
    let finished = false;

    const finish = () => {
      if (finished) return;
      finished = true;
      try {
        let cwd = process.cwd();
        if (input) {
          try {
            const parsed = JSON.parse(input.replace(/^\uFEFF/, ''));
            if (parsed && typeof parsed.cwd === 'string' && parsed.cwd.trim()) {
              cwd = parsed.cwd.trim();
            }
          } catch {
            // Unparseable or empty stdin — keep process.cwd().
          }
        }
        const additionalContext = buildSessionContext(cwd, process.env);
        const payload = JSON.stringify(buildHookEnvelope(additionalContext));
        process.stdout.write(payload, () => process.exit(0));
      } catch {
        process.exit(0);
      }
    };

    if (process.stdin.isTTY) {
      finish();
      return;
    }

    const stdinFallback = setTimeout(() => finish(), 250);
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', (chunk) => { input += chunk; });
    process.stdin.on('end', () => {
      clearTimeout(stdinFallback);
      finish();
    });
    process.stdin.on('error', () => {
      clearTimeout(stdinFallback);
      finish();
    });
  } catch {
    process.exit(0);
  }
}

module.exports = {
  DISCIPLINE_CONTEXT,
  MAP_BUDGET_MS,
  buildSessionContext,
  buildHookEnvelope,
  runSessionActivate,
};

// Run both when invoked directly (`node session-activate.cjs`) and via
// `node -e "require(...)"` in hooks.json (where process.argv[1] is undefined).
if (require.main === module || !process.argv[1]) {
  runSessionActivate();
}
