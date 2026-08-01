# Simulação de uso — massa de demo

Script para popular o ambiente com **4 clientes**, **12 credenciados**, frota, contratos, chamados abertos e usuários de login.

## Pré-requisitos

1. Migrations **00 → 16** aplicadas no Supabase
2. Usuário **gestor** existente (ex.: `gestor@gmail.com`)
3. **Service role key** no `.env`:

```env
VITE_SUPABASE_URL=https://seu-projeto.supabase.co
VITE_SUPABASE_ANON_KEY=sua-anon-key
SUPABASE_SERVICE_ROLE_KEY=sua-service-role-key
```

A service role está em: **Supabase Dashboard → Project Settings → API → service_role** (secret).  
Nunca commite essa chave.

## Executar o seed

```bash
npm run seed:demo
```

Reaplicar senhas dos usuários demo:

```bash
npm run seed:demo:reset
```

O script é **idempotente**: pode rodar várias vezes sem duplicar CNPJs/contratos/placas.

## Contas criadas

Senha padrão: **`123456`** (ou `SEED_DEMO_PASSWORD` no ambiente)

| E-mail | Perfil | Entidade |
|--------|--------|----------|
| `sim.cliente1@torreforte.test` | Cliente | TransLog Transportes (veículos) |
| `sim.cliente2@torreforte.test` | Cliente | Nautilus Operações Marítimas |
| `sim.cliente3@torreforte.test` | Cliente | Terra Forte Construções |
| `sim.cliente4@torreforte.test` | Cliente | Horizonte Aviação |
| `sim.cred01@torreforte.test` … `sim.cred12@torreforte.test` | Credenciado | 12 oficinas/náuticas/estaleiros |

Cada cliente recebe:

- 1 contrato ativo com saldo
- Frota (veículos, embarcações, máquinas ou aeronaves)
- 1 OS em status **aberta** com convites para 5 credenciados

Os 12 credenciados têm **latitude/longitude** para testar o mapa e a ordenação por proximidade.

## Teste automatizado do fluxo

```bash
npm run test:e2e -- e2e/demo-mass-flow.spec.ts
```

## Simulação manual automatizada (roteiro completo + screenshots)

Executa o passo a passo sugerido (gestor → 2 credenciados → cliente → mapa) e salva capturas em `docs/simulacao-screenshots/`:

```bash
npm run simulate:manual
```

Variáveis opcionais:

```env
E2E_DEMO_CLIENT_EMAIL=sim.cliente1@torreforte.test
E2E_DEMO_CRED_EMAIL=sim.cred01@torreforte.test
SEED_DEMO_PASSWORD=123456
```

## Roteiro manual sugerido

1. **Gestor** → Ordens de Serviço → abrir OS da TransLog → marcar 8–10 credenciados → Direcionar cotação
2. **sim.cred01@** e **sim.cred02@** → Solicitações → enviar propostas com valores diferentes
3. **sim.cliente1@** → Cotações → comparar e escolher a melhor proposta
4. **Gestor** → Orçamentos → confirmar status Aprovado
5. **Mapa** → verificar 12 credenciados no mapa
6. **Preventiva** → cadastrar plano para veículo da TransLog
