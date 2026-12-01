<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
    <img src="assets/logo.svg" width="260" alt="Prumo — Ele solta o prumo. Nada entorta. Produção aguenta.">
  </picture>
</p>

<h1 align="center">Prumo</h1>

<p align="center">
  <em>Ele solta o prumo. Nada entorta. Produção aguenta.</em>
</p>

<p align="center">
  <a href="https://www.npmjs.com/package/@luanpdd/prumo"><img src="https://img.shields.io/npm/v/@luanpdd/prumo?style=flat-square&color=14171F&label=npm" alt="npm"></a>
  <a href="https://github.com/luanpdd/prumo/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/luanpdd/prumo/ci.yml?branch=main&style=flat-square&color=14171F&label=CI" alt="CI"></a>
  <a href="docs/agent-portability.md"><img src="https://img.shields.io/badge/works%20with-9%2B%20agents-14171F?style=flat-square" alt="Works with 9+ agents"></a>
  <a href="SECURITY.md#7-strict-supply-chain-budget-req-infra-17-01"><img src="https://img.shields.io/badge/runtime%20deps-%E2%89%A46-C2541A?style=flat-square" alt="Runtime deps <= 6"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-14171F?style=flat-square" alt="MIT license"></a>
</p>

<p align="center">
  <sub><strong>Português (BR)</strong> &middot; <a href="i18n/README.en.md">English</a> &middot; <a href="INSTALL.md">Instalação</a> &middot; <a href="benchmarks/README.md">Benchmarks</a> &middot; <a href="docs/agent-portability.md">9 Hosts</a></sub>
</p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/hero-banner-dark.svg">
    <img src="assets/hero-banner.svg" width="900" alt="Prumo — 288 blueprints de produção, 6 Content Packs modulares, 10 camadas de blindagem Supabase, mapa de codebase zero-LLM e 24 gates determinísticos">
  </picture>
</p>

<p align="center">
  <strong>Menos contexto inútil: -91.5% em stubs &middot; -97.6% no pack <code>core</code> &middot; -72.2% no <code>CLAUDE.md</code> sempre ativo.</strong><br>
  <strong>100% dos agents e skills com <code>cost_tier</code> (189/189) &middot; 24 gates determinísticos &middot; &le;6 dependências de runtime.</strong><br>
  <sub>Medido deterministicamente neste repositório via <code>node benchmarks/run-eval.mjs</code>. Zero taxa sintética inventada. <a href="#números-medidos">Detalhes</a>.</sub>
</p>

<!-- AUTOGEN-COUNTS-START -->
**Bundled workflow:** 86 agents · 99 commands · 103 skills · 24 gates
<!-- AUTOGEN-COUNTS-END -->

---

Antes de assentar a primeira pedra, o mestre de obras solta um peso de latão num fio: a gravidade não alucina, não negocia atalho e não aprova parede fora de esquadro.

Agentes de código crus não falham por digitar devagar — falham por **deriva estrutural**: políticas RLS que vazam dados entre tenants ou derrubam o plano de query em 200x, webhooks sem HMAC nem idempotência, refatorações em código legado sem teste de caracterização e abstrações de 300 linhas que ninguém pediu.

O **Prumo** coloca esse fio de prumo dentro do seu agente de IA — destilando *Designing Data-Intensive Applications* (Kleppmann), *Working Effectively with Legacy Code* (Feathers), *Google SRE Book*, *Observability Engineering* e a documentação inteira do Supabase em **Content Packs modulares**, **hooks de ciclo de vida** e **24 gates determinísticos**.

---

## Números medidos

Todos os números abaixo são gerados pela execução local de [`node benchmarks/run-eval.mjs`](benchmarks/README.md) sobre o catálogo real — sem métricas de vitória inventadas:

