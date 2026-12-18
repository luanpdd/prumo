# Inventário de Consolidação de Agents (86 → 78 + 8 consolidados)

> Classificação dos **86 agents originais** do Prumo na **Onda 3** (consolidação de 8 agents estáticos do pack `supabase` em Skills enxutas) + fila opcional futura.
> Critério arquitetural: permanece como `agent` executável quem exige **isolamento de contexto**, **auditoria independente/adversarial**, **execução paralela / pesquisa externa**, **mutação stateful via MCP/CLI** ou integra contrato protegido (`DEDUPED_AGENTS` em `test/unit/compatibility-dedup.test.js` e `ALLOWLIST` em `gates/agent-no-recursive-dispatch.md`). Padrões e checklists estáticos viram **Skills** aplicadas inline.

## Resumo por Pack

| Content Pack | Originais | Consolidados (Onda 3) | Mantidos | Skills criadas/enriquecidas |
|---|---:|---:|---:|---|
| `core` | 20 | 0 | 20 | — |
| `supabase` | 39 | 8 | 31 | +2 novas (`supabase-openapi-contracts`, `supabase-stripe-billing`), 6 enriquecidas |
| `observability` | 15 | 0 | 15 | — |
| `legacy` | 7 | 0 | 7 | — |
| `ui` | 4 | 0 | 4 | — |
| `cost-workflow` | 1 | 0 | 1 | — |
| **Total** | **86** | **8** | **78** | **103 → 105 skills** |

---

## 1. Agents Consolidados na Onda 3 (8 removidos → Skills)

Todos os 8 pertenciam ao pack `supabase`, não integravam `DEDUPED_AGENTS` nem a `ALLOWLIST` de `agent-no-recursive-dispatch.md`, e atuavam principalmente como geradores determinísticos de templates/checklists já cobertos (ou melhor servidos) por Skills aplicadas inline no contexto principal ou delegando DDL/Edge Function aos materializers canônicos existentes.

| # | Agent removido | Skill canônica de destino | Ação | Invariantes não-descobríveis preservados |
|---:|---|---|---|---|
| 1 | `supabase-auth-hook-writer` | [`supabase-auth-hooks`](../kit/skills/supabase-auth-hooks/SKILL.md) | Enriquecida | Tabela Postgres vs HTTP por tipo de hook, `GRANT SELECT` + policy `supabase_auth_admin`, `set search_path = ''`, `deno.json` `npm:standardwebhooks@1.0.0`, queries SQL de privilégio e caveats de `before-user-created` |
| 2 | `supabase-mfa-implementer` | [`supabase-mfa`](../kit/skills/supabase-mfa/SKILL.md) | Enriquecida | Helper `requireAAL2` + `/auth/mfa-challenge` (redirect, nunca 401), diagnóstico obrigatório de lock-out antes de `enforcement = all`, verificação `pg_policy` (`polpermissive = false`) e proibição de `auth.uid()` para checar AAL |
| 3 | `supabase-oauth-server-implementer` | [`supabase-oauth-server`](../kit/skills/supabase-oauth-server/SKILL.md) | Enriquecida | `signing_algorithm` assimétrico (`RS256`/`ES256`), `require_pkce: true`, redirect HTTPS exato, validação JWKS com `jose`, checagem de sessão em `/authorize`, proteção CSRF em `approve`/`deny` e `oauth_client_scopes` |
| 4 | `supabase-social-auth-implementer` | [`supabase-social-oauth`](../kit/skills/supabase-social-oauth/SKILL.md) | Enriquecida | Proteção de open redirect no parâmetro `next` via allowlist em `/auth/callback`, tratamento de `missing_code`/`exchange_failed`, Apple Sign-In nativo (`expo-apple-authentication`, `ERR_REQUEST_CANCELED`, `full_name` no 1º login) e HTTPS em produção |
| 5 | `supabase-sso-saml-architect` | [`supabase-enterprise-sso-saml`](../kit/skills/supabase-enterprise-sso-saml/SKILL.md) | Enriquecida | Matriz de claims XML por IdP (Okta, Azure AD/Entra ID, Google Workspace), validação `ALLOWED_SSO_DOMAINS` na rota bookmark/SP-initiated, RLS híbrida SSO + senha e rotação de certificado via `supabase sso update` |
| 6 | `supabase-rag-implementer` | [`supabase-pgvector-rag`](../kit/skills/supabase-pgvector-rag/SKILL.md) | Enriquecida | Acoplamento de `EMBED_DIM` nas 3 camadas (`gte-small` 384 dims / max 512 tokens vs OpenAI 1536), `GRANT` antes de `ENABLE RLS` + 4 policies, variante `per_org` via JWT, ingest autenticado por JWT (`verify_jwt = true`) e query anti-vazamento cross-tenant (`match_threshold = -1`) |
| 7 | `api-contract-designer` | [`supabase-openapi-contracts`](../kit/skills/supabase-openapi-contracts/SKILL.md) | **Criada** (`medio`) | Pipeline de extração de `supabase/functions/*/index.ts` + `config.toml` (`verify_jwt` default `true`), inferência Zod vs `req.json()`, OpenAPI 3.1 (`$ref`, `operationId`), taxonomia de gaps `G1`–`G7` (P0/P1/P2), vereditos e `OPENAPI-GAPS.md` |
| 8 | `billing-implementer` | [`supabase-stripe-billing`](../kit/skills/supabase-stripe-billing/SKILL.md) | **Criada** (`pesado`) | Preflight da cadeia `onboarding → RBAC → invite → CRM → BILLING`, schema de 4 tabelas (`plans`, `subscriptions`, `entitlements`, `stripe_webhook_events`), state machine por trigger + `FOR UPDATE`, gate `has_permission AND has_entitlement`, webhook HMAC raw + dedup e dunning `pg_cron → pgmq` |

