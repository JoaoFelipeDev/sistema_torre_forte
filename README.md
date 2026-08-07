# Torre Forte

Sistema de Gestão de Manutenção de Veículos Automotores e Embarcações — controle de contratos, ordens de serviço, orçamentos e módulo financeiro contratual com três perfis de acesso (Gestor, Cliente, Credenciado).

## Stack

- **Frontend:** React 18 + TypeScript + Vite + Tailwind CSS
- **Backend:** Supabase (PostgreSQL, Auth, Row Level Security)
- **Mapas:** Leaflet
- **Motion:** GSAP, anime.js v4, Motion, Three.js (R3F)

## Pré-requisitos

- Node.js 18+
- Conta no [Supabase](https://supabase.com) com projeto criado

## Configuração

### 1. Instalar dependências

```bash
npm install
```

### 2. Variáveis de ambiente

Copie o arquivo de exemplo e preencha com as credenciais do seu projeto Supabase:

```bash
cp .env.example .env
```

Edite `.env` com a URL e a chave anon do painel **Project Settings → API**.

### 3. Banco de dados

No SQL Editor do Supabase, execute as migrations em ordem:

1. `supabase/migrations/00000000000000_baseline_schema.sql`
2. `supabase/migrations/00000000000001_financial_ledger.sql`
3. `supabase/migrations/00000000000003_fix_auth_signup_trigger.sql` — **obrigatório** se o cadastro retornar `Database error saving new user`
4. `supabase/migrations/00000000000004_notifications.sql` — notificações in-app (sino no header)
5. `supabase/migrations/00000000000005_notify_by_role.sql` — RPCs para notificar entre perfis (cliente → gestor)
6. `supabase/migrations/00000000000006_client_budget_approval.sql` — aprovação de orçamento pelo cliente
7. `supabase/migrations/00000000000007_execution_release_workflow.sql` — liberação de execução
8. `supabase/migrations/00000000000008_fix_rls_recursion.sql` — correção RLS recursivo
9. `supabase/migrations/00000000000009_commitment_notes.sql` — notas de empenho (NE)
10. `supabase/migrations/00000000000010_vessel_technical_fields.sql` — campos técnicos embarcações
11. `supabase/migrations/00000000000011_machines_and_aircraft.sql` — máquinas e aeronaves
12. `supabase/migrations/00000000000012_audit_triggers.sql` — **auditoria automática** (triggers em contratos, OS, orçamentos, ledger, etc.)
13. `supabase/migrations/00000000000013_contract_limit_notifications.sql` — alerta in-app quando contrato atinge ~85% empenhado
14. `supabase/migrations/00000000000014_service_order_attachments.sql` — fotos/PDFs anexados às ordens de serviço
15. `supabase/migrations/00000000000015_preventive_and_os_notifications.sql` — notificações de OS concluída/faturada/paga e preventiva vencendo
16. `supabase/migrations/00000000000016_preventive_plans_extended.sql` — planos preventivos para máquinas/aeronaves + colunas `machine_id`/`aircraft_id`
17. `supabase/migrations/00000000000017_os_invoice_closing.sql` — fechamento da OS com NF (categoria `nota_fiscal` + RPC `submit_os_invoice`)
18. `supabase/migrations/00000000000018_contract_payment_terms.sql` — prazo de recebimento do contrato + margem para pagamento ao credenciado
19. `supabase/migrations/00000000000019_client_os_attachments.sql` — cliente pode anexar fotos/PDFs nas OS + bucket aceita HEIC
20. `supabase/migrations/00000000000020_delete_commitment_note.sql` — RPC para excluir NE e estornar o empenhado do contrato

Opcional — usuários de teste:

- `supabase/migrations/00000000000002_seed_test_users.sql`

### 5. Storage (anexos OS)

Após a migration **14**, confirme no Supabase Dashboard → Storage que o bucket `os-attachments` existe (a migration cria automaticamente). Policies de upload/delete seguem o RLS do perfil.

### 6. Edge Function (criação de usuários pelo gestor)

```bash
npx supabase functions deploy create-user
npx supabase functions deploy delete-user
```

Configure `SUPABASE_SERVICE_ROLE_KEY` nos secrets da function.

### Checklist de deploy

1. Executar migrations **00 → 18** em ordem no SQL Editor
2. Configurar `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`)
3. Deploy das edge functions `create-user` e `delete-user` (gestor cria/exclui usuários)
4. Criar usuários gestor/cliente/credenciado e vincular `client_id` / `credenciado_id` em `profiles`
5. `npm run build` + smoke manual ou `npm run test:e2e`

