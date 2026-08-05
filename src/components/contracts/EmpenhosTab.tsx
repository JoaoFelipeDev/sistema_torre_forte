import { useEffect, useState } from 'react';
import { FileText, Loader2, Plus } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Client, CommitmentNote, Contract } from '../../types';
import { formatCurrency, formatDate } from '../../lib/utils';
import CommitmentNoteForm, { openCommitmentPdf } from './CommitmentNoteForm';

interface EmpenhosTabProps {
  contract: Contract & { clients?: Client };
  canEdit: boolean;
  onCommittedChange: (value: number) => void;
}

export default function EmpenhosTab({ contract, canEdit, onCommittedChange }: EmpenhosTabProps) {
  const [notes, setNotes] = useState<CommitmentNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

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
    onCommittedChange(committedValue);
    loadNotes();
  }

  if (showForm && canEdit) {
    return (
      <CommitmentNoteForm
        contract={contract}
        onSaved={handleSaved}
        onCancel={() => setShowForm(false)}
      />
    );
  }

  const totalEmpenhos = notes.reduce((s, n) => s + n.total_value, 0);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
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
                    <span className="badge bg-amber-500/15 text-amber-700">{note.type}</span>
                    <span className="text-xs text-ink-muted">{note.year}</span>
                  </div>
                  <p className="text-xs text-ink-muted">
                    Emissão: {formatDate(note.issue_date)}
                    {note.validity_date && ` · Validade: ${formatDate(note.validity_date)}`}
                  </p>
                  {note.favorecido && <p className="text-xs text-ink-muted mt-1">Favorecido: {note.favorecido}</p>}
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-lg font-bold text-accent-orange" data-testid="empenho-note-value">
                    {formatCurrency(note.total_value)}
                  </p>
                  {note.pdf_url && (
                    <button
                      type="button"
                      onClick={() => openCommitmentPdf(note.pdf_url!)}
                      className="text-xs text-brass-500 hover:underline flex items-center gap-1 mt-1 ml-auto"
                    >
                      <FileText size={12} /> Ver PDF
                    </button>
                  )}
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
