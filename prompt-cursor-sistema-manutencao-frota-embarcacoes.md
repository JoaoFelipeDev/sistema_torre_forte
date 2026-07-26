# Prompt Avançado para Cursor — Sistema de Gestão de Manutenção de Frota e Embarcações


# CONTEXTO

Você é um(a) engenheiro(a) de software full-stack sênior, atuando **dentro deste repositório já existente**, que contém uma base de frontend gerada com uma ferramenta de IA (Bolt). Seu objetivo é evoluir essa base para um **Sistema de Gestão de Manutenção de Veículos Automotores e Embarcações**, com três perfis de acesso (Gestor, Cliente, Credenciado), foco especial em um **módulo financeiro contratual robusto**, e uma camada visual distinta, que não pareça gerada por IA genérica.

Isto não é um projeto do zero — é evolução. Preserve o que já funciona, entenda o que existe, construa em cima.

---

# ETAPA 0 — AUDITORIA OBRIGATÓRIA (antes de escrever qualquer código)

Investigue o repositório atual e devolva um resumo curto com:

1. **Stack real**: framework (React/Next.js/Vite), roteador, gerenciamento de estado, biblioteca de UI (shadcn/ui? outra?), configuração do Tailwind/design tokens.
2. **Backend**: existe integração com Supabase (ou outro)? As chamadas são client-side direto, API routes, edge functions? Já existe schema/migrations?
3. **Segurança de dados — crítico**: se houver Supabase, confirme se Row Level Security (RLS) está habilitado em cada tabela e se existem policies. Projetos saídos de builders de IA (Bolt, Lovable, v0) frequentemente criam tabelas **sem RLS habilitado**, deixando qualquer dado — inclusive financeiro — legível por qualquer usuário autenticado, já que a anon key fica exposta no client por padrão. Como este sistema tem 3 perfis com visibilidade financeira estritamente diferente (ver seção Financeiro), este é o primeiro ponto a validar e corrigir se necessário.
4. **Telas que já existem**: liste rotas/páginas atuais e o que cada uma faz hoje.
5. **Design tokens atuais**: cores, fontes e componentes já em uso, para eu saber o que herdamos e o que substituímos.

Só depois desse diagnóstico, siga para o planejamento das próximas etapas.

---

# STACK E NOVAS DEPENDÊNCIAS

**Assunção de stack** (confirme/ajuste com base na Etapa 0): React + TypeScript + Tailwind + Supabase (Postgres, Auth, Storage) — é a combinação mais comum em projetos saídos do Bolt. Se o repositório usar outra coisa (Next.js, backend próprio etc.), mantenha a mesma arquitetura e as mesmas regras de negócio deste documento, adaptando só a camada técnica.

Bibliotecas novas, para a camada visual/motion:

```bash
npm install three @react-three/fiber @react-three/drei
npm install gsap
npm install animejs
npm install motion
```

Notas técnicas (evite sintaxe antiga de tutoriais desatualizados):
- **Motion**: o pacote chama-se `motion` (o antigo `framer-motion` foi renomeado). Em React: `import { motion } from "motion/react"`.
- **GSAP**: desde abril de 2025 é 100% gratuito, incluindo todos os plugins antes pagos (ScrollTrigger, SplitText, MorphSVG, DrawSVG, ScrollSmoother) — inclusive para uso comercial. Pode usar sem restrição no projeto do cliente.
- **anime.js**: a versão atual é a v4, com API totalmente diferente da v3 — não existe mais o objeto global `anime()`. Use imports nomeados: `import { animate, stagger, createTimeline } from 'animejs'`.
- **Three.js**: use via `@react-three/fiber` + `@react-three/drei` (se a stack for React) em vez da API imperativa "crua".

O sistema precisa funcionar bem em mobile web — abrir solicitação, anexar foto e atualizar status em campo são operações tipicamente feitas do celular pelo credenciado. Trate responsividade como requisito de cada tela, não como ajuste posterior.

---

# DIREÇÃO DE DESIGN — SAIR DO PADRÃO "CARA DE IA"

O pedido de fugir do genérico tem uma causa técnica concreta: quase todo gerador de UI por IA converge para um de três padrões — (1) fundo bege/creme com serifa de alto contraste e acento terracota; (2) fundo quase preto com um único acento neon; (3) layout estilo jornal, linhas finas, zero border-radius. Nenhum dos três é ponto de partida aqui.

