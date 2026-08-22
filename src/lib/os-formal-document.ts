import { supabase } from './supabase';
import { formatCurrency } from './utils';
import { contractualNet, lineItemNet, summarizeBudgetItems } from './credenciado-finance';

export interface OsFormalDocumentItem {
  description: string;
  unit: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
}

export interface OsFormalDocumentParty {
  razaoSocial: string;
  cnpj?: string;
  email?: string;
  phone?: string;
  addressLine?: string;
  cityState?: string;
  contactName?: string;
}

export interface OsFormalDocumentData {
  osNumber: string;
  title: string;
  description?: string;
  documentDate: string;
  client: OsFormalDocumentParty;
  credenciado: OsFormalDocumentParty;
  assetLabel?: string;
  contractNumber?: string;
  items: OsFormalDocumentItem[];
  total: number;
  netTotal?: number;
  contractualDiscountPercent?: number;
  contractualDiscountAmount?: number;
  taxWithholding?: boolean;
  budgetNotes?: string;
  paymentMethods?: string;
  pixKey?: string;
  bankName?: string;
  bankAgency?: string;
  bankAccount?: string;
  bankAccountType?: string;
}

type BudgetRow = {
  id: string;
  status: string;
  notes?: string | null;
  total_value?: number | null;
  contractual_discount_percent?: number | null;
  credenciados?: {
    razao_social: string;
    cnpj?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    contact_name?: string | null;
    payment_methods?: string | null;
    pix_key?: string | null;
    bank_name?: string | null;
    bank_agency?: string | null;
    bank_account?: string | null;
    bank_account_type?: string | null;
  };
};

function partyFromClient(raw: {
  razao_social: string;
  cnpj?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  city?: string | null;
  state?: string | null;
  contact_name?: string | null;
}): OsFormalDocumentParty {
  const cityState = [raw.city, raw.state].filter(Boolean).join(', ');
  return {
    razaoSocial: raw.razao_social,
    cnpj: raw.cnpj ?? undefined,
    email: raw.email ?? undefined,
    phone: raw.phone ?? undefined,
    addressLine: raw.address ?? undefined,
    cityState: cityState || undefined,
    contactName: raw.contact_name ?? undefined,
  };
}

function partyFromCredenciado(raw: NonNullable<BudgetRow['credenciados']>): OsFormalDocumentParty {
  const cityState = [raw.city, raw.state].filter(Boolean).join(', ');
  return {
    razaoSocial: raw.razao_social,
    cnpj: raw.cnpj ?? undefined,
    email: raw.email ?? undefined,
    phone: raw.phone ?? undefined,
    addressLine: raw.address ?? undefined,
    cityState: cityState || undefined,
    contactName: raw.contact_name ?? undefined,
  };
}

function itemUnit(itemType: string): string {
  if (itemType === 'mao_de_obra') return 'MAT';
  return 'un.';
}

