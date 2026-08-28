import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, FileText, Loader2 } from 'lucide-react';
import Modal from '../Modal';
import OsAttachmentsPanel from './OsAttachmentsPanel';
import { supabase } from '../../lib/supabase';
import { ServiceOrder } from '../../types';
import { toast } from '../../lib/toast';
import { formatCurrency } from '../../lib/utils';

const PAYMENT_METHODS = ['PIX', 'Transferência', 'Boleto', 'Cartão', 'Dinheiro'];

interface ClientPaymentModalProps {
  open: boolean;
  onClose: () => void;
  os: Pick<
    ServiceOrder,
    | 'id'
    | 'os_number'
    | 'title'
    | 'approved_value'
    | 'invoice_number'
    | 'client_payment_rejected_reason'
  > | null;
  onSuccess?: () => void;
}

export default function ClientPaymentModal({ open, onClose, os, onSuccess }: ClientPaymentModalProps) {
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [hasProof, setHasProof] = useState(false);
  const [checkingProof, setCheckingProof] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const refreshProofChecklist = useCallback(async (osId: string) => {
    setCheckingProof(true);
    const { data } = await supabase
      .from('service_order_attachments')
      .select('id')
      .eq('service_order_id', osId)
      .eq('category', 'comprovante_pagamento')
      .limit(1);
    setHasProof((data ?? []).length > 0);
    setCheckingProof(false);
  }, []);

  useEffect(() => {
    if (!open || !os) return;
    setPaidAt(new Date().toISOString().slice(0, 10));
    setPaymentMethod('PIX');
    setPaymentReference('');
    setNotes('');
    setError('');
    setHasProof(false);
    void refreshProofChecklist(os.id);
  }, [open, os, refreshProofChecklist]);

  function handleClose() {
    if (saving) return;
    onClose();
  }

  async function handleSubmit() {
    if (!os) return;
    if (!paidAt) {
      setError('Informe a data do pagamento.');
      return;
    }
    if (!hasProof) {
      setError('Anexe o comprovante de pagamento (PDF ou imagem) antes de enviar.');
      return;
    }

    setSaving(true);
    setError('');

    const paidAtIso = new Date(`${paidAt}T12:00:00`).toISOString();
    const { data, error: rpcError } = await supabase.rpc('submit_os_client_payment', {
      p_os_id: os.id,
      p_paid_at: paidAtIso,
      p_payment_method: paymentMethod,
      p_payment_reference: paymentReference.trim() || null,
      p_notes: notes.trim() || null,
    });

    setSaving(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    if (data && typeof data === 'object' && 'success' in data && !(data as { success?: boolean }).success) {
      setError('Não foi possível enviar o comprovante de pagamento.');
      return;
    }

    toast.success(`Comprovante da ${os.os_number} enviado. Aguarde a validação do gestor.`);
    onSuccess?.();
    handleClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title={`Pagar — ${os?.os_number ?? ''}`} size="xl">
      {os && (
        <div className="space-y-5">
          <div className="bg-brass-500/10 rounded-xl p-4 text-sm text-brass-500">
            <p className="font-semibold">{os.title}</p>
            <p className="text-xs text-brass-500 mt-1">
              Anexe o comprovante de pagamento e confirme. O gestor validará o documento antes de
              marcar a OS como paga.
            </p>
            {os.approved_value > 0 && (
              <p className="text-sm font-bold text-emerald-400 mt-2">
                Valor a pagar: {formatCurrency(os.approved_value)}
              </p>
            )}
            {os.invoice_number && (
              <p className="text-xs text-steel-500 mt-1">NF / documento: {os.invoice_number}</p>
            )}
          </div>

          {os.client_payment_rejected_reason && (
            <div className="flex items-start gap-2 rounded-lg px-4 py-3 bg-signal-red-600/10 text-signal-red-600 text-sm">
              <AlertCircle size={16} className="flex-shrink-0 mt-0.5" />
              <p>
                Comprovante anterior rejeitado: <strong>{os.client_payment_rejected_reason}</strong>.
                Anexe um novo comprovante e envie novamente.
              </p>
            </div>
          )}

          <div className={`rounded-lg px-3 py-2 text-sm flex items-center gap-2 ${
            hasProof ? 'bg-signal-green-600/10 text-signal-green-600' : 'bg-accent-orange/15 text-accent-orange'
          }`}>
            {checkingProof ? (
              <Loader2 size={15} className="animate-spin" />
            ) : hasProof ? (
              <CheckCircle size={15} />
            ) : (
              <FileText size={15} />
            )}
            {hasProof ? 'Comprovante anexado' : 'Falta comprovante de pagamento (PDF/imagem)'}
          </div>

          {error && <p className="form-error">{error}</p>}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="form-label">Data do pagamento *</label>
              <input
                type="date"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
                className="form-input"
                data-testid="client-payment-date"
              />
            </div>
            <div>
              <label className="form-label">Forma de pagamento *</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                className="form-input"
                data-testid="client-payment-method"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="form-label">Referência (opcional)</label>
            <input
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              className="form-input"
              placeholder="Ex.: ID Pix, nº da transferência..."
              data-testid="client-payment-reference"
            />
          </div>

          <div>
            <label className="form-label">Observação (opcional)</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="form-input min-h-[72px] resize-none"
              placeholder="Informações adicionais sobre o pagamento"
            />
          </div>

          <div>
            <p className="text-xs font-semibold text-steel-400 uppercase mb-2">
              Anexos — use a categoria “Comprovante de pagamento” para o PDF/imagem
            </p>
            <OsAttachmentsPanel
              serviceOrderId={os.id}
              canUpload
              canDelete
              defaultCategory="comprovante_pagamento"
              allowedCategories={['comprovante_pagamento']}
              emptyHint=" Envie o comprovante (PDF ou imagem) do pagamento."
              onAttachmentsChange={() => void refreshProofChecklist(os.id)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={handleClose} className="btn-secondary" disabled={saving}>
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving || !hasProof}
              className="btn-primary"
              data-testid="client-payment-confirm"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : 'Enviar comprovante'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