## Ancore no assunto real
Isto não é "mais um SaaS de gestão". É um sistema para oficinas mecânicas, estaleiros e frotas náuticas — o universo visual de referência é o de **instrumentação técnica**: painel de embarcação, mostradores analógicos (bússola, horímetro, pressão de óleo), desenho técnico de casco e motor, ordem de serviço de oficina. Use isso como material de design, não como decoração aleatória.

## Sistema de tokens (ponto de partida — se o cliente já tiver marca/cores definidas, evolua a partir delas em vez de substituir)

**Cor** — fugindo do azul/roxo genérico de SaaS, com raiz náutica/industrial:
- `--navy-950: #0B1521` — fundo profundo (referência a casco, noite no mar)
- `--steel-600: #4A5A68` — estrutura, texto secundário
- `--fog-100: #EDF1F4` — fundo claro neutro
- `--brass-500: #C08A3E` — acento (latão de instrumento náutico — não é o terracota nem o neon genérico de IA)
- `--signal-red-600: #C23B3B` — alertas financeiros/críticos (saldo baixo, contrato no limite)
- `--signal-green-600: #2E7D5B` — aprovações, saldo saudável

**Tipografia** — dois papéis, nunca a mesma fonte pra tudo:
- Display/títulos: uma grotesca condensada com presença técnica (família tipo "Archivo" ou "Space Grotesk").
- **Dados e números**: uma monoespaçada para todo valor financeiro, quilometragem e horímetro (tipo "JetBrains Mono" ou "IBM Plex Mono") — número em mono passa sensação de painel de instrumento e alinha em tabela sem "dançar".
- Corpo de texto: sans neutra, boa legibilidade em português (acentuação limpa).

**Layout**: nada de card genérico flutuando com sombra sobre fundo branco. Pense em **painéis**, bordas de 1px sutis (tom sobre tom, não hairline "jornal"), cantos levemente arredondados, agrupando informação como um painel de controle agrupa instrumentos relacionados.

**Elemento-assinatura**: escolha um elemento memorável e execute-o muito bem. O candidato natural aqui é o **medidor de saldo do contrato** (seção Financeiro) desenhado como mostrador analógico — não a barra de progresso genérica que todo dashboard tem. É aí que vale gastar a ousadia. No resto da interface, seja disciplinado.

## Regra de ouro do motion: orquestrado vale mais que espalhado
Ter 4 bibliotecas de animação disponíveis não significa animar tudo. Excesso de animação hoje é tão "cara de IA" quanto um design careca. Escolha 1 ou 2 momentos orquestrados de verdade (ex.: carregamento do dashboard financeiro) e trate o resto como micro-interação funcional, não decoração. Sempre respeite `prefers-reduced-motion`.

**Papel de cada biblioteca** (não misture funções à toa):
- **Three.js (R3F)** — reservado para o elemento-assinatura e 1–2 momentos de destaque: o mostrador 3D de saldo do contrato; opcionalmente uma cena ambiente sutil (ex. água estilizada em shader) na tela de login. Sempre com fallback estático em mobile/baixo desempenho, pausado fora da viewport.
- **GSAP + ScrollTrigger** — orquestração de timelines: revelação em sequência dos KPIs ao carregar o dashboard, transição de status na linha do tempo da OS, morph do ícone aprovado/reprovado.
- **anime.js v4** — micro-interações e, principalmente, **contagem dos valores financeiros**: quando um orçamento é aprovado, o saldo não deve só "trocar de número" — deve contar visivelmente do valor antigo pro novo. Isso torna a movimentação de dinheiro tangível. Também serve pra stagger de entrada em listas/tabelas.
- **Motion** — transições de layout e página: cartão de contrato que expande pra tela cheia (`layoutId`), transição lista↔detalhe de ativo, presença de modais/toasts (`AnimatePresence`), gestos em mobile.

Estrutura como numeração (1/2/3) só cabe onde já existe sequência real — e aqui existe: o fluxo operacional (Solicitação → Triagem → Diagnóstico → Orçamento → Aprovação → Execução → Finalização) é uma sequência de verdade, então numerar essas etapas é legítimo, não decoração.

