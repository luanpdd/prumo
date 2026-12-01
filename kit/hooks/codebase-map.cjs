#!/usr/bin/env node
// hook-version: 1.46.0
// SEC-13-05: flush-before-exit category = A (stdout.write + callback exit on CLI path)
// Zero-LLM codebase map: scans up to 250 tracked source files via `git ls-files`
// (with fast directory-walk fallback) and extracts top-level exported symbols
// per folder inside a strict ~3200-char budget so agents reuse existing modules
// before creating new files.

'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const HEADER = 'Codebase map (reuse existing modules before creating new files):';
const MAX_FILES = 250;
const DEFAULT_MAX_CHARS = 3200;
const DEFAULT_TIMEOUT_MS = 2500;
const GIT_MAX_BUFFER = 64 * 1024 * 1024; // 64 MiB
const MAX_FILE_READ_BYTES = 65536; // 64 KiB head read per file

const SKIP_DIRS = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  '.next',
  'coverage',
  '.planning',
  'vendor',
  '__pycache__',
  '.venv',
  'venv',
  'target',
  'out',
  'test',
  'tests',
  '__tests__',
  'fixtures',
]);

const PRIORITY_DIRS = [
  'src',
  'lib',
  'core',
  'utils',
  'services',
  'components',
  'hooks',
  'supabase',
  'app',
  'server',
  'api',
];
const PRIORITY_RANK = new Map(PRIORITY_DIRS.map((d, idx) => [d, idx]));

const EXT_TO_LANG = {
  '.js': 'js',
  '.mjs': 'js',
  '.cjs': 'js',
  '.ts': 'js',
  '.tsx': 'js',
  '.jsx': 'js',
  '.py': 'py',
  '.go': 'go',
  '.rs': 'rs',
  '.sql': 'sql',
};

const SKIP_FILE_RE = /(?:^|\/)(?:test_[^/]+|[^/]+(?:\.test|\.spec|_test|_spec|\.min|\.gen|\.d)\.[A-Za-z0-9]+)$/i;
const IDENT_RE = /^[A-Za-z_$][\w$]*$/;
const JS_KEYWORDS = new Set([
  'default', 'return', 'const', 'let', 'var', 'function', 'class', 'async',
  'await', 'if', 'else', 'for', 'while', 'switch', 'case', 'try', 'catch',
  'new', 'typeof', 'void', 'delete', 'in', 'of', 'true', 'false', 'null',
]);
const SQL_STOPWORDS = new Set([
  'if', 'temp', 'temporary', 'unlogged', 'unique', 'index', 'trigger',
  'policy', 'extension', 'schema', 'type', 'domain', 'role', 'sequence',
]);

