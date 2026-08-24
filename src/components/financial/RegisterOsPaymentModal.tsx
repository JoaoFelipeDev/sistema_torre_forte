import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import Modal from '../Modal';
import { supabase } from '../../lib/supabase';
import { ServiceOrder } from '../../types';
import { toast } from '../../lib/toast';
import { formatCurrency } from '../../lib/utils';

const PAYMENT_METHODS = ['PIX', 'Transferência', 'Boleto', 'Cartão', 'Dinheiro'];

interface RegisterOsPaymentModalProps {
  open: boolean;
  onClose: () => void;
  os: Pick<ServiceOrder, 'id' | 'os_number' | 'title' | 'approved_value'> | null;
  onSuccess?: () => void;
}

export default function RegisterOsPaymentModal({ open, onClose, os, onSuccess }: RegisterOsPaymentModalProps) {
  const [paidAt, setPaidAt] = useState(new Date().toISOString().slice(0, 10));
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [paymentReference, setPaymentReference] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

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

    setSaving(true);
    setError('');

    const paidAtIso = new Date(`${paidAt}T12:00:00`).toISOString();
    const { data, error: rpcError } = await supabase.rpc('mark_os_paid', {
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
      setError('Não foi possível registrar o pagamento.');
      return;
    }

    toast.success(`Pagamento da ${os.os_number} registrado.`);
    onSuccess?.();
    handleClose();
  }

  return (
    <Modal open={open} onClose={handleClose} title="Registrar pagamento" size="md">
      {os && (
        <div className="space-y-4">
          <div className="rounded-lg border border-steel-600/20 bg-navy-800/40 px-4 py-3">
            <p className="font-mono text-sm text-brass-500 font-semibold">{os.os_number}</p>
            <p className="text-fog-100 font-medium mt-1">{os.title}</p>
            <p className="text-steel-400 text-sm mt-1">Valor: {formatCurrency(os.approved_value ?? 0)}</p>
          </div>

          {error && <p className="form-error">{error}</p>}

          <div>
            <label className="form-label">Data do pagamento *</label>
            <input
              type="date"
              value={paidAt}
              onChange={(e) => setPaidAt(e.target.value)}
              className="form-input"
              data-testid="os-payment-date"
            />
          </div>

          <div>
            <label className="form-label">Forma de pagamento *</label>
            <select
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
              className="form-input"
              data-testid="os-payment-method"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>{m}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="form-label">Referência / comprovante</label>
            <input
              value={paymentReference}
              onChange={(e) => setPaymentReference(e.target.value)}
              className="form-input"
              placeholder="Ex.: comprovante Pix, nº transferência..."
              data-testid="os-payment-reference"
            />
          </div>

          <div>
            <label className="form-label">Observação</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="form-input min-h-[72px] resize-none"
              placeholder="Opcional"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={handleClose} className="btn-secondary" disabled={saving}>
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSubmit()}
              disabled={saving}
              className="btn-primary"
              data-testid="os-payment-confirm"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar pagamento'}
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}