**Rotas atualizadas:** `/supabase` (`social`, `mfa`, `hooks`, `oauth-server`, `sso`) e `supabase-auth-bootstrapper` passaram a aplicar diretamente as Skills canônicas inline, sem abrir subagente extra.

---

## 2. Agents Mantidos com Justificativa (78 agents)

Legenda de contratos protegidos:
- **`[DEDUPED]`** — protegido por `DEDUPED_AGENTS` (27 agents) em `test/unit/compatibility-dedup.test.js` + matriz `kit/COMPATIBILITY.md`.
- **`[ALLOWLIST]`** — alvo DAG canônico protegido por `gates/agent-no-recursive-dispatch.md` (10 agents).

### 2.1 Pack `core` (20 mantidos)

| Agent | `cost_tier` | Proteção | Justificativa de permanência como agent |
|---|---|---|---|
| `advisor-auditor` | `pesado` | — | Auditoria independente de qualidade/evidência com spawn paralelo de subagentes |
| `advisor-researcher` | `medio` | — | Pesquisa externa isolada (Web/Context7) sem poluir janela do executor principal |
| `assumptions-analyzer` | `medio` | — | Análise crítica de premissas arquiteturais em contexto limpo pré-planejamento |
| `codebase-mapper` | `pesado` | — | Mapeamento paralelo de arquitetura/convenções em múltiplos subdiretórios do repo |
| `commit-pr-conductor` | `pesado` | — | Orquestração stateful multi-passo (git, PR, notas e gates pré-merge) |
| `debugger` | `pesado` | — | Investigação científica iterativa de incidentes/bugs com isolamento de hipóteses |
| `diff-auditor` | `medio` | — | Revisão adversarial independente sobre diffs e regressões |
| `direction-prospector` | `medio` | — | Exploração estratégica e prospecção de direção em contexto separado |
| `example-reviewer` | `leve` | — | Revisor leve de referência/fixture utilizado como template canônico do framework |
| `executor` | `pesado` | — | Execução autônoma de planos em contexto isolado com despacho de especialistas |
| `integration-checker` | `medio` | — | Verificação ponta a ponta de integração entre módulos e contratos |
| `nyquist-auditor` | `medio` | — | Auditoria independente de cobertura de testes e lacunas de verificação |
| `phase-researcher` | `pesado` | — | Pesquisa técnica dedicada por fase (Web/Context7/Firecrawl/Exa) |
| `plan-checker` | `leve` | — | Crítico independente de planos gerados pelo `planner` (separação autor vs revisor) |
| `planner` | `medio` | — | Decomposição de planos executáveis orientados a objetivo em contexto limpo |
| `project-researcher` | `pesado` | — | Pesquisa abrangente de stack e ecossistema no bootstrap de projeto |
| `research-synthesizer` | `medio` | — | Consolidação de achados heterogêneos de múltiplos pesquisadores paralelos |
| `roadmapper` | `medio` | — | Estruturação de roadmap e marcos com rastreabilidade entre fases |
| `user-profiler` | `medio` | — | Perfilamento analítico isolado de preferências/contexto do usuário |
| `verifier` | `pesado` | — | Verificação independente pós-execução contra critérios de aceite |

