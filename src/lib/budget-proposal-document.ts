import { formatCurrency } from './utils';
import { lineItemNet, summarizeBudgetItems } from './credenciado-finance';

export interface BudgetProposalPrintItem {
  item_type: string;
  description: string;
  quantity: number;
  unit_price: number;
  sku?: string | null;
  brand?: string | null;
  category?: string | null;
  origin?: string | null;
  discount_percent?: number | null;
  labor_minutes?: number | null;
  hourly_rate?: number | null;
  warranty_months?: number | null;
  warranty_km?: number | null;
}

export interface BudgetProposalPrintData {
  osNumber: string;
  title: string;
  description?: string;
  deliveryDays?: number | null;
  contractualDiscountPercent: number;
  items: BudgetProposalPrintItem[];
  notes?: string;
  /** Contrato com retenção de impostos federais na NF (exibe aviso no rodapé). */
  taxWithholding?: boolean;
}

function esc(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const TYPE_LABEL: Record<string, string> = {
  peca: 'Peça',
  servico: 'Serviço',
  mao_de_obra: 'Mão de obra',
};

const ORIGIN_LABEL: Record<string, string> = {
  original: 'Original',
  genuino: 'Genuíno',
};

const SECTION_ORDER = ['peca', 'servico', 'mao_de_obra'] as const;
const SECTION_LABEL: Record<string, string> = {
  peca: 'Peças',
  servico: 'Serviços',
  mao_de_obra: 'Mão de Obra',
};

/** warranty_months (1/2/3/6) → rótulo em dias (30/60/90/180). */
function warrantyDaysLabel(months: number | null | undefined): string {
  if (months == null) return '—';
  const days = months * 30;
  return `${days} dias`;
}

export function printBudgetProposal(
  data: BudgetProposalPrintData,
): { ok: true } | { ok: false; error: string } {
  const win = window.open('', '_blank', 'width=1100,height=800');
  if (!win) {
    return { ok: false, error: 'Pop-up bloqueado. Permita pop-ups para imprimir a proposta.' };
  }

  const summary = summarizeBudgetItems(data.items, data.contractualDiscountPercent);

  const itemRow = (it: BudgetProposalPrintItem) => {
    const isLabor = it.item_type === 'mao_de_obra';
    const qtyLabel = isLabor && it.labor_minutes
      ? `${it.labor_minutes} min`
      : it.quantity.toLocaleString('pt-BR');
    const unitLabel = isLabor && it.hourly_rate
      ? `${formatCurrency(it.hourly_rate)}/h`
      : formatCurrency(it.unit_price);
    return `
      <tr>
        <td>${esc(TYPE_LABEL[it.item_type] ?? it.item_type)}</td>
        <td>${esc(it.description)}</td>
        <td>${esc(it.sku ?? '—')}</td>
        <td>${esc(it.brand ?? '—')}</td>
        <td>${esc(it.category ?? '—')}</td>
        <td>${esc(it.origin ? ORIGIN_LABEL[it.origin] ?? it.origin : '—')}</td>
        <td class="center">${qtyLabel}</td>
        <td class="right">${unitLabel}</td>
        <td class="right">${(it.discount_percent ?? 0).toLocaleString('pt-BR')}%</td>
        <td class="center">${warrantyDaysLabel(it.warranty_months)}</td>
        <td class="center">${it.warranty_km != null ? it.warranty_km.toLocaleString('pt-BR') : '—'}</td>
        <td class="right">${formatCurrency(lineItemNet(it))}</td>
      </tr>`;
  };

  const sectionNet = (t: string) =>
    t === 'peca' ? summary.partsNet : t === 'servico' ? summary.servicesNet : summary.laborNet;

  const rows = SECTION_ORDER.map((sectionType) => {
    const sectionItems = data.items.filter((it) => it.item_type === sectionType);
    if (sectionItems.length === 0) return '';
    return `
      <tr class="section">
        <td colspan="12">
          <span>${esc(SECTION_LABEL[sectionType])}</span>
          <span class="section-total">${formatCurrency(sectionNet(sectionType))}</span>
        </td>
      </tr>
      ${sectionItems.map(itemRow).join('')}`;
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Proposta ${esc(data.osNumber)}</title>
<style>
  @page { size: A4 landscape; margin: 10mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 10px; line-height: 1.4; }
  h1 { font-size: 16px; margin-bottom: 4px; }
  .meta { color: #555; margin-bottom: 10px; font-size: 10px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background: #1e3a5f; color: #fff; font-size: 8px; padding: 5px 4px; text-align: left; white-space: nowrap; }
  td { border: 1px solid #ddd; padding: 4px; vertical-align: top; font-size: 9px; }
  td.right, th.right { text-align: right; white-space: nowrap; }
  td.center, th.center { text-align: center; }
  tbody tr:nth-child(even) { background: #f9fafb; }
  tr.section td { background: #e8eef5; font-weight: 700; text-transform: uppercase; letter-spacing: .04em; font-size: 9px; }
  tr.section .section-total { float: right; text-transform: none; }
  .tax-note { margin-top: 12px; padding: 6px 8px; background: #fef3c7; border: 1px solid #f59e0b; font-size: 9px; }
  .totals { margin-top: 12px; width: 300px; margin-left: auto; font-size: 10px; }
  .totals div { display: flex; justify-content: space-between; padding: 3px 0; }
  .totals .net { font-weight: 700; font-size: 12px; border-top: 1px solid #333; margin-top: 4px; padding-top: 6px; }
</style>
</head>
<body>
  <h1>Proposta de cotação — ${esc(data.osNumber)}</h1>
  <p><strong>${esc(data.title)}</strong></p>
  ${data.description ? `<p class="meta">${esc(data.description)}</p>` : ''}
  ${data.deliveryDays != null ? `<p class="meta">Prazo de entrega: ${data.deliveryDays} dia(s).</p>` : ''}
  <table>
    <thead>
      <tr>
        <th>Tipo</th><th>Descrição</th><th>Código</th><th>Marca</th><th>Categoria</th><th>Origem</th>
        <th class="center">Qtd / Tempo</th><th class="right">Valor unit.</th><th class="right">Desc. %</th>
        <th class="center">Garantia</th><th class="center">Gar. (km)</th><th class="right">Total</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="totals">
    <div><span>Peças</span><span>${formatCurrency(summary.partsGross)}</span></div>
    ${summary.partsDiscount > 0 ? `<div><span>Desc. peças</span><span>- ${formatCurrency(summary.partsDiscount)}</span></div>` : ''}
    <div><span>Serviços</span><span>${formatCurrency(summary.servicesGross)}</span></div>
    ${summary.servicesDiscount > 0 ? `<div><span>Desc. serviços</span><span>- ${formatCurrency(summary.servicesDiscount)}</span></div>` : ''}
    <div><span>Mão de obra</span><span>${formatCurrency(summary.laborGross)}</span></div>
    ${summary.laborDiscount > 0 ? `<div><span>Desc. M.O.</span><span>- ${formatCurrency(summary.laborDiscount)}</span></div>` : ''}
    <div><span>Subtotal</span><span>${formatCurrency(summary.subtotal)}</span></div>
    ${summary.contractualDiscount > 0 ? `<div><span>Desc. contratual (${summary.contractualDiscountPercent.toLocaleString('pt-BR')}%)</span><span>- ${formatCurrency(summary.contractualDiscount)}</span></div>` : ''}
    <div class="net"><span>Total líquido</span><span>${formatCurrency(summary.net)}</span></div>
  </div>
  ${data.taxWithholding ? '<p class="tax-note"><strong>Retenção de impostos:</strong> o destinatário deste contrato retém impostos federais (IR, PIS, COFINS, CSLL etc.) na nota fiscal, conforme legislação aplicável.</p>' : ''}
  ${data.notes ? `<p style="margin-top:16px;"><strong>Observações:</strong><br>${esc(data.notes)}</p>` : ''}
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 350); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return { ok: true };
}
