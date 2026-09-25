import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle, Loader2, XCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import Modal from '../Modal';
import { Budget, BudgetItem, Contract, ServiceOrder } from '../../types';
import { formatCurrency } from '../../lib/utils';
import { getApprovalBalance, PENDING_EXECUTION_STATUSES, sumPendingApprovedValue } from '../../lib/finance';
import { supabase } from '../../lib/supabase';
import { budgetNetTotal } from '../../lib/credenciado-finance';
import { BUDGET_ITEM_TYPE_LABELS } from '../../lib/budget-item-types';
import AnimatedCurrency from './AnimatedCurrency';
import BudgetProposalNotes from './BudgetProposalNotes';

interface BudgetApprovalModalProps {
  open: boolean;
  onClose: () => void;
  budget: Budget;
  items: BudgetItem[];
  serviceOrder?: ServiceOrder & { contracts?: Contract };
  onApprove: () => Promise<void>;
  onReject: (reason: string) => Promise<void>;
  approving?: boolean;
  /** Abre direto na etapa de reprovação (ex.: estorno de orçamento já aprovado) */
  initialStep?: 'review' | 'confirm-reject';
  /** Oculta fluxo de aprovação — só reprovação/estorno */
  rejectOnly?: boolean;
  approveLabel?: string;
  confirmApproveLabel?: string;
}

const ITEM_TYPE_LABELS = BUDGET_ITEM_TYPE_LABELS;

