import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, CheckCircle, ChevronDown, ChevronUp, ClipboardList, Clock, FileText, Loader2, Plus, Printer, RefreshCw, Wrench,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { OsStatus } from '../../types';
import { OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate, formatDatetime, formatCurrencyInput, formatDecimalInput, getMaintenanceTypeLabel, parseCurrencyInput, parseDecimalInput } from '../../lib/utils';
import Modal from '../../components/Modal';
import OsAttachmentsPanel from '../../components/service-orders/OsAttachmentsPanel';
import { notifyPropostaEnviada, notifyOsStatusChange } from '../../lib/os-workflow';
import { toast } from '../../lib/toast';
import { submitBudgetProposal } from '../../lib/budget-submit';
import { printBudgetProposal } from '../../lib/budget-proposal-document';
import { resolveQuoteDiscounts } from '../../lib/finance';
import { DEFAULT_TAX_WITHHOLDING_PERCENT, lineItemNet, osLineFinance, summarizeBudgetItems } from '../../lib/credenciado-finance';
import { printOsFormalDocumentById } from '../../lib/os-formal-document';
import {
  consumeOpenInvoiceOsId,
  consumeOpenServiceOrderId,
  OPEN_TARGET_EVENT,
} from '../../contexts/NavigationContext';
import { resolveNotificationsForServiceOrder } from '../../lib/notifications';
import {
  fetchCredenciadoServiceOrderById,
  fetchCredenciadoServiceOrders,
  type CredenciadoServiceOrder,
} from '../../lib/credenciado-os';
import {
  BUDGET_ITEM_TYPE_LABELS,
  BUDGET_ITEM_TYPE_ORDER,
  BUDGET_SECTION_LABELS,
} from '../../lib/budget-item-types';
import HorizontalScrollArea from '../../components/ui/HorizontalScrollArea';
import {
  fetchOrSuggestProposalItems,
  suggestionsToBudgetItems,
} from '../../lib/os-proposal-suggestions';

type OSWithRelations = CredenciadoServiceOrder;

interface BudgetFormItem {
  item_type: 'peca' | 'servico' | 'mao_de_obra';
  description: string;
  quantity: number;
  unit_price: number;
  sku: string;
  brand: string;
  origin: string;
  discount_percent: string;
  labor_minutes: string;
  hourly_rate: string;
  warranty_months: string;
  warranty_km: string;
}

interface BudgetForm {
  notes: string;
  delivery_days: string;
  items: BudgetFormItem[];
}

const EMPTY_ITEM: BudgetFormItem = {
  item_type: 'peca',
  description: '',
  quantity: 1,
  unit_price: 0,
  sku: '',
  brand: '',
  origin: '',
  discount_percent: '0',
  labor_minutes: '',
  hourly_rate: '',
  warranty_months: '',
  warranty_km: '',
};

const EMPTY_BUDGET: BudgetForm = {
  notes: '',
  delivery_days: '',
  items: [{ ...EMPTY_ITEM }],
};

const SECTION_ORDER = BUDGET_ITEM_TYPE_ORDER;

/** Garantia em dias exibida na UI; gravada como warranty_months no banco. */
const WARRANTY_OPTIONS = [
  { days: 30, months: 1 },
  { days: 60, months: 2 },
  { days: 90, months: 3 },
  { days: 180, months: 6 },
] as const;

interface CredenciadoDiscounts {
  parts: number;
  services: number;
}

function discountForType(
  itemType: BudgetFormItem['item_type'],
  discounts: CredenciadoDiscounts,
): number {
  return itemType === 'peca' ? discounts.parts : discounts.services;
}

function ReceiveEstimate({
  gross,
  feePercent,
  withholdingPercent,
  simplesNacional,
  cadastroFee = 0,
  showCadastroNote = false,
  showGross = true,
}: {
  gross: number;
  feePercent: number;
  withholdingPercent: number;
  simplesNacional: boolean;
  cadastroFee?: number;
  showCadastroNote?: boolean;
  showGross?: boolean;
}) {
  const line = osLineFinance(gross, feePercent, withholdingPercent, simplesNacional);
  return (
    <div className="space-y-1.5 text-sm">
      {showGross && (
        <div className="flex justify-between">
          <span className="text-steel-400">Subtotal com descontos do contrato</span>
          <span className="text-ink">{formatCurrency(line.gross)}</span>
        </div>
      )}
      <div className="flex justify-between text-steel-400">
        <span>(−) Desconto Gestor × Credenciado ({feePercent.toLocaleString('pt-BR')}%)</span>
        <span>- {formatCurrency(line.fee)}</span>
      </div>
      {simplesNacional ? (
        <div className="flex justify-between text-steel-400">
          <span>Retenção impostos federais</span>
          <span>Isento (Simples Nacional)</span>
        </div>
      ) : (
        <div className="flex justify-between text-steel-400">
          <span>(−) Retenção impostos federais ({line.withholdingPercent.toLocaleString('pt-BR')}%)</span>
          <span>- {formatCurrency(line.withholding)}</span>
        </div>
      )}
      <div className="flex justify-between font-bold text-base pt-1 border-t border-steel-600/25">
        <span>Você recebe (estimado)</span>
        <span className="text-ink">{formatCurrency(line.net)}</span>
      </div>
      {showCadastroNote && (
        <p className="text-[11px] text-steel-500">
          Taxa de manutenção de cadastro ({formatCurrency(cadastroFee)}) é cobrada 1× no mês com serviço faturado, no relatório de pagamentos — não por OS e não acumula.
        </p>
      )}
    </div>
  );
}

function makeEmptyItem(discounts: CredenciadoDiscounts, itemType: BudgetFormItem['item_type'] = 'peca'): BudgetFormItem {
  return {
    ...EMPTY_ITEM,
    item_type: itemType,
    discount_percent: String(discountForType(itemType, discounts)),
  };
}

