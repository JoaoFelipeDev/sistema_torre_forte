# Torre Forte v2 — Plano

**Origem:** reunião com o cliente (João Santos / TRIAX), ~18 min, agosto/2026.  
**Referências mostradas:** portal Prime Benefícios (credenciado) + SISATEC manutenção.  
**Uso:** executar na ordem P0 → P1 → P2 → P3.  
**Atualizado:** 18/08/2026

**Decisões já fechadas**
- Login permanece **somente por e-mail** (sem código/terminal por enquanto).
- A v1 (OS-first, 3 perfis, frota, contratos, cotações) continua; a v2 aprofunda **credenciado, contrato, pagamento e orçamento no padrão do órgão**.
- **Taxa da Torre:** 0–35%, ajustável no contrato da oficina. Base = **orçamento bruto aprovado** da OS (não o valor global do contrato com o órgão).
- **Prazo de pagamento à oficina:** 15 / 30 / 45 / 60 dias corridos **por credenciado**, após o fechamento do mês.
- **Fechamento:** NF em qualquer dia entra no mesmo período; o prazo começa no **último dia do mês**.
- **Desconto da licitação:** % **por contrato do cliente**; a oficina não edita.
- **Sustentação do sistema:** campo de taxa de cadastro no contrato da oficina; texto jurídico fica para o jurídico.
- **Oficina não vê mapa**, lista de serviços nem histórico de preços — só o que for direcionado a ela.

**Legenda:** ⬜ Pendente · 🟡 Parcial na v1 · ✅ Já existe na v1

---

## Visão

A Torre Forte é a **intermediária**: liga a empresa cliente (ex.: Marinha) à oficina credenciada. O órgão não paga a oficina direto. A Torre ganha **% de intermediação** definida no contrato de cada credenciado. O sistema do dia a dia é sustentado também pelas oficinas (taxa de manutenção de cadastro), não só pela entrega do software.

---

## P0 — Financeiro do credenciado

### Regras de pagamento
- [x] Fechamento no **último dia do mês**.
- [x] NF lançada em **qualquer dia do mês** entra no **mesmo período**.
- [x] Só depois do fechamento começa a contar o prazo.
- [x] Prazo **ajustável 15 / 30 / 45 / 60** dias corridos (por oficina; padrão 45).
- [x] Sistema calcula sozinho a **data prevista de pagamento**.
- [x] Exemplo: NF no dia 2 → fecha dia 30 → pagamento 15/30/45/60 dias depois.

`payment_term_days` no contrato do **cliente** continua sendo o prazo do órgão para a Torre. O pagamento da oficina usa `payment_days_after_close` no credenciado.

### Tela “Pagamentos do estabelecimento”
- [x] Lista de faturas com período, data prevista, valor bruto.
- [x] Taxa de administração % e taxa de manutenção de cadastro.
- [x] **Valor líquido a pagar**.
- [x] Exportar Excel/PDF.
- [x] Bruto vs. o que a oficina realmente recebe.

### Taxa da Torre
- [x] % de intermediação por credenciado (0–35%), gravada no cadastro/contrato da oficina.
- [x] Aplicada sobre o **orçamento bruto aprovado** da OS.

---

## P1 — Portal e contrato da oficina

### Área do credenciado
- [x] Painel com a parte administrativa do contrato.
- [x] Cadastro: CNPJ, endereço, contato, **dados bancários** (oficina pode completar).
- [x] Taxa, fechamento (dia 30) e prazo visíveis.
- [x] Login **por e-mail**.
- [x] Sem mapa / lista de serviços / histórico de preços.

### Contrato do credenciado
- [x] Tela **Contrato**.
- [x] Ver cópia do contrato e termo de adesão.
- [x] Aceite digital (data/hora e quem aceitou).

### Sustentação do sistema
- [x] Campo de **manutenção de cadastro** (valor fixo descontado no extrato quando há movimento no mês). Texto jurídico: pendente.

---

## P2 — Orçamento da OS no padrão do órgão

### Cabeçalho da cotação
- [x] Status “Aguardando orçamento” (já existia).
- [x] Estimativa de entrega, validade, previsão de início.
- [x] Texto do chamado visível.

### Itens da cotação
- [x] Código, descrição, marca, categoria, origem (original / genuíno).
- [x] Quantidade, valor unitário, desconto de peça %.
- [x] Tempo de MO, valor hora, desconto de MO %, garantia e KM.

### Regras e fechamento
- [x] Desconto contratual do órgão aplicado e **não editável** pela oficina.
- [x] Resumo: peças, desc. peças, MO, desc. MO, desc. contratual, total.
- [x] Credenciado emite/imprime o orçamento.

---

## P3 — Impostos, NF e impressão

- [x] Aviso quando o destinatário retém impostos federais.
- [x] OS formal no layout do órgão (campos de desconto/retenção no documento).
- [x] Upload de NF pelo credenciado (já existia na finalização).

---

## Fora desta versão (explícito)

- Login por número de terminal / código da oficina.
- Mapa de clientes, histórico de preços, comunicados EFD-REINF/DIRF.
- WhatsApp / e-mail transacional.
- Texto jurídico da taxa de sustentação.

---

## Relação com a v1

| Tema | v1 | v2 |
|------|----|----|
| Login | E-mail | Continua e-mail |
| OS-first (3 perfis) | Feito | Mantém |
| Cotação simples (peça/serviço/MO) | Feito | Cotação no padrão do órgão |
| Prazo de pagamento | Dias + margem no contrato do cliente | Fechamento 30 + 15/30/45/60 no credenciado |
| Financeiro do credenciado | A receber / pago / a faturar | Extrato bruto → taxas → líquido |
| Contrato | Só contrato do **cliente** | Contrato + termo da **oficina** |
| OS formal PDF | Feito | Desconto contratual + aviso de retenção |
