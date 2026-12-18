---
name: supabase-stripe-billing
cost_tier: pesado
description: Implementa billing multi-tenant Supabase e Stripe com schema, webhook HMAC idempotente, gate RBAC via has_entitlement e dunning em pgmq com state machine.
---

# Supabase — Billing Multi-Tenant com Stripe

## Quando usar

Carregue esta skill ao implementar assinaturas B2B SaaS multi-tenant com **Supabase + Stripe**: catálogo de planos, subscriptions com máquina de estados, entitlements O(1), webhook HMAC idempotente e dunning automatizado.

Trigger phrases:
- "billing Stripe Supabase", "subscriptions multi-tenant"
- "webhook Stripe idempotente", "has_entitlement"
- "dunning past_due pgmq", "stripe_webhook_events"

## Pré-requisito obrigatório da cadeia (Preflight)

Billing é o **último elo** da cadeia **onboarding → RBAC → invite → CRM → BILLING**. Antes de gerar schema ou código, confirme no banco/repo:
1. Tabelas base existem: `organizations`, `organization_members`, `roles`, `permissions`, `role_permissions`, `audit_logs`.
2. Helper RBAC existe: `private.has_permission(action, resource, org_id)`.

- **Se faltarem tabelas de org/membros/roles:** ABORTE e aponte [`org-onboarding-implementer`](../../agents/org-onboarding-implementer.md) e [`super-admin-implementer`](../../agents/super-admin-implementer.md).
- **Se faltar `private.has_permission`:** ABORTE e delegue ao setup RBAC — **nunca** reimplemente RBAC dentro do billing.
- **Quando NÃO usar:** cobrança sem Stripe (PIX avulso/boleto manual) ou feature flags sem pagamento real.

## Arquitetura em 4 invariantes não-negociáveis

### 1. Schema e State Machine no banco (delegar DDL a `supabase-migration-writer`)
- `public.plans`: `id uuid pk`, `key text unique` (`free`/`pro`/`enterprise`), `stripe_price_id text null`, `price_cents int`, `currency text default 'brl'`, `entitlements jsonb not null default '{}'`.
- `public.subscriptions`: `org_id uuid not null`, `plan_id uuid`, `stripe_customer_id text`, `stripe_subscription_id text unique`, `status text check (status in ('trialing','active','past_due','canceled'))`, `trial_ends_at`, `current_period_end`, `dunning_attempts int default 0`, `canceled_at` + índice único parcial **`unique(org_id) WHERE status != 'canceled'`** (1 assinatura ativa por org).
- `public.entitlements`: `(org_id, feature_key)` PK, `limit_value int` — snapshot materializado O(1) atualizado por trigger.
- `public.stripe_webhook_events`: `event_id text primary key`, `type text`, `processed_at`, `payload jsonb` — append-only; `REVOKE update, delete` e **zero acesso a `authenticated`** (`service_role` only).
- **RLS (GRANT antes de ENABLE):** `plans` (`SELECT` para `authenticated`); `subscriptions` e `entitlements` (`SELECT` para membro da org + `super_admin` PERMISSIVE, mutações **exclusivas de `service_role`/trigger** — cliente nunca altera status/plano).
- **Triggers + row lock:**
  - `private.validate_subscription_transition()` (`BEFORE UPDATE OF status`): executa `PERFORM 1 FROM public.subscriptions WHERE id = NEW.id FOR UPDATE` (anti lost-update em webhook concorrente) e valida transições: `trialing → active|past_due|canceled`, `active → past_due|canceled`, `past_due → active|canceled`, `canceled → terminal`.
  - `private.sync_entitlements()` (`AFTER INSERT OR UPDATE OF plan_id, status`) + `private.audit_subscription_change()` (`AFTER UPDATE OF status` → `audit_logs`).
  - `private.has_entitlement(p_org_id uuid, p_feature_key text)` (`STABLE`, `security invoker`, `set search_path = ''`): retorna `true` apenas se `limit_value > 0` **e** `subscription.status in ('active','trialing')`.