### 2.2 Pack `supabase` (31 mantidos)

| Agent | `cost_tier` | Proteção | Justificativa de permanência como agent |
|---|---|---|---|
| `audit-log-implementer` | `pesado` | — | Materialização multi-passo (SQL + triggers + retenção) com inspeção live via MCP |
| `auditor-consistencia-isolamento` | `medio` | — | Auditoria DDIA estática/SQL de anomalias de concorrência (lost update, write skew) |
| `b2b-saas-architect` | `pesado` | — | Arquiteto multi-tenant interativo (`AskUserQuestion` + `list_tables` + handoff SQL) |
| `crm-pipeline-implementer` | `pesado` | — | Implementação stateful multi-camada (state machine + triggers + MCP SQL) |
| `detector-tenant-quente` | `medio` | — | Diagnóstico live de skew/hot-tenant via `execute_sql` e `list_tables` |
| `dr-readiness-auditor` | `medio` | — | Auditoria independente de disaster recovery e RPO/RTO sobre schema/config |
| `evolution-go-integrator` | `pesado` | — | Integrador interativo multi-passo (WhatsApp Evolution Go + SQL + Edge Function) |
| `frontend-e2e-tester` | `medio` | — | Geração/execução isolada de suíte E2E contra fluxos multi-tenant reais |
| `invite-flow-implementer` | `pesado` | — | Orquestração interativa de fluxo de convites (SQL + tokens + Edge Function) |
| `lgpd-compliance-auditor` | `pesado` | — | Auditoria independente de conformidade LGPD (DSR/exclusão/retenção) com MCP |
| `multi-tenant-isolation-auditor` | `pesado` | — | Auditoria adversarial de isolamento cross-tenant via `execute_sql` e código |
| `multi-tenant-rls-writer` | `pesado` | — | Materializador de policies hierárquicas org→dept→role com validação MCP e handoff |
| `org-onboarding-implementer` | `pesado` | — | Orquestrador interativo de onboarding (migration + wizard + Edge Function) |
| `schema-checker` | `medio` | — | Validador pré-migration independente com inspeção live do catálogo Postgres |
| `supabase-architect` | `pesado` | `[DEDUPED]` | Contrato protegido; arquiteto interativo de topology/tier/branches com MCP |
| `supabase-auth-bootstrapper` | `medio` | `[DEDUPED]` | Contrato protegido; bootstrap multi-arquivo de `@supabase/ssr` + `.env*` audit |
| `supabase-branching-architect` | `pesado` | `[ALLOWLIST]` | Alvo DAG canônico; setup complexo e interativo de branching workflow |
| `supabase-cicd-pipeline-implementer` | `pesado` | `[ALLOWLIST]` | Alvo DAG canônico + única hard dep `supabase → observability` (`release-pipeline-auditor`) |
| `supabase-column-privileges-writer` | `leve` | `[ALLOWLIST]` | Alvo DAG canônico de privilégios column-level via MCP |
| `supabase-edge-fn-tester` | `medio` | `[ALLOWLIST]` | Alvo DAG canônico; gera testes Deno isolados das Edge Functions |
| `supabase-edge-fn-writer` | `medio` | `[DEDUPED]`, `[ALLOWLIST]` | Contrato protegido e materializer central de Edge Functions Deno 2026 |
| `supabase-migration-writer` | `pesado` | `[DEDUPED]`, `[ALLOWLIST]` | Contrato protegido e materializer central de migrations com auto-chain para hardener |
| `supabase-query-performance-tuner` | `medio` | — | Tuning iterativo com `EXPLAIN ANALYZE` e `get_advisors` live via MCP |
| `supabase-rbac-implementer` | `medio` | `[ALLOWLIST]` | Alvo DAG canônico de Custom Claims & RBAC (`apply_migration` + `execute_sql`) |
| `supabase-realtime-implementer` | `medio` | `[DEDUPED]` | Contrato protegido; configura canais Realtime + policies via `execute_sql` |
| `supabase-rls-hardener` | `pesado` | `[ALLOWLIST]` | Materializer/hardener central de policies RLS (`GO`/`STRENGTHEN`/`REWRITE`) |
| `supabase-rls-writer` | `medio` | `[DEDUPED]`, `[ALLOWLIST]` | Contrato protegido e materializer central de RLS com GRANTs + índices |
| `supabase-roles-implementer` | `leve` | `[ALLOWLIST]` | Alvo DAG canônico de custom Postgres roles e hierarquia via MCP |
| `supabase-storage-implementer` | `medio` | `[DEDUPED]` | Contrato protegido; configura buckets + RLS + client com `execute_sql` |
| `super-admin-implementer` | `pesado` | — | Orquestração stateful de acesso cross-tenant + impersonation auditável via MCP |
| `validador-evolucao-schema` | `leve` | — | Gatekeeper independente de compatibilidade backward/forward de migrations |

