import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, CheckCircle, ChevronDown, ChevronUp, ClipboardList, Clock, FileText, Loader2, Plus, Printer, RefreshCw, Wrench,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { OsStatus, OsAttachmentCategory } from '../../types';
import { OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate, formatDatetime } from '../../lib/utils';
import Modal from '../../components/Modal';
import OsAttachmentsPanel from '../../components/service-orders/OsAttachmentsPanel';
import { notifyPropostaEnviada, notifyOsStatusChange } from '../../lib/os-workflow';
import { toast } from '../../lib/toast';
import { submitBudgetProposal } from '../../lib/budget-submit';
import { printOsFormalDocumentById } from '../../lib/os-formal-document';
import { consumeOpenServiceOrderId, OPEN_TARGET_EVENT } from '../../contexts/NavigationContext';
import { resolveNotificationsForServiceOrder } from '../../lib/notifications';
import {
  fetchCredenciadoServiceOrderById,
  fetchCredenciadoServiceOrders,
  type CredenciadoServiceOrder,
} from '../../lib/credenciado-os';

type OSWithRelations = CredenciadoServiceOrder;

interface BudgetForm {
  notes: string;
  items: { item_type: 'peca' | 'servico' | 'mao_de_obra'; description: string; quantity: string; unit_price: string }[];
}

const EMPTY_BUDGET: BudgetForm = {
  notes: '',
  items: [{ item_type: 'peca', description: '', quantity: '1', unit_price: '0' }],
};

const ITEM_TYPE_LABELS = { peca: 'Peça', servico: 'Serviço', mao_de_obra: 'Mão de Obra' };

function defaultAttachmentCategory(status: OsStatus): OsAttachmentCategory {
  if (status === 'em_execucao') return 'execucao';
  if (['finalizada', 'faturada', 'paga'].includes(status)) return 'finalizacao';
  if (['aguardando_orcamento', 'aguardando_diagnostico', 'em_analise', 'aguardando_aprovacao'].includes(status)) {
    return 'diagnostico';
  }
  return 'outro';
}

