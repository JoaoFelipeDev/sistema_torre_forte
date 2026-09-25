import { useEffect, useState } from 'react';
import { Download, Loader2, Plus, Search, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ApproveBudgetResult, Budget, BudgetItem, Contract, Credenciado, ServiceOrder } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import BudgetApprovalModal from '../../components/financial/BudgetApprovalModal';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import CurrencyInput from '../../components/ui/CurrencyInput';
import DecimalInput from '../../components/ui/DecimalInput';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import { BUDGET_STATUS_COLORS, BUDGET_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';
import { useAuth } from '../../contexts/AuthContext';
import { notifyClientUsers, notifyCredenciadoUsers, resolveNotificationsForServiceOrder } from '../../lib/notifications';
import { notifyPropostaEnviada, fetchOsNotifySource, notifyPropostaRecusadaCredenciado } from '../../lib/os-workflow';
import { submitBudgetProposal } from '../../lib/budget-submit';
import { budgetNetTotal, DEFAULT_TAX_WITHHOLDING_PERCENT, osLineFinance } from '../../lib/credenciado-finance';

function budgetReceiveLine(b: { total_value: number; contractual_discount_percent?: number | null; credenciados?: Pick<Credenciado, 'torre_fee_percent' | 'tax_withholding_percent' | 'simples_nacional'> | null }) {
  return osLineFinance(
    budgetNetTotal(b),
    Number(b.credenciados?.torre_fee_percent ?? 0),
    Number(b.credenciados?.tax_withholding_percent ?? DEFAULT_TAX_WITHHOLDING_PERCENT),
    b.credenciados?.simples_nacional === true,
  );
}
import { consumeOpenBudgetOsId, OPEN_TARGET_EVENT } from '../../contexts/NavigationContext';
import { BUDGET_ITEM_TYPE_LABELS } from '../../lib/budget-item-types';

const ELIGIBLE_OS_STATUSES = ['aguardando_orcamento', 'aguardando_aprovacao', 'aguardando_diagnostico', 'em_analise', 'aberta'] as const;

type BudgetWithRels = Budget & {
  credenciados?: Credenciado;
  service_orders?: ServiceOrder & {
    clients?: { razao_social: string };
    contracts?: Contract;
  };
};

export default function BudgetsPage() {
  const { profile } = useAuth();
  const [budgets, setBudgets] = useState<BudgetWithRels[]>([]);
  const [serviceOrders, setServiceOrders] = useState<ServiceOrder[]>([]);
  const [credenciados, setCredenciados] = useState<Credenciado[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedBudget, setSelectedBudget] = useState<BudgetWithRels | null>(null);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [approvalMode, setApprovalMode] = useState<'approve' | 'reject' | 'reverse'>('approve');
  const [approving, setApproving] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [form, setForm] = useState({
    service_order_id: '', credenciado_id: '', notes: '',
  });
  const [items, setItems] = useState<{ item_type: string; description: string; quantity: number; unit_price: number }[]>([
    { item_type: 'peca', description: '', quantity: 1, unit_price: 0 },
  ]);

  const isGestor = profile?.role === 'gestor';
  const isCredenciado = profile?.role === 'credenciado';

  useEffect(() => { loadData(); }, []);

  useEffect(() => {
    if (loading) return;
    const openOsId = consumeOpenBudgetOsId();
    if (!openOsId) return;
    const match = budgets.find((b) => b.service_order_id === openOsId && b.status === 'pendente')
      ?? budgets.find((b) => b.service_order_id === openOsId);
    if (match) void openDetail(match);
  }, [loading, budgets]);

  useEffect(() => {
    function onOpenTarget(e: Event) {
      const detail = (e as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind !== 'budget_os' || !detail.id) return;
      sessionStorage.removeItem('torre_forte_open_budget_os');
      const match = budgets.find((b) => b.service_order_id === detail.id && b.status === 'pendente')
        ?? budgets.find((b) => b.service_order_id === detail.id);
      if (match) void openDetail(match);
    }
    window.addEventListener(OPEN_TARGET_EVENT, onOpenTarget);
    return () => window.removeEventListener(OPEN_TARGET_EVENT, onOpenTarget);
  }, [budgets]);

  async function loadEligibleServiceOrders(credenciadoId?: string) {
    const credId = isCredenciado ? profile?.credenciado_id : credenciadoId;
    if (isCredenciado && !credId) {
      setServiceOrders([]);
      return;
    }

    let osList: ServiceOrder[] = [];

    if (isCredenciado && credId) {
      const [{ data: invites }, { data: assigned }] = await Promise.all([
        supabase.from('service_order_invites').select('service_order_id').eq('credenciado_id', credId),
        supabase
          .from('service_orders')
          .select('id, os_number, title, client_id, status, credenciado_id')
          .eq('credenciado_id', credId)
          .in('status', [...ELIGIBLE_OS_STATUSES]),
      ]);
      const inviteIds = (invites ?? []).map((i) => i.service_order_id);
      let invitedOs: ServiceOrder[] = [];
      if (inviteIds.length > 0) {
        const { data } = await supabase
          .from('service_orders')
          .select('id, os_number, title, client_id, status, credenciado_id')
          .in('id', inviteIds)
          .in('status', [...ELIGIBLE_OS_STATUSES]);
        invitedOs = (data ?? []) as ServiceOrder[];
      }
      const byId = new Map<string, ServiceOrder>();
      for (const o of [...(assigned ?? []), ...invitedOs]) byId.set(o.id, o as ServiceOrder);
      osList = Array.from(byId.values());
    } else if (credenciadoId) {
      const { data } = await supabase
        .from('service_orders')
        .select('id, os_number, title, client_id, status, credenciado_id')
        .in('status', [...ELIGIBLE_OS_STATUSES])
        .or(`credenciado_id.eq.${credenciadoId},credenciado_id.is.null`);
      osList = (data ?? []) as ServiceOrder[];
    } else {
      const { data } = await supabase
        .from('service_orders')
        .select('id, os_number, title, client_id, status, credenciado_id')
        .in('status', [...ELIGIBLE_OS_STATUSES]);
      osList = (data ?? []) as ServiceOrder[];
    }

    const { data: myBudgets } = credId
      ? await supabase
          .from('budgets')
          .select('service_order_id')
          .in('status', ['pendente', 'aprovado'])
          .eq('credenciado_id', credId)
      : { data: [] as { service_order_id: string }[] };

    const blocked = new Set((myBudgets ?? []).map((b) => b.service_order_id));
    setServiceOrders(osList.filter((o) => !blocked.has(o.id)));
  }

  async function loadData() {
    setLoading(true);
    const [b, cr] = await Promise.all([
      supabase.from('budgets').select('*, credenciados(razao_social, torre_fee_percent, tax_withholding_percent, simples_nacional), service_orders:service_orders!budgets_service_order_id_fkey(os_number, title, status, client_id, diagnosis, description, clients(razao_social), contracts(*))').order('created_at', { ascending: false }),
      supabase.from('credenciados').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
    ]);
    setBudgets(b.data as BudgetWithRels[] ?? []);
    setCredenciados(cr.data as Credenciado[] ?? []);
    setLoading(false);
  }

  async function openDetail(b: BudgetWithRels) {
    setSelectedBudget(b);
    const { data } = await supabase.from('budget_items').select('*').eq('budget_id', b.id).order('item_type');
    setBudgetItems(data ?? []);
    setDetailOpen(true);
  }

  function openCreate() {
    const credId = isCredenciado ? (profile?.credenciado_id ?? '') : '';
    setForm({ service_order_id: '', credenciado_id: credId, notes: '' });
    setItems([{ item_type: 'peca', description: '', quantity: 1, unit_price: 0 }]);
    setError('');
    loadEligibleServiceOrders(credId || undefined);
    setModalOpen(true);
  }

  function handleCredenciadoChange(credenciadoId: string) {
    setForm((p) => ({ ...p, credenciado_id: credenciadoId, service_order_id: '' }));
    if (isGestor) loadEligibleServiceOrders(credenciadoId || undefined);
  }

  function addItem() { setItems((prev) => [...prev, { item_type: 'peca', description: '', quantity: 1, unit_price: 0 }]); }
  function removeItem(idx: number) { setItems((prev) => prev.filter((_, i) => i !== idx)); }
  function updateItem(idx: number, field: string, value: string | number) {
    setItems((prev) => prev.map((item, i) => i === idx ? { ...item, [field]: value } : item));
  }

  const totalParts = items.filter((i) => i.item_type === 'peca').reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const totalServices = items.filter((i) => i.item_type === 'servico').reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const totalLabor = items.filter((i) => i.item_type === 'mao_de_obra').reduce((s, i) => s + i.quantity * i.unit_price, 0);
  const grandTotal = totalParts + totalServices + totalLabor;

  async function handleSave() {
    if (!form.service_order_id) { setError('Selecione a ordem de serviço.'); return; }
    if (!form.credenciado_id) { setError('Selecione o credenciado.'); return; }
    if (items.some((i) => !i.description.trim())) { setError('Preencha a descrição de todos os itens.'); return; }
    setSaving(true);
    setError('');

    const { budgetId, error: submitError } = await submitBudgetProposal({
      serviceOrderId: form.service_order_id,
      credenciadoId: form.credenciado_id,
      totalParts,
      totalServices,
      totalLabor,
      notes: form.notes,
      items: items.map((item) => ({
        item_type: item.item_type as 'peca' | 'servico' | 'mao_de_obra',
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
      })),
    });

    if (submitError || !budgetId) {
      setError(submitError ?? 'Erro ao criar orçamento.');
      setSaving(false);
      return;
    }

    const selectedOs = serviceOrders.find((o) => o.id === form.service_order_id);
    if (selectedOs?.client_id) {
      const cred = credenciados.find((c) => c.id === form.credenciado_id);
      const osSource = await fetchOsNotifySource(form.service_order_id);
      await notifyPropostaEnviada(
        osSource ?? selectedOs,
        formatCurrency(grandTotal),
        cred?.razao_social,
      );
    }

    await resolveNotificationsForServiceOrder(form.service_order_id, ['os_encaminhada', 'orcamento_reprovado']);

    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function handleApproveRpc() {
    if (!selectedBudget) return;
    setApproving(true);
    const { data, error } = await supabase.rpc('approve_budget', { p_budget_id: selectedBudget.id });
    setApproving(false);
    if (error) throw new Error(error.message);
    const result = data as ApproveBudgetResult;
    if (!result?.success) throw new Error('Erro ao aprovar orçamento.');

    const osNum = selectedBudget.service_orders?.os_number ?? 'OS';
    const credId = selectedBudget.credenciado_id;
    const clientId = selectedBudget.service_orders?.client_id;
    const osId = selectedBudget.service_order_id;
    await Promise.all([
      notifyCredenciadoUsers(
        credId,
        'Orçamento aprovado',
        `O orçamento da ${osNum} foi aprovado no valor de ${formatCurrency(result.amount)}.`,
        'orcamento_aprovado',
        'service-orders',
        { service_order_id: osId }
      ),
      clientId
        ? notifyClientUsers(
            clientId,
            'Orçamento aprovado',
            `Orçamento da ${osNum} aprovado — ${formatCurrency(result.amount)} empenhado no contrato.`,
            'orcamento_aprovado',
            'cliente-dashboard',
            { service_order_id: osId }
          )
        : Promise.resolve(),
      resolveNotificationsForServiceOrder(osId, ['orcamento_enviado', 'os_encaminhada']),
    ]);

    loadData();
    setDetailOpen(false);
    setApprovalOpen(false);
  }

  async function handleRejectRpc(reason: string) {
    if (!selectedBudget) return;
    const wasApproved = selectedBudget.status === 'aprovado';
    setApproving(true);
    const { error } = await supabase.rpc('reject_budget', { p_budget_id: selectedBudget.id, p_reason: reason });
    setApproving(false);
    if (error) throw new Error(error.message);

    const osNum = selectedBudget.service_orders?.os_number ?? 'OS';
    const credId = selectedBudget.credenciado_id;
    const clientId = selectedBudget.service_orders?.client_id;
    const msg = wasApproved
      ? `Orçamento da ${osNum} reprovado com estorno de ${formatCurrency(budgetNetTotal(selectedBudget))}. Motivo: ${reason}`
      : `Orçamento da ${osNum} reprovado. Motivo: ${reason}`;

    const osId = selectedBudget.service_order_id;
    const osSource = await fetchOsNotifySource(osId);
    const rejectReason = wasApproved
      ? `Orçamento reprovado com estorno de ${formatCurrency(budgetNetTotal(selectedBudget))}. ${reason}`
      : reason;

    await Promise.all([
      notifyPropostaRecusadaCredenciado(
        osSource ?? {
          id: osId,
          os_number: osNum,
          title: selectedBudget.service_orders?.title ?? '',
          client_id: clientId ?? '',
        },
        credId,
        rejectReason,
      ),
      clientId && wasApproved
        ? notifyClientUsers(clientId, 'Estorno de empenho', msg, 'orcamento_reprovado', 'cliente-dashboard', { service_order_id: osId })
        : Promise.resolve(),
      resolveNotificationsForServiceOrder(osId, ['orcamento_enviado']),
    ]);

    loadData();
    setDetailOpen(false);
    setApprovalOpen(false);
  }

  function openReject(mode: 'reject' | 'reverse' = 'reject') {
    if (selectedBudget) {
      setApprovalMode(mode);
      setApprovalOpen(true);
    }
  }

  const filtered = budgets.filter((b) => {
    const q = search.toLowerCase();
    const matchSearch =
      (b.service_orders?.os_number ?? '').toLowerCase().includes(q)
      || (b.credenciados?.razao_social ?? '').toLowerCase().includes(q)
      || (b.service_orders?.clients?.razao_social ?? '').toLowerCase().includes(q)
      || (b.service_orders?.title ?? '').toLowerCase().includes(q);
    const matchStatus = statusFilter ? b.status === statusFilter : true;
    return matchSearch && matchStatus;
  });

  const ITEM_TYPE_LABELS = BUDGET_ITEM_TYPE_LABELS;

  const exportColumns: ExportColumn[] = [
    { key: 'os', label: 'OS' },
    { key: 'credenciado', label: 'Credenciado' },
    { key: 'status', label: 'Status' },
    { key: 'data', label: 'Data' },
    { key: 'pecas', label: 'Peças', currency: true },
    { key: 'servicos', label: 'Serviços', currency: true },
    { key: 'mao_obra', label: 'Material', currency: true },
    { key: 'total', label: 'Total', currency: true },
  ];

  const exportRows = filtered.map((b) => ({
    os: b.service_orders?.os_number ?? '-',
    credenciado: b.credenciados?.razao_social ?? '-',
    status: BUDGET_STATUS_LABELS[b.status] ?? b.status,
    data: formatDate(b.submitted_at),
    pecas: b.total_parts,
    servicos: b.total_services,
    mao_obra: b.total_labor,
    total: budgetNetTotal(b),
  }));

  const exportSummary: ExportSummaryItem[] = [
    { label: 'Orçamentos', value: String(exportRows.length) },
    { label: 'Valor Total', value: formatCurrency(filtered.reduce((s, b) => s + budgetNetTotal(b), 0)) },
  ];

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="page-title">{isCredenciado ? 'Meus Orçamentos' : 'Orçamentos'}</h1>
          <p className="page-subtitle">
            {isCredenciado
              ? 'Propostas que você enviou — o cliente escolhe a melhor opção'
              : 'Propostas enviadas pelos credenciados — o cliente escolhe a melhor opção'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          {(isGestor || isCredenciado) && (
            <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Orçamento</button>
          )}
        </div>
      </div>

      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder={isCredenciado ? 'Buscar por OS ou cliente...' : 'Buscar por OS ou credenciado...'} />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="form-select w-full sm:w-52">
          <option value="">Todos os status</option>
          {Object.entries(BUDGET_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage="Nenhum orçamento encontrado."
        mobile={filtered.map((b) => (
          <FleetMobileCard
            key={b.id}
            icon={<span className="os-ref text-xs">{b.service_orders?.os_number ?? '—'}</span>}
            title={isCredenciado ? (b.service_orders?.clients?.razao_social ?? '—') : (b.credenciados?.razao_social ?? '—')}
            subtitle={formatDate(b.submitted_at)}
            badge={<span className={`badge ${BUDGET_STATUS_COLORS[b.status]}`}>{BUDGET_STATUS_LABELS[b.status]}</span>}
            fields={[
              { label: 'Peças', value: formatCurrency(b.total_parts) },
              { label: 'Serviços', value: formatCurrency(b.total_services) },
              { label: 'M.O.', value: formatCurrency(b.total_labor) },
              { label: isCredenciado ? 'Você recebe' : 'Total', value: <span className="font-bold">{formatCurrency(isCredenciado ? budgetReceiveLine(b).net : budgetNetTotal(b))}</span> },
            ]}
            actions={(
              <button onClick={() => openDetail(b)} className="text-xs px-3 py-1.5 rounded border border-steel-600/25 text-steel-400 hover:border-brass-500/40 hover:text-brass-500 transition-colors">Ver</button>
            )}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[920px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">OS</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">{isCredenciado ? 'Cliente' : 'Credenciado'}</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Data</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Peças</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Serviços</th>
                <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Material</th>
                {!isCredenciado && (
                  <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente paga</th>
                )}
                <th className="text-right px-5 py-3 text-xs font-semibold text-steel-400 uppercase">{isCredenciado ? 'Você recebe' : 'Cred. recebe'}</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((b) => (
                <tr key={b.id} className="table-row-hover">
                  <td className="px-5 py-3 os-ref text-xs">{b.service_orders?.os_number ?? '-'}</td>
                  <td className="px-5 py-3 text-fog-200">{isCredenciado ? (b.service_orders?.clients?.razao_social ?? '-') : (b.credenciados?.razao_social ?? '-')}</td>
                  <td className="px-5 py-3">
                    <span className={`badge ${BUDGET_STATUS_COLORS[b.status]}`}>{BUDGET_STATUS_LABELS[b.status]}</span>
                  </td>
                  <td className="px-5 py-3 text-steel-400 text-xs">{formatDate(b.submitted_at)}</td>
                  <td className="px-5 py-3 text-right text-fog-200">{formatCurrency(b.total_parts)}</td>
                  <td className="px-5 py-3 text-right text-fog-200">{formatCurrency(b.total_services)}</td>
                  <td className="px-5 py-3 text-right text-fog-200">{formatCurrency(b.total_labor)}</td>
                  {!isCredenciado && (
                    <td className="px-5 py-3 text-right font-bold text-fog-100">{formatCurrency(budgetNetTotal(b))}</td>
                  )}
                  <td className="px-5 py-3 text-right font-semibold text-brass-500">
                    {formatCurrency(budgetReceiveLine(b).net)}
                  </td>
                  <td className="px-5 py-3">
                    <button onClick={() => openDetail(b)} className="text-xs px-2 py-1 rounded border border-steel-600/25 text-steel-400 hover:border-brass-500/40 hover:text-brass-500 transition-colors">Ver</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />

      {/* Create Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Novo Orçamento" size="xl">
        <div className="space-y-5">
          {isCredenciado && !profile?.credenciado_id && (
            <div className="bg-accent-orange/15 border border-accent-orange/25 rounded-lg px-3 py-2 text-sm text-accent-orange">
              Seu usuário não está vinculado a um credenciado. Peça ao gestor para vincular seu perfil em Credenciados.
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="form-label">Ordem de Serviço *</label>
              <select
                value={form.service_order_id}
                onChange={(e) => setForm((p) => ({ ...p, service_order_id: e.target.value }))}
                className="form-select"
                disabled={isCredenciado && !profile?.credenciado_id}
              >
                <option value="">Selecione...</option>
                {serviceOrders.map((o) => (
                  <option key={o.id} value={o.id}>{o.os_number} - {o.title}</option>
                ))}
              </select>
              {serviceOrders.length === 0 && (
                <p className="text-xs text-accent-orange mt-1.5 leading-relaxed">
                  {isCredenciado
                    ? 'Nenhuma OS sua está em "Aguardando Orçamento". Acesse Solicitações ou peça ao gestor para atualizar o status da OS.'
                    : 'Nenhuma OS disponível. Crie uma OS e coloque-a em "Aguardando Orçamento" antes de registrar o orçamento.'}
                </p>
              )}
            </div>
            <div>
              <label className="form-label">Credenciado *</label>
              {isCredenciado ? (
                <input
                  readOnly
                  value={credenciados.find((c) => c.id === profile?.credenciado_id)?.razao_social ?? '—'}
                  className="form-input bg-navy-800/50"
                />
              ) : (
                <select
                  value={form.credenciado_id}
                  onChange={(e) => handleCredenciadoChange(e.target.value)}
                  className="form-select"
                >
                  <option value="">Selecione...</option>
                  {credenciados.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
                </select>
              )}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-semibold text-fog-200">Itens do Orçamento</p>
              <button onClick={addItem} className="btn-secondary text-xs py-1.5">+ Adicionar Item</button>
            </div>
            <div className="space-y-2">
              {items.map((item, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-navy-800/50 rounded-lg p-3">
                  <div className="col-span-2">
                    <select value={item.item_type} onChange={(e) => updateItem(idx, 'item_type', e.target.value)} className="form-select text-xs py-2">
                      <option value="peca">Peça</option>
                      <option value="servico">Serviço</option>
                      <option value="mao_de_obra">Material</option>
                    </select>
                  </div>
                  <div className="col-span-5">
                    <input value={item.description} onChange={(e) => updateItem(idx, 'description', e.target.value)} className="form-input text-xs py-2" placeholder="Descrição..." />
                  </div>
                  <div className="col-span-2">
                    <DecimalInput
                      value={item.quantity}
                      onChange={(v) => updateItem(idx, 'quantity', v)}
                      className="form-input text-xs py-2"
                      fractionDigits={2}
                      placeholder="Qtd"
                      min={0.01}
                    />
                  </div>
                  <div className="col-span-2">
                    <CurrencyInput
                      value={item.unit_price}
                      onChange={(v) => updateItem(idx, 'unit_price', v)}
                      className="form-input text-xs py-2"
                      placeholder="R$ unit."
                    />
                  </div>
                  <div className="col-span-1 flex justify-end">
                    {items.length > 1 && (
                      <button onClick={() => removeItem(idx)} className="text-red-400 hover:text-red-600 p-1">
                        <XCircle size={16} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-brass-500/10 rounded-xl p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
            {[
              { label: 'Peças', value: totalParts },
              { label: 'Serviços', value: totalServices },
              { label: 'Material', value: totalLabor },
              { label: 'Total', value: grandTotal },
            ].map((s) => (
              <div key={s.label}>
                <p className="text-xs text-brass-500 mb-0.5">{s.label}</p>
                <p className={`font-bold ${s.label === 'Total' ? 'text-brass-400 text-base' : 'text-brass-500'}`}>{formatCurrency(s.value)}</p>
              </div>
            ))}
          </div>

          <div>
            <label className="form-label">Observações</label>
            <textarea value={form.notes} onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))} className="form-input min-h-[70px] resize-none" />
          </div>

          {error && <p className="form-error">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? <><Loader2 size={15} className="animate-spin" /> Salvando...</> : 'Salvar Orçamento'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Detail Modal */}
      <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title="Detalhes do Orçamento" size="lg">
        {selectedBudget && (
          <div className="space-y-4">
            <div className="flex items-center gap-2">
              <span className={`badge ${BUDGET_STATUS_COLORS[selectedBudget.status]}`}>{BUDGET_STATUS_LABELS[selectedBudget.status]}</span>
              <span className="text-sm text-steel-400">OS: <span className="os-ref text-sm">{selectedBudget.service_orders?.os_number}</span></span>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-navy-800/50 rounded-lg p-3">
                <p className="text-steel-400 text-xs mb-1">Credenciado</p>
                <p className="font-medium">{selectedBudget.credenciados?.razao_social}</p>
              </div>
              <div className="bg-navy-800/50 rounded-lg p-3">
                <p className="text-steel-400 text-xs mb-1">Data de Envio</p>
                <p className="font-medium">{formatDate(selectedBudget.submitted_at)}</p>
              </div>
            </div>

            {budgetItems.length > 0 && (
              <div>
                <p className="text-xs font-semibold text-steel-400 uppercase mb-2">Itens</p>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="bg-navy-800/50 border-b border-steel-600/20">
                      <th className="text-left px-3 py-2 font-semibold text-steel-400">Tipo</th>
                      <th className="text-left px-3 py-2 font-semibold text-steel-400">Descrição</th>
                      <th className="text-right px-3 py-2 font-semibold text-steel-400">Qtd</th>
                      <th className="text-right px-3 py-2 font-semibold text-steel-400">Unit.</th>
                      <th className="text-right px-3 py-2 font-semibold text-steel-400">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {budgetItems.map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2 text-steel-400">{ITEM_TYPE_LABELS[item.item_type]}</td>
                        <td className="px-3 py-2 text-fog-200">{item.description}</td>
                        <td className="px-3 py-2 text-right text-steel-400">{item.quantity}</td>
                        <td className="px-3 py-2 text-right text-steel-400">{formatCurrency(item.unit_price)}</td>
                        <td className="px-3 py-2 text-right font-semibold">{formatCurrency(item.total_price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className={`bg-brass-500/10 rounded-xl p-4 grid grid-cols-2 ${isCredenciado ? 'sm:grid-cols-4' : 'sm:grid-cols-5'} gap-3 text-center`}>
              {[
                { label: 'Peças', value: selectedBudget.total_parts },
                { label: 'Serviços', value: selectedBudget.total_services },
                { label: 'Material', value: selectedBudget.total_labor },
                ...(!isCredenciado ? [{ label: 'Cliente paga', value: budgetNetTotal(selectedBudget) }] : []),
                { label: isCredenciado ? 'Você recebe' : 'Cred. recebe', value: budgetReceiveLine(selectedBudget).net },
              ].map((s) => (
                <div key={s.label}>
                  <p className="text-xs text-brass-500 mb-0.5">{s.label}</p>
                  <p className={`font-bold ${s.label === 'Cliente paga' ? 'text-brass-400 text-base' : 'text-brass-500'}`}>{formatCurrency(s.value)}</p>
                </div>
              ))}
            </div>
            {(selectedBudget.contractual_discount_percent ?? 0) > 0 && (
              <p className="text-xs text-steel-400">
                Desconto contratual {Number(selectedBudget.contractual_discount_percent).toLocaleString('pt-BR')}%
                sobre {formatCurrency(selectedBudget.total_value)}.
              </p>
            )}

            {selectedBudget.delivery_days != null && selectedBudget.delivery_days > 0 && (
              <p className="text-xs text-steel-400">
                Prazo informado: <strong className="text-fog-200">{selectedBudget.delivery_days} dia(s)</strong>
              </p>
            )}
            {selectedBudget.notes?.trim() && (
              <div className="rounded-lg border border-steel-600/25 bg-navy-800/30 px-3 py-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-steel-500 mb-1">
                  Observações para o cliente
                </p>
                <p className="text-sm text-fog-100 whitespace-pre-wrap">{selectedBudget.notes}</p>
              </div>
            )}

            {selectedBudget.rejection_reason && (
              <div className="bg-signal-red-600/10 rounded-lg p-3">
                <p className="text-xs font-semibold text-red-600 mb-1">Motivo da Reprovação</p>
                <p className="text-sm text-red-400">{selectedBudget.rejection_reason}</p>
              </div>
            )}

            {isGestor && selectedBudget.status === 'pendente' && (
              <p className="text-sm text-accent-orange bg-accent-orange/15 rounded-lg px-3 py-2">
                Proposta pendente — aguardando o cliente escolher. Após a escolha, você libera a execução com prazo.
              </p>
            )}

            {isGestor && selectedBudget.status === 'aprovado' && (
              <div className="flex gap-3 pt-2">
                <button onClick={() => openReject('reverse')} className="btn-danger flex-1 justify-center">
                  <XCircle size={16} /> Reprovar e estornar empenho
                </button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {selectedBudget && (
        <BudgetApprovalModal
          open={approvalOpen}
          onClose={() => setApprovalOpen(false)}
          budget={selectedBudget}
          items={budgetItems}
          serviceOrder={selectedBudget.service_orders}
          onApprove={handleApproveRpc}
          onReject={handleRejectRpc}
          approving={approving}
          rejectOnly={approvalMode === 'reverse'}
          initialStep="review"
        />
      )}

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Orçamentos"
        subtitle="Torre Forte — Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={{ ...(search ? { Busca: search } : {}), ...(statusFilter ? { Status: BUDGET_STATUS_LABELS[statusFilter] ?? statusFilter } : {}) }}
        summary={exportSummary}
        filename="orcamentos"
      />
    </div>
  );
}
