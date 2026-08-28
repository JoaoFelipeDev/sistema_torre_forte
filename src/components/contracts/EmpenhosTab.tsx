import { useEffect, useState } from 'react';
import { FileText, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Client, CommitmentNote, Contract } from '../../types';
import { formatCurrency, formatDate } from '../../lib/utils';
import { useConfirm } from '../ConfirmDialog';
import { toast } from '../../lib/toast';
import CommitmentNoteForm, { openCommitmentPdf } from './CommitmentNoteForm';

interface EmpenhosTabProps {
  contract: Contract & { clients?: Client };
  canEdit: boolean;
  onCommittedChange: (value: number) => void;
}

/** Badge de validade do empenho: vencido (vermelho) ou vencendo em 30 dias (âmbar). */
function validityBadge(validityDate: string) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const validity = new Date(`${validityDate}T12:00:00`);
  const diffDays = Math.ceil((validity.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) {
    return <span className="badge bg-signal-red-600/15 text-red-600 ml-1">Vencido</span>;
  }
  if (diffDays <= 30) {
    return <span className="badge bg-accent-orange/15 text-accent-orange ml-1">Vence em {diffDays}d</span>;
  }
  return null;
}

export default function EmpenhosTab({ contract, canEdit, onCommittedChange }: EmpenhosTabProps) {
  const { confirm } = useConfirm();
  const [notes, setNotes] = useState<CommitmentNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingNote, setEditingNote] = useState<CommitmentNote | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => { loadNotes(); }, [contract.id]);

  async function loadNotes() {
    setLoading(true);
    const { data } = await supabase
      .from('commitment_notes')
      .select('*, commitment_note_items(*)')
      .eq('contract_id', contract.id)
      .order('created_at', { ascending: false });
    setNotes((data ?? []) as CommitmentNote[]);
    setLoading(false);
  }

  function handleSaved(committedValue: number) {
    setShowForm(false);
    setEditingNote(null);
    onCommittedChange(committedValue);
    loadNotes();
  }

  function handleCancelForm() {
    setShowForm(false);
    setEditingNote(null);
  }

  async function handleDelete(note: CommitmentNote) {
    const ok = await confirm({
      title: `Excluir NE ${note.number}?`,
      description: `O valor ${formatCurrency(note.total_value)} será estornado do empenhado do contrato.`,
      confirmLabel: 'Excluir empenho',
      cancelLabel: 'Cancelar',
      destructive: true,
    });
    if (!ok) return;

    setDeletingId(note.id);
    const { data, error } = await supabase.rpc('delete_commitment_note', { p_note_id: note.id });
    setDeletingId(null);

    if (error) {
      toast.error(error.message || 'Não foi possível excluir a nota de empenho.');
      return;
    }

    const committed = Number((data as { committed_value?: number } | null)?.committed_value);
    if (!Number.isNaN(committed)) onCommittedChange(committed);
    toast.success(`NE ${note.number} excluída.`);
    await loadNotes();
  }

  if ((showForm || editingNote) && canEdit) {
    return (
      <CommitmentNoteForm
        contract={contract}
        note={editingNote ?? undefined}
        onSaved={handleSaved}
        onCancel={handleCancelForm}
      />
    );
  }

  const totalEmpenhos = notes.reduce((s, n) => s + n.total_value, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-sm text-ink-muted">
            Total em NEs cadastradas:{' '}
            <span className="font-semibold text-accent-orange" data-testid="empenhos-total">
              {formatCurrency(totalEmpenhos)}
            </span>
          </p>
          <p className="text-xs text-steel-500 mt-0.5">
            Valores somam no empenhado (item laranja) do contrato
          </p>
        </div>
        {canEdit && (
          <button onClick={() => setShowForm(true)} className="btn-primary text-sm">
            <Plus size={15} /> Nova Nota de Empenho
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Loader2 size={24} className="animate-spin text-brass-500" />
        </div>
      ) : notes.length === 0 ? (
        <div className="card py-12 text-center text-steel-500 text-sm">
          Nenhuma nota de empenho cadastrada para este contrato.
        </div>
      ) : (
        <div className="space-y-2">
          {notes.map((note) => (
            <div key={note.id} className="card p-4" data-testid="empenho-note-card">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-sm font-semibold text-brass-500" data-testid="empenho-note-number">
                      {note.number}
                    </span>
                    <span className="badge bg-accent-orange/15 text-accent-orange">{note.type}</span>
                    <span className="text-xs text-ink-muted">{note.year}</span>
                  </div>
                  <p className="text-xs text-ink-muted">
                    Emissão: {formatDate(note.issue_date)}
                    {note.validity_date && ` · Validade: ${formatDate(note.validity_date)}`}
                    {note.validity_date && validityBadge(note.validity_date)}
                  </p>
                  {note.favorecido && <p className="text-xs text-ink-muted mt-1">Favorecido: {note.favorecido}</p>}
                </div>
                <div className="text-right flex-shrink-0 space-y-2">
                  <p className="text-lg font-bold text-accent-orange" data-testid="empenho-note-value">
                    {formatCurrency(note.total_value)}
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    {note.pdf_url && (
                      <button
                        type="button"
                        onClick={() => openCommitmentPdf(note.pdf_url!)}
                        className="text-xs text-brass-500 hover:underline flex items-center gap-1"
                      >
                        <FileText size={12} /> Ver PDF
                      </button>
                    )}
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          data-testid="empenho-edit"
                          onClick={() => setEditingNote(note)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-brass-500 hover:underline"
                          title="Editar empenho"
                        >
                          <Pencil size={12} /> Editar
                        </button>
                        <button
                          type="button"
                          data-testid="empenho-delete"
                          disabled={deletingId === note.id}
                          onClick={() => void handleDelete(note)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-signal-red-600 hover:underline disabled:opacity-50"
                          title="Excluir empenho"
                        >
                          {deletingId === note.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
                          Excluir
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
              {note.commitment_note_items && note.commitment_note_items.length > 0 && (
                <div className="mt-3 pt-3 border-t border-steel-600/20">
                  <p className="text-[10px] uppercase tracking-wide text-ink-muted font-semibold mb-2">
                    {note.commitment_note_items.length} item(ns)
                  </p>
                  <ul className="text-xs text-ink space-y-1">
                    {note.commitment_note_items.slice(0, 3).map((item) => (
                      <li key={item.id} className="flex justify-between gap-2">
                        <span className="truncate">{item.description}</span>
                        <span className="font-medium text-ink-muted flex-shrink-0">
                          {formatCurrency(item.total_price ?? item.quantity * item.unit_price)}
                        </span>
                      </li>
                    ))}
                    {note.commitment_note_items.length > 3 && (
                      <li className="text-ink-muted">+ {note.commitment_note_items.length - 3} itens...</li>
                    )}
                  </ul>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