function normalizeRelPath(rel) {
  return String(rel || '').replace(/\\/g, '/').replace(/^\.\//, '');
}

function isEligibleSourceFile(rel) {
  if (!rel || rel.includes('\0') || rel.includes('\n') || rel.includes('\r')) return false;
  const parts = rel.split('/');
  for (let i = 0; i < parts.length - 1; i++) {
    const seg = parts[i];
    if (!seg || seg === '..' || SKIP_DIRS.has(seg) || seg.startsWith('.')) return false;
  }
  const base = parts[parts.length - 1];
  if (!base || base.startsWith('.')) return false;
  if (SKIP_FILE_RE.test(rel)) return false;
  const ext = path.posix.extname(base).toLowerCase();
  return Object.prototype.hasOwnProperty.call(EXT_TO_LANG, ext);
}

function directoryPriority(rel) {
  const parts = rel.split('/');
  // Check directory segments (exclude filename at parts.length - 1).
  let best = 999;
  for (let i = 0; i < parts.length - 1; i++) {
    const rank = PRIORITY_RANK.get(parts[i].toLowerCase());
    if (rank !== undefined && rank < best) best = rank;
  }
  return best;
}

function walkFallback(root, deadline, maxRawEntries = 2500) {
  const out = [];
  function walk(absDir, relPrefix, depth) {
    if (depth > 8 || out.length >= maxRawEntries || Date.now() >= deadline) return;
    let entries;
    try {
      entries = fs.readdirSync(absDir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const ent of entries) {
      if (out.length >= maxRawEntries || Date.now() >= deadline) return;
      const name = ent.name;
      if (!name || SKIP_DIRS.has(name) || name.startsWith('.')) continue;
      const rel = relPrefix ? `${relPrefix}/${name}` : name;
      const full = path.join(absDir, name);
      if (ent.isDirectory()) {
        walk(full, rel, depth + 1);
      } else if (ent.isFile()) {
        out.push(rel);
      }
    }
  }
  walk(root, '', 0);
  return out;
}

function hasGitMarker(startDir) {
  let cur = startDir;
  while (true) {
    if (fs.existsSync(path.join(cur, '.git'))) return true;
    const parent = path.dirname(cur);
    if (parent === cur) return false;
    cur = parent;
  }
}

function listCandidateFiles(root, deadline, timeoutMs) {
  if (hasGitMarker(root)) {
    const gitTimeout = Math.max(100, Math.min(DEFAULT_TIMEOUT_MS, timeoutMs, deadline - Date.now()));
    try {
      const stdout = execFileSync('git', ['ls-files'], {
        cwd: root,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: gitTimeout,
        maxBuffer: GIT_MAX_BUFFER,
        windowsHide: true,
      });
      const tracked = stdout.split(/\r?\n/).map(normalizeRelPath).filter(Boolean);
      if (tracked.length > 0) return tracked;
    } catch {
      // git unavailable, broken .git, or timed out — fall back to bounded fs walk.
    }
  }
  return walkFallback(root, deadline);
}

function readHeadSync(absPath, maxBytes) {
  let fd;
  try {
    const st = fs.lstatSync(absPath);
    if (!st.isFile() || st.size === 0) return '';
    const toRead = Math.min(st.size, maxBytes);
    fd = fs.openSync(absPath, 'r');
    const buf = Buffer.allocUnsafe(toRead);
    const bytesRead = fs.readSync(fd, buf, 0, toRead, 0);
    return buf.subarray(0, bytesRead).toString('utf8');
  } catch {
    return '';
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
  }
}

function pushUnique(list, seen, rawName) {
  const name = String(rawName || '').trim();
  if (!name || name.startsWith('_') || seen.has(name)) return;
  seen.add(name);
  list.push(name);
}

function extractJsSymbols(text, out, seen) {
  // 1. Named ES exports: export [default] [async] [abstract] function|class|const|let|var|interface|type|enum Name
  const declRe = /^export\s+(?:default\s+)?(?:declare\s+)?(?:abstract\s+)?(?:async\s+)?(?:function\*?|class|const|let|var|interface|type|enum)\s+([A-Za-z_$][\w$]*)/gm;
  for (const m of text.matchAll(declRe)) {
    if (!JS_KEYWORDS.has(m[1])) pushUnique(out, seen, m[1]);
  }

  // 2. Export clauses: export [type] { a, b as c, default as d }
  const clauseRe = /^export\s+(?:type\s+)?\{([^}]*)\}/gm;
  for (const m of text.matchAll(clauseRe)) {
    const cleaned = m[1].replace(/\/\/[^\r\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const part of cleaned.split(',')) {
      const spec = part.trim().replace(/^type\s+/, '');
      if (!spec) continue;
      const aliasParts = spec.split(/\s+as\s+/);
      const exported = (aliasParts.length > 1 ? aliasParts[1] : aliasParts[0]).trim();
      if (IDENT_RE.test(exported) && !JS_KEYWORDS.has(exported)) {
        pushUnique(out, seen, exported);
      }
    }
  }

  // 3. CommonJS: module.exports = function Name / class Name
  const cjsFnRe = /^\s*module\.exports\s*=\s*(?:async\s+)?(?:function\*?|class)\s+([A-Za-z_$][\w$]*)/gm;
  for (const m of text.matchAll(cjsFnRe)) {
    if (!JS_KEYWORDS.has(m[1])) pushUnique(out, seen, m[1]);
  }

  // 4. CommonJS object literal: module.exports = { a, b: fn, c() {} }
  const cjsObjRe = /^\s*module\.exports\s*=\s*\{([^}]*)\}/gm;
  for (const m of text.matchAll(cjsObjRe)) {
    const cleaned = m[1].replace(/\/\/[^\r\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const part of cleaned.split(',')) {
      const prop = part.trim().replace(/^async\s+/, '');
      if (!prop || prop.startsWith('...')) continue;
      const km = prop.match(/^([A-Za-z_$][\w$]*)(?:\s*[:(]|\s*$)/);
      if (km && !JS_KEYWORDS.has(km[1])) pushUnique(out, seen, km[1]);
    }
  }

  // 5. CommonJS property assignment: exports.foo = / module.exports.foo =
  const cjsPropRe = /^\s*(?:module\.)?exports\.([A-Za-z_$][\w$]*)\s*=/gm;
  for (const m of text.matchAll(cjsPropRe)) {
    if (m[1] !== 'exports' && !JS_KEYWORDS.has(m[1])) pushUnique(out, seen, m[1]);
  }
}

function extractPySymbols(text, out, seen) {
  const re = /^(?:async\s+def|def|class)\s+([A-Za-z]\w*)/gm;
  for (const m of text.matchAll(re)) {
    pushUnique(out, seen, m[1]);
  }
}

function extractGoSymbols(text, out, seen) {
  const fnRe = /^func\s+(?:\([^)]*\)\s*)?([A-Z]\w*)/gm;
  const typeRe = /^(?:type|var|const)\s+([A-Z]\w*)/gm;
  for (const m of text.matchAll(fnRe)) pushUnique(out, seen, m[1]);
  for (const m of text.matchAll(typeRe)) pushUnique(out, seen, m[1]);
}

function extractRsSymbols(text, out, seen) {
  const re = /^\s*pub(?:\s*\([^)]*\))?\s+(?:async\s+)?(?:unsafe\s+)?(?:const\s+)?(?:fn|struct|enum|trait|type|mod|const|static)\s+([A-Za-z]\w*)/gm;
  for (const m of text.matchAll(re)) {
    pushUnique(out, seen, m[1]);
  }
}

function extractSqlSymbols(text, out, seen) {
  const stripped = text
    .replace(/--[^\r\n]*/g, '')
    .replace(/\/\*[\s\S]*?\*\//g, '');
  const re = /\bcreate\s+(?:or\s+replace\s+)?(?:unlogged\s+)?(?:materialized\s+)?(?:function|table|view)\s+(?:if\s+not\s+exists\s+)?(?:"?[A-Za-z_][\w]*"?\s*\.\s*)?"?([A-Za-z_][\w]*)"?/gi;
  for (const m of stripped.matchAll(re)) {
    const sym = m[1];
    if (!SQL_STOPWORDS.has(sym.toLowerCase())) {
      pushUnique(out, seen, sym);
    }
  }
}

function extractSymbols(filePath, text) {
  if (!text) return [];
  const ext = path.posix.extname(normalizeRelPath(filePath)).toLowerCase();
  const lang = EXT_TO_LANG[ext];
  if (!lang) return [];
  const out = [];
  const seen = new Set();
  if (lang === 'js') extractJsSymbols(text, out, seen);
  else if (lang === 'py') extractPySymbols(text, out, seen);
  else if (lang === 'go') extractGoSymbols(text, out, seen);
  else if (lang === 'rs') extractRsSymbols(text, out, seen);
  else if (lang === 'sql') extractSqlSymbols(text, out, seen);
  return out;
}

function resolveRootDir(root) {
  const raw = String(root || process.cwd());
  const direct = path.resolve(raw);
  if (fs.existsSync(direct)) return direct;
  if (process.platform !== 'win32' && raw.includes('\\')) {
    return path.resolve(raw.replace(/\\/g, '/'));
  }
  return direct;
}

function buildCodebaseMap(root = process.cwd(), opts = {}) {
  try {
    const resolvedRoot = resolveRootDir(root);
    if (!fs.existsSync(resolvedRoot) || !fs.statSync(resolvedRoot).isDirectory()) {
      return '';
    }

    const maxChars = Math.max(
      120,
      Number(opts.maxChars || process.env.PRUMO_MAP_CHARS || process.env.KIT_MCP_MAP_CHARS || DEFAULT_MAX_CHARS) || DEFAULT_MAX_CHARS,
    );
    const maxFiles = Math.max(
      1,
      Number(opts.maxFiles || DEFAULT_MAX_FILES_FROM_ENV() || MAX_FILES) || MAX_FILES,
    );
    const timeoutMs = Math.max(
      100,
      Number(opts.timeoutMs || process.env.PRUMO_MAP_TIMEOUT_MS || process.env.KIT_MCP_MAP_TIMEOUT_MS || DEFAULT_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS,
    );
    const deadline = Date.now() + timeoutMs;

    const rawFiles = listCandidateFiles(resolvedRoot, deadline, timeoutMs);
    const selectedFiles = rawFiles
      .map(normalizeRelPath)
      .filter(isEligibleSourceFile)
      .sort((a, b) => (directoryPriority(a) - directoryPriority(b)) || a.localeCompare(b))
      .slice(0, maxFiles);

    if (selectedFiles.length === 0) return '';

    const dirs = new Map();
    for (const rel of selectedFiles) {
      if (Date.now() >= deadline) break;
      const abs = path.join(resolvedRoot, rel);
      const text = readHeadSync(abs, MAX_FILE_READ_BYTES);
      if (!text) continue;
      const names = extractSymbols(rel, text);
      if (names.length === 0) continue;
      const dir = path.posix.dirname(rel);
      let bucket = dirs.get(dir);
      if (!bucket) {
        bucket = [];
        dirs.set(dir, bucket);
      }
      bucket.push(names);
    }

    if (dirs.size === 0) return '';

    const candidateLines = [];
    for (const [dir, perFile] of dirs) {
      const perFileCap = perFile.length > 8 ? 2 : 4;
      const unique = [];
      const seen = new Set();
      for (const fileSyms of perFile) {
        for (const sym of fileSyms.slice(0, perFileCap)) {
          if (!seen.has(sym)) {
            seen.add(sym);
            unique.push(sym);
          }
        }
      }
      const shown = unique.slice(0, 24);
      const hasMore = unique.length > shown.length || perFile.some((s) => s.length > perFileCap);
      const prefix = `${dir}/: `;
      candidateLines.push(`${prefix}${shown.join(', ')}${hasMore ? ', ...' : ''}`);
    }

    const lines = [];
    let usedChars = HEADER.length;
    let omittedDirs = 0;

    for (const line of candidateLines) {
      const nextLen = usedChars + 1 + line.length;
      if (nextLen <= maxChars) {
        lines.push(line);
        usedChars = nextLen;
      } else if (lines.length === 0) {
        // Guarantee at least one truncated directory line when budget is tight.
        const avail = maxChars - HEADER.length - 1;
        if (avail > 12) {
          lines.push(line.slice(0, avail - 3) + '...');
          usedChars = HEADER.length + 1 + lines[0].length;
        }
        omittedDirs += candidateLines.length - 1;
        break;
      } else {
        omittedDirs++;
      }
    }

    if (lines.length === 0) return '';

    if (omittedDirs > 0) {
      let footer = `\n(+${omittedDirs} more folders omitted)`;
      while (lines.length > 1 && usedChars + footer.length > maxChars) {
        const popped = lines.pop();
        usedChars -= (1 + popped.length);
        omittedDirs++;
        footer = `\n(+${omittedDirs} more folders omitted)`;
      }
      if (usedChars + footer.length <= maxChars) {
        return `${HEADER}\n${lines.join('\n')}${footer}`;
      }
    }

    return `${HEADER}\n${lines.join('\n')}`;
  } catch {
    return '';
  }
}

function DEFAULT_MAX_FILES_FROM_ENV() {
  return process.env.KIT_MCP_MAP_MAX_FILES ? Number(process.env.KIT_MCP_MAP_MAX_FILES) : 0;
}

module.exports = {
  buildCodebaseMap,
  extractSymbols,
  MAX_FILES,
  DEFAULT_MAX_CHARS,
};

if (require.main === module) {
  try {
    process.stdout.on('error', () => process.exit(0));
    const map = buildCodebaseMap(process.argv[2] || process.cwd());
    if (map) {
      process.stdout.write(map + '\n', () => process.exit(0));
    } else {
      process.exit(0);
    }
  } catch {
    process.exit(0);
  }
}