```text
  Prumo — footprint de contexto & guardrails · 288 recursos md (+2 workflows)

  all packs (copy)        ████████████████████  100.0%   (801,821 est. tokens · 3220.1 KiB)
  core + supabase* (copy) █████████████████···   83.2%   ▼ 16.8%  (240 res)
  core + obs (copy)       ███████·············   33.8%   ▼ 66.2%  (141 res)
  core only (copy)        ███·················   17.0%   ▼ 83.0%  (88 res)
  all packs (ref stubs)   ██··················    8.5%   ▼ 91.5%  (projeção padrão)
  core only (ref stubs)   ····················    2.4%   ▼ 97.6%  (instalação mais enxuta)

  Índice sempre ativo CLAUDE.md (core vs all):  2,286 vs 8,209 est. tokens  (▼ 72.2%)
  MCP tools/list hidratado (quente / frio):     p50 0.18 ms / 20.97 ms      (16/16 tools ≤1024 chars)
  cost_tier declarado (agents + skills):        189/189 (100.0%)
  Gate de qualidade de frontmatter:             288/288 (100.0%, 0 violações)
  Gates de arquitetura & segurança:             24 gates (17 blocking, 7 consultivos)
  Orçamento de dependências de runtime:         3 obrigatórias + 3 opcionais (máx. 6)
```

| Perfil de instalação (`syncTo`) | Modo | Recursos ativos | Bytes do catálogo | Tokens est. (`chars/4`) | Economia vs `copy` completo | `CLAUDE.md` sempre ativo |
|---|---|---:|---:|---:|---:|---:|
| `all` packs (baseline completo) | `copy` | 288 (+2 wf) | 3,297,389 B (3,220.1 KiB) | 801,821 | **0.0% (base)** | 8,209 tok |
| `core + supabase*` | `copy` | 240 (+2 wf) | 2,740,973 B (2,676.7 KiB) | 667,157 | **-16.8%** | 6,849 tok (-16.6%) |
| `core + observability` | `copy` | 141 (+2 wf) | 1,117,980 B (1,091.8 KiB) | 271,304 | **-66.2%** | 3,832 tok (-53.3%) |
| `core` apenas | `copy` | 88 (+1 wf) | 560,063 B (546.9 KiB) | 136,416 | **-83.0%** | 2,286 tok (-72.2%) |
| `all` packs (stubs — padrão) | `reference` | 288 (+2 wf) | 274,984 B (268.5 KiB) | 67,908 | **-91.5%** | 8,209 tok |
| `core` apenas (stubs) | `reference` | 88 (+1 wf) | 77,145 B (75.3 KiB) | 19,046 | **-97.6%** | 2,286 tok (-72.2%) |

- **Latência real medida** *(snapshot de 15 iterações em Node v26 / `win32-x64`; percentis completos em [`benchmarks/results/latest.md`](benchmarks/results/latest.md))*: `listKit()` em cache TTL de 30s responde em **`p50 0 ms`** (`p95 0.01 ms`; cold `stubsOnly` **`p50 19.55 ms`** vs cold full **`p50 28.42 ms`** — **`1.45x`** mais rápido), filtro de packs `applyPackFilter` em **`p50 14.37 ms`**, `syncTo` dry-run em **`p50 22.93 ms`**, e `MCP tools/list` em **`p50 0.18 ms`** quente (**`20.97 ms`** frio).
- **Fronteira de honestidade:** bytes, tokens estimados (`Math.ceil(chars / 4)`) e cobertura de gates são 100% determinísticos; reproduza na sua máquina com [`benchmarks/README.md`](benchmarks/README.md).

---

## Antes / Depois

Pedido ao agente: *"Crie a tabela multi-tenant de faturas (`invoices`) e a Edge Function do webhook de pagamento."*

<table>
<tr>
<th width="50%">Agente cru (sem Prumo)</th>
<th width="50%">Com Prumo (<code>core + supabase</code>)</th>
</tr>
<tr>
<td>

```sql
-- ❌ RLS ingênua: reavalia auth.uid() por linha,
-- sem GRANT prévio, sem índice, vaza entre orgs
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY "org_access" ON invoices
  USING (org_id IN (
    SELECT org_id FROM members
    WHERE user_id = auth.uid()
  ));
```

```ts
// ❌ Lê JSON direto sem validar assinatura HMAC
// nem chave de idempotência (cobra 2x em retry)
Deno.serve(async (req) => {
  const event = await req.json();
  await markInvoicePaid(event.invoice_id);
  return new Response("ok");
});
// ❌ Zero testes de isolamento entre tenants.
```

</td>
<td>

