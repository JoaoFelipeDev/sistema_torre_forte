# Torre Forte — Proposta de Inteligência Artificial

**Documento para apresentação ao cliente**  
**Versão:** 1.0 · **Data:** agosto/2026  
**Sistema:** Torre Forte — Gestão de Frotas, Embarcações e Manutenção

---

## 1. Resumo executivo

O Torre Forte já possui **métricas, cálculos financeiros e dashboards** confiáveis (contratos, empenhos, OS, frota). A proposta não é substituir isso por “IA que calcula”, e sim adicionar um **copiloto inteligente** que:

- responde perguntas em linguagem natural sobre a operação;
- **explica** indicadores e alertas (o “por quê”);
- acelera leitura de documentos (PDF, laudos, empenhos);
- apoia gestor, cliente e credenciado no dia a dia.

**Princípio de ouro:** todos os **números vêm do banco de dados** (Supabase). A IA interpreta, resume e sugere — **não inventa saldo, empenho ou status**.

**Investimento em API:** com uso típico de uma operação pequena/média, a expectativa é **dezenas de reais por mês** (equivalente a **US$ 10–50/mês**), não centenas — desde que se use modelos adequados (Haiku/Sonnet) e arquitetura com ferramentas (tools), não chat genérico.

---

## 2. Situação atual vs. oportunidade

| Hoje | Com IA (proposta) |
|------|-------------------|
| Dashboard com KPIs e gráficos | Mesmos KPIs + **perguntas em português** (“Quanto restou no contrato X?”) |
| Alertas por limiar (ex.: 85% empenhado) | Alertas + **briefing narrado** (“Subiu por causa destas 3 OS…”) |
| Upload de PDF (contrato, empenho) | **Extração automática** de campos + conferência com o lançado |
| Credenciado digita laudo/orçamento manualmente | **Rascunho assistido** a partir de texto e fotos |
| Cliente liga/e-mail para entender saldo | **Portal explica** contrato e movimentação em linguagem simples |

---

## 3. O que a IA pode fazer (por prioridade)

### Fase 1 — Assistente “Torre de Controle” (recomendado para MVP)

Painel de chat no dashboard do **gestor**, integrado ao layout atual (dark/lime), com acesso seguro aos dados reais.

**Exemplos de perguntas:**

- “Quanto do contrato da [Cliente] já foi empenhado e quanto falta?”
- “Quais OS estão paradas há mais de 7 dias aguardando orçamento?”
- “Compare volume e valor faturado: mês passado vs. este mês.”
- “Por que o saldo do contrato caiu esta semana?”
- “Liste credenciados com mais OS em aberto.”

**Como funciona tecnicamente:** a API (ex.: Claude) recebe a pergunta e chama **funções** que consultam o Supabase (contratos, OS, frota, financeiro). A resposta é montada com **dados verificados**.

**Valor para o cliente:** menos tempo caçando informação; decisão mais rápida na torre de controle.

**Esforço estimado de implementação:** 2–3 semanas.

---

### Fase 2 — Alertas inteligentes e resumos

Notificações que já existem (contrato no limite, OS atrasada) ganham **texto explicativo**:

- “Contrato CADIM atingiu 87% de empenho. Principais drivers: OS-1011 (R$ 1.200), OS-1008…”
- “Lead time médio subiu 40% no credenciado [Nome].”
- **Resumo semanal** automático para gestor (PDF ou e-mail): OS abertas, aprovadas, saldo, destaques.

**Valor:** gestão proativa sem aumentar carga de relatório manual.

**Esforço:** 1–2 semanas (após Fase 1).

---

### Fase 3 — Documentos (PDF, laudo, empenho, NF)

Aproveita uploads já previstos no sistema:

- extrair dados de **empenho / ANX III / orçamento** para pré-preencher formulários;
- resumir **laudo técnico** da OS;
- **conferir** se valor do PDF bate com o lançado e sinalizar divergência.

**Valor:** menos digitação, menos erro humano, auditoria mais fácil.

**Esforço:** 2–4 semanas.

---

### Fase 4 — Copiloto credenciado e busca no histórico

Para oficinas, estaleiros e prestadores:

- sugestão de **checklist de diagnóstico** (tipo de ativo + descrição);
- rascunho de **orçamento** (peças, MO, observações);
- “**OS parecida** nesta embarcação/veículo” — busca no histórico.

**Valor:** padronização e velocidade em campo.

**Esforço:** 3–4 semanas.

---

### Fase 5 — Copiloto cliente e relatórios narrados

Para o perfil **cliente**:

- explicar contrato, empenho, executado, saldo em linguagem clara;
- resumo mensal da **sua** frota e contratos.

Para **relatórios/auditoria:**

- “Gere relatório executivo da semana”;
- resumo de log de auditoria (“quem alterou o quê”).

**Esforço:** 2–3 semanas (pode ser paralelo à Fase 4).

