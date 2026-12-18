---
name: supabase-openapi-contracts
cost_tier: medio
description: Extrai e audita contrato OpenAPI 3.1 unificado das Edge Functions HTTP (rotas, Zod/schemas, status codes e verify_jwt). Produz openapi.yaml e OPENAPI-GAPS.md.
---

# Supabase — Contratos OpenAPI 3.1 para Edge Functions

## Quando usar

Carregue esta skill ao expor, documentar ou auditar a superfície HTTP unificada das Edge Functions (`openapi.yaml` + relatório de lacunas `OPENAPI-GAPS.md`).

Trigger phrases:
- "openapi.yaml Edge Functions", "gerar OpenAPI Supabase"
- "auditar contrato API Supabase", "status codes Edge Functions"
- "mapa de verify_jwt", "OPENAPI-GAPS"

## Quando NÃO usar

- **Projeto sem Edge Functions:** se a API é apenas PostgREST/RPC, o Supabase já gera o OpenAPI nativo — aborte sem criar YAML.
- **Versionar mudanças de campo (add/rename/drop):** delegue à skill [`evolucao-schema-compativel`](../evolucao-schema-compativel/SKILL.md).
- **Webhooks de terceiros (Stripe, WhatsApp):** descrevem payloads externos recebidos, não a API que você expõe.
- **Escrever a Edge Function em si:** delegue a [`supabase-edge-fn-writer`](../../agents/supabase-edge-fn-writer.md); este contrato lê o código já existente.

## Princípio canônico

Extraia o contrato **do código real** (`supabase/functions/*/index.ts` e `supabase/config.toml`), nunca de documentação aspiracional. Ignore `_shared/` e `tests/`. Se `openapi.yaml` ainda não existe, opere em `mode=generate`; se já existe, opere em `mode=audit` sem sobrescrever sem aprovação.

## Pipeline determinístico de extração

### 1. Rotas e métodos HTTP
- Cada diretório `supabase/functions/<fn>/index.ts` monta `/<fn>`.
- Extraia métodos via `req.method === '...'`, `case '...'` e sub-rotas (`pathname`, `URLPattern`, `searchParams`).
- Sem ramificação explícita de método → assuma `POST` (default de Edge Function) e registre gap de método inferido.

### 2. Schemas de request
- Priorize schemas **Zod** (`z.object`, `z.string().email()`, `.uuid()`, `z.enum`, `z.array`) → tipos OpenAPI exatos.
- Apenas destructuring `await req.json()` sem validador → infira campos como `type: string` e marque **gap G3** (payload não tipado).

### 3. Status codes e responses
- Capture todo `status: N` (`200`, `201`, `400`, `401`, `403`, `404`, `409`, `422`, `429`, `500`, `503`, `504`) e shapes de `Response.json` / `new Response(JSON.stringify(...))`.
- Todo status retornado pelo código e ausente em `responses` vira **gap G2 (P1)**.

### 4. Mapa de autenticação (`config.toml` como fonte de verdade)
- Leia `[functions.<fn>] verify_jwt` em `supabase/config.toml`.
- `verify_jwt = true` (ou ausente, pois o default é `true`) → `security: [{ bearerAuth: [] }]` (`bearerFormat: JWT`).
- `verify_jwt = false` → rota pública (sem `security`); exija confirmação explícita no gap report (**gap G4**).
- Função que autentica por header `apikey` → declare `apiKeyAuth` (`type: apiKey`, `in: header`, `name: apikey`).

## Regras de montagem do `openapi.yaml` (3.1.0)

1. **`operationId` único por rota×método** em camelCase derivado do nome da função.
2. **Reuso obrigatório via `$ref`** em `components/schemas` — nunca duplique objetos inline (**gap G6**).
3. **100% dos status codes observados** presentes em `responses`.
4. **`security` reflete o `config.toml` real**, nunca o desejável.

```yaml
openapi: 3.1.0
info:
  title: <projeto> Edge Functions API
  version: 0.1.0
servers:
  - url: https://<project-ref>.supabase.co/functions/v1
components:
  securitySchemes:
    bearerAuth: { type: http, scheme: bearer, bearerFormat: JWT }
    apiKeyAuth: { type: apiKey, in: header, name: apikey }
  schemas:
    Error:
      type: object
      required: [error]
      properties:
        error: { type: string }
        code: { type: string }
```

## Validação e Taxonomia de Gaps (`OPENAPI-GAPS.md`)

Valide com `npx --yes @redocly/cli@latest lint openapi.yaml` (ou checagem estrutural `^openapi: 3\.1` e `^paths:`) e classifique lacunas:

| Código | Severidade | Regra |
|---|---|---|
| `G1` | **P0** | Rota existe no código sem entrada em `paths` (rota invisível) |
| `G2` | **P1** | Status code retornado no código sem `response` no YAML |
| `G3` | **P1** | Request via `req.json()` sem Zod (schema inferido) |
| `G4` | **P1** | `verify_jwt = false` sem justificativa de exposição pública |
| `G5` | **P2** | `operationId` ausente ou duplicada |
| `G6` | **P2** | Schema inline duplicado (sem `$ref`) |
| `G7` | **P1** | Entrada em `paths` sem função correspondente (contrato fantasma) |

**Vereditos:** `COMPLETO` (0 P0/P1) · `PARCIAL` (apenas P1/P2) · `DESALINHADO` (≥1 P0). Use `mode=audit` no CI para travar drift.

## Ver também

- [`supabase-edge-functions`](../supabase-edge-functions/SKILL.md) — anatomia Deno 2026, CORS e `config.toml`
- [`evolucao-schema-compativel`](../evolucao-schema-compativel/SKILL.md) — evolução backward/forward compat de payload
- [`supabase-edge-fn-writer`](../../agents/supabase-edge-fn-writer.md) — materialização de Edge Functions
- [`supabase-edge-fn-tester`](../../agents/supabase-edge-fn-tester.md) — testes de borda alimentados pelo contrato
- [`release-pipeline-auditor`](../../agents/release-pipeline-auditor.md) — padrão scored P0/P1/P2 em CI