```sql
-- ✓ GRANT explícito + helper STABLE em initPlan
-- + índice composto + 4 policies por operação
GRANT SELECT, INSERT, UPDATE ON public.invoices TO authenticated;
ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
CREATE INDEX idx_invoices_org_status ON public.invoices (org_id, status);

CREATE POLICY "invoices_select_member" ON public.invoices
  FOR SELECT TO authenticated
  USING (org_id = ANY ((SELECT private.user_org_ids())));
```

```ts
// ✓ Raw body + HMAC-SHA256 em tempo constante
// + dedup atômico contra retry duplicado
const raw = await req.text();
if (!verifyHmacTimingSafe(raw, req.headers.get("x-signature"), secret)) {
  return new Response("invalid signature", { status: 401 });
}
// + teste pgTAP provando que Tenant A não lê Tenant B.
```

</td>
</tr>
</table>

O agente não ficou "mais inteligente" — ele recebeu os invariantes exatos (`supabase-rls-policies`, `supabase-rls-defense-in-depth`, `supabase-pgtap-testing` e validação HMAC/idempotência) **antes** de escrever a primeira linha.

---

## Instalar em zero passos

### Claude Code (Marketplace nativo)

Envie como **dois prompts separados** no Claude Code:

```text
/plugin marketplace add luanpdd/prumo
```

```text
/plugin install prumo@prumo
```

### OpenAI Codex (Plugin nativo)

```bash
codex plugin marketplace add luanpdd/prumo
codex plugin add prumo@prumo
```

Abra `/hooks` no Codex uma única vez para autorizar os hooks de ciclo de vida e inicie uma nova thread.

### Onboarding guiado via `npx` (qualquer um dos 9 hosts)

```bash
npx -y @luanpdd/prumo init
# 1. escolhe o IDE (claude-code, cursor, codex, antigravity, windsurf, copilot, opencode, gemini-cli, trae)
# 2. marca os Content Packs desejados (checkbox interativo)
# 3. registra o servidor MCP + projeta os recursos + roda prumo doctor
```

### Servidor MCP puro (`.mcp.json`)

```json
{
  "mcpServers": {
    "prumo": {
      "command": "npx",
      "args": ["-y", "@luanpdd/prumo"]
    }
  }
}
```

Passo a passo completo para **Claude Code, Cursor, Codex, Google Antigravity, Windsurf, GitHub Copilot, OpenCode, Gemini CLI e Trae**: **[`INSTALL.md`](INSTALL.md)** e matriz de adaptadores em **[`docs/agent-portability.md`](docs/agent-portability.md)**.

> **100% retrocompatível com `@luanpdd/kit-mcp`:** os binários `prumo` / `prumo-mcp` convivem lado a lado com `kit` / `kit-mcp`, preservando todas as env vars `KIT_MCP_*`, lockfiles `.kit-mcp-packs.json` e os nomes das 16 tools MCP.

---

## Content Packs — instale só o que o seu stack usa

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/packs-grid-dark.svg">
    <img src="assets/packs-grid.svg" width="900" alt="Matriz dos 6 Content Packs modulares do Prumo: core, supabase, observability, legacy, ui, cost-workflow">
  </picture>
</p>

Cada pack é autossuficiente. O núcleo (`core`) é sempre instalado; os demais são opt-in. Não usa Supabase? Não instale o pack `supabase` e zero arquivos de Supabase entram no seu projeto:

| Pack | Tipo | Contagem | O que entrega |
|---|---|---|---|
| `core` | **Obrigatório** | `20a · 64c · 4s · 1wf` | Motor de fases (`discutir → planejar → executar → verificar`), debugging científico e mapeamento. |
| `supabase` | Opcional *(req: `observability`)* | `39a · 3c · 57s` | Blindagem em 10 camadas (RLS, Column-Level, Custom Claims, Roles, Audit Log, LGPD, Super-admin, Realtime, Branching, CI/CD) + B2B multi-tenant + dados distribuídos. |
| `observability` | Opcional | `15a · 18c · 20s · 1wf` | OpenTelemetry, 4 Golden Signals, SLOs event-based, burn-rate, eliminação de toil, postmortems e PRR. |
| `legacy` | Opcional | `7a · 8c · 13s` | Characterization tests, seams, sprout/wrap, monster methods e detecção de shotgun surgery (Feathers). |
| `ui` | Opcional | `4a · 2c · 7s` | Contrato `MARCA.md`/`DESIGN.md`, escala tipográfica, tokens OKLCH, ritmo base-4 e anti-padrões de UI gerada por IA. |
| `cost-workflow` | Opcional | `1a · 4c · 2s` | Telemetria auditável de custo USD/tokens (`ccusage` parity) + autoria de Dynamic Workflows (`.workflow.js`). |