---

## 4. O que **não** recomendamos no início

| Evitar | Motivo |
|--------|--------|
| IA calcular saldo “do zero”, sem consultar o banco | Risco de resposta incorreta |
| Aprovar orçamento/OS automaticamente | Compliance e responsabilidade legal |
| Chat genérico sem acesso aos dados | Pouco valor; parece “ChatGPT colado no site” |
| Modelo mais caro (Opus) para tudo | Custo desnecessário para consultas simples |
| Treinar modelo próprio (fine-tuning) | Caro e desnecessário; RAG + tools resolve a maior parte |

---

## 5. Arquitetura proposta (visão simplificada)

```
┌─────────────────────────────────────────────────────────┐
│  Torre Forte (React) — painel chat / alertas / PDF      │
└──────────────────────────┬──────────────────────────────┘
                           │ HTTPS + JWT (perfil gestor/cliente/credenciado)
                           ▼
┌─────────────────────────────────────────────────────────┐
│  Supabase Edge Function — “assistente-torre”            │
│  · autenticação · rate limit · log de auditoria         │
└──────────────────────────┬──────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│  API Claude (Anthropic) ou equivalente                  │
│  · prompt do sistema · escolha de tools · resposta PT   │
└──────────────────────────┬──────────────────────────────┘
                           │ tools (funções tipadas)
                           ▼
┌─────────────────────────────────────────────────────────┐
│  Supabase PostgreSQL — mesmas regras RLS por perfil     │
│  contratos · OS · frota · financeiro · documentos       │
└─────────────────────────────────────────────────────────┘
```

**Segurança:** cada perfil só enxerga o que já enxerga hoje (gestor / cliente / credenciado). A IA não bypassa permissões.

**Opcional (fase posterior):** embeddings para buscar laudos e PDFs similares (RAG).

---

## 6. Custos de API — estimativa realista

