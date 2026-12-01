# Security Policy

Prumo runs inside developer workstations and AI coding agents. Because an MCP server and lifecycle hooks sit directly inside your IDE's trust boundary, security is enforced by code and CI gates rather than convention.

---

## Supported Versions & Official Sources

| Version | Supported | Notes |
|---|---|---|
| `1.47.x` (latest `1.x`) | Yes | Active development and security patches |
| `< 1.47.0` | Upgrade to latest `1.x` | Backwards-compatible drop-in upgrade |

Only install Prumo from official sources:

- **npm:** `@luanpdd/prumo` (and backwards-compatible `@luanpdd/kit-mcp`)
- **GitHub:** [`luanpdd/prumo`](https://github.com/luanpdd/prumo)

Prumo is pure Node.js (`>= 20`) plus Markdown, JSON, and SVG files. **It never ships `.exe`, `.dll`, `.so`, `.dylib`, or `.node` native binaries.** Any distribution containing compiled binaries is unauthorized.

---

## Reporting a Vulnerability

**Please do not report security vulnerabilities through public GitHub issues, discussions, or pull requests.**

Report vulnerabilities privately via **[GitHub Private Vulnerability Reporting](https://github.com/luanpdd/prumo/security/advisories/new)**.

When reporting, include:

1. **Affected version** (`prumo --version` / `package.json` version) and host IDE/CLI (Claude Code, Cursor, Codex, etc.).
2. **Reproduction steps** or a minimal proof-of-concept (MCP JSON-RPC payload, CLI invocation, or hook input).
3. **Impact** — what boundary is crossed (e.g., workspace escape, secret leakage, arbitrary command execution, DNS rebinding / CSRF against the local UI sidecar, manifest bypass).
4. **Suggested fix**, if you already have one in mind.

### Response Targets

| Stage | Target |
|---|---|
| Initial acknowledgment | Within **48 hours** |
| Triage & severity classification | Within **5 business days** |
| Patch release & coordinated advisory | Within **14–30 days** (faster for critical issues) |

We credit reporters in the GitHub Security Advisory unless anonymity is requested.

---

## Runtime Security Model

Prumo enforces eight defense-in-depth controls across its MCP server, CLI, sync engine, lifecycle hooks, and optional localhost UI sidecar:

### 1. Zero-Stdout Frame Discipline (`REQ SEC-04`)

The MCP server communicates over `stdio` JSON-RPC. Any non-protocol write to `stdout` corrupts framing or creates an injection surface. All operational diagnostics write strictly to `stderr` or `~/.kit-mcp/logs/`. CI enforces `grep -rn 'console\.log\|process\.stdout\.write' src/ui/` on every push and pull request.

### 2. SHA-256 Kit Manifest Verification (`SEC-14-05`)

Before `sync` projects any agent, command, skill, or hook into a workspace, `verifyManifest()` (`src/core/manifest-verify.js`) computes CRLF-normalized SHA-256 digests of `kit/**` against `kit/file-manifest.json`. If any bundled prompt or script is modified or missing, `syncTo()` aborts before writing a single byte. Bypassing verification requires setting `KIT_MCP_SKIP_MANIFEST_CHECK=1` explicitly in local development, which emits a `stderr` warning.

### 3. Centralized Secret & Path Redaction (`SEC-14-06`)

All MCP error envelopes, failure reflections, and recorded replays pass through `redactSecrets()` and `sanitizeMcpError()` (`src/core/error-redaction.js`) before serialization:

- Redacts Anthropic (`sk-ant-*`) and OpenAI (`sk-*`) API keys, `x-api-key` headers, and `Bearer` tokens.
- Redacts user-identifying absolute paths (`C:\...`, `/Users/...`, `/home/...`, `/root/...`).
- Keeps full stack traces on local `stderr` only; JSON-RPC clients receive `{ error, code }` without stack frames.

### 4. Git-Workspace Boundary Guard (`SEC-14-03`)

Every disk-mutating MCP tool (`sync`, `reverse-sync`, `auto-install`, `pack add`, `pack remove`) validates `projectRoot` through `validateProjectRoot()` (`src/core/path-safety.js`). It resolves `..` traversal segments, rejects unreachable UNC network shares (`\\evil-host\share`), requires an existing directory, and verifies an ancestor `.git` directory or worktree marker before writing.

### 5. No Shell Execution Over MCP (`SEC-13-01`)

Workflow gates (`gates/*.md`) may contain shell snippets. Executing gates over the MCP transport (`gates` with `action=run`) is **unconditionally blocked** in `src/mcp-server/index.js`. Gates can only be executed from an interactive terminal via `prumo gates run <id>` (or `kit gates run <id>`) with explicit user confirmation.

### 6. Hardened Localhost UI Sidecar (`REQ SEC-01/02`, `SEC-14-01/02`)

When enabled, the optional progress viewer (`src/ui/server.js`) applies strict local isolation:

- **Loopback-only bind:** Listens exclusively on `127.0.0.1` (never `0.0.0.0`). Opt out completely with `KIT_MCP_NO_UI=1` (or `PRUMO_NO_UI=1`).
- **DNS-rebinding & CSRF defense:** Validates the `Host` header against `127.0.0.1:<port>` / `localhost:<port>` on every request and enforces same-origin `Origin` checks on `POST /publish` and `POST /shutdown`.
- **Constant-time token auth:** Protected routes require a per-process ephemeral `Bearer` token verified via constant-time comparison (`timingSafeEqual`).
- **Hash-pinned CSP:** Serves static HTML with `default-src 'self'; connect-src 'self'; frame-ancestors 'none'` and a boot-computed `'sha256-...'` digest for its inline `<script>` (no `'unsafe-inline'` in `script-src`).

### 7. Strict Supply-Chain Budget (`REQ INFRA-17-01`)

- **Hard cap of `<= 6` runtime dependencies** enforced in CI (`3` required: `@modelcontextprotocol/sdk`, `commander`, `picocolors`; `3` optional: `@inquirer/prompts`, `chokidar`, `open`).
- **Zero-dependency lifecycle hooks:** `kit/hooks/*.cjs` use only Node.js built-ins, enforce tight execution timeouts, and fail open (`process.exit(0)`) so a hook error never blocks your IDE.
- **Automated CVE & lockfile gates:** CI runs `npm ci` (`SEC-13-03`) and `npm audit --omit=dev --audit-level=high` (`SEC-04`) on every commit.

### 8. Non-Destructive File Ownership

`prumo sync remove` and `prumo pack remove` check for generated reference markers (`kit-mcp:reference`) before deleting files. Hand-edited files, user-authored hooks, and shared workspace rule files (`CLAUDE.md`, `AGENTS.md`, `.github/copilot-instructions.md`) are never deleted by uninstall routines.
