import { formatCurrency, formatDate } from './utils';
import type { DirectOrder, DirectOrderItem, Receipt } from '../types';

export type DirectOrderDocType = 'orcamento' | 'ordem_servico' | 'recibo';

export interface DirectOrderPrintData {
  order: DirectOrder;
  items: DirectOrderItem[];
  receipt?: Receipt;
}

function esc(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function clientLabel(order: DirectOrder): string {
  if (order.clients?.razao_social) return order.clients.razao_social;
  return order.client_name ?? 'Cliente avulso';
}

const DOC_TITLES: Record<DirectOrderDocType, string> = {
  orcamento: 'Orçamento',
  ordem_servico: 'Ordem de Serviço',
  recibo: 'Recibo',
};

const STATUS_LABELS: Record<string, string> = {
  rascunho: 'Rascunho',
  orcamento_enviado: 'Orçamento enviado',
  aprovado: 'Aprovado',
  recusado: 'Recusado',
  em_execucao: 'Em execução',
  concluido: 'Concluído',
  pago: 'Pago',
};

function buildItemsTable(items: DirectOrderItem[]): string {
  if (items.length === 0) {
    return '<p class="meta">Nenhum item registrado.</p>';
  }
  const rows = items.map((it) => `
    <tr>
      <td>${esc(it.description)}</td>
      <td class="center">${Number(it.quantity).toLocaleString('pt-BR')}</td>
      <td class="right">${formatCurrency(it.unit_price)}</td>
      <td class="right">${formatCurrency(it.total_price)}</td>
    </tr>`).join('');
  return `
    <table>
      <thead>
        <tr>
          <th>Descrição</th>
          <th class="center">Qtd</th>
          <th class="right">Valor unit.</th>
          <th class="right">Total</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function buildTotals(order: DirectOrder): string {
  return `
    <div class="totals">
      <div><span>Subtotal</span><span>${formatCurrency(order.subtotal)}</span></div>
      ${order.discount_amount > 0 ? `<div><span>Desconto</span><span>- ${formatCurrency(order.discount_amount)}</span></div>` : ''}
      <div class="net"><span>Total</span><span>${formatCurrency(order.total)}</span></div>
    </div>`;
}

function buildReceiptBody(data: DirectOrderPrintData): string {
  const { order, receipt } = data;
  if (!receipt) return '<p>Recibo não encontrado.</p>';
  return `
    <div class="receipt-box">
      <p><strong>Recibo nº ${esc(receipt.receipt_number)}</strong></p>
      <p>Recebi de <strong>${esc(clientLabel(order))}</strong> a quantia de
        <strong>${formatCurrency(receipt.amount)}</strong>,
        referente ao pedido <strong>${esc(order.order_number)}</strong>.</p>
      <p>Forma de pagamento: ${esc(receipt.payment_method ?? '—')}</p>
      <p>Data: ${formatDate(receipt.payment_date)}</p>
      ${receipt.notes ? `<p>Observações: ${esc(receipt.notes)}</p>` : ''}
    </div>`;
}

export function printDirectOrderDocument(
  docType: DirectOrderDocType,
  data: DirectOrderPrintData,
): { ok: true } | { ok: false; error: string } {
  const win = window.open('', '_blank', 'width=900,height=800');
  if (!win) {
    return { ok: false, error: 'Pop-up bloqueado. Permita pop-ups para imprimir.' };
  }

  const { order, items } = data;
  const title = DOC_TITLES[docType];
  const docNumber = docType === 'recibo' && data.receipt
    ? data.receipt.receipt_number
    : order.order_number;

  const body = docType === 'recibo'
    ? buildReceiptBody(data)
    : `${buildItemsTable(items)}${buildTotals(order)}`;

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>${esc(title)} ${esc(docNumber)}</title>
<style>
  @page { size: A4; margin: 15mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; line-height: 1.5; }
  h1 { font-size: 18px; margin-bottom: 6px; color: #1e3a5f; }
  .meta { color: #555; margin-bottom: 8px; font-size: 10px; }
  .header { border-bottom: 2px solid #1e3a5f; padding-bottom: 10px; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; }
  th { background: #1e3a5f; color: #fff; font-size: 9px; padding: 6px 5px; text-align: left; }
  td { border: 1px solid #ddd; padding: 5px; font-size: 10px; }
  td.right, th.right { text-align: right; }
  td.center, th.center { text-align: center; }
  tbody tr:nth-child(even) { background: #f9fafb; }
  .totals { margin-top: 16px; width: 280px; margin-left: auto; font-size: 11px; }
  .totals div { display: flex; justify-content: space-between; padding: 4px 0; }
  .totals .net { font-weight: 700; font-size: 13px; border-top: 2px solid #333; margin-top: 6px; padding-top: 8px; }
  .receipt-box { margin-top: 24px; padding: 20px; border: 1px solid #ccc; line-height: 1.8; }
  .footer { margin-top: 40px; text-align: center; font-size: 10px; color: #666; }
</style>
</head>
<body>
  <div class="header">
    <h1>${esc(title)} — ${esc(docNumber)}</h1>
    <p class="meta">Torre Forte · Meu Negócio</p>
  </div>
  <p><strong>Cliente:</strong> ${esc(clientLabel(order))}</p>
  ${order.client_phone ? `<p><strong>Telefone:</strong> ${esc(order.client_phone)}</p>` : ''}
  <p><strong>Status:</strong> ${esc(STATUS_LABELS[order.status] ?? order.status)}</p>
  ${order.quote_valid_until && docType === 'orcamento'
    ? `<p><strong>Validade:</strong> ${formatDate(order.quote_valid_until)}</p>`
    : ''}
  ${order.notes ? `<p class="meta" style="margin-top:8px;"><strong>Observações:</strong> ${esc(order.notes)}</p>` : ''}
  ${body}
  <div class="footer">
    <p>Documento gerado em ${new Date().toLocaleString('pt-BR')}</p>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 350); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return { ok: true };
}