```bash
prumo pack list                                              # catálogo completo com contagens
prumo sync install claude-code --packs core,observability    # instala apenas os packs escolhidos (-66.2% copy)
prumo pack store                                             # loja interativa via checkbox no terminal
prumo pack add legacy ui                                     # adiciona packs incrementalmente
prumo pack remove supabase                                   # remove com segurança (preserva arquivos editados)
prumo pack doctor                                            # audita packs ativos por IDE (.kit-mcp-packs.json)
```

---

## Hooks de Ciclo de Vida (`kit/hooks/`)

Nos hosts compatíveis com hooks (Claude Code e OpenAI Codex via [`kit/hooks/hooks.json`](kit/hooks/hooks.json)), três hooks Node.js **zero-dependências** mantêm o agente nos trilhos desde o primeiro segundo da sessão — com falha segura (`exit 0` em qualquer erro):

1. **`SessionStart` (`session-activate.cjs` + `codebase-map.cjs`):** injeta a disciplina da menor mudança completa (ler antes de editar, reutilizar helpers existentes, nunca cortar validação/RLS/tratamento de erro, checar `cost_tier`) **mais um mapa determinístico zero-LLM do repositório** (`git ls-files`, até 250 arquivos em `< 2.5s`, teto de `~3,200` chars extraindo símbolos de JS/TS, Python, Go, Rust e tabelas/RPCs SQL) para que o agente reutilize módulos reais em vez de duplicar código.
2. **`SubagentStart` (`subagent-guard.cjs`):** como o contexto de `SessionStart` não propaga para subagentes `Task()`, este hook injeta limites estritos de escopo, reuso de código e invariantes de segurança/RLS em cada subagente disparado.
3. **`UserPromptSubmit` (`kit-router.cjs`):** roteador *bundle-aware* que cruza o pedido com os packs realmente instalados no projeto — nunca roteando para agentes ou skills de pacotes que você optou por não instalar.

---

## Cost Tracking (`ccusage` &le; 0.5% de paridade)

