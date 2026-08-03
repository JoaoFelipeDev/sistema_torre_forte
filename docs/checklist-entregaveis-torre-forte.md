# Torre Forte — Checklist de Entregáveis

**Referência:** escopo do documento executivo (`prompt-cursor-sistema-manutencao-frota-embarcacoes.md`) + extensões acordadas (combustível, mapa, máquinas, aeronaves, empenhos/NE, ANEXO III).  
**Atualizado:** agosto/2026  
**Uso:** marcar `[x]` conforme concluir; priorizar itens **P0 → P1 → P2 → P3**.

**Legenda:**  
✅ Feito · 🟡 Parcial · ⬜ Pendente

---

## Resumo rápido

| Área | Status geral |
|------|----------------|
| Core financeiro (ledger, aprovação, saldo) | ✅ ~98% |
| OS + orçamentos + 3 perfis | ✅ ~85% |
| Cadastros + frota expandida | ✅ ~90% |
| Dashboard torre de controle + dark lime | 🟡 ~80% |
| Notificações in-app | 🟢 ~75% |
| Notificações e-mail/WhatsApp | ⬜ 0% |
| Manutenção preventiva (módulo) | ✅ Sprint D |
| Documentos/fotos OS e ativos | 🟢 ~75% (anexos OS + histórico veículo/embarcação) |
| Auditoria automática | 🟢 ~80% (triggers + UI detalhe; falta embed no contrato/OS) |
| Testes E2E / RLS | 🟢 ~55% |
| IA (proposta separada) | ⬜ aguardando cliente |

---

## P0 — Fechar lacunas críticas (antes de homologação)

Itens que afetam confiança no produto ou dados sensíveis.

### Financeiro

- [x] `available_balance` derivado (`total − committed`), nunca editável manualmente
- [x] Livro-razão `financial_transactions` (empenho, execução, faturamento, pagamento…)
- [x] Aprovação de orçamento atômica (`approve_budget` + lock)
- [x] Empenhos/NE incrementam empenho + ledger (`register_commitment_note`)
- [x] **Teste de concorrência** na aprovação (2 aprovações simultâneas → saldo correto) — `e2e/budget-approval-concurrency.spec.ts`
- [x] **UI `block_overdraft`** por contrato (toggle no modal + badge na listagem)
- [x] **Notificação in-app** quando contrato passa do limiar (ex.: 85% empenhado) — trigger `00000000000013_contract_limit_notifications.sql`
- [x] Fluxo financeiro visual redesenhado (barras % do contratado — não mini-colunas)
- [x] Export do **ledger** por contrato + período (PDF/CSV)

### Segurança e permissões

- [x] RLS habilitado nas tabelas principais
- [x] Credenciado sem acesso a saldo/contrato de terceiros
- [x] **Testes E2E ou SQL** validando isolamento (gestor / cliente / credenciado) — `e2e/rls-isolation.spec.ts`
- [x] Login bloqueia usuário inativo
- [x] Edge function `create-user` (gestor cria usuário)
- [x] Documentar checklist de deploy (migrations + function + env) — ver `README.md`

### Dashboard gestor

- [x] Torre de controle com KPIs reais
- [x] Gráficos (trend, donuts, barras credenciado)
- [x] Filtros status contrato + cliente **funcionando** em KPIs/gráficos/financeiro
- [ ] Indicador visual de “filtro ativo” nos painéis (opcional, polish)
- [x] Cliente dashboard: incluir **máquinas e aeronaves** nos KPIs de frota

---

## P1 — Escopo MVP documento (completar o que falta)

### Ordens de serviço

- [x] 13 status no schema + RPCs principais
- [x] Numeração automática OS
- [x] Fluxo credenciado: diagnóstico → orçamento → execução → finalização
- [x] Fluxo cliente: escolha de proposta / aprovação
- [x] Liberação para execução (`aguardando_liberacao` → `release_service_order`)
- [x] **Upload de fotos/anexos** na OS (storage `os-attachments` + UI credenciado/gestor)
- [x] **Fechamento com NF** — credenciado anexa fotos + NF e fatura via `submit_os_invoice` (migration 17)
- [x] **Financeiro do credenciado** — a receber / pago / a faturar por OS
- [x] **Prazo de pagamento por contrato** — `payment_term_days` + margem `credenciado_payment_buffer_days` → `payment_due_date` na OS (migration 18)
- [x] Botões de transição de status **completos** no gestor (incl. `aberta`, `reprovada`)
- [x] **Histórico por ativo** (veículo/embarcação): timeline de OS + custos
- [ ] Confirmação explícita antes de ações financeiras (aprovar/reprovar) — revisar UX

### Orçamentos

