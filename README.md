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

Opcional — usuários de teste:

6. `supabase/migrations/00000000000002_seed_test_users.sql`

### 4. Rodar em desenvolvimento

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