### 7. Rodar em desenvolvimento

```bash
npm run dev
```

Acesse `http://localhost:5173`.

## Scripts

| Comando | Descrição |
|---------|-----------|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Build de produção |
| `npm run preview` | Preview do build |
| `npm run typecheck` | Verificação TypeScript |
| `npm run lint` | ESLint |
| `npm run test:e2e` | Testes E2E (Playwright) |

### Testes E2E

```bash
npx playwright install chromium
npm run test:e2e
```

### Simulação com massa de demo (4 clientes, 12 credenciados)

Veja [`docs/simulacao-demo-massa.md`](docs/simulacao-demo-massa.md).

```bash
# Adicione SUPABASE_SERVICE_ROLE_KEY no .env, depois:
npm run seed:demo
npm run test:e2e -- e2e/demo-mass-flow.spec.ts
```

Fluxo financeiro (aprovação → saldo):

```bash
npm run test:e2e -- e2e/budget-approval-balance.spec.ts
```

Requer contas **gestor**, **cliente** e **credenciado** no Supabase (com `client_id` / `credenciado_id` vinculados). Variáveis opcionais: `E2E_EMAIL`, `E2E_PASSWORD`, `E2E_CLIENT_EMAIL`, `E2E_CLIENT_PASSWORD`, `E2E_CREDENCIADO_EMAIL`, `E2E_CREDENCIADO_PASSWORD` (ver `.env.example`).

Suites principais:
- `e2e/sprint-verification.spec.ts` — entregas Sprint A/B
- `e2e/cliente-profile.spec.ts` — smoke perfil cliente
- `e2e/credenciado-profile.spec.ts` — smoke perfil credenciado
- `e2e/cliente-credenciado-flow.spec.ts` — fluxo proposta → escolha
- `e2e/budget-approval-concurrency.spec.ts` — concorrência approve_budget (RPC paralelo)
- `e2e/secondary-pages.spec.ts` — mapa, combustível, auditoria
- `e2e/rls-isolation.spec.ts` — isolamento por perfil (smoke)

## Estrutura do projeto

```
src/
├── components/       # Componentes reutilizáveis
│   └── financial/    # Módulo financeiro (medidor, waterfall, ledger)
├── contexts/         # AuthContext (Supabase Auth)
├── lib/              # Cliente Supabase, utils, export
├── pages/
│   ├── gestor/       # Telas do gestor
│   ├── cliente/      # Telas do cliente
│   └── credenciado/  # Telas do credenciado
└── types/            # Tipos TypeScript
supabase/
└── migrations/       # Schema SQL + RLS + functions
```

## Perfis de acesso

| Perfil | Acesso |
|--------|--------|
| **Gestor** | Acesso total — clientes, contratos, frota, OS, orçamentos, auditoria |
| **Cliente** | Próprio contrato, frota e ordens de serviço |
| **Credenciado** | Próprias solicitações, orçamentos e pagamentos (sem dados do contrato) |

## Módulo financeiro

- `available_balance` derivado automaticamente (`total_value - committed_value`)
- Livro-razão imutável em `financial_transactions`
- Aprovação de orçamento atômica via `approve_budget()` com lock de linha
- RLS garante visibilidade por perfil

## Cadastro de usuários

O Supabase **não aceita e-mails fictícios** (`@exemplo.com`, `@test.com`, `@example.com`). Use um e-mail real ou alias:

| Perfil | E-mail sugerido (dev) |
|--------|------------------------|
| Gestor | `seunome+gestor@gmail.com` |
| Cliente | `seunome+cliente@gmail.com` |
| Credenciado | `seunome+credenciado@gmail.com` |

Alternativa: **Authentication → Users → Add user** no painel Supabase (cria sem validação de domínio).

**Erro `Email not confirmed`?** Desative **Confirm email** em Authentication → Providers → Email (recomendado em dev), ou confirme o usuário manualmente em Authentication → Users.

Ao criar conta na tela de login, o trigger `handle_new_user` insere em `profiles`.

**Erro `Database error saving new user`?** Execute a migration `00000000000003_fix_auth_signup_trigger.sql` no SQL Editor.

Depois de criar contas **cliente** ou **credenciado**, vincule no SQL Editor:

```sql
UPDATE profiles SET client_id = '<uuid-do-cliente>' WHERE email = 'cliente@exemplo.com';
UPDATE profiles SET credenciado_id = '<uuid-do-credenciado>' WHERE email = 'credenciado@exemplo.com';
```

## Licença

Projeto privado — Torre Forte.