### 2. Gate combinado RBAC + Entitlement
Combine **quem pode (`has_permission`)** com **o que o plano libera (`has_entitlement`)** na policy e no backend (UX gate no front é apenas visual):

```sql
create policy "advanced_reports_select" on public.advanced_reports
  for select to authenticated
  using (
    private.has_permission('view', 'advanced_reports', org_id)
    and private.has_entitlement(org_id, 'advanced_reports')
  );
```
Em Edge Functions/API routes, se `has_entitlement` retornar `false`, responda `402 Payment Required` (`{ error: 'plan_upgrade_required', feature }`).

### 3. Webhook Stripe idempotente (`verify_jwt: false`)
1. Leia o body **RAW (texto)** antes de qualquer `JSON.parse()`.
2. Valide `Stripe-Signature` com `stripe.webhooks.constructEventAsync(rawBody, sig, STRIPE_WEBHOOK_SECRET)` — falhou → `400`.
3. Deduplique atomicamente: `INSERT INTO public.stripe_webhook_events(event_id, type, payload) ... ON CONFLICT (event_id) DO NOTHING` — 0 linhas afetadas significa evento repetido → retorne `200` imediatamente.
4. Aplique a transição via `service_role` (`checkout.session.completed`/`invoice.paid` → `active` + `dunning_attempts = 0`; `invoice.payment_failed` → `past_due`; `customer.subscription.deleted` → `canceled`).
5. Retorne `200` após processar; use `500` apenas em erro real para retry do Stripe.

### 4. Dunning via `pg_cron → pgmq → Edge Function`
Reutilize [`supabase-cron-queues`](../supabase-cron-queues/SKILL.md) com defaults `trial_days = 14`, `grace_days = 7`, `dunning_max_attempts = 4`:
- Cron diário (`enqueue-dunning`) enfileira em `pgmq` (`dunning_jobs`) assinaturas `past_due` com `dunning_attempts < 4`.
- Consumer Edge Function (`process-dunning`, disparado a cada 5 min) lê com `pgmq.read(..., vt: 60)`: se cobrança bem-sucedida, muda para `active` e zera `dunning_attempts`; se falhou, incrementa `dunning_attempts` (idempotente via `attempt` no payload); chama `pgmq.archive` **somente em sucesso**.
- Cron diário (`expire-dunning`) cancela quem atingiu `dunning_attempts >= 4` (`status = 'canceled', canceled_at = now()`).

## Execução cooperativa com materializers

Delegue a escrita efetiva e validação ao pipeline existente em paralelo ou sequência:
- DDL + triggers + indexes: [`supabase-migration-writer`](../../agents/supabase-migration-writer.md)
- Edge Functions (`stripe-webhook` com `verify_jwt=false` + `process-dunning`): [`supabase-edge-fn-writer`](../../agents/supabase-edge-fn-writer.md)
- Auditoria final das policies (`service_role`-only e append-only dedup): [`supabase-rls-hardener`](../../agents/supabase-rls-hardener.md)

## Ver também

- [`supabase-cron-queues`](../supabase-cron-queues/SKILL.md) — padrão idempotente `pg_cron → pgmq → Edge Function`
- [`rbac-permissions-matrix-supabase`](../rbac-permissions-matrix-supabase/SKILL.md) — `private.has_permission`
- [`supabase-rls-policies`](../supabase-rls-policies/SKILL.md) — GRANT antes de ENABLE e policies por operação
- [`supabase-migrations`](../supabase-migrations/SKILL.md) — naming e índices de policy
- [`member-invite-flow`](../member-invite-flow/SKILL.md) — elo anterior na cadeia
- [`crm-pipeline-implementer`](../../agents/crm-pipeline-implementer.md) — elo anterior na cadeia
