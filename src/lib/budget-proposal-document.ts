import { formatCurrency, formatDate } from './utils';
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
  validUntil?: string | null;
  startForecast?: string | null;
  contractualDiscountPercent: number;
  items: BudgetProposalPrintItem[];
  notes?: string;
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

export function printBudgetProposal(
  data: BudgetProposalPrintData,
): { ok: true } | { ok: false; error: string } {
  const win = window.open('', '_blank', 'width=920,height=800');
  if (!win) {
    return { ok: false, error: 'Pop-up bloqueado. Permita pop-ups para imprimir a proposta.' };
  }

  const summary = summarizeBudgetItems(data.items, data.contractualDiscountPercent);
  const rows = data.items.map((it) => {
    const extra = [
      it.sku ? `Cód. ${it.sku}` : '',
      it.brand ? it.brand : '',
      it.origin ? it.origin : '',
      it.warranty_months ? `Gar. ${it.warranty_months} mês(es)` : '',
      it.warranty_km ? `${it.warranty_km.toLocaleString('pt-BR')} km` : '',
      it.item_type === 'mao_de_obra' && it.labor_minutes
        ? `${it.labor_minutes} min`
        : '',
    ].filter(Boolean).join(' · ');
    return `
      <tr>
        <td>${esc(TYPE_LABEL[it.item_type] ?? it.item_type)}</td>
        <td>${esc(it.description)}${extra ? `<div class="muted">${esc(extra)}</div>` : ''}</td>
        <td class="center">${it.quantity.toLocaleString('pt-BR')}</td>
        <td class="right">${formatCurrency(it.unit_price)}</td>
        <td class="right">${(it.discount_percent ?? 0).toLocaleString('pt-BR')}%</td>
        <td class="right">${formatCurrency(lineItemNet(it))}</td>
      </tr>`;
  }).join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Proposta ${esc(data.osNumber)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; line-height: 1.45; }
  h1 { font-size: 18px; margin-bottom: 4px; }
  .meta { color: #555; margin-bottom: 14px; }
  table { width: 100%; border-collapse: collapse; margin-top: 8px; }
  th { background: #1e3a5f; color: #fff; font-size: 9px; padding: 6px; text-align: left; }
  td { border: 1px solid #ddd; padding: 6px; vertical-align: top; }
  td.right, th.right { text-align: right; white-space: nowrap; }
  td.center { text-align: center; }
  .muted { font-size: 9px; color: #666; margin-top: 2px; }
  .totals { margin-top: 12px; width: 280px; margin-left: auto; }
  .totals div { display: flex; justify-content: space-between; padding: 3px 0; }
  .totals .net { font-weight: 700; font-size: 13px; border-top: 1px solid #333; margin-top: 4px; padding-top: 6px; }
</style>
</head>
<body>
  <h1>Proposta de cotação — ${esc(data.osNumber)}</h1>
  <p><strong>${esc(data.title)}</strong></p>
  ${data.description ? `<p class="meta">${esc(data.description)}</p>` : ''}
  <p class="meta">
    ${data.deliveryDays != null ? `Prazo de entrega: ${data.deliveryDays} dia(s). ` : ''}
    ${data.validUntil ? `Validade: ${esc(formatDate(data.validUntil))}. ` : ''}
    ${data.startForecast ? `Previsão de início: ${esc(formatDate(data.startForecast))}.` : ''}
  </p>
  <table>
    <thead>
      <tr>
        <th>Tipo</th><th>Descrição</th><th>Qtd</th><th class="right">Unitário</th>
        <th class="right">Desc. %</th><th class="right">Total</th>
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
  ${data.notes ? `<p style="margin-top:16px;"><strong>Observações:</strong><br>${esc(data.notes)}</p>` : ''}
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 350); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return { ok: true };
}