export default function CredenciadoServiceOrders() {
  const { profile } = useAuth();
  const [orders, setOrders] = useState<OSWithRelations[]>([]);
  const [myBudgetOsIds, setMyBudgetOsIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [budgetModalOS, setBudgetModalOS] = useState<OSWithRelations | null>(null);
  const [invoiceModalOS, setInvoiceModalOS] = useState<OSWithRelations | null>(null);
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceChecklist, setInvoiceChecklist] = useState({ hasPhoto: false, hasNf: false });
  const [submittingInvoice, setSubmittingInvoice] = useState(false);
  const [invoiceError, setInvoiceError] = useState('');
  const [budgetForm, setBudgetForm] = useState<BudgetForm>(EMPTY_BUDGET);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const triedOpenRef = useRef<Set<string>>(new Set());

  const loadData = useCallback(async () => {
    const credId = profile?.credenciado_id;
    if (!credId) return;
    setLoading(true);

    const [{ orders: loaded, error: loadError }, { data: myBudgets }] = await Promise.all([
      fetchCredenciadoServiceOrders(credId),
      supabase
        .from('budgets')
        .select('service_order_id')
        .eq('credenciado_id', credId)
        .in('status', ['pendente', 'aprovado']),
    ]);

    if (loadError) toast.error(loadError);
    setOrders(loaded);
    setMyBudgetOsIds(new Set((myBudgets ?? []).map((b) => b.service_order_id)));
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

  useEffect(() => {
    if (loading) return;
    const openOsId = consumeOpenServiceOrderId();
    if (openOsId) {
      setFilterStatus('all');
      setExpandedId(openOsId);
    }
  }, [loading]);

  useEffect(() => {
    function onOpenTarget(e: Event) {
      const detail = (e as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind !== 'service_order' || !detail.id) return;
      sessionStorage.removeItem('torre_forte_open_service_order');
      setFilterStatus('all');
      setExpandedId(detail.id);
      void loadData();
    }
    window.addEventListener(OPEN_TARGET_EVENT, onOpenTarget);
    return () => window.removeEventListener(OPEN_TARGET_EVENT, onOpenTarget);
  }, [loadData]);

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

  const filtered = filterStatus === 'all' ? orders : orders.filter((o) => o.status === filterStatus);

  const statusGroups = [
    { key: 'all', label: 'Todas', count: orders.length },
    { key: 'aguardando_orcamento', label: 'Aguardando Orçamento', count: orders.filter((o) => o.status === 'aguardando_orcamento').length },
    { key: 'aguardando_aprovacao', label: 'Aguardando Escolha', count: orders.filter((o) => o.status === 'aguardando_aprovacao').length },
    { key: 'aguardando_liberacao', label: 'Aguard. Liberação', count: orders.filter((o) => o.status === 'aguardando_liberacao').length },
    { key: 'aprovada', label: 'Aprovadas', count: orders.filter((o) => o.status === 'aprovada').length },
    { key: 'em_execucao', label: 'Em Execução', count: orders.filter((o) => o.status === 'em_execucao').length },
    { key: 'faturada', label: 'Faturadas', count: orders.filter((o) => o.status === 'faturada').length },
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

  async function handleSubmitInvoice() {
    if (!invoiceModalOS) return;
    if (!invoiceChecklist.hasPhoto || !invoiceChecklist.hasNf) {
      setInvoiceError('Anexe ao menos uma foto de execução/finalização e a nota fiscal.');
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
    toast.success('OS finalizada e faturada. Valor disponível em Financeiro → A receber.');
    setInvoiceModalOS(null);
    void loadData();
  }

  function openBudgetModal(os: OSWithRelations) {
    setBudgetModalOS(os);
    setBudgetForm(EMPTY_BUDGET);
    setError('');
  }

  function addItem() {
    setBudgetForm((f) => ({ ...f, items: [...f.items, { item_type: 'peca', description: '', quantity: '1', unit_price: '0' }] }));
  }

  function removeItem(idx: number) {
    setBudgetForm((f) => ({ ...f, items: f.items.filter((_, i) => i !== idx) }));
  }

  function updateItem(idx: number, field: string, value: string) {
    setBudgetForm((f) => ({ ...f, items: f.items.map((it, i) => i === idx ? { ...it, [field]: value } : it) }));
  }

  const totalParts = budgetForm.items.filter((i) => i.item_type === 'peca').reduce((s, i) => s + (parseFloat(i.quantity) || 0) * (parseFloat(i.unit_price) || 0), 0);
  const totalServices = budgetForm.items.filter((i) => i.item_type === 'servico').reduce((s, i) => s + (parseFloat(i.quantity) || 0) * (parseFloat(i.unit_price) || 0), 0);
  const totalLabor = budgetForm.items.filter((i) => i.item_type === 'mao_de_obra').reduce((s, i) => s + (parseFloat(i.quantity) || 0) * (parseFloat(i.unit_price) || 0), 0);
  const grandTotal = totalParts + totalServices + totalLabor;

  async function handleSubmitBudget() {
    if (!budgetModalOS) return;
    if (budgetForm.items.some((i) => !i.description.trim())) {
      setError('Preencha a descrição de todos os itens.');
      return;
    }
    if (grandTotal <= 0) {
      setError('O valor total do orçamento deve ser maior que zero.');
      return;
    }
    setSaving(true);
    setError('');

    const { budgetId, error: submitError } = await submitBudgetProposal({
      serviceOrderId: budgetModalOS.id,
      credenciadoId: profile!.credenciado_id!,
      totalParts,
      totalServices,
      totalLabor,
      notes: budgetForm.notes,
      items: budgetForm.items.map((it) => ({
        item_type: it.item_type,
        description: it.description,
        quantity: parseFloat(it.quantity) || 1,
        unit_price: parseFloat(it.unit_price) || 0,
      })),
    });

    if (submitError || !budgetId) {
      setError(submitError ?? 'Erro ao enviar orçamento. Tente novamente.');
      setSaving(false);
      return;
    }

    await notifyPropostaEnviada(
      {
        id: budgetModalOS.id,
        os_number: budgetModalOS.os_number,
        title: budgetModalOS.title,
        client_id: budgetModalOS.client_id,
        credenciado_id: profile!.credenciado_id!,
      },
      formatCurrency(grandTotal)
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

    await notifyOsStatusChange(
      {
        id: os.id,
        os_number: os.os_number,
        title: os.title,
        client_id: os.client_id,
        credenciado_id: os.credenciado_id,
      },
      newStatus as OsStatus,
      { notifyGestor: true }
    );

    if (['em_execucao', 'finalizada', 'faturada'].includes(newStatus)) {
      await resolveNotificationsForServiceOrder(os.id, ['os_encaminhada', 'orcamento_reprovado']);
    }

    loadData();
  }

  async function handlePrintFormal(osId: string) {
    const result = await printOsFormalDocumentById(osId);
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
          <div className="w-10 h-10 bg-amber-500/15 rounded-xl flex items-center justify-center">
            <ClipboardList size={20} className="text-amber-400" />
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
              const canSubmitInvoice = os.status === 'em_execucao'
                || (os.status === 'finalizada' && !os.invoice_submitted_at);

            return (
              <div key={os.id} data-os-id={os.id} className="card overflow-hidden">
                <div
                  className="px-5 py-4 flex items-center justify-between cursor-pointer hover:bg-navy-800/50 transition-colors"
                  onClick={() => setExpandedId(isExpanded ? null : os.id)}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-sm font-bold text-cyan-300">{os.os_number}</span>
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
                      <span className="text-sm font-bold text-emerald-400">{formatCurrency(os.approved_value)}</span>
                    )}
                    {isExpanded ? <ChevronUp size={16} className="text-steel-500" /> : <ChevronDown size={16} className="text-steel-500" />}
                  </div>
                </div>

                {isExpanded && (
                  <div className="border-t border-steel-600/20 px-5 py-4 space-y-4">
                    <div className="grid grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                      <div>
                        <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Tipo de Manutenção</p>
                        <p className="text-fog-200 capitalize">{os.maintenance_type}</p>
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
                        <div>
                          <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Valor Aprovado</p>
                          <p className="text-emerald-400 font-bold">{formatCurrency(os.approved_value)}</p>
                        </div>
                      )}
                      {os.execution_deadline && (
                        <div>
                          <p className="text-xs text-steel-500 uppercase font-semibold mb-1">Prazo de Execução</p>
                          <p className="text-amber-300 font-semibold">{formatDatetime(os.execution_deadline)}</p>
                        </div>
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
                        <p className="text-sm text-fog-200 bg-amber-500/10 rounded-lg p-3">{os.diagnosis}</p>
                      </div>
                    )}

                    <OsAttachmentsPanel
                      serviceOrderId={os.id}
                      canUpload={!['cancelada', 'paga'].includes(os.status)}
                      canDelete
                      defaultCategory={defaultAttachmentCategory(os.status)}
                    />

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
                        <div className="flex items-center gap-2 text-sm text-amber-300 bg-amber-500/10 rounded-lg px-3 py-2">
                          <Clock size={14} />
                          Proposta escolhida — aguardando o gestor definir prazo e liberar execução
                        </div>
                      )}
                      {canStartExecution && os.execution_deadline && (
                        <button
                          onClick={() => handleUpdateStatus(os.id, 'em_execucao')}
                          className="btn-primary gap-2 text-sm bg-amber-600 hover:bg-amber-700"
                        >
                          <Wrench size={15} /> Iniciar Execução
                        </button>
                      )}
                      {canSubmitInvoice && (
                        <button
                          type="button"
                          onClick={() => void openInvoiceModal(os)}
                          className="btn-primary gap-2 text-sm bg-emerald-600 hover:bg-emerald-700"
                        >
                          <FileText size={15} /> Finalizar e enviar NF
                        </button>
                      )}
                      {os.status === 'faturada' && (
                        <div className="flex items-center gap-2 text-sm text-emerald-400 bg-emerald-500/15 rounded-lg px-3 py-2">
                          <CheckCircle size={14} />
                          Faturada{os.invoice_number ? ` · NF ${os.invoice_number}` : ''} — aguardando pagamento
                        </div>
                      )}
                      {os.status === 'paga' && (
                        <div className="flex items-center gap-2 text-sm text-signal-green-600 bg-signal-green-600/10 rounded-lg px-3 py-2">
                          <CheckCircle size={14} />
                          Pagamento confirmado
                        </div>
                      )}
                      {alreadySubmitted && (os.status === 'aguardando_orcamento' || os.status === 'aguardando_aprovacao') && (
                        <div className="flex items-center gap-2 text-sm text-emerald-400 bg-emerald-500/15 rounded-lg px-3 py-2">
                          <CheckCircle size={14} />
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

      <Modal open={!!budgetModalOS} onClose={() => setBudgetModalOS(null)} title={`Proposta — ${budgetModalOS?.os_number}`} size="xl">
        <div className="space-y-5">
          {error && (
            <div className="flex items-center gap-2 fin-tile fin-tile-danger rounded-lg px-4 py-3 text-red-400 text-sm">
              <AlertCircle size={16} className="flex-shrink-0" />
              {error}
            </div>
          )}

          <div className="bg-chart-5/10 rounded-xl p-4 text-sm text-cyan-200">
            <p className="font-semibold">{budgetModalOS?.title}</p>
            <p className="text-xs text-brass-500 mt-0.5">{budgetModalOS?.description}</p>
            <p className="text-xs text-brass-500 mt-2">O cliente comparará sua proposta com as demais e escolherá a melhor.</p>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-sm font-semibold text-fog-200">Itens da Proposta</h4>
              <button onClick={addItem} className="btn-secondary text-xs gap-1.5 py-1.5">
                <Plus size={13} /> Adicionar Item
              </button>
            </div>
            <div className="space-y-3">
              {budgetForm.items.map((item, idx) => (
                <div key={idx} className="bg-navy-800/50 rounded-xl p-3 space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="form-label">Tipo</label>
                      <select
                        className="form-select"
                        value={item.item_type}
                        onChange={(e) => updateItem(idx, 'item_type', e.target.value)}
                      >
                        {Object.entries(ITEM_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="form-label">Descrição</label>
                      <input
                        className="form-input"
                        value={item.description}
                        onChange={(e) => updateItem(idx, 'description', e.target.value)}
                        placeholder="Ex: Filtro de óleo"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="form-label">Qtd</label>
                      <input
                        className="form-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.quantity}
                        onChange={(e) => updateItem(idx, 'quantity', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label">Valor Unit. (R$)</label>
                      <input
                        className="form-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={item.unit_price}
                        onChange={(e) => updateItem(idx, 'unit_price', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="form-label">Total</label>
                      <div className="form-input bg-navy-800 text-fog-200 font-semibold">
                        {formatCurrency((parseFloat(item.quantity) || 0) * (parseFloat(item.unit_price) || 0))}
                      </div>
                    </div>
                  </div>
                  {budgetForm.items.length > 1 && (
                    <button onClick={() => removeItem(idx)} className="text-xs text-red-500 hover:text-red-400">
                      Remover item
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-navy-800/50 rounded-xl p-4 space-y-2 text-sm">
            {totalParts > 0 && <div className="flex justify-between"><span className="text-steel-400">Peças</span><span>{formatCurrency(totalParts)}</span></div>}
            {totalServices > 0 && <div className="flex justify-between"><span className="text-steel-400">Serviços</span><span>{formatCurrency(totalServices)}</span></div>}
            {totalLabor > 0 && <div className="flex justify-between"><span className="text-steel-400">Mão de Obra</span><span>{formatCurrency(totalLabor)}</span></div>}
            <div className="flex justify-between font-bold text-base pt-2 border-t border-steel-600/25">
              <span>Total Geral</span>
              <span className="text-emerald-400">{formatCurrency(grandTotal)}</span>
            </div>
          </div>

          <div>
            <label className="form-label">Observações</label>
            <textarea
              className="form-input"
              rows={3}
              value={budgetForm.notes}
              onChange={(e) => setBudgetForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Prazo estimado, condições, garantia..."
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setBudgetModalOS(null)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSubmitBudget} disabled={saving} className="btn-primary gap-2">
              {saving ? <div className="w-4 h-4 border-2 border-brass-500 border-t-transparent rounded-full animate-spin" /> : <CheckCircle size={16} />}
              Enviar Proposta
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        open={!!invoiceModalOS}
        onClose={() => setInvoiceModalOS(null)}
        title={`Finalizar e enviar NF — ${invoiceModalOS?.os_number ?? ''}`}
        size="xl"
      >
        {invoiceModalOS && (
          <div className="space-y-5">
            <div className="bg-chart-5/10 rounded-xl p-4 text-sm text-cyan-200">
              <p className="font-semibold">{invoiceModalOS.title}</p>
              <p className="text-xs text-brass-500 mt-1">
                Anexe fotos do serviço e a nota fiscal. Ao confirmar, a OS será finalizada e faturada —
                o valor entra em <strong>Financeiro → A receber</strong>.
              </p>
              {invoiceModalOS.approved_value > 0 && (
                <p className="text-sm font-bold text-emerald-400 mt-2">
                  Valor aprovado: {formatCurrency(invoiceModalOS.approved_value)}
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className={`rounded-lg px-3 py-2 text-sm flex items-center gap-2 ${
                invoiceChecklist.hasPhoto ? 'bg-signal-green-600/10 text-signal-green-600' : 'bg-amber-500/10 text-amber-300'
              }`}>
                <CheckCircle size={15} />
                {invoiceChecklist.hasPhoto ? 'Foto de execução OK' : 'Falta foto (execução/finalização)'}
              </div>
              <div className={`rounded-lg px-3 py-2 text-sm flex items-center gap-2 ${
                invoiceChecklist.hasNf ? 'bg-signal-green-600/10 text-signal-green-600' : 'bg-amber-500/10 text-amber-300'
              }`}>
                <FileText size={15} />
                {invoiceChecklist.hasNf ? 'Nota fiscal OK' : 'Falta nota fiscal (PDF/imagem)'}
              </div>
            </div>

            <div>
              <label className="form-label">Número da NF (opcional)</label>
              <input
                className="form-input"
                value={invoiceNumber}
                onChange={(e) => setInvoiceNumber(e.target.value)}
                placeholder="Ex: 12345 ou série/número"
              />
            </div>

            <div>
              <p className="text-xs font-semibold text-steel-400 uppercase mb-2">
                Anexos — use a categoria “Nota fiscal” para o PDF/imagem da NF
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
                className="btn-primary gap-2 bg-emerald-600 hover:bg-emerald-700"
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