Telemetria offline de gasto real em **USD e tokens** no Claude Code, validada por teste golden com **delta &le; 0.5%** contra o [`ccusage`](https://github.com/ryoppippi/ccusage) e integrada às fases de `.planning/phases/<n>/`:

```bash
prumo cost today                          # gasto de hoje (UTC padrão; --tz America/Sao_Paulo)
prumo cost session                        # sessão ativa auto-deduzida ou --session-id <uuid>
prumo cost blocks --since 2026-06-01      # janelas deslizantes de 5h com gap-detection
prumo cost phase --phase 172              # correlaciona USD/tokens a uma fase do framework
prumo cost estimate "refatorar módulo X"  # estimativa prévia (chars/4 ± 30%)
prumo cost statusline                     # linha compacta para ~/.claude/settings.json
```

Além do gasto pós-execução, **`189/189` agents e skills** declaram `cost_tier: leve | medio | pesado` no frontmatter (`111` leves · `47` médios · `31` pesados) para pré-flight consciente antes de abrir subagentes em paralelo. Modelos ainda ausentes no snapshot LiteLLM retornam `usd: null` + `unknown_models[]` — nunca `$0` silencioso.

---

## Arquitetura: Dois Fluxos, Uma Única Fonte

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/architecture-dark.svg">
    <img src="assets/architecture.svg" width="900" alt="Arquitetura dupla do Prumo: Projeção Estática / Plugins Nativos (offline) + Servidor MCP Stdio ao Vivo (16 tools)">
  </picture>
</p>

- **Fluxo A — Projeção Estática & Plugins Nativos (`prumo sync` / Marketplace):** escreve stubs leves (`reference`, `-91.5%`) ou cópias completas (`copy`) no formato nativo de cada IDE (`.claude/`, `.cursor/`, `.codex/`, `.agents/`, `.windsurf/`, `.github/`, `.opencode/`, `.gemini/`, `.trae/`). Funciona 100% offline, sem processo em background.
- **Fluxo B — Servidor MCP Stdio ao Vivo (`prumo-mcp`):** subprocesso JSON-RPC sob demanda expondo **16 tools** (`kit`, `sync`, `reverse-sync`, `pack`, `gates`, `forensics`, `projects`, `install`, `metrics-snapshot`, `auto-install`, `ack-restart` e as 5 tools `cost-*`), com logs estruturados e viewer local opcional (`127.0.0.1`).

---

## Comandos diários & Variáveis de ambiente

| Comando (`prumo` ou alias `kit`) | O que faz |
|---|---|
| `prumo init` | Onboarding completo: registra MCP + seleciona Content Packs + roda `doctor` |
| `prumo doctor` | Diagnóstico completo (versão, hooks, `settings.json`, sync drift, logs, sidecar) |
| `prumo status` | Percentis `p50`/`p95`/`p99` + taxa de erro das tools MCP |
| `prumo logs --follow` | Stream ao vivo das chamadas MCP (`~/.kit-mcp/logs/`) |
| `prumo inspect` | Espelho TUI de request/response JSON-RPC (`KIT_MCP_INSPECT=1`) |
| `prumo gates list` · `gates run <id>` | Lista ou executa os 24 gates determinísticos (com confirmação TTY) |
| `prumo replay list` · `replay show <id>` | Audita payloads de subagentes gravados em `.planning/replays/` |

| Variável (`KIT_MCP_*` ou alias `PRUMO_*`) | Default | Efeito |
|---|---|---|
| `PRUMO_NO_ACTIVATE` / `KIT_MCP_NO_ACTIVATE` | unset | `=1` desativa o hook `SessionStart` |
| `PRUMO_NO_MAP` / `KIT_MCP_NO_MAP` | unset | `=1` mantém a disciplina no `SessionStart`, mas pula o `codebase-map` |
| `PRUMO_NO_SUBAGENT_GUARD` / `KIT_MCP_NO_SUBAGENT_GUARD` | unset | `=1` desativa o hook `SubagentStart` |
| `KIT_MCP_NO_UI` (`PRUMO_NO_UI`) | unset | `=1` desativa o auto-spawn do viewer HTTP local (`127.0.0.1:7100-7199`) |
| `KIT_MCP_LOG_DIR` | `~/.kit-mcp/logs` | Diretório dos logs JSONL do servidor MCP |
| `KIT_MCP_LOG_RETENTION_DAYS` | `7` | Retenção automática de logs em dias (`0` = manter sempre) |
| `KIT_MCP_INSPECT` | unset | `=1` grava `args` e `result` (redigidos) nos eventos de log |

---

## Estrutura do kit

```text
kit/
├── agents/      86 agents executáveis (planner, executor, debugger, supabase-rls-hardener, …) — cada um com cost_tier
├── commands/    99 slash-commands (/discutir-fase, /planejar-fase, /executar-fase, …)
├── skills/      103 skills consultáveis (supabase-rls-policies, supabase-edge-functions-auth, …) — cada uma com cost_tier
├── packs/       manifestos dos 6 Content Packs (core, supabase, observability, legacy, ui, cost-workflow)
├── framework/   workflows e templates de orquestração por fases
└── hooks/       lifecycle hooks zero-deps (session-activate, codebase-map, subagent-guard, kit-router)
```

---

## Segurança, Contribuição & Licença

- **Segurança:** zero escrita em `stdout` fora do JSON-RPC (`REQ SEC-04`), verificação SHA-256 de manifesto (`kit/file-manifest.json`) antes de cada `sync`, redação centralizada de chaves/paths (`src/core/error-redaction.js`) e orçamento estrito de `&le; 6` deps em CI. Detalhes e reporte privado em **[`SECURITY.md`](SECURITY.md)**.
- **Contribuindo:** regras de frontmatter, criação de skills/agents/gates e suíte de testes em **[`CONTRIBUTING.md`](CONTRIBUTING.md)**.
- **Licença:** **[MIT](LICENSE)** — use, modifique e faça fork livremente.

---

Criado por **[Luan PDD](https://github.com/luanpdd)**. Inspirado pela disciplina enxuta do [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) e pelo [vinilana/dotcontext](https://github.com/vinilana/dotcontext).