export default function CredenciadoServiceOrders() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<OSWithRelations[]>([]);
  const [myBudgetOsIds, setMyBudgetOsIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [budgetModalOS, setBudgetModalOS] = useState<OSWithRelations | null>(null);
  const [credenciadoDiscounts, setCredenciadoDiscounts] = useState<CredenciadoDiscounts>({ parts: 0, services: 0 });
  const [quoteDiscountSource, setQuoteDiscountSource] = useState<'contract' | 'credenciado'>('credenciado');
  const [torreFeePercent, setTorreFeePercent] = useState(0);
  const [taxWithholdingPercent, setTaxWithholdingPercent] = useState(DEFAULT_TAX_WITHHOLDING_PERCENT);
  const [simplesNacional, setSimplesNacional] = useState(false);
  const [cadastroFee, setCadastroFee] = useState(0);
  const [invoiceModalOS, setInvoiceModalOS] = useState<OSWithRelations | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceChecklist, setInvoiceChecklist] = useState({ hasPhoto: false, hasNf: false });
  const [submittingInvoice, setSubmittingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState('');
  const [finalizeModalOS, setFinalizeModalOS] = useState<OSWithRelations | null>(null);
  const [finalizeHasPhoto, setFinalizeHasPhoto] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [finalizeError, setFinalizeError] = useState('');
  const [budgetForm, setBudgetForm] = useState<BudgetForm>(EMPTY_BUDGET);
  const [contractDiscount, setContractDiscount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [suggestingItems, setSuggestingItems] = useState(false);
  const [suggestionsActive, setSuggestionsActive] = useState(false);
  const triedOpenRef = useRef<Set<string>>(new Set());

  const loadData = useCallback(async () => {
    const credId = profile?.credenciado_id;
    if (!credId) return;
    setLoading(true);

    const [{ orders: loaded, error: loadError }, { data: myBudgets }, { data: credRow }] = await Promise.all([
      fetchCredenciadoServiceOrders(credId),
      supabase
        .from('budgets')
        .select('service_order_id')
        .eq('credenciado_id', credId)
        .in('status', ['pendente', 'aprovado']),
      supabase
        .from('credenciados')
        .select('*')
        .eq('id', credId)
        .maybeSingle(),
    ]);

    if (loadError) toast.error(loadError);
    setOrders(loaded);
    setMyBudgetOsIds(new Set((myBudgets ?? []).map((b) => b.service_order_id)));
    setTorreFeePercent(Number(credRow?.torre_fee_percent ?? 0));
    setTaxWithholdingPercent(Number(credRow?.tax_withholding_percent ?? DEFAULT_TAX_WITHHOLDING_PERCENT));
    setSimplesNacional(credRow?.simples_nacional === true);
    setCadastroFee(Number(credRow?.cadastro_fee ?? 0));
    setLoading(false);
  }, [profile?.credenciado_id]);

  useEffect(() => {
    if (!profile) return;
    if (!profile.credenciado_id) {
      setLoading(false);
      return;
    }
    void loadData();
  }, [profile, loadData]);

  const openInvoiceForOsId = useCallback(async (osId: string) => {
    setFilterStatus('all');
    setExpandedId(osId);
    const local = orders.find((o) => o.id === osId);
    if (local) {
      await openInvoiceModal(local);
      return;
    }
    const { order } = await fetchCredenciadoServiceOrderById(osId);
    if (order) {
      await openInvoiceModal(order);
    }
  }, [orders]);

  useEffect(() => {
    if (loading) return;
    const openOsId = consumeOpenServiceOrderId();
    if (openOsId) {
      setFilterStatus('all');
      setExpandedId(openOsId);
    }
    const invoiceOsId = consumeOpenInvoiceOsId();
    if (invoiceOsId) {
      void openInvoiceForOsId(invoiceOsId);
    }
  }, [loading, openInvoiceForOsId]);

  useEffect(() => {
    function onOpenTarget(e: Event) {
      const detail = (e as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (!detail?.id) return;
      if (detail.kind === 'invoice_os') {
        sessionStorage.removeItem('torre_forte_open_invoice_os');
        void openInvoiceForOsId(detail.id);
        return;
      }
      if (detail.kind !== 'service_order') return;
      sessionStorage.removeItem('torre_forte_open_service_order');
      setFilterStatus('all');
      setExpandedId(detail.id);
      void loadData();
    }
    window.addEventListener(OPEN_TARGET_EVENT, onOpenTarget);
    return () => window.removeEventListener(OPEN_TARGET_EVENT, onOpenTarget);
  }, [loadData, openInvoiceForOsId]);

  useEffect(() => {
    if (loading || !expandedId) return;
    if (orders.some((o) => o.id === expandedId)) {
      const el = document.querySelector(`[data-os-id="${expandedId}"]`);
      el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (triedOpenRef.current.has(expandedId)) return;
    triedOpenRef.current.add(expandedId);

    let cancelled = false;
    void (async () => {
      const { order } = await fetchCredenciadoServiceOrderById(expandedId);
      if (cancelled) return;
      if (order) {
        setOrders((prev) => (prev.some((o) => o.id === order.id) ? prev : [order, ...prev]));
        return;
      }
      toast.error('Esta ordem de serviço ainda não está disponível para a sua oficina.');
    })();
    return () => {
      cancelled = true;
    };
  }, [loading, expandedId, orders]);

  const filtered = filterStatus === 'all'
    ? orders
    : filterStatus === 'faturada'
      ? orders.filter((o) => o.status === 'faturada' || o.status === 'aguardando_validacao_pagamento')
      : orders.filter((o) => o.status === filterStatus);

  const statusGroups = [
    { key: 'all', label: 'Todas', count: orders.length },
    { key: 'aguardando_orcamento', label: 'Aguardando Orçamento', count: orders.filter((o) => o.status === 'aguardando_orcamento').length },
    { key: 'aguardando_aprovacao', label: 'Aguardando Escolha', count: orders.filter((o) => o.status === 'aguardando_aprovacao').length },
    { key: 'aguardando_liberacao', label: 'Aguard. Liberação', count: orders.filter((o) => o.status === 'aguardando_liberacao').length },
    { key: 'aprovada', label: 'Aprovadas', count: orders.filter((o) => o.status === 'aprovada').length },
    { key: 'em_execucao', label: 'Em Execução', count: orders.filter((o) => o.status === 'em_execucao').length },
    { key: 'aguardando_confirmacao_cliente', label: 'Aguard. Cliente', count: orders.filter((o) => o.status === 'aguardando_confirmacao_cliente').length },
    {
      key: 'faturada',
      label: 'Faturadas',
      count: orders.filter((o) =>
        o.status === 'faturada' || o.status === 'aguardando_validacao_pagamento'
      ).length,
    },
    { key: 'paga', label: 'Pagas', count: orders.filter((o) => o.status === 'paga').length },
  ];

  const refreshInvoiceChecklist = useCallback(async (osId: string) => {
    const { data } = await supabase
      .from('service_order_attachments')
      .select('category, mime_type')
      .eq('service_order_id', osId);
    const rows = data ?? [];
    setInvoiceChecklist({
      hasPhoto: rows.some((a) =>
        (a.category === 'execucao' || a.category === 'finalizacao') && String(a.mime_type ?? '').startsWith('image/')
      ),
      hasNf: rows.some((a) => a.category === 'nota_fiscal'),
    });
  }, []);

  async function openInvoiceModal(os: OSWithRelations) {
    setInvoiceModalOS(os);
    setInvoiceNumber(os.invoice_number ?? '');
    setInvoiceError('');
    await refreshInvoiceChecklist(os.id);
  }

  async function refreshFinalizeChecklist(osId: string) {
    const { data } = await supabase
      .from('service_order_attachments')
      .select('category, mime_type')
      .eq('service_order_id', osId);
    const rows = data ?? [];
    setFinalizeHasPhoto(rows.some((a) =>
      (a.category === 'execucao' || a.category === 'finalizacao') && String(a.mime_type ?? '').startsWith('image/')
    ));
  }

  async function openFinalizeModal(os: OSWithRelations) {
    setFinalizeModalOS(os);
    setFinalizeError('');
    await refreshFinalizeChecklist(os.id);
  }

  async function handleFinalizeService() {
    if (!finalizeModalOS) return;
    if (!finalizeHasPhoto) {
      setFinalizeError('Anexe ao menos uma foto de execução/finalização antes de concluir.');
      return;
    }
    setFinalizing(true);
    setFinalizeError('');
    const now = new Date().toISOString();
    const { error: updateError } = await supabase
      .from('service_orders')
      .update({ status: 'aguardando_confirmacao_cliente', finished_at: now, updated_at: now })
      .eq('id', finalizeModalOS.id);
    setFinalizing(false);
    if (updateError) {
      setFinalizeError(updateError.message);
      return;
    }
    toast.success('Serviço concluído — aguardando confirmação do cliente para faturar.');
    setFinalizeModalOS(null);
    void loadData();
  }

  async function handleSubmitInvoice() {
    if (!invoiceModalOS) return;
    if (!invoiceChecklist.hasPhoto || !invoiceChecklist.hasNf) {
      setInvoiceError('Anexe ao menos uma foto de execução/finalização e a nota fiscal ou documento compatível.');
      return;
    }
    setSubmittingInvoice(true);
    setInvoiceError('');
    const { data, error: rpcError } = await supabase.rpc('submit_os_invoice', {
      p_os_id: invoiceModalOS.id,
      p_invoice_number: invoiceNumber.trim() || null,
    });
    setSubmittingInvoice(false);
    if (rpcError) {
      setInvoiceError(rpcError.message);
      return;
    }
    if (data && typeof data === 'object' && 'success' in data && !(data as { success?: boolean }).success) {
      setInvoiceError('Não foi possível faturar a OS.');
      return;
    }
    await resolveNotificationsForServiceOrder(invoiceModalOS.id, ['os_pronta_faturar', 'os_concluida']);
    toast.success('OS finalizada e faturada. Valor disponível em Financeiro → A receber.');
    setInvoiceModalOS(null);
    void loadData();
  }

  async function openBudgetModal(os: OSWithRelations) {
    setBudgetModalOS(os);
    setContractDiscount(0);
    setError('');

    let credDefaults: CredenciadoDiscounts = { parts: 0, services: 0 };
    const credId = profile?.credenciado_id;
    if (credId) {
      const { data } = await supabase
        .from('credenciados')
        .select('*')
        .eq('id', credId)
        .maybeSingle();
      credDefaults = {
        parts: Number(data?.parts_discount_percent ?? 0),
        services: Number(data?.services_discount_percent ?? 0),
      };
      setTorreFeePercent(Number(data?.torre_fee_percent ?? 0));
      setTaxWithholdingPercent(Number(data?.tax_withholding_percent ?? DEFAULT_TAX_WITHHOLDING_PERCENT));
      setSimplesNacional(data?.simples_nacional === true);
      setCadastroFee(Number(data?.cadastro_fee ?? 0));
    }

    const resolved = resolveQuoteDiscounts(os.contracts ?? null, {
      parts_discount_percent: credDefaults.parts,
      services_discount_percent: credDefaults.services,
    });
    setCredenciadoDiscounts({ parts: resolved.parts, services: resolved.services });
    setQuoteDiscountSource(resolved.source);
    const discounts = { parts: resolved.parts, services: resolved.services };
    setBudgetForm({
      ...EMPTY_BUDGET,
      items: [makeEmptyItem(discounts)],
    });
    setSuggestionsActive(false);
    void applyOsSuggestions(os.id, discounts, false);
  }

  async function applyOsSuggestions(
    serviceOrderId: string,
    discounts: CredenciadoDiscounts,
    force: boolean,
  ) {
    setSuggestingItems(true);
    try {
      const suggestions = await fetchOrSuggestProposalItems(serviceOrderId, { force });
      if (!suggestions.items.length) return;
      setBudgetForm((current) => ({
        ...current,
        notes: current.notes.trim() ? current.notes : (suggestions.notes_suggestion ?? ''),
        items: suggestionsToBudgetItems(suggestions, discounts, makeEmptyItem(discounts)),
      }));
      setSuggestionsActive(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não consegui ler a descrição. Você pode preencher na mão.');
    } finally {
      setSuggestingItems(false);
    }
  }

  function addItemOfType(itemType: BudgetFormItem['item_type']) {
    setBudgetForm((f) => ({
      ...f,
      items: [...f.items, makeEmptyItem(credenciadoDiscounts, itemType)],
    }));
  }

  function removeItem(idx: number) {
    setBudgetForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  }

  function updateItem(idx: number, field: string, value: string) {
    setBudgetForm((f) => ({
      ...f,
      items: f.items.map((it, i) => {
        if (i !== idx) return it;
        const next = { ...it, [field]: value };
        if (field === 'item_type') {
          next.discount_percent = String(
            discountForType(value as BudgetFormItem['item_type'], credenciadoDiscounts),
          );
        }
        return next;
      }),
    }));
  }

  function updateItemQuantity(idx: number, raw: string) {
    const quantity = parseDecimalInput(raw, 2);
    setBudgetForm((f) => ({
      ...f,
      items: f.items.map((it, i) => (i === idx ? { ...it, quantity } : it)),
    }));
  }

  function updateItemUnitPrice(idx: number, raw: string) {
    const unit_price = parseCurrencyInput(raw);
    setBudgetForm((f) => ({
      ...f,
      items: f.items.map((it, i) => (i === idx ? { ...it, unit_price } : it)),
    }));
  }

  function parsedItems() {
    return budgetForm.items.map((it) => ({
      item_type: it.item_type,
      description: it.description,
      quantity: it.quantity,
      unit_price: it.unit_price,
      sku: it.sku || null,
      brand: it.brand || null,
      category: null,
      origin: it.origin || null,
      discount_percent: Number(it.discount_percent) || 0,
      labor_minutes: null,
      hourly_rate: null,
      warranty_months: it.warranty_months ? Number(it.warranty_months) : null,
      warranty_km: null,
    }));
  }

  const parsed = parsedItems();
  const budgetSummary = summarizeBudgetItems(parsed, contractDiscount);
  const totalParts = budgetSummary.partsNet;
  const totalServices = budgetSummary.servicesNet;
  const totalLabor = budgetSummary.laborNet;
  const grandTotal = budgetSummary.subtotal;
  const netTotal = budgetSummary.net;

  async function handleSubmitBudget() {
    if (!budgetModalOS) return;
    if (budgetForm.items.some((i) => !i.description.trim())) {
      setError('Preencha a descrição de todos os itens.');
      return;
    }
    for (const it of budgetForm.items) {
      if (it.quantity <= 0 || it.unit_price <= 0) {
        setError(`Item "${it.description.trim()}": informe quantidade e valor unitário maiores que zero.`);
        return;
      }
    }
    if (grandTotal <= 0) {
      setError('O valor total do orçamento deve ser maior que zero.');
      return;
    }
    if (netTotal <= 0) {
      setError('O valor líquido da proposta deve ser maior que zero.');
      return;
    }
    setSaving(true);
    setError('');

    const items = parsedItems();
    const { budgetId, error: submitError } = await submitBudgetProposal({
      serviceOrderId: budgetModalOS.id,
      credenciadoId: profile!.credenciado_id!,
      totalParts,
      totalServices,
      totalLabor,
      notes: budgetForm.notes,
      items,
      meta: {
        delivery_days: budgetForm.delivery_days ? Number(budgetForm.delivery_days) : null,
      },
    });

    if (submitError || !budgetId) {
      setError(submitError ?? 'Erro ao enviar orçamento. Tente novamente.');
      setSaving(false);
      return;
    }

    await notifyPropostaEnviada(
      budgetModalOS,
      formatCurrency(netTotal),
      undefined,
      budgetForm.notes,
    );

    await resolveNotificationsForServiceOrder(budgetModalOS.id, ['os_encaminhada', 'orcamento_reprovado']);

    setSaving(false);
    setBudgetModalOS(null);
    toast.success('Proposta enviada — aguardando escolha do cliente.');
    loadData();
  }

  async function handleUpdateStatus(osId: string, newStatus: string) {
    const os = orders.find((o) => o.id === osId);
    if (!os) return;

    const { error } = await supabase.from('service_orders').update({
      status: newStatus,
      ...(newStatus === 'em_execucao' ? { started_at: new Date().toISOString() } : {}),
      ...(newStatus === 'finalizada' ? { finished_at: new Date().toISOString() } : {}),
      updated_at: new Date().toISOString(),
    }).eq('id', osId);

    if (error) {
      toast.error(error.message);
      return;
    }

    await notifyOsStatusChange(os, newStatus as OsStatus, { notifyGestor: true });

    if (['em_execucao', 'finalizada', 'faturada'].includes(newStatus)) {
      await resolveNotificationsForServiceOrder(os.id, [
        'os_encaminhada',
        'orcamento_reprovado',
        'os_liberada_execucao',
      ]);
    }

    loadData();
  }

  async function handlePrintFormal(osId: string) {
    const result = await printOsFormalDocumentById(osId, undefined, { showReceiveBreakdown: true });
    if (!result.ok) toast.error(result.error);
  }

  if (!profile?.credenciado_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <p className="text-steel-400 text-sm">Conta não vinculada a um credenciado. Contate o gestor.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-accent-orange/15 rounded-xl flex items-center justify-center">
            <ClipboardList size={20} className="text-accent-orange" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-fog-100">Minhas Solicitações</h1>
            <p className="text-steel-400 text-sm mt-0.5">Cotações abertas e ordens atribuídas a você</p>
          </div>
        </div>
        <button onClick={loadData} className="btn-secondary gap-1.5">
          <RefreshCw size={15} /> Atualizar
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        {statusGroups.map((g) => (
          <button
            key={g.key}
            onClick={() => setFilterStatus(g.key)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
              filterStatus === g.key
                ? 'bg-brass-500 text-white'
                : 'bg-navy-900 border border-steel-600/25 text-steel-400 hover:bg-navy-800/50'
            }`}
          >
            {g.label}
            <span className={`ml-1.5 px-1.5 py-0.5 rounded-full text-xs ${filterStatus === g.key ? 'bg-brass-500 text-white' : 'bg-navy-800 text-steel-400'}`}>
              {g.count}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-16">
          <div className="w-8 h-8 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-12 text-center">
          <ClipboardList size={32} className="text-steel-600 mx-auto mb-3" />
          <p className="text-steel-500 text-sm">Nenhuma solicitação encontrada.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((os) => {
            const isExpanded = expandedId === os.id;
            const alreadySubmitted = myBudgetOsIds.has(os.id);
            const canSubmitBudget =
              (os.status === 'aguardando_orcamento' || os.status === 'aguardando_aprovacao') && !alreadySubmitted;
              const canStartExecution = os.status === 'aprovada';
              const awaitingRelease = os.status === 'aguardando_liberacao';
              const canFinalize = os.status === 'em_execucao';
              const awaitingClientConfirm = os.status === 'aguardando_confirmacao_cliente';
              const canSubmitInvoice = os.status === 'finalizada'
                && !!os.client_service_confirmed_at
                && !os.invoice_submitted_at;

            return (
              <div key={os.id} data-os-id={os.id} className="card overflow-hidden">
                <div
                  className="px-5 py-4 flex items-center justify-between cursor-pointer hover:bg-navy-800/50 transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : os.id)}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="os-ref text-sm">{os.os_number}</span>
                        <span className={`badge ${OS_STATUS_COLORS[os.status]}`}>{OS_STATUS_LABELS[os.status]}</span>
                        {os.priority === 'alta' && (
                          <span className="badge bg-signal-red-600/10 text-red-600">Alta Prioridade</span>
                        )}
                      </div>
                      <p className="font-medium text-fog-100 mt-0.5 truncate">{os.title}</p>
                      <p className="text-xs text-steel-400 mt-0.5">
                        {os.clients?.razao_social ?? 'Cliente'} ·{' '}
                        {os.asset_type === 'veiculo'
                          ? `${os.vehicles?.plate} — ${os.vehicles?.brand} ${os.vehicles?.model}`
                          : os.vessels?.name ?? '—'}
                        {' '}· {formatDate(os.opened_at)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 flex-shrink-0 ml-4">
                    {os.approved_value > 0 && (
                      <span className="text-sm font-bold text-ink">
                        {formatCurrency(osLineFinance(os.approved_value, torreFeePercent, taxWithholdingPercent, simplesNacional).net)}
                      </span>
                    )}
                    {isExpanded ? <ChevronUp size={16} className="text-steel-500" /> : <ChevronDown size={16} className="text-steel-500" />}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-steel-600/20 px-5 py-4 space-y-4">
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Tipo de Manutenção</p>
                        <p className="text-fog-200">{getMaintenanceTypeLabel(os.maintenance_type)}</p>
                      </div>
                      <div>
                        <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Abertura</p>
                        <p className="text-fog-200">{formatDatetime(os.opened_at)}</p>
                      </div>
                      {os.approved_at && (
                        <div>
                          <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Aprovação</p>
                          <p className="text-fog-200">{formatDatetime(os.approved_at)}</p>
                        </div>
                      )}
                      {os.approved_value > 0 && (
                        <div className="col-span-2 lg:col-span-3 rounded-lg border border-steel-600/20 bg-navy-800/30 px-3 py-3">
                          <p className="text-xs text-steel-500 uppercase font-semibold mb-2">Valor a receber</p>
                          <ReceiveEstimate
                            gross={os.approved_value}
                            feePercent={torreFeePercent}
                            withholdingPercent={taxWithholdingPercent}
                            simplesNacional={simplesNacional}
                            cadastroFee={cadastroFee}
                            showCadastroNote
                          />
                        </div>
                      )}
                      {os.execution_deadline && (
                        <div>
                          <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Prazo de Execução</p>
                          <p className="text-accent-orange font-semibold">{formatDatetime(os.execution_deadline)}</p>
                        </div>
                      )}
                      {os.payment_due_date ? (
                        <div>
                          <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Vencimento do Pagamento</p>
                          <p className="text-ink font-semibold">{formatDate(os.payment_due_date)}</p>
                        </div>
                      ) : (
                        ['em_execucao', 'finalizada'].includes(os.status) && (
                          <div>
                            <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Pagamento</p>
                            <p className="text-steel-400 text-xs">O prazo de pagamento começa a contar após o envio da NF.</p>
                          </div>
                        )
                      )}
                    </div>

                    {os.description && (
                      <div>
                        <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Descrição</p>
                        <p className="text-sm text-fog-200 bg-navy-800/50 rounded-lg p-3">{os.description}</p>
                      </div>
                    )}
                    {os.diagnosis && (
                      <div>
                        <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Diagnóstico</p>
                        <p className="text-sm text-fog-200 bg-accent-orange/10 rounded-lg p-3">{os.diagnosis}</p>
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 pt-2">
                      {canSubmitBudget && (
                        <button
                          onClick={() => openBudgetModal(os)}
                          className="btn-primary gap-2 text-sm"
                        >
                          <Plus size={15} /> Enviar Proposta
                        </button>
                      )}
                      {awaitingRelease && (
                        <div className="flex items-center gap-2 text-sm text-accent-orange bg-accent-orange/10 rounded-lg px-3 py-2">
                          <Clock size={14} />
                          Proposta escolhida — aguardando o gestor definir prazo e liberar execução
                        </div>
                      )}
                      {canStartExecution && os.execution_deadline && (
                        <button
                          onClick={() => handleUpdateStatus(os.id, 'em_execucao')}
                          className="btn-primary gap-2 text-sm bg-accent-orange hover:bg-accent-orange/90"
                        >
                          <Wrench size={15} /> Iniciar Execução
                        </button>
                      )}
                      {canFinalize && (
                        <button
                          type="button"
                          data-testid="finalize-service"
                          onClick={() => void openFinalizeModal(os)}
                          className="btn-primary gap-2 text-sm bg-brass-500 hover:bg-brass-400"
                        >
                          <CheckCircle size={15} /> Finalizar serviço
                        </button>
                      )}
                      {canSubmitInvoice && (
                        <button
                          type="button"
                          onClick={() => void openInvoiceModal(os)}
                          className="btn-primary gap-2 text-sm bg-emerald-600 hover:bg-emerald-700"
                        >
                          <FileText size={15} /> Enviar documento e faturar
                        </button>
                      )}
                      {awaitingClientConfirm && (
                        <div className="flex items-center gap-2 text-sm text-accent-orange bg-accent-orange/10 rounded-lg px-3 py-2">
                          <Clock size={14} />
                          Aguardando o cliente confirmar que o serviço foi realizado corretamente
                        </div>
                      )}
                      {os.status === 'faturada' && (
                        <div className="flex items-center gap-2 text-sm text-ink bg-canvas border border-accent-gray rounded-lg px-3 py-2">
                          <CheckCircle size={14} className="text-brass-500" />
                          Faturada{os.invoice_number ? ` · NF ${os.invoice_number}` : ''} — aguardando pagamento
                        </div>
                      )}
                      {os.status === 'aguardando_validacao_pagamento' && (
                        <div className="flex items-center gap-2 text-sm text-accent-orange bg-accent-orange/15 rounded-lg px-3 py-2">
                          <Clock size={14} />
                          Comprovante do cliente em validação pelo gestor
                        </div>
                      )}
                      {os.status === 'paga' && (
                        <div className="flex items-center gap-2 text-sm text-signal-green-600 bg-signal-green-600/10 rounded-lg px-3 py-2">
                          <CheckCircle size={14} />
                          Pagamento confirmado
                        </div>
                      )}
                      {alreadySubmitted && (os.status === 'aguardando_orcamento' || os.status === 'aguardando_aprovacao') && (
                        <div className="flex items-center gap-2 text-sm text-ink-muted bg-canvas border border-accent-gray rounded-lg px-3 py-2">
                          <CheckCircle size={14} className="text-brass-500" />
                          Proposta enviada — aguardando escolha do cliente
                        </div>
                      )}
                      {myBudgetOsIds.has(os.id) && (
                        <button
                          type="button"
                          data-testid="print-formal-os"
                          onClick={() => void handlePrintFormal(os.id)}
                          className="btn-secondary gap-2 text-sm"
                        >
                          <Printer size={15} /> Imprimir OS formal
                        </button>
                      )}
                      {os.status === 'aguardando_aprovacao' && !alreadySubmitted && (
                        <div className="flex items-center gap-2 text-sm text-steel-400 bg-navy-800/50 rounded-lg px-3 py-2">
                          <Clock size={14} />
                          Cotação aberta — envie sua proposta para concorrer
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal open={!!budgetModalOS} onClose={() => setBudgetModalOS(null)} title={`Proposta — ${budgetModalOS?.os_number}`} size="3xl">
        <div className="space-y-5">
          {error && (
            <div className="flex items-center gap-2 fin-tile fin-tile-danger rounded-lg px-4 py-3 text-red-400 text-sm">
              <AlertCircle size={16} className="flex-shrink-0" />
              {error}
            </div>
          )}

          <div className="rounded-xl border border-accent-gray/80 bg-navy-800/30 p-4 space-y-3 text-sm">
            <div>
              <p className="font-semibold text-ink">{budgetModalOS?.title}</p>
              {budgetModalOS?.description && (
                <p className="text-xs text-ink-muted mt-1">{budgetModalOS.description}</p>
              )}
            </div>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <div>
                <dt className="text-steel-500 uppercase tracking-wide text-[10px] font-semibold">Cliente</dt>
                <dd className="text-ink mt-0.5">{budgetModalOS?.clients?.razao_social ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-steel-500 uppercase tracking-wide text-[10px] font-semibold">Ativo</dt>
                <dd className="text-ink mt-0.5">
                  {budgetModalOS?.asset_type === 'veiculo'
                    ? `${budgetModalOS.vehicles?.plate ?? '—'} — ${budgetModalOS.vehicles?.brand ?? ''} ${budgetModalOS.vehicles?.model ?? ''}`.trim()
                    : budgetModalOS?.vessels?.name ?? '—'}
                </dd>
              </div>
              <div>
                <dt className="text-steel-500 uppercase tracking-wide text-[10px] font-semibold">Tipo</dt>
                <dd className="text-ink mt-0.5">{getMaintenanceTypeLabel(budgetModalOS?.maintenance_type)}</dd>
              </div>
              <div>
                <dt className="text-steel-500 uppercase tracking-wide text-[10px] font-semibold">Prioridade</dt>
                <dd className="text-ink mt-0.5 capitalize">{budgetModalOS?.priority ?? 'normal'}</dd>
              </div>
              {budgetModalOS?.diagnosis && (
                <div className="sm:col-span-2">
                  <dt className="text-steel-500 uppercase tracking-wide text-[10px] font-semibold">Problema / Diagnóstico</dt>
                  <dd className="text-ink mt-0.5">{budgetModalOS.diagnosis}</dd>
                </div>
              )}
            </dl>
            <p className="text-xs text-steel-500 pt-1 border-t border-steel-600/15">
              O cliente comparará sua proposta com as demais e escolherá a melhor.
            </p>
            {suggestingItems && (
              <p className="text-xs text-brass-500 inline-flex items-center gap-1.5" data-testid="proposal-suggesting">
                <Loader2 size={12} className="animate-spin" /> Lendo a descrição da OS…
              </p>
            )}
            {suggestionsActive && (
              <div className="rounded-lg border border-brass-500/30 bg-brass-500/5 px-3 py-2 text-xs text-fog-200 flex flex-wrap items-center justify-between gap-2">
                <span>Itens sugeridos pela descrição da OS — revise antes de enviar.</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    className="btn-secondary text-xs py-1"
                    data-testid="proposal-clear-suggestions"
                    onClick={() => {
                      setSuggestionsActive(false);
                      setBudgetForm((current) => ({ ...current, items: [makeEmptyItem(credenciadoDiscounts)] }));
                    }}
                  >
                    Limpar e começar vazio
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-xs py-1"
                    disabled={suggestingItems}
                    onClick={() => budgetModalOS && void applyOsSuggestions(budgetModalOS.id, credenciadoDiscounts, true)}
                  >
                    Gerar de novo
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="max-w-xs">
              <label className="form-label">Prazo de entrega (dias)</label>
              <input
                className="form-input"
                type="text"
                inputMode="numeric"
                placeholder="Ex: 5"
                value={budgetForm.delivery_days}
                onChange={(e) => setBudgetForm((f) => ({ ...f, delivery_days: e.target.value.replace(/\D/g, '') }))}
              />
            </div>
            <div className="md:col-span-2">
              <label className="form-label">Observações para o cliente</label>
              <textarea
                className="form-input min-h-[88px] resize-y"
                rows={3}
                value={budgetForm.notes}
                onChange={(e) => setBudgetForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Condições, prazos, detalhes técnicos — o cliente verá ao comparar propostas."
                data-testid="proposal-notes"
              />
            </div>
          </div>

          <div className="rounded-lg border border-steel-600/25 bg-navy-800/30 px-3 py-2 text-xs text-steel-400">
            {quoteDiscountSource === 'contract' ? (
              <>
                Descontos do <strong className="text-fog-200">contrato</strong>: peças{' '}
                <strong className="text-fog-200">{credenciadoDiscounts.parts.toLocaleString('pt-BR')}%</strong>
                {' · '}serviços/M.O.{' '}
                <strong className="text-fog-200">{credenciadoDiscounts.services.toLocaleString('pt-BR')}%</strong>
                {' — '}aplicados automaticamente nos itens; a oficina não altera.
              </>
            ) : (
              <>
                Descontos do credenciado (cadastro): peças{' '}
                <strong className="text-fog-200">{credenciadoDiscounts.parts.toLocaleString('pt-BR')}%</strong>
                {' · '}serviços/material{' '}
                <strong className="text-fog-200">{credenciadoDiscounts.services.toLocaleString('pt-BR')}%</strong>
                {' — '}aplicados automaticamente; a oficina não altera na proposta.
              </>
            )}
          </div>

          <div>
            <h4 className="text-sm font-semibold text-fog-200 mb-1">Itens da Proposta</h4>
            <p className="text-[11px] text-steel-500 mb-3">
              Peças, serviços e material usam quantidade × valor unitário fixo (não é cobrança por hora).
            </p>
            <HorizontalScrollArea className="rounded-xl border border-steel-600/25">
              <table className="w-full min-w-[980px] text-xs">
                <thead>
                  <tr className="bg-navy-800/80 text-steel-400 uppercase tracking-wide">
                    <th className="px-2 py-2 text-left font-semibold w-32">Tipo</th>
                    <th className="px-2 py-2 text-left font-semibold min-w-[140px]">Descrição</th>
                    <th className="px-2 py-2 text-left font-semibold w-20">Código</th>
                    <th className="px-2 py-2 text-left font-semibold w-24">Marca</th>
                    <th className="px-2 py-2 text-left font-semibold w-24">Origem</th>
                    <th className="px-2 py-2 text-left font-semibold w-20">Quantidade</th>
                    <th className="px-2 py-2 text-left font-semibold w-28">Valor unitário</th>
                    <th className="px-2 py-2 text-right font-semibold w-16">Desc. %</th>
                    <th className="px-2 py-2 text-left font-semibold w-40">Garantia</th>
                    <th className="px-2 py-2 text-right font-semibold w-24">Total</th>
                    <th className="px-2 py-2 w-8" />
                  </tr>
                </thead>
                <tbody>
                  {SECTION_ORDER.map((sectionType) => {
                    const sectionRows = budgetForm.items
                      .map((item, idx) => ({ item, idx }))
                      .filter(({ item }) => item.item_type === sectionType);
                    const sectionNet = sectionType === 'peca'
                      ? budgetSummary.partsNet
                      : sectionType === 'servico'
                        ? budgetSummary.servicesNet
                        : budgetSummary.laborNet;
                    return (
                      <Fragment key={sectionType}>
                        <tr className="bg-navy-800/70 border-t-2 border-steel-600/40">
                          <td colSpan={11} className="px-2 py-1.5">
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-semibold text-fog-200 uppercase tracking-wide">{BUDGET_SECTION_LABELS[sectionType]}</span>
                              <div className="flex items-center gap-3">
                                {sectionNet > 0 && (
                                  <span className="text-fog-200 font-semibold normal-case">{formatCurrency(sectionNet)}</span>
                                )}
                                <button
                                  type="button"
                                  onClick={() => addItemOfType(sectionType)}
                                  className="text-brass-500 hover:text-brass-400 font-semibold flex items-center gap-1"
                                >
                                  <Plus size={12} /> Adicionar
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                        {sectionRows.length === 0 && (
                          <tr className="border-t border-steel-600/20">
                            <td colSpan={11} className="px-2 py-2 text-steel-500 italic">
                              Nenhum item nesta seção — clique em &quot;Adicionar&quot;.
                            </td>
                          </tr>
                        )}
                        {sectionRows.map(({ item, idx }) => (
                            <tr key={idx} className="border-t border-steel-600/20 even:bg-navy-800/20">
                              <td className="px-2 py-2 align-top">
                                <select
                                  className="form-select text-sm py-2 min-w-[7.5rem] w-full"
                                  value={item.item_type}
                                  onChange={(e) => updateItem(idx, 'item_type', e.target.value)}
                                >
                                  {Object.entries(BUDGET_ITEM_TYPE_LABELS).map(([k, v]) => (
                                    <option key={k} value={k}>{v}</option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-2 py-2 align-top">
                                <input
                                  className="form-input text-xs py-1.5 min-w-[120px]"
                                  data-testid="budget-item-description"
                                  value={item.description}
                                  onChange={(e) => updateItem(idx, 'description', e.target.value)}
                                  placeholder="Ex: Filtro de óleo"
                                />
                              </td>
                              <td className="px-2 py-2 align-top">
                                <input className="form-input text-xs py-1.5" value={item.sku} onChange={(e) => updateItem(idx, 'sku', e.target.value)} />
                              </td>
                              <td className="px-2 py-2 align-top">
                                <input className="form-input text-xs py-1.5" value={item.brand} onChange={(e) => updateItem(idx, 'brand', e.target.value)} />
                              </td>
                              <td className="px-2 py-2 align-top">
                                <select className="form-select text-xs py-1.5" value={item.origin} onChange={(e) => updateItem(idx, 'origin', e.target.value)}>
                                  <option value="">—</option>
                                  <option value="original">Original</option>
                                  <option value="genuino">Genuíno</option>
                                </select>
                              </td>
                              <td className="px-2 py-2 align-top">
                                <input
                                  className="form-input text-xs py-1.5 w-20"
                                  type="text"
                                  inputMode="decimal"
                                  placeholder="1,00"
                                  data-testid="proposal-quantity"
                                  value={formatDecimalInput(item.quantity, 2)}
                                  onChange={(e) => updateItemQuantity(idx, e.target.value)}
                                />
                              </td>
                              <td className="px-2 py-2 align-top">
                                <input
                                  className="form-input text-xs py-1.5 w-32"
                                  type="text"
                                  inputMode="numeric"
                                  placeholder="R$ 0,00"
                                  data-testid="proposal-unit-price"
                                  value={formatCurrencyInput(item.unit_price)}
                                  onChange={(e) => updateItemUnitPrice(idx, e.target.value)}
                                />
                              </td>
                              <td className="px-2 py-2 align-top text-right text-steel-400 font-medium whitespace-nowrap">
                                {Number(item.discount_percent || 0).toLocaleString('pt-BR')}%
                              </td>
                              <td className="px-2 py-2 align-top">
                                <div className="flex gap-0.5">
                                  {WARRANTY_OPTIONS.map((opt) => {
                                    const active = item.warranty_months === String(opt.months);
                                    return (
                                      <button
                                        key={opt.days}
                                        type="button"
                                        title={`Garantia de ${opt.days} dias${active ? ' (clique para remover)' : ''}`}
                                        onClick={() => updateItem(idx, 'warranty_months', active ? '' : String(opt.months))}
                                        className={`px-1.5 py-1 rounded text-[10px] font-semibold transition-colors ${
                                          active
                                            ? 'bg-brass-500 text-white'
                                            : 'bg-navy-900 border border-steel-600/25 text-steel-400 hover:bg-navy-800/60'
                                        }`}
                                      >
                                        {opt.days}
                                      </button>
                                    );
                                  })}
                                </div>
                              </td>
                              <td className="px-2 py-2 align-top text-right font-semibold text-fog-200 whitespace-nowrap">
                                {formatCurrency(lineItemNet(parsed[idx]))}
                              </td>
                              <td className="px-2 py-2 align-top">
                                {budgetForm.items.length > 1 && (
                                  <button type="button" onClick={() => removeItem(idx)} className="text-red-500 hover:text-red-400 p-1" title="Remover">
                                    ×
                                  </button>
                                )}
                              </td>
                            </tr>
                        ))}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </HorizontalScrollArea>
          </div>

          <div className="bg-navy-800/50 rounded-xl p-4 space-y-2 text-sm">
            {budgetSummary.partsGross > 0 && <div className="flex justify-between"><span className="text-steel-400">Peças</span><span>{formatCurrency(budgetSummary.partsGross)}</span></div>}
            {budgetSummary.partsDiscount > 0 && <div className="flex justify-between text-steel-500"><span>Desc. peças</span><span>- {formatCurrency(budgetSummary.partsDiscount)}</span></div>}
            {budgetSummary.servicesGross > 0 && <div className="flex justify-between"><span className="text-steel-400">Serviços</span><span>{formatCurrency(budgetSummary.servicesGross)}</span></div>}
            {budgetSummary.servicesDiscount > 0 && <div className="flex justify-between text-steel-500"><span>Desc. serviços</span><span>- {formatCurrency(budgetSummary.servicesDiscount)}</span></div>}
            {budgetSummary.laborGross > 0 && <div className="flex justify-between"><span className="text-steel-400">Material</span><span>{formatCurrency(budgetSummary.laborGross)}</span></div>}
            {budgetSummary.laborDiscount > 0 && <div className="flex justify-between text-steel-500"><span>Desc. material</span><span>- {formatCurrency(budgetSummary.laborDiscount)}</span></div>}
            <div className="flex justify-between pt-1 border-t border-steel-600/25">
              <span className="text-steel-400">Subtotal com descontos do contrato</span>
              <span>{formatCurrency(grandTotal)}</span>
            </div>
            {contractDiscount > 0 && (
              <>
                <div className="flex justify-between">
                  <span className="text-steel-400">
                    Desconto contratual do órgão ({contractDiscount.toLocaleString('pt-BR')}%)
                  </span>
                  <span className="text-steel-400">- {formatCurrency(budgetSummary.contractualDiscount)}</span>
                </div>
                <p className="text-[11px] text-steel-500">Aplicado automaticamente pelo contrato. A oficina não altera este percentual.</p>
              </>
            )}
            <div className="pt-2 border-t border-steel-600/25">
              <ReceiveEstimate
                gross={netTotal}
                feePercent={torreFeePercent}
                withholdingPercent={taxWithholdingPercent}
                simplesNacional={simplesNacional}
                cadastroFee={cadastroFee}
                showCadastroNote
                showGross={false}
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setBudgetModalOS(null)} className="btn-secondary">Cancelar</button>
            <button
              type="button"
              onClick={() => {
                if (!budgetModalOS) return;
                const result = printBudgetProposal({
                  osNumber: budgetModalOS.os_number,
                  title: budgetModalOS.title,
                  description: budgetModalOS.description,
                  deliveryDays: budgetForm.delivery_days ? Number(budgetForm.delivery_days) : null,
                  contractualDiscountPercent: contractDiscount,
                  items: parsed,
                  notes: budgetForm.notes,
                  taxWithholding: !!budgetModalOS.contracts?.tax_withholding,
                  torreFeePercent,
                  taxWithholdingPercent,
                  simplesNacional,
                });
                if (!result.ok) toast.error(result.error);
              }}
              className="btn-secondary gap-2"
            >
              <Printer size={16} /> Imprimir
            </button>
            <button onClick={handleSubmitBudget} disabled={saving} className="btn-primary gap-2">
              {saving ? <div className="w-4 h-4 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" /> : <CheckCircle size={16} />}
              Enviar Proposta
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!finalizeModalOS}
        onClose={() => setFinalizeModalOS(null)}
        title={`Finalizar serviço — ${finalizeModalOS?.os_number ?? ''}`}
        size="lg"
      >
        {finalizeModalOS && (
          <div className="space-y-5">
            <div className="rounded-xl border border-accent-gray bg-canvas px-4 py-3">
              <p className="text-sm font-semibold text-ink">{finalizeModalOS.title}</p>
              <p className="text-sm text-ink-muted mt-1 leading-relaxed">
                Ao confirmar, a OS ficará <strong className="text-ink">aguardando confirmação do cliente</strong>.
                O cliente precisa validar que o serviço foi realizado corretamente antes de você enviar a NF.
              </p>
            </div>

            <div className={`rounded-lg px-3 py-2 text-sm flex items-center gap-2 border ${
              finalizeHasPhoto
                ? 'border-accent-gray bg-paper text-ink'
                : 'border-accent-gray bg-canvas text-ink-muted'
            }`}>
              <CheckCircle size={15} className={finalizeHasPhoto ? 'text-brass-500' : 'text-steel-500'} />
              {finalizeHasPhoto ? 'Foto de execução/finalização OK' : 'Falta foto de execução/finalização'}
            </div>

            <div>
              <p className="text-xs font-semibold text-steel-500 uppercase mb-2">
                Anexos — fotos do serviço executado
              </p>
              <OsAttachmentsPanel
                serviceOrderId={finalizeModalOS.id}
                canUpload
                canDelete
                defaultCategory="finalizacao"
                onAttachmentsChange={() => void refreshFinalizeChecklist(finalizeModalOS.id)}
              />
            </div>

            {finalizeError && (
              <div className="flex items-center gap-2 rounded-lg border border-signal-red-600/25 bg-signal-red-600/5 px-4 py-3 text-signal-red-600 text-sm">
                <AlertCircle size={16} className="flex-shrink-0" />
                {finalizeError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setFinalizeModalOS(null)} className="btn-secondary">
                Cancelar
              </button>
              <button
                type="button"
                data-testid="confirm-finalize-service"
                onClick={() => void handleFinalizeService()}
                disabled={finalizing || !finalizeHasPhoto}
                className="btn-success gap-2"
              >
                {finalizing ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                Confirmar finalização
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!invoiceModalOS}
        onClose={() => setInvoiceModalOS(null)}
        title={`Enviar NF ou documento — ${invoiceModalOS?.os_number ?? ''}`}
        size="xl"
      >
        {invoiceModalOS && (
          <div className="space-y-5">
            <div className="rounded-xl border border-accent-gray bg-canvas px-4 py-3">
              <p className="text-sm font-semibold text-ink">{invoiceModalOS.title}</p>
              <p className="text-sm text-ink-muted mt-1 leading-relaxed">
                O cliente já confirmou a execução. Anexe a nota fiscal ou documento compatível e confirme para faturar —
                o valor entra em <strong className="text-ink">Financeiro → A receber</strong> e o prazo de pagamento passa a contar.
              </p>
              {invoiceModalOS.approved_value > 0 && (
                <div className="mt-3 pt-3 border-t border-accent-gray">
                  <ReceiveEstimate
                    gross={invoiceModalOS.approved_value}
                    feePercent={torreFeePercent}
                    withholdingPercent={taxWithholdingPercent}
                    simplesNacional={simplesNacional}
                    cadastroFee={cadastroFee}
                    showCadastroNote
                  />
                </div>
              )}
            </div>

            {invoiceModalOS.contracts?.tax_withholding && (
              <div className="flex items-start gap-2 rounded-lg px-4 py-3 border border-accent-gray bg-canvas text-ink-muted text-sm">
                <AlertCircle size={16} className="flex-shrink-0 mt-0.5 text-steel-500" />
                <p>
                  O destinatário deste contrato retém impostos federais (IR, PIS, COFINS, CSLL etc.).
                  Destaque as retenções na nota fiscal ou documento compatível conforme a legislação aplicável.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-lg px-3 py-2 text-sm flex items-center gap-2 border border-accent-gray bg-paper text-ink">
                <CheckCircle size={15} className={invoiceChecklist.hasPhoto ? 'text-brass-500' : 'text-steel-500'} />
                {invoiceChecklist.hasPhoto ? 'Foto de execução OK' : 'Falta foto (execução/finalização)'}
              </div>
              <div className="rounded-lg px-3 py-2 text-sm flex items-center gap-2 border border-accent-gray bg-paper text-ink">
                <FileText size={15} className={invoiceChecklist.hasNf ? 'text-brass-500' : 'text-steel-500'} />
                {invoiceChecklist.hasNf ? 'Documento OK' : 'Falta nota fiscal ou documento (PDF/imagem)'}
              </div>
            </div>

            <div>
              <label className="form-label">Número da NF ou documento (opcional)</label>
              <input
                className="form-input"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Ex: 12345 ou série/número"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-steel-400 uppercase mb-2">
                Anexos — use a categoria “Nota fiscal ou documento compatível” para o PDF/imagem
              </p>
              <OsAttachmentsPanel
                serviceOrderId={invoiceModalOS.id}
                canUpload
                canDelete
                defaultCategory="nota_fiscal"
                onAttachmentsChange={() => void refreshInvoiceChecklist(invoiceModalOS.id)}
              />
            </div>

            {invoiceError && (
              <div className="flex items-center gap-2 fin-tile fin-tile-danger rounded-lg px-4 py-3 text-red-400 text-sm">
                <AlertCircle size={16} className="flex-shrink-0" />
                {invoiceError}
              </div>
            )}

            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setInvoiceModalOS(null)} className="btn-secondary">
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void handleSubmitInvoice()}
                disabled={submittingInvoice || !invoiceChecklist.hasPhoto || !invoiceChecklist.hasNf}
                className="btn-success gap-2"
              >
                {submittingInvoice ? <Loader2 size={16} className="animate-spin" /> : <FileText size={16} />}
                Confirmar e faturar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