### 2.3 Pack `observability` (15 mantidos)

| Agent | `cost_tier` | Proteção | Justificativa de permanência como agent |
|---|---|---|---|
| `app-security-auditor` | `medio` | — | Auditoria independente de superfície de segurança da aplicação |
| `burn-rate-forecaster` | `leve` | `[DEDUPED]` | Contrato protegido; consulta SLI views live via `execute_sql` |
| `cascading-failures-auditor` | `medio` | `[DEDUPED]` | Contrato protegido; análise estática AST/filesystem de triggers em cascata |
| `golden-signals-instrumenter` | `medio` | `[DEDUPED]` | Contrato protegido; instrumentação transversal multi-arquivo dos 4 sinais |
| `incident-investigator` | `medio` | `[DEDUPED]` | Contrato protegido; correlação live de logs, advisors e SQL em incidentes |
| `load-shedding-instrumenter` | `leve` | `[DEDUPED]` | Contrato protegido; aplica padrões de proteção contra sobrecarga no código |
| `observability-coverage-auditor` | `medio` | `[DEDUPED]` | Contrato protegido; audita lacunas cruzando funções live e codebase |
| `observability-instrumenter` | `medio` | `[DEDUPED]` | Contrato protegido; instrumentação OTel em handlers da aplicação |
| `omm-auditor` | `pesado` | `[DEDUPED]` | Contrato protegido; avaliação multi-capacidade OMM com queries SLI |
| `payload-capture-instrumenter` | `medio` | `[DEDUPED]` | Contrato protegido; captura de logs/payloads integrada ao `get_logs` MCP |
| `postmortem-writer` | `medio` | `[DEDUPED]` | Contrato protegido; condução interativa e redação blameless pós-incidente |
| `prr-conductor` | `medio` | `[DEDUPED]` | Contrato protegido; condução de Production Readiness Review com checagens live |
| `release-pipeline-auditor` | `medio` | `[DEDUPED]` | Contrato protegido; audit de CI/CD via filesystem + `gh` CLI (alvo de `supabase`) |
| `slo-engineer` | `medio` | `[DEDUPED]` | Contrato protegido; definição interativa e criação de SLI/SLO views no banco |
| `toil-auditor` | `medio` | `[DEDUPED]` | Contrato protegido; auditoria histórica em git log e geração de `TOIL-AUDIT.md` |