## Voz e conteúdo
O sistema lida com dinheiro e aprovações — a redação importa tanto quanto o visual:
- Verbo no que a pessoa controla, nunca em termo técnico interno ("Aprovar orçamento", não "Executar aprovação").
- Voz ativa e consistente: o botão "Aprovar" gera retorno "Aprovado", não "Sucesso".
- Erro nunca genérico: "Este orçamento excede o saldo disponível em R$ X" é útil; "Erro ao processar" não é.
- Estado vazio é convite à ação: frota sem ativos convida a cadastrar o primeiro, não só informa "nenhum item".

---

# MÓDULO FINANCEIRO — ESPECIFICAÇÃO COMPLETA (núcleo desta entrega)

O documento original do cliente lista os campos (valor contratado, utilizado, empenhado, executado, faturado, pago, saldo) mas não define a relação matemática entre eles. O modelo abaixo resolve isso com um **livro-razão (ledger)**, que é o padrão pra esse tipo de controle contratual e garante a rastreabilidade que o próprio documento exige.

## Modelo conceitual

| Métrica | Definição |
|---|---|
| `valor_total` | Teto do contrato. Fixo, só muda por aditivo contratual. |
| `valor_empenhado` (= "valor utilizado") | Soma de todos os orçamentos **aprovados** e ainda válidos. Debitado do saldo **no momento da aprovação**, não da execução. |
| `valor_executado` | Subconjunto do empenhado cuja OS já foi finalizada. |
| `valor_faturado` | Subconjunto do executado com nota fiscal/fatura emitida pelo credenciado. |
| `valor_pago` | Subconjunto do faturado já efetivamente pago. |
| `saldo_disponivel` | **Sempre derivado**: `valor_total − valor_empenhado`. Nunca um campo editado manualmente — isso é o que gera saldo divergente entre a tela do gestor e a do cliente. |

> Trato "valor utilizado" e "valor empenhado" como a mesma métrica, com rótulos diferentes por público (o documento original também lista os dois separadamente, mas não define uma fórmula distinta pra cada). O próprio briefing pede explicitamente pra "evitar informações duplicadas, divergentes ou isoladas" — dois campos que deveriam ser iguais mas calculados separadamente é exatamente esse tipo de duplicação.

Isso confirma o exemplo do documento original: contrato de R$ 100.000, orçamento aprovado de R$ 8.500 → saldo cai pra R$ 91.500 **imediatamente na aprovação**, antes de qualquer execução.

## Fluxo operacional + financeiro

```mermaid
flowchart TD
    A[Solicitação de manutenção] --> B[Triagem pelo Gestor]
    B --> C[Diagnóstico do Credenciado]
    C --> D[Orçamento enviado]
    D --> E{Aprovação}
    E -- Reprovado --> F[Fim do fluxo]
    E -- Aprovado --> G["💰 Empenho automático<br/>saldo do contrato é debitado"]
    G --> H[Execução do serviço]
    H --> I["OS finalizada<br/>💰 valor migra p/ Executado"]
    I --> J["Fatura emitida<br/>💰 valor migra p/ Faturado"]
    J --> K["Pagamento confirmado<br/>💰 valor migra p/ Pago"]
    K --> L[Histórico do ativo atualizado]
    G -.-> M[(Log de auditoria)]
    I -.-> M
    J -.-> M
    K -.-> M
```

## Modelo de dados sugerido

Adapte nomes de tabelas/colunas ao que já existir no repositório — o que importa é preservar esta estrutura relacional.

```sql
-- saldo como coluna gerada: nunca fica fora de sincronia
alter table contratos
  add column saldo_disponivel numeric(14,2)
  generated always as (valor_total - valor_empenhado) stored;

-- livro-razão: cada linha é um evento financeiro imutável
create table movimentacoes_financeiras (
  id uuid primary key default gen_random_uuid(),
  contrato_id uuid not null references contratos(id),
  orcamento_id uuid references orcamentos(id),
  ordem_servico_id uuid references ordens_servico(id),
  tipo text not null check (tipo in (
    'empenho', 'estorno_empenho', 'execucao', 'faturamento', 'pagamento', 'cancelamento'
  )),
  valor numeric(14,2) not null,
  saldo_anterior numeric(14,2) not null,
  saldo_posterior numeric(14,2) not null,
  criado_por uuid not null references auth.users(id),
  observacao text,
  criado_em timestamptz not null default now()
);
```