export async function loadOsFormalDocument(
  serviceOrderId: string,
  preferredBudgetId?: string,
): Promise<{ data: OsFormalDocumentData | null; error: string | null }> {
  const { data: os, error: osError } = await supabase
    .from('service_orders')
    .select(`
      id, os_number, title, description, opened_at, approved_budget_id, asset_type,
      clients(razao_social, cnpj, email, phone, address, city, state, contact_name),
      contracts(contract_number, contractual_discount_percent, tax_withholding),
      vehicles(plate, brand, model),
      vessels(name)
    `)
    .eq('id', serviceOrderId)
    .maybeSingle();

  if (osError || !os) {
    return { data: null, error: osError?.message ?? 'OS não encontrada.' };
  }

  const { data: budgets, error: budgetError } = await supabase
    .from('budgets')
    .select(`
      id, status, notes, total_value, contractual_discount_percent,
      credenciados(razao_social, cnpj, email, phone, address, city, state, contact_name,
        payment_methods, pix_key, bank_name, bank_agency, bank_account, bank_account_type)
    `)
    .eq('service_order_id', serviceOrderId)
    .in('status', ['pendente', 'aprovado'])
    .order('created_at', { ascending: false });

  if (budgetError) return { data: null, error: budgetError.message };

  const list = (budgets ?? []) as unknown as BudgetRow[];
  let budget: BudgetRow | undefined;
  if (preferredBudgetId) budget = list.find((b) => b.id === preferredBudgetId);
  if (!budget && os.approved_budget_id) budget = list.find((b) => b.id === os.approved_budget_id);
  if (!budget) budget = list.find((b) => b.status === 'aprovado') ?? list[0];

  if (!budget?.credenciados) {
    return { data: null, error: 'Nenhuma proposta encontrada para gerar o documento formal.' };
  }

  const { data: items, error: itemsError } = await supabase
    .from('budget_items')
    .select('*')
    .eq('budget_id', budget.id)
    .order('item_type');

  if (itemsError) return { data: null, error: itemsError.message };
  if (!items?.length) {
    return { data: null, error: 'A proposta não possui itens para impressão.' };
  }

  const clientRaw = os.clients as unknown as {
    razao_social: string;
    cnpj?: string | null;
    email?: string | null;
    phone?: string | null;
    address?: string | null;
    city?: string | null;
    state?: string | null;
    contact_name?: string | null;
  } | null;

  if (!clientRaw) return { data: null, error: 'Cliente da OS não encontrado.' };

  const cred = budget.credenciados;
  let assetLabel: string | undefined;
  if (os.asset_type === 'veiculo' && os.vehicles) {
    const v = os.vehicles as { plate?: string; brand?: string; model?: string };
    assetLabel = [v.plate, v.brand, v.model].filter(Boolean).join(' — ');
  } else if (os.vessels) {
    assetLabel = (os.vessels as { name?: string }).name;
  }

  const docItems: OsFormalDocumentItem[] = items.map((it) => ({
    description: it.description,
    unit: itemUnit(it.item_type),
    quantity: Number(it.quantity),
    unitPrice: Number(it.unit_price),
    totalPrice: lineItemNet({
      item_type: it.item_type,
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
      discount_percent: Number(it.discount_percent ?? 0),
      labor_minutes: it.labor_minutes != null ? Number(it.labor_minutes) : null,
      hourly_rate: it.hourly_rate != null ? Number(it.hourly_rate) : null,
    }),
  }));

  const summary = summarizeBudgetItems(
    items.map((it) => ({
      item_type: it.item_type,
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
      discount_percent: Number(it.discount_percent ?? 0),
      labor_minutes: it.labor_minutes != null ? Number(it.labor_minutes) : null,
      hourly_rate: it.hourly_rate != null ? Number(it.hourly_rate) : null,
    })),
    Number(budget.contractual_discount_percent ?? 0),
  );

  const contract = os.contracts as unknown as {
    contract_number?: string;
    contractual_discount_percent?: number;
    tax_withholding?: boolean;
  } | null;
  const discountPct = Number(budget.contractual_discount_percent ?? contract?.contractual_discount_percent ?? 0);
  const grossTotal = summary.subtotal;
  const netTotal = contractualNet(grossTotal, discountPct);

  return {
    data: {
      osNumber: os.os_number,
      title: os.title,
      description: os.description ?? undefined,
      documentDate: new Date(os.opened_at ?? Date.now()).toLocaleDateString('pt-BR'),
      client: partyFromClient(clientRaw),
      credenciado: partyFromCredenciado(cred),
      assetLabel,
      contractNumber: contract?.contract_number,
      items: docItems,
      total: grossTotal,
      netTotal,
      contractualDiscountPercent: discountPct,
      contractualDiscountAmount: summary.contractualDiscount,
      taxWithholding: contract?.tax_withholding === true,
      budgetNotes: budget.notes ?? undefined,
      paymentMethods: cred.payment_methods ?? 'Boleto, transferência bancária, dinheiro, cartão de crédito, cartão de débito ou PIX.',
      pixKey: cred.pix_key ?? cred.cnpj ?? undefined,
      bankName: cred.bank_name ?? undefined,
      bankAgency: cred.bank_agency ?? undefined,
      bankAccount: cred.bank_account ?? undefined,
      bankAccountType: cred.bank_account_type ?? undefined,
    },
    error: null,
  };
}

