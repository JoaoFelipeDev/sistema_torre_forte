import { useState } from 'react';
import { CheckCircle, Loader2, XCircle } from 'lucide-react';
import Modal from '../Modal';
import OsAttachmentsPanel from '../service-orders/OsAttachmentsPanel';
import { supabase } from '../../lib/supabase';
import { ServiceOrder } from '../../types';
import { toast } from '../../lib/toast';
import { formatCurrency, formatDate } from '../../lib/utils';

interface ValidateOsPaymentModalProps {
  open: boolean;
  onClose: () => void;
  os: Pick<
    ServiceOrder,
    | 'id'
    | 'os_number'
    | 'title'
    | 'approved_value'
    | 'invoice_number'
    | 'client_paid_at'
    | 'client_payment_method'
    | 'client_payment_reference'
    | 'client_payment_notes'
    | 'client_payment_submitted_at'
  > | null;
  onSuccess?: () => void;
}

export default function ValidateOsPaymentModal({
  open,
  onClose,
  os,
  onSuccess,
}: ValidateOsPaymentModalProps) {
  const [rejectMode, setRejectMode] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  function handleClose() {
    if (saving) return;
    setRejectMode(false);
    setRejectReason('');
    setError('');
    onClose();
  }

  async function handleApprove() {
    if (!os) return;
    setSaving(true);
    setError('');

    const { data, error: rpcError } = await supabase.rpc('validate_os_client_payment', {
      p_os_id: os.id,
    });

    setSaving(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    if (data && typeof data === 'object' && 'success' in data && !(data as { success?: boolean }).success) {
      setError('Não foi possível aprovar o pagamento.');
      return;
    }

    toast.success(`Pagamento da ${os.os_number} aprovado.`);
    onSuccess?.();
    handleClose();
  }

  async function handleReject() {
    if (!os) return;
    const reason = rejectReason.trim();
    if (!reason) {
      setError('Informe o motivo da rejeição.');
      return;
    }

    setSaving(true);
    setError('');

    const { data, error: rpcError } = await supabase.rpc('reject_os_client_payment', {
      p_os_id: os.id,
      p_reason: reason,
    });

    setSaving(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    if (data && typeof data === 'object' && 'success' in data && !(data as { success?: boolean }).success) {
      setError('Não foi possível rejeitar o comprovante.');
      return;
    }

    toast.success(`Comprovante da ${os.os_number} rejeitado. O cliente pode reenviar.`);
    onSuccess?.();
    handleClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title="Validar comprovante de pagamento" size="xl">
      {os && (
        <div className="space-y-5">
          <div className="rounded-lg border border-steel-600/20 bg-navy-800/40 px-4 py-3">
            <p className="font-mono text-sm text-brass-500 font-semibold">{os.os_number}</p>
            <p className="text-fog-100 font-medium mt-1">{os.title}</p>
            <p className="text-steel-400 text-sm mt-1">
              Valor: {formatCurrency(os.approved_value ?? 0)}
              {os.invoice_number ? ` · NF ${os.invoice_number}` : ''}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-lg bg-navy-800/50 p-3">
              <p className="text-xs text-steel-400 mb-1">Data do pagamento</p>
              <p className="font-medium text-fog-100">{formatDate(os.client_paid_at)}</p>
            </div>
            <div className="rounded-lg bg-navy-800/50 p-3">
              <p className="text-xs text-steel-400 mb-1">Forma de pagamento</p>
              <p className="font-medium text-fog-100">{os.client_payment_method ?? '—'}</p>
            </div>
            <div className="rounded-lg bg-navy-800/50 p-3">
              <p className="text-xs text-steel-400 mb-1">Referência</p>
              <p className="font-medium text-fog-100">{os.client_payment_reference ?? '—'}</p>
            </div>
            <div className="rounded-lg bg-navy-800/50 p-3">
              <p className="text-xs text-steel-400 mb-1">Enviado em</p>
              <p className="font-medium text-fog-100">{formatDate(os.client_payment_submitted_at)}</p>
            </div>
          </div>

          {os.client_payment_notes && (
            <div className="rounded-lg bg-navy-800/50 p-3 text-sm">
              <p className="text-xs text-steel-400 mb-1">Observações do cliente</p>
              <p className="text-fog-200">{os.client_payment_notes}</p>
            </div>
          )}

          <div>
            <p className="text-xs font-semibold text-steel-400 uppercase mb-2">
              Comprovante anexado
            </p>
            <OsAttachmentsPanel
              serviceOrderId={os.id}
              canUpload={false}
              canDelete={false}
              allowedCategories={['comprovante_pagamento']}
              emptyHint=" Nenhum comprovante encontrado."
            />
          </div>

          {rejectMode && (
            <div>
              <label className="form-label">Motivo da rejeição *</label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                className="form-input min-h-[80px] resize-none"
                placeholder="Ex.: comprovante ilegível, valor divergente, documento incompleto..."
                data-testid="validate-payment-reject-reason"
              />
            </div>
          )}

          {error && <p className="form-error">{error}</p>}

          <div className="flex flex-col-reverse sm:flex-row justify-end gap-2 pt-2">
            <button type="button" onClick={handleClose} className="btn-secondary" disabled={saving}>
              Cancelar
            </button>
            {!rejectMode ? (
              <>
                <button
                  type="button"
                  onClick={() => { setRejectMode(true); setError(''); }}
                  disabled={saving}
                  className="btn-secondary text-signal-red-600 border-signal-red-600/30 hover:border-signal-red-600/50"
                  data-testid="validate-payment-reject-start"
                >
                  <XCircle size={15} /> Rejeitar
                </button>
                <button
                  type="button"
                  onClick={() => void handleApprove()}
                  disabled={saving}
                  className="btn-success"
                  data-testid="validate-payment-approve"
                >
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={15} />}
                  Aprovar pagamento
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => { setRejectMode(false); setRejectReason(''); setError(''); }}
                  disabled={saving}
                  className="btn-secondary"
                >
                  Voltar
                </button>
                <button
                  type="button"
                  onClick={() => void handleReject()}
                  disabled={saving || !rejectReason.trim()}
                  className="btn-primary bg-signal-red-600 hover:bg-signal-red-700 border-signal-red-600"
                  data-testid="validate-payment-reject-confirm"
                >
                  {saving ? <Loader2 size={16} className="animate-spin" /> : <XCircle size={15} />}
                  Confirmar rejeição
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