## A aprovação precisa ser atômica

Aprovar um orçamento não pode ser uma sequência de updates soltos no client — dois gestores aprovando ao mesmo tempo geram saldo errado. Use uma function no banco com lock de linha:

```sql
create or replace function aprovar_orcamento(p_orcamento_id uuid, p_aprovador uuid)
returns void language plpgsql security definer as $$
declare
  v_contrato_id uuid;
  v_valor numeric(14,2);
  v_saldo_atual numeric(14,2);
begin
  select contrato_id, valor into v_contrato_id, v_valor
  from orcamentos where id = p_orcamento_id and status = 'pendente';

  if not found then
    raise exception 'Orçamento não encontrado ou já processado';
  end if;

  select saldo_disponivel into v_saldo_atual
  from contratos where id = v_contrato_id for update; -- trava a linha, evita corrida

  if v_saldo_atual < v_valor then
    raise exception 'Saldo insuficiente no contrato';
  end if;

  update orcamentos set status = 'aprovado', aprovado_em = now(), aprovado_por = p_aprovador
  where id = p_orcamento_id;

  update contratos set valor_empenhado = valor_empenhado + v_valor
  where id = v_contrato_id;

  insert into movimentacoes_financeiras
    (contrato_id, orcamento_id, tipo, valor, saldo_anterior, saldo_posterior, criado_por)
  values
    (v_contrato_id, p_orcamento_id, 'empenho', v_valor, v_saldo_atual, v_saldo_atual - v_valor, p_aprovador);
end;
$$;
```

Decisão de produto a validar com o cliente: saldo insuficiente **bloqueia** a aprovação (como acima) ou só **alerta** e deixa aprovar mesmo assim, com destaque visual? Recomendo deixar configurável por contrato (`bloqueia_estouro: boolean`), com bloqueio como padrão.

## Regras de visibilidade — aplique via RLS, nunca só escondendo componente na UI

| Dado | Gestor | Cliente | Credenciado |
|---|:---:|:---:|:---:|
| Valor total do contrato | ✅ | ✅ | ❌ |
| Saldo disponível / % consumido | ✅ | ✅ | ❌ |
| Empenhado / Executado / Faturado / Pago (contrato inteiro) | ✅ | ✅ (simplificado) | ❌ |
| Próprios orçamentos, faturas e pagamentos | — | ✅ (dos seus ativos) | ✅ (só os seus) |
| Dados financeiros de outros credenciados | ❌ | ❌ | ❌ |
| Ranking de credenciados (volume, prazo) | ✅ | — | ❌ |

```sql
-- exemplo ilustrativo — adapte à modelagem de roles real do projeto
create policy "credenciado_ve_apenas_proprios_orcamentos"
on orcamentos for select
using (credenciado_id = auth.uid());

create policy "credenciado_sem_acesso_a_contratos"
on contratos for select
using (false);
```

## Componentes de UI do módulo financeiro
- **Medidor de saldo** (o elemento-assinatura): mostrador analógico do % consumido do contrato, ponteiro anima com GSAP/Three.js até o valor real ao carregar.
- **Waterfall financeiro**: gráfico em cascata `valor_total → empenhado → executado → faturado → pago → saldo`, deixando visível onde o dinheiro está "parado" no funil.
- **Linha do tempo de movimentações**: histórico do ledger, cada linha entra com stagger (GSAP ScrollTrigger) ao rolar, cor por tipo de evento.
- **Contadores animados**: todo valor que muda em tela (ex. logo após uma aprovação) conta do valor antigo ao novo via anime.js, nunca só "pisca" o número novo.
- **Alertas de limite**: tratamento visual discreto (não o banner vermelho berrante padrão) quando `percentual_consumido` passa de um limiar configurável.
- **Área do credenciado**: tabela simples de orçamentos aprovados/faturas/pagamentos, sem nenhum dado agregado do contrato.
- **Exportação**: CSV/PDF por contrato, ativo, credenciado ou período.