> Preços abaixo com base na tabela pública Anthropic (ago/2026), em **USD por milhão de tokens (MTok)**.  
> Câmbio ilustrativo: **US$ 1 ≈ R$ 5,50** (ajustar na proposta comercial).  
> Fonte: [https://platform.claude.com/docs/en/about-claude/pricing](https://platform.claude.com/docs/en/about-claude/pricing)

### 6.1 Modelos recomendados para o Torre Forte

| Modelo | Input / MTok | Output / MTok | Uso sugerido |
|--------|--------------|---------------|--------------|
| **Claude Haiku 4.5** | US$ 1,00 | US$ 5,00 | Classificação, extração, respostas curtas, alto volume |
| **Claude Sonnet 4.6 / 5** | US$ 3,00* | US$ 15,00* | Assistente principal, explicações, tools |
| Claude Opus | US$ 5,00 | US$ 25,00 | Só casos complexos (não necessário no MVP) |

\* Sonnet 5 pode ter preço promocional US$ 2 / US$ 10 até 31/08/2026; depois volta ao padrão US$ 3 / US$ 15.

**Economia adicional (quando aplicável):**

- **Prompt caching:** até ~90% de desconto em trechos repetidos (system prompt, schemas).
- **Batch API:** ~50% de desconto para tarefas assíncronas (relatórios noturnos, resumos semanais).

---

### 6.2 Quanto “gasta” uma pergunta típica?

Estimativa por interação no **Assistente Torre** (Fase 1):

| Componente | Tokens (aprox.) |
|------------|-----------------|
| Prompt do sistema + instruções | 800–1.500 |
| Contexto (pergunta + histórico curto) | 200–800 |
| Chamada de 1–3 tools (dados do banco) | 500–2.000 |
| Resposta ao usuário | 300–1.200 |
| **Total por pergunta** | **~2.000–5.000 tokens** |

Na prática, a maior parte do custo está no **output** (resposta) e em **input** quando se envia muito contexto — daí a importância de **tools** (enviar só o necessário).

---

### 6.3 Cenários mensais (ordem de grandeza)

Premissas: mix de perguntas simples; Fase 1 com Sonnet para qualidade; média **~3.000 tokens input + ~800 tokens output** por interação.

| Cenário | Usuários | Perguntas/mês | Custo API (Sonnet) | Custo API (Haiku) | Em reais* (Sonnet) |
|---------|----------|---------------|--------------------|-------------------|---------------------|
| **Leve** | 2–3 gestores | 300 | **~US$ 5–8** | **~US$ 2–3** | **~R$ 28–44** |
| **Moderado** | 5–8 usuários | 1.500 | **~US$ 25–40** | **~US$ 8–15** | **~R$ 140–220** |
| **Intenso** | 15+ usuários | 5.000 | **~US$ 80–120** | **~US$ 25–45** | **~R$ 440–660** |
| **+ PDF (Fase 3)** | — | +200 docs/mês | **+US$ 15–40** | **+US$ 5–15** | **+R$ 80–220** |

\* Conversão ilustrativa US$ 1 = R$ 5,50.

**Com prompt caching** (system prompt estável): redução típica de **20–40%** no cenário moderado.

**Com relatórios em Batch** (resumo semanal automático): **~50%** mais barato que o mesmo volume em tempo real.

---

### 6.4 Comparativo “barato vs. caro” (mesmo volume: 1.000 perguntas/mês)

| Estratégia | Custo mensal estimado |
|------------|------------------------|
| Haiku para triagem + Sonnet só quando necessário | **US$ 15–25** (~R$ 80–140) |
| Sonnet para tudo (MVP simples) | **US$ 30–45** (~R$ 165–250) |
| Opus para tudo (não recomendado) | **US$ 80–150+** (~R$ 440–825+) |
| Chat sem tools (manda dump de dados no prompt) | **2–5× mais caro** + pior qualidade |

**Mensagem para o cliente:** o custo de API é **previsível e baixo** frente ao benefício operacional — equivalente a uma assinatura de software básica, não a um segundo servidor.

---

### 6.5 Custos além da API (transparência)

| Item | Observação |
|------|------------|
| **Desenvolvimento** | Fases 1–5 (escopo acima); orçamento à parte com a equipe Torre Forte |
| **Supabase** | Edge Functions incluídas no plano; volume extra de DB/storage conforme uso atual |
| **Anthropic** | Pay-as-you-go; sem mínimo obrigatório; billing por token |
| **Monitoramento** | Logs de perguntas/tools (sem gravar dados sensíveis desnecessários) |

Não há necessidade de **GPU própria** nem de **servidor de IA dedicado** para o MVP.

---

## 7. Roadmap sugerido

| Fase | Entrega principal | Prazo indicativo | Custo API esperado |
|------|-------------------|------------------|--------------------|
| **1** | Chat Torre + tools (métricas, OS, contratos, funil) | 2–3 semanas | Baixo (início leve) |
| **2** | Alertas narrados + resumo semanal | +1–2 semanas | Baixo/moderado |
| **3** | Leitura PDF / conferência de valores | +2–4 semanas | Moderado (+docs) |
| **4** | Copiloto credenciado + histórico | +3–4 semanas | Moderado |
| **5** | Copiloto cliente + relatórios | +2–3 semanas | Baixo (batch) |

**Recomendação:** iniciar **somente Fase 1**, medir uso real por 30–60 dias, depois decidir Fases 2–3 com base em números reais de tokens e feedback dos usuários.

---

## 8. Exemplos de perguntas por perfil

### Gestor
- “Quais contratos passaram de 85% de empenho?”
- “OS em execução por credenciado esta semana.”
- “Valor total faturado no trimestre.”

### Cliente
- “Explique meu saldo de contrato.”
- “Quais embarcações tiveram OS no último mês?”

### Credenciado
- “Resuma o diagnóstico desta OS em 3 linhas para o cliente.”
- “Sugira itens de orçamento para revisão de motor.”

---

## 9. Métricas de sucesso (como avaliar o ROI)

Após 60 dias da Fase 1:

- tempo médio para obter uma informação (antes vs. depois);
- número de perguntas por semana / usuário ativo;
- custo real de API vs. estimativa deste documento;
- satisfação (NPS interno) gestor/cliente;
- redução de chamados/e-mails repetitivos sobre saldo e status de OS.

---

## 10. Próximos passos

1. **Aprovar escopo da Fase 1** (assistente + tools essenciais).
2. Definir **quem** usa no piloto (2–3 gestores).
3. Criar conta Anthropic (ou provedor escolhido) com **limite de gasto mensal** (ex.: US$ 50).
4. Implementar Edge Function + painel chat no Torre Forte.
5. Piloto de 30 dias → relatório de uso e custo → decisão sobre Fases 2 e 3.

---

## Anexo A — Glossário rápido

| Termo | Significado |
|-------|-------------|
| **Token** | Unidade de cobrança da API (~4 caracteres em inglês; português pode variar) |
| **Tool / function calling** | IA chama funções que buscam dados reais no banco |
| **RAG** | Busca em documentos históricos para contexto |
| **RLS** | Row Level Security — regras de quem vê o quê no Supabase |
| **MTok** | Milhão de tokens |

---

## Anexo B — Referências de preço (consultar antes de fechar contrato)

- Anthropic Pricing: https://platform.claude.com/docs/en/about-claude/pricing  
- Prompt caching: https://platform.claude.com/docs/en/build-with-claude/prompt-caching  
- Batch processing: https://platform.claude.com/docs/en/build-with-claude/batch-processing  

*Valores de API sujeitos a alteração pelo provedor. Este documento é uma estimativa para apoio à decisão, não uma proposta comercial vinculante.*

---

**Elaborado para:** Torre Forte  
**Contato técnico:** equipe de desenvolvimento do projeto