- [x] Composição peças / MO / serviços
- [x] Aprovação debita saldo na hora
- [x] Multi-credenciado / convites (`service_order_invites`)
- [ ] Reprovação com motivo obrigatório (se exigido pelo cliente)
- [ ] Estorno de empenho documentado na UI quando orçamento cancelado/reprovado após aprovação

### Contratos e empenhos

- [x] CRUD contratos + status
- [x] Painel financeiro por contrato (`ContractFinancialPanel`)
- [x] Modal detalhe com abas Contrato / Empenhos
- [x] Upload PDF contrato + NE
- [x] Cards de contrato com fluxo Contratado → Empenhado → Executado (dark)
- [ ] Sincronizar labels “utilizado” vs “empenhado” na UI (mesma métrica, rótulos por público)

### Cadastros e frota

- [x] Clientes, credenciados, usuários
- [x] Veículos (placa, Renavam, km…)
- [x] Embarcações + **ANEXO III** (campos técnicos)
- [x] Máquinas e caminhões
- [x] Aeronaves
- [x] Sidebar agrupada (Cadastros / Frota / Operação)
- [ ] Validações de campos obrigatórios alinhadas ao PDF regulatório (revisão campo a campo)
- [ ] Centro de custo / vínculo contrato consistente em todos os tipos de ativo

### Dashboards por perfil

- [x] Gestor — torre de controle
- [x] Cliente — contrato + frota + OS
- [x] Credenciado — funil OS + financeiro próprio (sem saldo contrato)
- [ ] Credenciado — tabela simples aprovado/faturado/pago (polish)
- [ ] Cliente — mesmo componente financeiro do gestor (já parcial via `ContractFinancialPanel`)

### Exportação e relatórios

- [x] Export PDF/CSV por página (frota, OS, etc.)
- [x] Hub de relatórios (`ReportsPage`)
- [ ] Filtros export: **período**, credenciado, ativo, contrato (centralizado)
- [ ] Relatório financeiro consolidado (ledger + waterfall em PDF)

### Notificações in-app

- [x] Sino + tabela `notifications`
- [x] Eventos OS / orçamento / abastecimento
- [x] Cobrir eventos da spec: serviço concluído, fatura, pagamento, contrato no limite, preventiva vencendo — migration `15` + tipos no sino
- [x] Contrato no limite (~85% e 100% empenhado) — trigger DB + tipo `contrato_alerta`
- [x] Marcar como lida / limpar / preferências por tipo — marcar todas (`NotificationBell`)

---

## P2 — Qualidade, auditoria e operação

### Auditoria

- [x] Tabela `audit_logs` + página `AuditPage`
- [x] Export auditoria no hub relatórios
- [x] **Triggers** gravando INSERT/UPDATE/DELETE em entidades críticas (`00000000000012_audit_triggers.sql`)
- [x] Registrar valor anterior/novo em mutações financeiras (via `old_data` / `new_data` + resumo na `AuditPage`)
- [ ] Auditoria visível no detalhe do contrato/OS

### Testes automatizados

- [x] E2E cadastros, frota, relatórios, usuários inativos
- [x] E2E contratos + empenho NE
- [x] E2E fluxo aprovação orçamento → saldo (`e2e/budget-approval-balance.spec.ts`)
- [x] E2E perfil cliente (aprovar proposta)
- [x] E2E perfil credenciado (enviar orçamento)
- [ ] E2E export PDF smoke
- [ ] Testes unitários `lib/finance.ts` e utils de status

### UX / design system

- [x] Dark lime tokens (Tailwind + CSS base)
- [x] Shell: Layout, Sidebar, Modal, toast, alert-dialog
- [x] Varredura tema claro (tabelas, contratos, badges)
- [x] Revisão final **telas secundárias** (mapa, combustível, audit) — dark + E2E smoke
- [ ] `prefers-reduced-motion` audit em animações GSAP/Motion restantes
- [ ] Mobile: credenciado em campo (formulários OS/orçamento)

### DevOps / entrega

- [x] `npm run build` ok
- [x] README atualizado com migrations 00–15 + fuel + map + deploy
- [x] `.env.example` completo (limiares, E2E, storage)
- [ ] Pipeline CI (lint + typecheck + e2e) — se aplicável
- [ ] Ambiente staging Supabase documentado

---

## P3 — Fora do MVP imediato (backlog)

### Manutenção preventiva (módulo completo)

- [x] Tabela `preventive_plans` no banco
- [x] Flag `maintenance_type = preventiva` na OS
- [x] CRUD planos preventivos (por km / horímetro / data) — `PreventivePlansPage` + migration 16
- [x] Alertas “preventiva vencendo” — trigger DB migration 15 + KPIs dashboard + painel cliente
- [x] Geração automática ou sugestão de OS preventiva — botão “Abrir OS” com rascunho pré-preenchido
- [x] Dashboard: ativos com preventiva atrasada — KPIs gestor + alertas cliente