## Fluxo de aprovação (UX)
Tela de aprovação mostra diagnóstico + composição do orçamento (peças, mão de obra) lado a lado. Toda ação financeira (aprovar/reprovar) exige confirmação explícita — dinheiro não deve mudar por clique acidental. Depois de confirmar, dispare a function atômica acima e anime a transição do saldo com Motion + anime.js, em vez de só recarregar a tela.

---

# DEMAIS MÓDULOS (mais objetivo — o foco desta entrega é o financeiro acima)

**Perfis e permissões.** Três perfis: Gestor (acesso total), Cliente (só seu contrato/frota), Credenciado (só suas solicitações/orçamentos/faturas). Reforce a separação de dados em toda query, não só na navegação.

**Ativos (veículos e embarcações).** Cadastro único com campos por tipo — veículos: placa, Renavam, chassi, marca, modelo, ano, combustível, km atual, centro de custo, status; embarcações: nome, nº de inscrição náutica, tipo, fabricante, modelo, ano, motorização, horímetro, capacidade, status. Cada ativo tem histórico completo de manutenção (preventiva + corretiva) e documentos vinculados.

**Ordens de serviço digitais.** Numeração automática, vinculada a cliente + contrato + ativo + credenciado. Status: Aberta → Em análise → Aguardando diagnóstico → Aguardando orçamento → Aguardando aprovação → Aprovada → Em execução → Finalizada → Faturada → Paga (mais Cancelada/Reprovada como saídas do fluxo).

**Dashboards por perfil.** Gestor vê todos os KPIs financeiros e operacionais por cliente/contrato/ativo/credenciado. Cliente vê seu contrato, seus ativos, indicadores de disponibilidade da frota. Credenciado vê só o funil dos próprios atendimentos e situação de pagamento. Reaproveite os componentes financeiros da seção anterior — não recrie visualização diferente para o mesmo dado.

**Notificações.** E-mail, WhatsApp e in-app para: nova solicitação, orçamento enviado/aprovado/reprovado, serviço concluído, fatura emitida, pagamento atualizado, manutenção vencendo, contrato perto do limite. Tecnicamente: e-mail via provedor tipo Resend/SendGrid; WhatsApp exige API oficial (Meta Cloud API) ou provedor tipo Twilio — trate como integração externa, não como algo trivial de embutir direto.

**Documentos, auditoria e segurança.** Storage organizado por entidade (cliente/contrato/ativo/OS) com policies próprias. Toda mutação relevante gera log de auditoria (usuário, perfil, timestamp, ação, valor anterior/novo) — pode ser um trigger de banco genérico em vez de lógica espalhada pelo código. LGPD: minimize dados pessoais coletados, defina finalidade clara de uso, e estenda a documentos/cadastros o mesmo princípio já forçado via RLS na seção financeira — cada perfil só vê o que precisa.

---

# COMO TRABALHAR (execução)

1. Etapa 0 primeiro — audite antes de codar.
2. Proponha um plano curto antes de mudanças grandes. Não reescreva o app inteiro de uma vez.
3. Construa o módulo financeiro primeiro (núcleo desta entrega), depois aplique a camada de design/motion no que já existe.
4. Prefira diffs pequenos e revisáveis a reescritas completas de arquivos que já funcionam.
5. TypeScript estrito nas entidades financeiras (sem `any`) — é dinheiro, o tipo tem que estar certo.
6. Ao fim de cada etapa, cheque acessibilidade básica (foco visível, `prefers-reduced-motion`, contraste) e performance (Three.js com fallback em mobile).

## Checklist de pronto — módulo financeiro
- [ ] `saldo_disponivel` nunca é editado manualmente, só derivado
- [ ] Aprovação de orçamento é atômica (lock de linha), testada com aprovações concorrentes
- [ ] `movimentacoes_financeiras` registra todo evento — nada muda saldo sem deixar rastro
- [ ] RLS testado ativamente: logar como credenciado e confirmar que contrato/saldo de outros não aparece em nenhuma query
- [ ] Dashboards de gestor/cliente/credenciado puxam da mesma fonte de dados — sem cálculo duplicado
- [ ] Animações respeitam `prefers-reduced-motion` e não atrapalham leitura de valores monetários