### 2.4 Pack `legacy` (7 mantidos)

| Agent | `cost_tier` | Proteção | Justificativa de permanência como agent |
|---|---|---|---|
| `ai-mutation-tester` | `pesado` | `[DEDUPED]` | Contrato protegido; gera e executa mutantes semânticos em suíte isolada |
| `legacy-characterizer` | `medio` | `[DEDUPED]` | Contrato protegido; cria testes de caracterização iterando com test runner |
| `llm-eval-harness-writer` | `pesado` | — | Constrói harness completo de avaliação com datasets, métricas e runners |
| `refactor-safety-auditor` | `leve` | `[DEDUPED]` | Contrato protegido; verificação independente pré-refactor (usado pelo `planner`) |
| `seam-finder` | `leve` | `[DEDUPED]` | Contrato protegido; análise dedicada de seams (Feathers) em código acoplado |
| `shotgun-surgery-detector` | `pesado` | `[DEDUPED]` | Contrato protegido; análise cross-repo de acoplamento sintático/semântico |
| `storytelling-analyst` | `medio` | `[DEDUPED]` | Contrato protegido; reconstrução narrativa de módulos legados em contexto isolado |

### 2.5 Pack `ui` (4 mantidos)

| Agent | `cost_tier` | Proteção | Justificativa de permanência como agent |
|---|---|---|---|
| `designer-ui` | `pesado` | — | Síntese criativa isolada de UI com pesquisa externa (Context7/Firecrawl/Exa) |
| `ui-auditor` | `medio` | — | Auditoria visual/estrutural independente contra anti-padrões e contrato de marca |
| `ui-checker` | `leve` | — | Verificador independente de consistência tipográfica, tokens OKLCH e ritmo base-4 |
| `ui-researcher` | `medio` | — | Pesquisa externa isolada de referências e componentes de interface |

### 2.6 Pack `cost-workflow` (1 mantido)

| Agent | `cost_tier` | Proteção | Justificativa de permanência como agent |
|---|---|---|---|
| `workflow-generator` | `pesado` | — | Geração interativa (`AskUserQuestion`) de Dynamic Workflows `.workflow.js` compostos |

---

## 3. Fila Opcional Futura (Avaliação Pós-Onda 3)

Os itens abaixo **não** são consolidados nesta onda por envolverem mudança de contratos de comandos/orquestradores ou revisão de custo em outros packs. Ficam registrados como candidatos opcionais para avaliação futura (excluindo os 27 de `DEDUPED_AGENTS` e os 10 da `ALLOWLIST`):

| Candidato | Pack | Motivo de avaliação futura | Pré-requisito antes de consolidar |
|---|---|---|---|
| `frontend-e2e-tester` | `supabase` | Gera suíte Playwright multi-tenant a partir de templates fixos sem MCP live | Verificar se execução paralela de testes ainda exige subagente dedicado |
| `dr-readiness-auditor` | `supabase` | Checklist RPO/RTO usa apenas `list_tables` leve e heurísticas estáticas | Avaliar fusão com skill de DR/backup ou manutenção para auditoria independente |
| `validador-evolucao-schema` | `supabase` | Regras determinísticas já vivem em `evolucao-schema-compativel`; roda em `bash`/`grep` | Atualizar `/dados-distribuidos validar-evolucao-schema` e handoff de `supabase-migration-writer` |
| `app-security-auditor` | `observability` | Auditoria estática sem MCP (`Read`/`Bash`/`Grep`/`Write`) | Avaliar se isolamento adversarial independente continua desejável em `/sre` |
| `ui-checker` | `ui` | Validação estática contra tokens/base-4 sem pesquisa externa | Validar impacto em `/ui` antes de mover para skill + gate |
