import { useEffect, useMemo, useState } from 'react';
import { Award, CheckCircle, ChevronDown, ChevronUp, Loader2, Printer, Scale, XCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../contexts/AuthContext';
import { ApproveBudgetResult, Budget, BudgetItem, Contract, Credenciado, ServiceOrder } from '../../types';
import Modal from '../../components/Modal';
import BudgetApprovalModal from '../../components/financial/BudgetApprovalModal';
import BudgetProposalNotes from '../../components/financial/BudgetProposalNotes';
import { BUDGET_STATUS_COLORS, BUDGET_STATUS_LABELS, formatCurrency, formatDate } from '../../lib/utils';
import { resolveNotificationsForServiceOrder } from '../../lib/notifications';
import {
  fetchOsNotifySource,
  notifyClienteEscolheuProposta,
  notifyPropostaNaoSelecionada,
  notifyPropostaRecusadaCredenciado,
} from '../../lib/os-workflow';
import { printOsFormalDocumentById } from '../../lib/os-formal-document';
import { toast } from '../../lib/toast';
import { consumeOpenBudgetOsId, OPEN_TARGET_EVENT } from '../../contexts/NavigationContext';
import { budgetNetTotal } from '../../lib/credenciado-finance';
import { BUDGET_ITEM_TYPE_LABELS } from '../../lib/budget-item-types';

type BudgetWithRels = Budget & {
  credenciados?: Credenciado;
  service_orders?: ServiceOrder & { contracts?: Contract };
};

interface OsGroup {
  osId: string;
  osNumber: string;
  title: string;
  budgets: BudgetWithRels[];
}

export default function ClienteBudgetsPage() {
  const { profile } = useAuth();
  const [budgets, setBudgets] = useState<BudgetWithRels[]>([]);
  const [loading, setLoading] = useState(true);
  const [expandedOs, setExpandedOs] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedBudget, setSelectedBudget] = useState<BudgetWithRels | null>(null);
  const [budgetItems, setBudgetItems] = useState<BudgetItem[]>([]);
  const [approvalOpen, setApprovalOpen] = useState(false);
  const [approvalMode, setApprovalMode] = useState<'approve' | 'reject'>('approve');
  const [approving, setApproving] = useState(false);

  useEffect(() => {
    if (!profile?.client_id) {
      setLoading(false);
      return;
    }
    loadData();
  }, [profile?.client_id]);

  useEffect(() => {
    if (loading) return;
    const openOsId = consumeOpenBudgetOsId();
    if (openOsId) setExpandedOs(openOsId);
  }, [loading, budgets]);

  useEffect(() => {
    function onOpenTarget(e: Event) {
      const detail = (e as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind !== 'budget_os' || !detail.id) return;
      sessionStorage.removeItem('torre_forte_open_budget_os');
      setExpandedOs(detail.id);
    }
    window.addEventListener(OPEN_TARGET_EVENT, onOpenTarget);
    return () => window.removeEventListener(OPEN_TARGET_EVENT, onOpenTarget);
  }, []);

  async function loadData() {
    setLoading(true);
    const { data, error } = await supabase
      .from('budgets')
      .select('*, credenciados(razao_social), service_orders:service_orders!budgets_service_order_id_fkey!inner(os_number, title, status, client_id, contracts(*))')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Erro ao carregar cotações:', error.message);
      setBudgets([]);
      setLoading(false);
      return;
    }

    setBudgets((data ?? []) as BudgetWithRels[]);
    setLoading(false);
  }

  const pendingGroups = useMemo(() => {
    const map = new Map<string, OsGroup>();
    for (const b of budgets.filter((x) => x.status === 'pendente')) {
      const os = b.service_orders;
      if (!os) continue;
      if (!map.has(b.service_order_id)) {
        map.set(b.service_order_id, {
          osId: b.service_order_id,
          osNumber: os.os_number,
          title: os.title,
          budgets: [],
        });
      }
      map.get(b.service_order_id)!.budgets.push(b);
    }
    return Array.from(map.values()).map((g) => ({
      ...g,
      budgets: [...g.budgets].sort((a, b) => budgetNetTotal(a) - budgetNetTotal(b)),
    }));
  }, [budgets]);

  const otherBudgets = useMemo(() => budgets.filter((b) => b.status !== 'pendente'), [budgets]);

  async function openDetail(b: BudgetWithRels) {
    setSelectedBudget(b);
    const { data } = await supabase.from('budget_items').select('*').eq('budget_id', b.id).order('item_type');
    setBudgetItems(data ?? []);
    setDetailOpen(true);
  }

  async function handlePrintFormal() {
    if (!selectedBudget) return;
    const result = await printOsFormalDocumentById(selectedBudget.service_order_id, selectedBudget.id);
    if (!result.ok) toast.error(result.error);
  }

  async function openChoose(b: BudgetWithRels) {
    await openDetail(b);
    setApprovalMode('approve');
    setApprovalOpen(true);
  }

  async function handleApproveRpc() {
    if (!selectedBudget) return;
    setApproving(true);
    const { data, error } = await supabase.rpc('approve_budget', { p_budget_id: selectedBudget.id });
    setApproving(false);
    if (error) throw new Error(error.message);
    const result = data as ApproveBudgetResult;
    if (!result?.success) throw new Error('Erro ao escolher proposta.');

    const osNum = selectedBudget.service_orders?.os_number ?? 'OS';
    const losers = budgets.filter(
      (b) => b.service_order_id === selectedBudget.service_order_id && b.id !== selectedBudget.id && b.status === 'pendente'
    );

    const osSource = await fetchOsNotifySource(selectedBudget.service_order_id);

    await notifyClienteEscolheuProposta(
      osSource ?? {
        id: selectedBudget.service_order_id,
        os_number: osNum,
        title: selectedBudget.service_orders?.title ?? '',
        client_id: selectedBudget.service_orders?.client_id ?? profile!.client_id!,
        credenciado_id: selectedBudget.credenciado_id,
      },
      formatCurrency(result.amount),
      selectedBudget.credenciados?.razao_social,
    );

    await Promise.all([
      ...losers.map((l) =>
        notifyPropostaNaoSelecionada(
          osSource ?? {
            id: selectedBudget.service_order_id,
            os_number: osNum,
            title: selectedBudget.service_orders?.title ?? '',
            client_id: selectedBudget.service_orders?.client_id ?? profile!.client_id!,
          },
          l.credenciado_id,
        ),
      ),
      resolveNotificationsForServiceOrder(selectedBudget.service_order_id, ['orcamento_enviado']),
    ]);

    loadData();
    setDetailOpen(false);
    setApprovalOpen(false);
  }

  async function handleRejectRpc(reason: string) {
    if (!selectedBudget) return;
    setApproving(true);
    const { error } = await supabase.rpc('reject_budget', { p_budget_id: selectedBudget.id, p_reason: reason });
    setApproving(false);
    if (error) throw new Error(error.message);

    const osNum = selectedBudget.service_orders?.os_number ?? 'OS';
    const osSource = await fetchOsNotifySource(selectedBudget.service_order_id);
    await notifyPropostaRecusadaCredenciado(
      osSource ?? {
        id: selectedBudget.service_order_id,
        os_number: osNum,
        title: selectedBudget.service_orders?.title ?? '',
        client_id: selectedBudget.service_orders?.client_id ?? profile!.client_id!,
      },
      selectedBudget.credenciado_id,
      reason,
    );

    const remainingPending = budgets.filter(
      (b) => b.service_order_id === selectedBudget.service_order_id && b.id !== selectedBudget.id && b.status === 'pendente'
    );
    if (remainingPending.length === 0) {
      await resolveNotificationsForServiceOrder(selectedBudget.service_order_id, ['orcamento_enviado']);
    }

    loadData();
    setDetailOpen(false);
    setApprovalOpen(false);
  }

  const ITEM_TYPE_LABELS = BUDGET_ITEM_TYPE_LABELS;

  if (!profile?.client_id) {
    return (
      <div className="p-6">
        <div className="card p-8 text-center text-steel-400">
          Seu usuário não está vinculado a um cliente.
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div>
        <h1 className="page-title flex items-center gap-2">
          <Scale size={22} className="text-brass-500" />
          Cotações e Propostas
        </h1>
        <p className="page-subtitle">
          Compare propostas e escolha a melhor opção para cada chamado. Quando um credenciado responder à cotação, a proposta aparece aqui.
        </p>
        {pendingGroups.length > 0 && (
          <div className="mt-3 rounded-lg border border-accent-orange/40 bg-accent-orange/10 px-4 py-3 text-sm text-accent-orange">
            Você tem <strong>{pendingGroups.length}</strong> chamado(s) aguardando sua escolha de proposta.
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 size={28} className="animate-spin text-brass-500" />
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-steel-400 uppercase">
              Aguardando sua escolha ({pendingGroups.length})
            </h2>
            {pendingGroups.length === 0 ? (
              <div className="card p-8 text-center text-steel-500 text-sm">Nenhuma proposta pendente.</div>
            ) : (
              pendingGroups.map((group) => {
                const isOpen = expandedOs === group.osId;
                const lowest = group.budgets[0] ? budgetNetTotal(group.budgets[0]) : 0;
                return (
                  <div key={group.osId} className="card overflow-hidden">
                    <button
                      type="button"
                      className="w-full px-5 py-4 flex items-center justify-between hover:bg-navy-800/50 text-left"
                      onClick={() => setExpandedOs(isOpen ? null : group.osId)}
                    >
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="os-ref text-sm">{group.osNumber}</span>
                          <span className="badge bg-accent-orange/15 text-accent-orange">{group.budgets.length} proposta(s)</span>
                        </div>
                        <p className="font-medium text-fog-100 mt-0.5">{group.title}</p>
                        <p className="text-xs text-steel-400">Menor valor: <strong className="text-brass-500">{formatCurrency(lowest)}</strong></p>
                      </div>
                      {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                    </button>
                    {isOpen && (
                      <div className="border-t px-5 py-4 overflow-x-auto">
                        <table className="w-full text-sm table-divider">
                          <thead>
                            <tr className="text-xs text-steel-400 uppercase">
                              <th className="text-left py-2">Credenciado</th>
                              <th className="text-right py-2">Você paga</th>
                              <th className="text-left py-2">Enviado</th>
                              <th className="py-2" />
                            </tr>
                          </thead>
                          <tbody className="divide-y">
                            {group.budgets.map((b, idx) => (
                              <tr key={b.id} className={idx === 0 && group.budgets.length > 1 ? 'bg-emerald-500/10' : ''}>
                                <td className="py-3 max-w-[240px]">
                                  {idx === 0 && group.budgets.length > 1 && <Award size={14} className="inline text-emerald-400 mr-1" />}
                                  {b.credenciados?.razao_social}
                                  <BudgetProposalNotes notes={b.notes} compact />
                                </td>
                                <td className="py-3 text-right font-bold">{formatCurrency(budgetNetTotal(b))}</td>
                                <td className="py-3 text-xs text-steel-400">{formatDate(b.submitted_at)}</td>
                                <td className="py-3 text-right whitespace-nowrap">
                                  <button type="button" onClick={() => openDetail(b)} className="text-xs px-2 py-1 border rounded mr-2">Ver</button>
                                  <button type="button" onClick={() => openChoose(b)} className="text-xs px-2 py-1 rounded bg-brass-500 text-white hover:bg-brass-400">Escolher</button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>

          {otherBudgets.length > 0 && (
            <section className="space-y-3">
              <h2 className="text-sm font-semibold text-steel-400 uppercase">Histórico</h2>
              <div className="card overflow-hidden">
                <table className="w-full text-sm table-divider">
                  <tbody className="divide-y">
                    {otherBudgets.map((b) => (
                      <tr key={b.id}>
                        <td className="px-5 py-3 os-ref text-sm">{b.service_orders?.os_number}</td>
                        <td className="px-5 py-3">{b.credenciados?.razao_social}</td>
                        <td className="px-5 py-3"><span className={`badge ${BUDGET_STATUS_COLORS[b.status]}`}>{BUDGET_STATUS_LABELS[b.status]}</span></td>
                        <td className="px-5 py-3 text-right font-semibold">{formatCurrency(budgetNetTotal(b))}</td>
                        <td className="px-5 py-3"><button type="button" onClick={() => openDetail(b)} className="text-xs border px-2 py-1 rounded">Ver</button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}

      <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title="Detalhes da Proposta" size="lg">
        {selectedBudget && (
          <div className="space-y-4">
            <span className={`badge ${BUDGET_STATUS_COLORS[selectedBudget.status]}`}>{BUDGET_STATUS_LABELS[selectedBudget.status]}</span>
            {budgetItems.length > 0 && (
              <table className="w-full text-xs">
                <tbody>
                  {budgetItems.map((item) => (
                    <tr key={item.id} className="border-b">
                      <td className="py-2">{ITEM_TYPE_LABELS[item.item_type]}</td>
                      <td className="py-2">{item.description}</td>
                      <td className="py-2 text-right">{formatCurrency(item.total_price)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {(selectedBudget.contractual_discount_percent ?? 0) > 0 && (
              <p className="text-xs text-steel-400">
                Desconto contratual {Number(selectedBudget.contractual_discount_percent).toLocaleString('pt-BR')}% —
                líquido {formatCurrency(budgetNetTotal(selectedBudget))}
              </p>
            )}
            {selectedBudget.delivery_days != null && selectedBudget.delivery_days > 0 && (
              <p className="text-xs text-steel-400">
                Prazo informado pela oficina: <strong className="text-fog-200">{selectedBudget.delivery_days} dia(s)</strong>
              </p>
            )}
            <BudgetProposalNotes notes={selectedBudget.notes} />
            <p className="text-sm font-bold text-right">Você paga: {formatCurrency(budgetNetTotal(selectedBudget))}</p>
            {selectedBudget.status === 'pendente' && (
              <div className="flex gap-3">
                <button type="button" onClick={() => { setApprovalMode('reject'); setApprovalOpen(true); }} className="btn-danger flex-1 justify-center">
                  <XCircle size={16} /> Recusar
                </button>
                <button type="button" onClick={() => { setApprovalMode('approve'); setApprovalOpen(true); }} className="btn-success flex-1 justify-center">
                  <CheckCircle size={16} /> Escolher
                </button>
              </div>
            )}
            <button
              type="button"
              data-testid="print-formal-os"
              onClick={() => void handlePrintFormal()}
              className="btn-secondary w-full justify-center gap-2"
            >
              <Printer size={16} /> Imprimir OS formal
            </button>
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
          rejectOnly={approvalMode === 'reject'}
          initialStep={approvalMode === 'reject' ? 'confirm-reject' : 'review'}
          approveLabel="Escolher esta proposta"
          confirmApproveLabel="Confirmar escolha"
        />
      )}
    </div>
  );
}