### Notificações externas

- [ ] E-mail (Resend / SendGrid / Supabase Edge)
- [ ] WhatsApp (Meta Cloud API / Twilio)
- [ ] Templates: orçamento aprovado, OS concluída, saldo baixo

### Documentos avançados

- [x] Storage PDF contrato + NE
- [x] Storage por OS (laudos, fotos) — bucket `os-attachments` + `service_order_attachments`
- [ ] Storage por ativo (documentos, certificados embarcação)
- [ ] Visualizador PDF in-app

### Extras já entregues (manter, não expandir agora)

- [x] Abastecimentos (`FuelSuppliesPage`)
- [x] Postos (`FuelStationsPage`)
- [x] Mapa Leaflet (`MapPage` + geocoding)
- [x] Página institucional + login dark

### IA (proposta em `docs/proposta-ia-torre-forte.md`)

- [ ] Aguardando decisão do cliente
- [ ] Fase 1: assistente torre + tools (quando aprovado)

---

## Checklist financeiro (spec original — validação final)

Marque antes de assinar entrega do módulo financeiro:

- [x] Saldo nunca editado manualmente
- [x] Aprovação atômica **testada** com concorrência — E2E RPC paralelo
- [x] Todo evento financeiro no ledger
- [ ] RLS **testado** ativamente (credenciado não vê contrato alheio) — smoke E2E; teste SQL profundo pendente
- [x] Gestor/cliente/credenciado usam mesma fonte (`finance.ts`)
- [x] Animações respeitam `prefers-reduced-motion`
- [x] Medidor / waterfall / contadores animados existem
- [x] Export financeiro por contrato/período — `LedgerExportControls` + hub Relatórios

---

## Ordem sugerida de execução (próximas sprints)

### Sprint A — Confiança (1–2 semanas)
1. ~~Triggers de auditoria (contratos, OS, orçamentos, ledger)~~ ✅
2. ~~Notificação contrato no limite~~ ✅
3. ~~Teste E2E aprovação orçamento + saldo~~ ✅
4. ~~UI `block_overdraft` no contrato~~ ✅
5. ~~Export ledger por contrato~~ ✅

### Sprint B — Operacional (1–2 semanas)
1. ~~Anexos/fotos na OS (storage + credenciado)~~ ✅
2. ~~Histórico por ativo~~ ✅ (veículos e embarcações)
3. ~~Completar transições de status no gestor~~ ✅
4. ~~Notificações in-app faltantes~~ ✅ (marcos OS + preventiva vencendo)
5. ~~Cliente dashboard: frota completa (máquinas/aeronaves)~~ ✅

### Sprint C — Homologação (1 semana)
1. ~~Testes E2E cliente + credenciado~~ ✅
2. ~~Revisão visual telas secundárias (mapa, combustível)~~ ✅
3. ~~README + migrations documentadas~~ ✅
4. ~~Checklist financeiro~~ ✅ (100% — incl. teste concorrência)

### Sprint D — Backlog (quando cliente pedir)
1. Manutenção preventiva
2. E-mail / WhatsApp
3. IA Fase 1

---

## Controle de progresso

| Sprint | Itens P0+P1 alvo | Concluídos | % |
|--------|------------------|------------|---|
| Atual | — | — | ~82% MVP estimado |
| Sprint A | 5 | 5 | 100% |
| Sprint B | 5 | 5 | 100% |
| Sprint C | 4 | 4 | 100% |

*Atualize esta tabela ao fechar cada sprint.*

---

## Anexo — Mapa módulo × arquivo principal

| Módulo | Onde está no código |
|--------|---------------------|
| Financeiro | `src/lib/finance.ts`, `src/components/financial/*`, migrations `01`, `09` |
| OS workflow | `ServiceOrdersPage`, `CredenciadoServiceOrders`, `os-workflow.ts` |
| Orçamentos | `BudgetsPage`, `ClienteBudgetsPage`, migration `06` |
| Contratos/NE | `ContractsPage`, `ContractDetailModal`, `EmpenhosTab` |
| Dashboard gestor | `GestorDashboard.tsx`, `src/components/dashboard/*` |
| Notificações | `NotificationBell`, `notifications.ts`, migration `04–05` |
| Frota | `VehiclesPage`, `VesselsPage`, `MachinesPage`, `AircraftPage` |
| Relatórios | `ReportsPage`, `src/lib/export.ts` |
| Auditoria | `AuditPage`, `src/lib/audit.ts`, migration `12` |
| Usuários | `UsersPage`, `supabase/functions/create-user` |
| E2E | `e2e/*.spec.ts` |

---

**Sprint C concluída.** Ver `docs/revisao-implantacao-agosto-2026.md` para revisão completa.
