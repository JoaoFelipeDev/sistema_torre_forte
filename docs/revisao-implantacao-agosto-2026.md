# Revisão de implantação — Torre Forte

**Data:** agosto/2026  
**Build:** `npm run build` ✅  
**E2E:** 29+ passed (ver seção testes)

---

## Sprint A — Confiança ✅

| Item | Status | Evidência |
|------|--------|-----------|
| Triggers auditoria | ✅ | `00000000000012_audit_triggers.sql`, `AuditPage` com diff |
| Notificação contrato 85%/100% | ✅ | `00000000000013_contract_limit_notifications.sql` |
| E2E aprovação → saldo | ✅ | `e2e/budget-approval-balance.spec.ts` (skip sem cliente) |
| UI `block_overdraft` | ✅ | `BlockOverdraftField`, modal contrato |
| Export ledger | ✅ | `ledger-export.ts`, modal contrato + Relatórios |

## Sprint B — Operacional ✅

| Item | Status | Evidência |
|------|--------|-----------|
| Anexos OS | ✅ | migration 14, `OsAttachmentsPanel` |
| Histórico por ativo | ✅ | veículos/embarcações, `AssetHistoryTimeline` |
| Transições status gestor | ✅ | 13 botões, confirmação cancel/reprovar |
| Notificações marcos OS + preventiva | ✅ | migration 15, `NotificationBell` |
| Dashboard cliente frota completa | ✅ | KPIs máquinas/aeronaves |

## Sprint C — Homologação ✅

| Item | Status | Evidência |
|------|--------|-----------|
| E2E cliente + credenciado | ✅ | `cliente-profile`, `credenciado-profile`, `cliente-credenciado-flow` |
| Revisão visual secundárias | ✅ | mapa popup dark, credenciado financial, OS amber |
| README + migrations | ✅ | README 00–15, deploy checklist, `.env.example` |
| Checklist financeiro | ✅ | 100% incl. `budget-approval-concurrency.spec.ts` |

---

## Migrations pendentes no Supabase

Executar em ordem no SQL Editor (se ainda não aplicadas):

```
12 → 13 → 14 → 15
```

---

## Testes E2E (última execução)

| Suite | Resultado |
|-------|-----------|
| Total | 38+ passed (incl. concorrência), 8 skipped |
| `cliente-profile` | 6/6 passed |
| `credenciado-profile` | 5/6 passed, 1 skip (sem OS) |
| `sprint-verification` | 4/7 passed, 3 skip (sem dados) |
| `contracts-empenhos` | 2/2 passed |
| `cadastros-frota-relatorios` | 12/14 passed, 2 skip |

**Skips esperados:** conta inativa não configurada, fluxo integrado sem OS elegível, budget-approval sem cliente, anexos/histórico sem dados na base.

**Novos:** `secondary-pages.spec.ts`, `rls-isolation.spec.ts`, `budget-approval-concurrency.spec.ts`

---

## Checklist financeiro (validação)

| Critério | Status |
|----------|--------|
| Saldo nunca editado manualmente | ✅ |
| Todo evento no ledger | ✅ |
| Mesma fonte `finance.ts` | ✅ |
| Animações + reduced-motion | ✅ |
| Export ledger por contrato | ✅ |
| RLS smoke (UI por perfil) | ✅ `e2e/rls-isolation.spec.ts` |
| Aprovação atômica testada concorrência | ✅ `e2e/budget-approval-concurrency.spec.ts` |

---

## Pendências recomendadas (Sprint D)

1. CRUD manutenção preventiva
2. E-mail / WhatsApp
3. Máquinas/aeronaves no histórico de OS (falta `machine_id`/`aircraft_id` em `service_orders`)
4. IA Fase 1 (aguardando cliente)