export default function BudgetApprovalModal({
  open,
  onClose,
  budget,
  items,
  serviceOrder,
  onApprove,
  onReject,
  approving = false,
  initialStep = 'review',
  rejectOnly = false,
  approveLabel = 'Aprovar orçamento',
  confirmApproveLabel = 'Confirmar aprovação',
}: BudgetApprovalModalProps) {
  const [step, setStep] = useState<'review' | 'confirm-approve' | 'confirm-reject'>(initialStep);
  const [rejectReason, setRejectReason] = useState('');
  const [error, setError] = useState('');
  const [pendingOrders, setPendingOrders] = useState<
    Pick<ServiceOrder, 'id' | 'status' | 'approved_value'>[]
  >([]);
  const contract = serviceOrder?.contracts;

  useEffect(() => {
    if (open) setStep(initialStep);
  }, [open, initialStep]);

  useEffect(() => {
    if (!open || !contract?.id) {
      setPendingOrders([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const { data } = await supabase
        .from('service_orders')
        .select('id, status, approved_value')
        .eq('contract_id', contract.id)
        .in('status', PENDING_EXECUTION_STATUSES);
      if (!cancelled) setPendingOrders((data ?? []) as Pick<ServiceOrder, 'id' | 'status' | 'approved_value'>[]);
    })();
    return () => { cancelled = true; };
  }, [open, contract?.id]);

  const pendingReserved = useMemo(
    () => sumPendingApprovedValue(pendingOrders, serviceOrder?.id),
    [pendingOrders, serviceOrder?.id],
  );
  const approvalBalance = contract ? getApprovalBalance(contract, pendingReserved) : null;
  const amount = budgetNetTotal(budget);
  const discountPct = budget.contractual_discount_percent ?? 0;
  const saldoApos = approvalBalance ? approvalBalance.availableForApproval - amount : null;
  const excedeSaldoExec = saldoApos !== null && saldoApos < 0;
  const saldoContratoApos = approvalBalance ? approvalBalance.contractHeadroom - amount : null;
  const excedeSaldoContrato = saldoContratoApos !== null && saldoContratoApos < 0;
  const excedeSaldo = excedeSaldoExec || excedeSaldoContrato;

  async function handleApprove() {
    setError('');
    if (excedeSaldo && contract?.block_overdraft !== false) {
      setError(
        excedeSaldoExec
          ? `Saldo insuficiente: faltam ${formatCurrency(Math.abs(saldoApos ?? 0))} no pool disponível (empenho − gasto − reservas).`
          : `Saldo contratual insuficiente: faltam ${formatCurrency(Math.abs(saldoContratoApos ?? 0))}.`,
      );
      return;
    }
    try {
      await onApprove();
      onClose();
      setStep('review');
    } catch (e) {
      const raw = e instanceof Error ? e.message : 'Erro ao aprovar orçamento.';
      const friendly = raw
        .replace(/^.*excede o saldo para execução em/i, 'Saldo insuficiente para execução. Faltam')
        .replace(/^.*excede o saldo contratual em/i, 'Saldo contratual insuficiente. Faltam')
        .replace(/^.*excede o saldo disponível em/i, 'Saldo insuficiente. Faltam');
      setError(friendly);
    }
  }

  async function handleReject() {
    if (!rejectReason.trim()) {
      setError('Informe o motivo da reprovação.');
      return;
    }
    setError('');
    try {
      await onReject(rejectReason);
      onClose();
      setStep('review');
      setRejectReason('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao reprovar orçamento.');
    }
  }

  function handleClose() {
    onClose();
    setStep(initialStep);
    setRejectReason('');
    setError('');
  }

  const modalTitle = rejectOnly && budget.status === 'aprovado'
    ? 'Reprovar orçamento e estornar empenho'
    : step === 'confirm-reject'
      ? 'Reprovar orçamento'
      : approveLabel;

  return (
    <Modal open={open} onClose={handleClose} title={modalTitle} size="xl">
      <AnimatePresence mode="wait">
        {step === 'review' && (
          <motion.div
            key="review"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="space-y-5"
          >
            <div className="grid lg:grid-cols-2 gap-4">
              {/* Diagnóstico */}
              <div className="panel p-4">
                <h4 className="text-xs font-display uppercase tracking-wide text-steel-600 mb-3">Diagnóstico</h4>
                <p className="text-sm font-medium text-fog-100 mb-2">{serviceOrder?.title ?? '-'}</p>
                <p className="text-sm text-steel-600 whitespace-pre-wrap">
                  {serviceOrder?.diagnosis || serviceOrder?.description || 'Sem diagnóstico registrado.'}
                </p>
              </div>

              {/* Composição do orçamento */}
              <div className="panel p-4">
                <h4 className="text-xs font-display uppercase tracking-wide text-steel-600 mb-3">Composição</h4>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-steel-600/10">
                      <th className="text-left py-1.5 text-steel-600">Tipo</th>
                      <th className="text-left py-1.5 text-steel-600">Descrição</th>
                      <th className="text-right py-1.5 text-steel-600">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td className="py-1.5 text-steel-600">{ITEM_TYPE_LABELS[item.item_type]}</td>
                        <td className="py-1.5 text-fog-100">{item.description}</td>
                        <td className="py-1.5 text-right font-mono">{formatCurrency(item.total_price)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="mt-3 pt-3 border-t border-steel-600/10 space-y-1">
                  {discountPct > 0 && (
                    <div className="flex justify-between items-center text-xs text-steel-400">
                      <span>Bruto / desc. contratual {discountPct.toLocaleString('pt-BR')}%</span>
                      <span>{formatCurrency(budget.total_value)} → {formatCurrency(amount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-center">
                    <span className="text-sm font-medium text-fog-100">Total líquido</span>
                    <AnimatedCurrency value={amount} className="text-base font-bold text-brass-500" />
                  </div>
                </div>
              </div>
            </div>

            {(budget.delivery_days != null && budget.delivery_days > 0) || budget.notes?.trim() ? (
              <div className="space-y-2">
                {budget.delivery_days != null && budget.delivery_days > 0 && (
                  <p className="text-xs text-steel-500">
                    Prazo de entrega informado:{' '}
                    <strong className="text-fog-200">{budget.delivery_days} dia(s)</strong>
                  </p>
                )}
                <BudgetProposalNotes notes={budget.notes} />
              </div>
            ) : null}

            {approvalBalance && (
              <div className="panel p-4 grid grid-cols-2 sm:grid-cols-4 gap-4 text-center">
                <div>
                  <p className="text-[10px] uppercase text-steel-600">Saldo p/ aprovar</p>
                  <AnimatedCurrency value={approvalBalance.availableForApproval} className="text-sm font-bold text-fog-100" />
                </div>
                <div>
                  <p className="text-[10px] uppercase text-steel-600">Saldo contratual</p>
                  <AnimatedCurrency value={approvalBalance.contractHeadroom} className="text-sm font-bold text-fog-100" />
                </div>
                <div>
                  <p className="text-[10px] uppercase text-steel-600">Valor do orçamento</p>
                  <AnimatedCurrency value={amount} className="text-sm font-bold text-brass-500" />
                </div>
                <div>
                  <p className="text-[10px] uppercase text-steel-600">Saldo após</p>
                  <AnimatedCurrency
                    value={saldoApos ?? 0}
                    className={`text-sm font-bold ${excedeSaldoExec ? 'text-signal-red-600' : 'text-signal-green-600'}`}
                  />
                </div>
              </div>
            )}

            {excedeSaldo && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-signal-red-600/5 border border-signal-red-600/20">
                <AlertTriangle size={16} className="text-signal-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-signal-red-600">
                  {excedeSaldoExec && (
                    <>
                      Este orçamento excede o saldo disponível para aprovação em{' '}
                      {formatCurrency(Math.abs(saldoApos ?? 0))}.
                    </>
                  )}
                  {excedeSaldoExec && excedeSaldoContrato && ' '}
                  {excedeSaldoContrato && (
                    <>
                      Excede o saldo contratual em{' '}
                      {formatCurrency(Math.abs(saldoContratoApos ?? 0))}.
                    </>
                  )}
                  {pendingReserved > 0 && (
                    <>
                      {' '}
                      Há {formatCurrency(pendingReserved)} reservados em outras OS já aprovadas
                      (aguardando liberação ou em execução).
                    </>
                  )}
                  {contract?.block_overdraft !== false && ' A aprovação será bloqueada.'}
                </p>
              </div>
            )}

            {rejectOnly && budget.status === 'aprovado' && (
              <div className="flex items-start gap-2 p-3 rounded-lg bg-signal-red-600/5 border border-signal-red-600/20">
                <AlertTriangle size={16} className="text-signal-red-600 flex-shrink-0 mt-0.5" />
                <p className="text-sm text-signal-red-600">
                  Este orçamento já foi aprovado. A reprovação irá estornar{' '}
                  <strong className="font-mono">{formatCurrency(amount)}</strong> do empenho do contrato
                  e devolver a OS para aguardando orçamento.
                </p>
              </div>
            )}

            <div className="flex gap-3 pt-2">
              <button onClick={() => setStep('confirm-reject')} className="btn-danger flex-1 justify-center">
                <XCircle size={16} /> {rejectOnly && budget.status === 'aprovado' ? 'Reprovar e estornar' : 'Reprovar'}
              </button>
              {!rejectOnly && (
                <button
                  type="button"
                  onClick={() => setStep('confirm-approve')}
                  className="btn-success flex-1 justify-center"
                  disabled={excedeSaldo && contract?.block_overdraft !== false}
                  title={
                    excedeSaldo && contract?.block_overdraft !== false
                      ? 'Saldo insuficiente para escolher esta proposta'
                      : undefined
                  }
                >
                  <CheckCircle size={16} /> {approveLabel}
                </button>
              )}
            </div>
          </motion.div>
        )}

        {step === 'confirm-approve' && (
          <motion.div
            key="confirm-approve"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-4 text-center py-4"
          >
            <div className="w-14 h-14 mx-auto bg-signal-green-600/10 rounded-full flex items-center justify-center">
              <CheckCircle size={28} className="text-signal-green-600" />
            </div>
            <h3 className="text-lg font-display font-semibold text-fog-100">{confirmApproveLabel}</h3>
            <p className="text-sm text-steel-600 max-w-sm mx-auto">
              O valor de <strong className="font-mono text-fog-100">{formatCurrency(amount)}</strong> será
              DESCONTADO do saldo do seu empenho. Esta ação seleciona esta proposta e recusa as demais.
            </p>
            {error && (
              <p className="text-sm text-signal-red-600 bg-signal-red-600/5 px-3 py-2 rounded-lg" data-testid="budget-approve-error">
                {error}
              </p>
            )}
            <div className="flex gap-3 justify-center pt-2">
              <button type="button" onClick={() => setStep('review')} className="btn-secondary" disabled={approving}>Voltar</button>
              <button
                type="button"
                onClick={handleApprove}
                className="btn-success"
                disabled={approving || (excedeSaldo && contract?.block_overdraft !== false)}
                data-testid="budget-approve-confirm"
              >
                {approving ? <><Loader2 size={15} className="animate-spin" /> Processando...</> : confirmApproveLabel}
              </button>
            </div>
          </motion.div>
        )}

        {step === 'confirm-reject' && (
          <motion.div
            key="confirm-reject"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="space-y-4 py-2"
          >
            <h3 className="text-lg font-display font-semibold text-fog-100">
              {rejectOnly && budget.status === 'aprovado' ? 'Confirmar reprovação e estorno' : 'Reprovar orçamento'}
            </h3>
            {rejectOnly && budget.status === 'aprovado' && (
              <p className="text-sm text-steel-600">
                O valor empenhado de <strong className="font-mono text-fog-100">{formatCurrency(amount)}</strong>{' '}
                será devolvido ao saldo do contrato.
              </p>
            )}
            <div>
              <label className="form-label">Motivo da reprovação *</label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="form-input min-h-[80px] resize-none"
                placeholder="Descreva o motivo para o credenciado..."
              />
            </div>
            {error && <p className="text-sm text-signal-red-600 bg-signal-red-600/5 px-3 py-2 rounded-lg">{error}</p>}
            <div className="flex gap-3 justify-end">
              <button onClick={() => setStep('review')} className="btn-secondary">Voltar</button>
              <button onClick={handleReject} className="btn-danger" disabled={approving}>
                {approving ? <><Loader2 size={15} className="animate-spin" /> Processando...</> : 'Confirmar reprovação'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Modal>
  );
}