function esc(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function partyBlock(party: OsFormalDocumentParty, label: string): string {
  const lines = [
    `<p class="party-label">${esc(label)}</p>`,
    `<p class="party-name">${esc(party.razaoSocial)}</p>`,
  ];
  if (party.contactName && party.contactName !== party.razaoSocial) {
    lines.push(`<p>${esc(party.contactName)}</p>`);
  }
  if (party.cnpj) lines.push(`<p>CNPJ: ${esc(party.cnpj)}</p>`);
  if (party.addressLine) lines.push(`<p>${esc(party.addressLine)}</p>`);
  if (party.cityState) lines.push(`<p>${esc(party.cityState)}</p>`);
  if (party.email) lines.push(`<p>${esc(party.email)}</p>`);
  if (party.phone) lines.push(`<p>${esc(party.phone)}</p>`);
  return lines.join('');
}

export function printOsFormalDocument(data: OsFormalDocumentData): { ok: true } | { ok: false; error: string } {
  const win = window.open('', '_blank', 'width=920,height=800');
  if (!win) {
    return { ok: false, error: 'Pop-up bloqueado. Permita pop-ups para imprimir a OS formal.' };
  }

  const rowsHtml = data.items
    .map(
      (it) => `
      <tr>
        <td class="desc">${esc(it.description)}</td>
        <td class="center">${esc(it.unit)}</td>
        <td class="right">${formatCurrency(it.unitPrice)}</td>
        <td class="center">${it.quantity.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}</td>
        <td class="right">${formatCurrency(it.totalPrice)}</td>
      </tr>`,
    )
    .join('');

  const bankBlock = [
    data.bankName ? `<p><strong>Banco:</strong> ${esc(data.bankName)}</p>` : '',
    data.bankAgency ? `<p><strong>Agência:</strong> ${esc(data.bankAgency)}</p>` : '',
    data.bankAccount ? `<p><strong>Conta:</strong> ${esc(data.bankAccount)}</p>` : '',
    data.bankAccountType ? `<p><strong>Tipo de conta:</strong> ${esc(data.bankAccountType)}</p>` : '',
    data.pixKey ? `<p><strong>PIX</strong> ${esc(data.pixKey)}</p>` : '',
    data.credenciado.cnpj ? `<p><strong>Titular (CNPJ):</strong> ${esc(data.credenciado.cnpj)}</p>` : '',
  ].filter(Boolean).join('');

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Ordem de serviço ${esc(data.osNumber)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; line-height: 1.45; }
  .page { page-break-after: always; min-height: 255mm; position: relative; }
  .page:last-child { page-break-after: auto; }
  .header-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 24px; margin-bottom: 18px; padding-bottom: 12px; border-bottom: 1px solid #ccc; }
  .brand { font-size: 10px; color: #333; }
  .brand strong { display: block; font-size: 12px; color: #000; margin-bottom: 4px; }
  .doc-date { text-align: right; font-size: 11px; margin-top: 8px; }
  .doc-title { font-size: 22px; font-weight: 700; margin: 16px 0 6px; }
  .doc-subtitle { font-size: 14px; font-weight: 700; text-transform: uppercase; margin-bottom: 18px; }
  .party-box { border: 1px solid #ddd; border-radius: 4px; padding: 12px 14px; background: #fafafa; margin-bottom: 16px; }
  .party-label { font-size: 9px; text-transform: uppercase; letter-spacing: 0.08em; color: #666; margin-bottom: 6px; }
  .party-name { font-size: 13px; font-weight: 700; margin-bottom: 4px; }
  .section-title { font-size: 12px; font-weight: 700; margin: 18px 0 8px; text-transform: uppercase; }
  table.services { width: 100%; border-collapse: collapse; margin-top: 6px; }
  table.services th { background: #1e3a5f; color: #fff; font-size: 9px; padding: 7px 6px; text-align: left; border: 1px solid #1e3a5f; }
  table.services td { border: 1px solid #ddd; padding: 7px 6px; vertical-align: top; font-size: 10px; }
  table.services td.desc { width: 46%; }
  table.services td.center { text-align: center; white-space: nowrap; }
  table.services td.right { text-align: right; white-space: nowrap; }
  .total-row { margin-top: 10px; text-align: right; font-size: 13px; font-weight: 700; }
  .payment-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 8px; }
  .payment-box { border: 1px solid #e5e7eb; padding: 10px 12px; border-radius: 4px; min-height: 80px; }
  .payment-box h4 { font-size: 10px; text-transform: uppercase; color: #555; margin-bottom: 6px; }
  .notes { margin-top: 14px; font-size: 10px; color: #444; white-space: pre-wrap; }
  .footer-sign { margin-top: 48px; display: grid; grid-template-columns: 1fr 1fr; gap: 40px; }
  .sign-line { border-top: 1px solid #333; padding-top: 8px; text-align: center; font-size: 10px; min-height: 52px; }
  .meta { font-size: 9px; color: #888; margin-top: 24px; }
  .page-num { position: absolute; bottom: 0; right: 0; font-size: 9px; color: #888; }
</style>
</head>
<body>
  <div class="page">
    <div class="header-grid">
      <div class="brand">
        <strong>${esc(data.credenciado.razaoSocial)}</strong>
        ${data.credenciado.cnpj ? `<div>CNPJ: ${esc(data.credenciado.cnpj)}</div>` : ''}
        ${data.credenciado.addressLine ? `<div>${esc(data.credenciado.addressLine)}</div>` : ''}
        ${data.credenciado.cityState ? `<div>${esc(data.credenciado.cityState)}</div>` : ''}
        ${data.credenciado.email ? `<div>${esc(data.credenciado.email)}</div>` : ''}
        ${data.credenciado.phone ? `<div>${esc(data.credenciado.phone)}</div>` : ''}
      </div>
      <div class="brand" style="text-align:right;">
        <strong>${esc(data.credenciado.razaoSocial)}</strong>
        ${data.credenciado.cnpj ? `<div>CNPJ: ${esc(data.credenciado.cnpj)}</div>` : ''}
        <div class="doc-date">${esc(data.documentDate)}</div>
      </div>
    </div>
    <div class="doc-title">Ordem de serviço ${esc(data.osNumber)}</div>
    <div class="doc-subtitle">${esc(data.title)}</div>
    <div class="party-box">${partyBlock(data.client, 'Cliente')}${data.assetLabel ? `<p style="margin-top:8px;font-size:10px;color:#555;"><strong>Ativo:</strong> ${esc(data.assetLabel)}</p>` : ''}${data.contractNumber ? `<p style="font-size:10px;color:#555;"><strong>Contrato:</strong> ${esc(data.contractNumber)}</p>` : ''}</div>
    ${data.description ? `<p class="notes" style="margin-bottom:12px;">${esc(data.description)}</p>` : ''}
    <div class="section-title">Serviços</div>
    <table class="services">
      <thead><tr><th>Descrição</th><th>Unidade</th><th>Preço unitário</th><th>Qtd.</th><th>Preço</th></tr></thead>
      <tbody>${rowsHtml}</tbody>
    </table>
    <div class="total-row">
      ${data.contractualDiscountPercent && data.contractualDiscountPercent > 0
        ? `<div>Subtotal ${formatCurrency(data.total)}</div>
           <div>Desc. contratual (${data.contractualDiscountPercent.toLocaleString('pt-BR')}%) − ${formatCurrency(data.contractualDiscountAmount ?? 0)}</div>
           <div>Total líquido ${formatCurrency(data.netTotal ?? data.total)}</div>`
        : `Total ${formatCurrency(data.netTotal ?? data.total)}`}
    </div>
    ${data.taxWithholding ? '<p class="notes" style="color:#9a3412;"><strong>Atenção:</strong> o destinatário retém impostos federais (IR, PIS, COFINS, CSLL). Destaque as retenções na nota fiscal.</p>' : ''}
    <div class="section-title">Pagamento</div>
    <div class="payment-grid">
      <div class="payment-box"><h4>Meios de pagamento</h4><p>${esc(data.paymentMethods)}</p></div>
      <div class="payment-box"><h4>Dados bancários</h4>${bankBlock || '<p>Consulte o credenciado para dados bancários.</p>'}</div>
    </div>
    ${data.budgetNotes ? `<div class="notes"><strong>Observações:</strong><br>${esc(data.budgetNotes)}</div>` : ''}
    <div class="page-num">Página 1/2</div>
  </div>
  <div class="page">
    <div class="brand" style="margin-bottom: 20px;"><strong>${esc(data.credenciado.razaoSocial)}</strong>${data.credenciado.cnpj ? `<div>CNPJ: ${esc(data.credenciado.cnpj)}</div>` : ''}</div>
    <p style="margin: 24px 0; font-size: 11px; text-align: justify;">Documento formal de ordem de serviço emitido em conformidade com o processo de manutenção acordado entre ${esc(data.credenciado.razaoSocial)} e ${esc(data.client.razaoSocial)}. Os serviços descritos na página anterior serão executados conforme especificação técnica e valores acordados nesta proposta.</p>
    <p style="margin-bottom: 32px; font-size: 11px;">${esc(data.credenciado.cityState?.split(',')[0] ?? 'Local')}, ${esc(data.documentDate)}</p>
    <div class="footer-sign">
      <div class="sign-line"><strong>${esc(data.credenciado.razaoSocial)}</strong><br>${data.credenciado.contactName ? esc(data.credenciado.contactName) : 'Credenciado'}</div>
      <div class="sign-line"><strong>${esc(data.client.razaoSocial)}</strong><br>${data.client.cnpj ? `CNPJ ${esc(data.client.cnpj)}` : 'Cliente'}</div>
    </div>
    <div class="meta">Documento gerado pelo sistema Torre Forte — FleetManager</div>
    <div class="page-num">Página 2/2</div>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 350); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return { ok: true };
}

export async function printOsFormalDocumentById(
  serviceOrderId: string,
  budgetId?: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { data, error } = await loadOsFormalDocument(serviceOrderId, budgetId);
  if (error || !data) return { ok: false, error: error ?? 'Não foi possível carregar o documento.' };
  return printOsFormalDocument(data);
}
