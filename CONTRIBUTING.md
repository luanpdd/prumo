# Contributing to Prumo

Thanks for helping keep AI coding agents plumb. Here is what gets merged, how the catalog is structured, and the gates every pull request must pass.

---

## Ground Rules

1. **Runtime dependency budget is `<= 6` total (`REQ INFRA-17-01`).** `dependencies` (`@modelcontextprotocol/sdk`, `commander`, `picocolors`) plus `optionalDependencies` (`@inquirer/prompts`, `chokidar`, `open`) cannot exceed `6`. CI fails immediately if a PR adds a 7th package. Prefer Node.js `>= 20` built-ins (`node:fs`, `node:crypto`, `node:http`, `node:test`).
2. **Lifecycle hooks (`kit/hooks/*.cjs`) have zero external dependencies** and must soft-fail (`process.exit(0)`) on any error so a hook failure never blocks a user's IDE session.
3. **Zero `stdout` writes in sidecar/UI code (`REQ SEC-04`).** MCP speaks JSON-RPC over `stdio`. Never use `console.log` or `process.stdout.write` inside `src/ui/` or `src/mcp-server/` — write diagnostics to `stderr` or `~/.kit-mcp/logs/`.
4. **100% backwards compatibility.** Do not break `kit` / `kit-mcp` CLI aliases, `KIT_MCP_*` environment variables, `.kit-mcp-*` lockfiles/markers, or existing MCP tool names (`docs/BRAND.md`).
5. **Honesty boundary on benchmarks.** Every metric in `benchmarks/` and `README.md` must come from deterministic execution (`node benchmarks/run-eval.mjs`), never fabricated LLM pass rates.

---

## Local Setup & Verification

Requirements: **Node.js `>= 20`** and **npm**.

```bash
git clone https://github.com/luanpdd/prumo.git
cd prumo
npm ci
```

Before opening any PR, run the full local gate suite:

```bash
# 1. Unit & integration tests
npm test
npm run test:integration

# 2. Frontmatter & tool description budgets
npm run gate:frontmatter
node scripts/check-tool-descriptions.mjs

# 3. Regenerate version/pack/manifest/README counts & verify brand consistency
node scripts/regen-version.js
node scripts/regen-pack-registry.js
node scripts/regen-manifest.js
node scripts/update-readme-counts.js
node scripts/check-brand-consistency.mjs

# 4. Verify benchmark suite still runs cleanly (dry-run)
node benchmarks/run-eval.mjs --no-write
```

---

## Adding or Editing Catalog Resources (`kit/`)

All catalog items live under `kit/` as Markdown files with strict YAML frontmatter enforced by [`scripts/check-resource-frontmatter.mjs`](scripts/check-resource-frontmatter.mjs) (`288/288` pass required in CI).

### Frontmatter Invariants (Mandatory)

| Rule | Applies To | Constraint |
|---|---|---|
| `description` length | `agents`, `skills`, `commands` | `<= 200` characters **AND** `<= 200` UTF-8 bytes |
| No mid-sentence truncation | `agents`, `skills`, `commands` | Zero `…` (`U+2026` ellipsis) allowed in `description` |
| YAML-safe colons | `agents`, `skills`, `commands` | Unquoted `description` must **never** contain `: ` (colon + space) — use ` — ` (em-dash) or wrap the string in double quotes |
| `cost_tier` | `agents`, `skills` | Required; must be `leve`, `medio`, or `pesado` |
| `tools` | `agents` | Optional; every tool must be a valid built-in (`Read`, `Write`, `Edit`, `Bash`, `Glob`, `Grep`, `Task`, `WebSearch`, `WebFetch`, `AskUserQuestion`, `TodoWrite`, `SlashCommand`, `ExitPlanMode`, `NotebookEdit`, `BashOutput`, `KillShell`) or `mcp__*` |

### 1. Adding a Skill (`kit/skills/<slug>/SKILL.md`)

1. Create `kit/skills/<kebab-slug>/SKILL.md`:
   ```markdown
   ---
   name: my-canonical-skill
   description: Delivers concrete pattern X with Y invariants — use when designing or auditing Z.
   cost_tier: leve
   ---

   # My Canonical Skill
   ...
   ```
2. Assign the skill to its owning Content Pack in `kit/packs/<pack-id>/pack.json` under `resources.skills`.
3. Include concrete, runnable code/SQL snippets, explicit anti-patterns, and verification criteria (`gates/skill-must-include.md`).
4. Run `npm run gate:frontmatter && node scripts/regen-pack-registry.js && node scripts/regen-manifest.js && node scripts/update-readme-counts.js`.

### 2. Adding an Agent (`kit/agents/<slug>.md`)

1. Create `kit/agents/<kebab-slug>.md`:
   ```markdown
   ---
   name: my-specialist-agent
   description: Audits X and produces structured findings — invoke before shipping Y.
   cost_tier: medio
   tier: specialized
   tools: Read, Grep, Glob, Bash
   ---
   ```
2. Avoid recursive self-dispatch (`gates/agent-no-recursive-dispatch.md`) and follow cooperative handoff verdicts (`GO` / `STRENGTHEN` / `REWRITE com confirmação`).
3. Register the agent in `kit/packs/<pack-id>/pack.json` under `resources.agents`, then run the regeneration scripts above.

### 3. Adding a Workflow Gate (`gates/<slug>.md`)

Gates live in [`gates/`](gates/) and guard workflow transitions (`pre-plan`, `pre-execute`, `pre-verify`, `post-verify`, or `any`):

```markdown
---
id: my-check
stage: pre-verify
blocking: true
description: Verify invariant X before phase sign-off.
---

# My Check Gate

## Check
```bash
# deterministic non-destructive check exiting 0 on pass, 1 on failure
```

## Verdict
- **passed** — proceed
- **block** — fix violation before continuing
```

Run `node scripts/update-readme-counts.js` after adding a gate so the `AUTOGEN-COUNTS` block in `README.md` updates automatically.

---

## Adding Support for a New IDE / Agent Host

Host layouts are declarative in [`src/core/registry.js`](src/core/registry.js):

1. Add the target entry to `TARGETS` in `src/core/registry.js` (`stateDir`, `rules`, `agents`, `commands`, `skills`, `workflows`, `mcpConfig`).
2. Add or update unit/integration coverage in `test/unit/` and `test/integration/`.
3. Document installation and trade-offs in [`INSTALL.md`](INSTALL.md) and [`docs/agent-portability.md`](docs/agent-portability.md).

---

## Pull Request Checklist

- [ ] Focused scope — one logical change per PR, linked to an issue when applicable.
- [ ] `npm test` and `npm run test:integration` pass (`100%` green).
- [ ] `npm run gate:frontmatter` reports `0` violations.
- [ ] `kit/file-manifest.json`, `kit/packs/registry.json`, and `README.md` counts are regenerated (`git diff` clean after running regen scripts).
- [ ] No real secrets, personal UUIDs (`gates/no-personal-uuid.md`), or absolute workstation paths committed.

---

## Security Issues

Found a security vulnerability? Do not open a public PR or issue — follow [`SECURITY.md`](SECURITY.md) for private disclosure.
