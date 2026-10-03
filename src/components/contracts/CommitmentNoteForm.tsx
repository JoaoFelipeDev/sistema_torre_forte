import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { uploadContractDocument, getSignedDocumentUrl } from '../../lib/storage';
import { Client, CommitmentNote, CommitmentNoteItem, Contract, RegisterCommitmentNoteResult } from '../../types';
import { formatCurrency } from '../../lib/utils';
import { toast } from '../../lib/toast';
import type { EmpenhoAiReason, EmpenhoNeParseResult } from '../../lib/empenho-ne-parse';
import { shouldUseEmpenhoAi, sumEmpenhoItems } from '../../lib/empenho-ne-parse';
import CurrencyInput from '../ui/CurrencyInput';
import DecimalInput from '../ui/DecimalInput';
import IntegerInput from '../ui/IntegerInput';
import PdfUploadField from './PdfUploadField';

interface CommitmentNoteFormProps {
  contract: Contract & { clients?: Client };
  note?: CommitmentNote;
  onSaved: (committedValue: number) => void;
  onCancel: () => void;
}

interface ItemRow {
  description: string;
  quantity: string;
  unit_price: string;
}

const emptyItem = (): ItemRow => ({ description: '', quantity: '1', unit_price: '0' });

function noteToForm(note: CommitmentNote) {
  return {
    year: String(note.year),
    type: note.type || 'NE',
    number: note.number,
    ug_emitente: note.ug_emitente ?? '',
    favorecido: note.favorecido ?? '',
    processo: note.processo ?? '',
    licitacao: note.licitacao ?? '',
    issue_date: note.issue_date?.slice(0, 10) ?? '',
    validity_date: note.validity_date?.slice(0, 10) ?? '',
    ptres: note.ptres ?? '',
    fonte: note.fonte ?? '',
    natureza: note.natureza ?? '',
    ugr: note.ugr ?? '',
    plano_interno: note.plano_interno ?? '',
    delivery_location: note.delivery_location ?? '',
    complementary_info: note.complementary_info ?? '',
  };
}

function noteToItems(note: CommitmentNote): ItemRow[] {
  const rows = (note.commitment_note_items ?? []).map((item) => ({
    description: item.description,
    quantity: String(item.quantity),
    unit_price: String(item.unit_price),
  }));
  return rows.length > 0 ? rows : [emptyItem()];
}

export default function CommitmentNoteForm({ contract, note, onSaved, onCancel }: CommitmentNoteFormProps) {
  const isEdit = Boolean(note);
  const currentYear = new Date().getFullYear();
  const [saving, setSaving] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [error, setError] = useState('');
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [items, setItems] = useState<ItemRow[]>(() => (note ? noteToItems(note) : [emptyItem()]));
  const [pdfDeclaredTotal, setPdfDeclaredTotal] = useState<number | null>(null);
  const [aiHint, setAiHint] = useState<EmpenhoAiReason>(null);
  const [extractedText, setExtractedText] = useState('');
  const [aiReading, setAiReading] = useState(false);
  const [form, setForm] = useState(() =>
    note
      ? noteToForm(note)
      : {
          year: String(currentYear),
          type: 'NE',
          number: '',
          ug_emitente: '',
          favorecido: '',
          processo: '',
          licitacao: '',
          issue_date: '',
          validity_date: '',
          ptres: '',
          fonte: '',
          natureza: '',
          ugr: '',
          plano_interno: '',
          delivery_location: '',
          complementary_info: '',
        },
  );

  useEffect(() => {
    if (!note) return;
    setForm(noteToForm(note));
    setItems(noteToItems(note));
    setPdfFile(null);
    setPdfDeclaredTotal(null);
    setAiHint(null);
    setExtractedText('');
    setError('');
  }, [note?.id]);

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const lineTotal = (item: ItemRow) => {
    const q = parseFloat(item.quantity) || 0;
    const u = parseFloat(item.unit_price) || 0;
    return q * u;
  };

  const totalGeral = useMemo(() => items.reduce((sum, item) => sum + lineTotal(item), 0), [items]);

  function updateItem(index: number, field: keyof ItemRow, value: string) {
    setItems((prev) => prev.map((row, i) => (i === index ? { ...row, [field]: value } : row)));
  }

  function addItem() {
    setItems((prev) => [...prev, emptyItem()]);
  }

  function removeItem(index: number) {
    if (items.length <= 1) return;
    setItems((prev) => prev.filter((_, i) => i !== index));
  }

  function applyParsedNe(parsed: EmpenhoNeParseResult) {
    setForm((prev) => ({
      ...prev,
      year: parsed.year || prev.year,
      type: parsed.type || prev.type,
      number: parsed.number || prev.number,
      ug_emitente: parsed.ug_emitente || prev.ug_emitente,
      favorecido: parsed.favorecido || prev.favorecido,
      processo: parsed.processo || prev.processo,
      licitacao: parsed.licitacao || prev.licitacao,
      issue_date: parsed.issue_date || prev.issue_date,
      ptres: parsed.ptres || prev.ptres,
      fonte: parsed.fonte || prev.fonte,
      natureza: parsed.natureza || prev.natureza,
      ugr: parsed.ugr || prev.ugr,
      plano_interno: parsed.plano_interno || prev.plano_interno,
      delivery_location: parsed.delivery_location || prev.delivery_location,
      complementary_info: parsed.complementary_info || prev.complementary_info,
    }));
    setPdfDeclaredTotal(parsed.declared_total > 0 ? parsed.declared_total : null);

    if (parsed.items.length > 0) {
      setItems(parsed.items.map((item) => ({
        description: item.description,
        quantity: String(item.quantity),
        unit_price: String(item.unit_price),
      })));
      if (parsed.declared_total > 0) {
        const sum = sumEmpenhoItems(parsed.items);
        if (Math.abs(sum - parsed.declared_total) > 0.05) {
          toast.error(
            `Itens somam ${formatCurrency(sum)}, mas o PDF indica ${formatCurrency(parsed.declared_total)}. Revise quantidades e valores.`,
          );
        }
      }
    } else if (parsed.declared_total > 0) {
      setItems([{
        description: 'Valor global da NE (itens não lidos automaticamente — ajuste ou inclua linhas)',
        quantity: '1',
        unit_price: String(parsed.declared_total),
      }]);
      toast.error('Não li a lista de itens deste PDF. Usei o valor global da NE — confira antes de salvar.');
    }
  }

  async function handlePdfChange(file: File | null) {
    setPdfFile(file);
    if (!file) {
      setPdfDeclaredTotal(null);
      setAiHint(null);
      setExtractedText('');
      return;
    }
    setParsing(true);
    setError('');
    setAiHint(null);
    try {
      const { extractEmpenhoText, parseEmpenhoNePdf } = await import('../../lib/empenho-pdf');
      const text = await extractEmpenhoText(file);
      setExtractedText(text);
      let parsed: EmpenhoNeParseResult | null = null;
      try {
        parsed = await parseEmpenhoNePdf(file);
        applyParsedNe(parsed);
      } catch {
        parsed = null;
      }
      const decision = shouldUseEmpenhoAi(parsed, text);
      if (decision.use) {
        setAiHint(decision.reason);
        if (decision.reason === 'sem_texto') {
          toast.error('PDF sem texto selecionável. Use um PDF da NE com texto, não só imagem.');
        } else if (!parsed) {
          toast.error('Não consegui ler este PDF automaticamente. Você pode tentar a leitura inteligente.');
        }
      } else if (parsed?.number && parsed.issue_date) {
        toast.success(`NE ${parsed.number} lida. Confira os dados e salve — o PDF fica arquivado.`);
      } else {
        toast.success('Li parte da NE. Confira número e data de emissão antes de salvar — o PDF fica arquivado.');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não consegui ler a NE. O arquivo continua anexado para você preencher.');
    } finally {
      setParsing(false);
    }
  }

  async function handleAiParse() {
    if (!extractedText.trim()) {
      toast.error('PDF sem texto selecionável. Use um PDF da NE com texto, não só imagem.');
      return;
    }
    setAiReading(true);
    try {
      const { parseEmpenhoNeWithAi } = await import('../../lib/empenho-pdf');
      const parsed = await parseEmpenhoNeWithAi(extractedText, pdfFile?.name);
      applyParsedNe(parsed);
      setAiHint(null);
      toast.success('Li com apoio de IA. Confira número, data e total antes de salvar.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não consegui ler a NE com IA.');
    } finally {
      setAiReading(false);
    }
  }

  async function handleSave() {
    if (!form.number.trim()) { setError('Número da NE é obrigatório.'); return; }
    if (!form.issue_date) { setError('Data de emissão é obrigatória.'); return; }
    const validItems = items.filter((i) => i.description.trim());
    if (validItems.length === 0) { setError('Informe ao menos um item com descrição.'); return; }
    if (totalGeral <= 0) { setError('Total da NE deve ser maior que zero.'); return; }

    setSaving(true);
    setError('');

    let pdfPath: string | null = null;
    if (pdfFile) {
      const upload = await uploadContractDocument(contract.id, pdfFile, 'empenho');
      if ('error' in upload) {
        setError(upload.error);
        setSaving(false);
        return;
      }
      pdfPath = upload.path;
    }

    const itemsPayload = validItems.map((i) => ({
      description: i.description.trim(),
      quantity: parseFloat(i.quantity) || 1,
      unit_price: parseFloat(i.unit_price) || 0,
    })) as CommitmentNoteItem[];

    if (isEdit && note) {
      const { data, error: rpcError } = await supabase.rpc('update_commitment_note', {
        p_note_id: note.id,
        p_year: parseInt(form.year, 10) || currentYear,
        p_type: form.type,
        p_number: form.number.trim(),
        p_ug_emitente: form.ug_emitente || null,
        p_favorecido: form.favorecido || null,
        p_processo: form.processo || null,
        p_licitacao: form.licitacao || null,
        p_issue_date: form.issue_date,
        p_validity_date: form.validity_date || null,
        p_ptres: form.ptres || null,
        p_fonte: form.fonte || null,
        p_natureza: form.natureza || null,
        p_ugr: form.ugr || null,
        p_plano_interno: form.plano_interno || null,
        p_delivery_location: form.delivery_location || null,
        p_complementary_info: form.complementary_info || null,
        p_pdf_url: pdfPath,
        p_items: itemsPayload,
      });
      if (rpcError) {
        setError(rpcError.message.includes('excede') || rpcError.message.includes('menor') ? rpcError.message : 'Erro ao atualizar nota de empenho.');
        setSaving(false);
        return;
      }
      const result = data as RegisterCommitmentNoteResult;
      setSaving(false);
      onSaved(result.committed_value);
      return;
    }

    const payload = {
      p_contract_id: contract.id,
      p_year: parseInt(form.year, 10) || currentYear,
      p_type: form.type,
      p_number: form.number.trim(),
      p_ug_emitente: form.ug_emitente || null,
      p_favorecido: form.favorecido || null,
      p_processo: form.processo || null,
      p_licitacao: form.licitacao || null,
      p_issue_date: form.issue_date,
      p_validity_date: form.validity_date || null,
      p_ptres: form.ptres || null,
      p_fonte: form.fonte || null,
      p_natureza: form.natureza || null,
      p_ugr: form.ugr || null,
      p_plano_interno: form.plano_interno || null,
      p_delivery_location: form.delivery_location || null,
      p_complementary_info: form.complementary_info || null,
      p_pdf_url: pdfPath,
      p_items: itemsPayload,
    };

    const { data, error: rpcError } = await supabase.rpc('register_commitment_note', payload);
    if (rpcError) {
      setError(rpcError.message.includes('excede') ? rpcError.message : 'Erro ao salvar nota de empenho.');
      setSaving(false);
      return;
    }

    const result = data as RegisterCommitmentNoteResult;
    setSaving(false);
    onSaved(result.committed_value);
  }

  return (
    <div className="space-y-5">
      {isEdit && (
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-ink">Editar NE {note?.number}</h3>
          {note?.pdf_url && !pdfFile && (
            <button
              type="button"
              onClick={() => void openCommitmentPdf(note.pdf_url!)}
              className="text-xs text-brass-500 hover:underline"
            >
              Ver PDF atual
            </button>
          )}
        </div>
      )}

      <section className="card p-4">
        <h3 className="text-sm font-semibold text-ink mb-1">PDF da Nota de Empenho</h3>
        <p className="text-xs text-ink-muted mb-3">
          Envie o PDF da NE (Siafi/ComprasNet). O sistema preenche os campos e arquiva o arquivo no contrato.
        </p>
        <PdfUploadField
          label="Anexar PDF da NE"
          optional
          file={pdfFile}
          existingPath={note?.pdf_url}
          onFileChange={(file) => void handlePdfChange(file)}
          onViewExisting={note?.pdf_url ? () => void openCommitmentPdf(note.pdf_url!) : undefined}
          disabled={parsing || saving}
        />
        {parsing && (
          <p className="mt-2 text-xs text-brass-500 inline-flex items-center gap-1.5">
            <Loader2 size={12} className="animate-spin" /> Lendo a nota de empenho...
          </p>
        )}
        {aiHint && (
          <div className="mt-3 rounded-lg border border-accent-orange/30 bg-accent-orange/5 px-3 py-2 text-xs text-fog-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              {aiHint === 'sem_texto'
                ? 'Este PDF parece ser só imagem. A leitura inteligente precisa de texto selecionável.'
                : 'A leitura automática ficou incompleta ou o total não fechou.'}
            </span>
            {aiHint !== 'sem_texto' && (
              <button type="button" className="btn-secondary text-xs py-1" disabled={aiReading} onClick={() => void handleAiParse()}>
                {aiReading ? 'Lendo…' : 'Tentar leitura inteligente'}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Cabeçalho */}
      <section className="card p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Cabeçalho</h3>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="form-label">Ano *</label>
            <IntegerInput
              value={parseInt(form.year, 10) || 0}
              onChange={(v) => setForm((prev) => ({ ...prev, year: String(v) }))}
              min={2000}
              max={2100}
              noGrouping
            />
          </div>
          <div>
            <label className="form-label">Tipo</label>
            <input value={form.type} onChange={f('type')} className="form-input" placeholder="Ex: NE, OB..." />
          </div>
          <div>
            <label className="form-label">Número *</label>
            <input value={form.number} onChange={f('number')} className="form-input" placeholder="Ex: 2025NE000192" />
          </div>
        </div>
      </section>

      {/* Dados da NE */}
      <section className="card p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Dados da NE</h3>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="form-label">Cliente *</label>
            <input
              value={contract.clients?.razao_social ?? ''}
              className="form-input bg-navy-800/50"
              disabled
            />
          </div>
          <div>
            <label className="form-label">UG Emitente/Órgão</label>
            <input value={form.ug_emitente} onChange={f('ug_emitente')} className="form-input" />
          </div>
          <div>
            <label className="form-label">Favorecido</label>
            <input value={form.favorecido} onChange={f('favorecido')} className="form-input" />
          </div>
          <div>
            <label className="form-label">Processo</label>
            <input value={form.processo} onChange={f('processo')} className="form-input" />
          </div>
          <div>
            <label className="form-label">Licitação</label>
            <input value={form.licitacao} onChange={f('licitacao')} className="form-input" />
          </div>
          <div>
            <label className="form-label">Data Emissão *</label>
            <input type="date" value={form.issue_date} onChange={f('issue_date')} className="form-input" />
          </div>
          <div>
            <label className="form-label">Data Validade</label>
            <input type="date" value={form.validity_date} onChange={f('validity_date')} className="form-input" />
            <div className="flex gap-1.5 mt-1.5 flex-wrap">
              {[
                { label: '+6 meses', months: 6 },
                { label: '+12 meses', months: 12 },
                { label: '+24 meses', months: 24 },
              ].map((opt) => (
                <button
                  key={opt.months}
                  type="button"
                  onClick={() => {
                    const base = form.issue_date ? new Date(`${form.issue_date}T12:00:00`) : new Date();
                    const target = new Date(base.getFullYear(), base.getMonth() + opt.months, base.getDate());
                    setForm((prev) => ({ ...prev, validity_date: target.toISOString().slice(0, 10) }));
                  }}
                  className="px-2 py-0.5 rounded text-[10px] font-semibold bg-navy-800 border border-steel-600/25 text-steel-400 hover:bg-navy-700/60 transition-colors"
                >
                  {opt.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setForm((prev) => ({ ...prev, validity_date: `${prev.year || currentYear}-12-31` }))}
                className="px-2 py-0.5 rounded text-[10px] font-semibold bg-navy-800 border border-steel-600/25 text-steel-400 hover:bg-navy-700/60 transition-colors"
              >
                Fim do exercício
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Célula Orçamentária */}
      <section className="card p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Célula Orçamentária</h3>
        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="form-label">PTRES</label>
            <input value={form.ptres} onChange={f('ptres')} className="form-input" />
          </div>
          <div>
            <label className="form-label">Fonte</label>
            <input value={form.fonte} onChange={f('fonte')} className="form-input" />
          </div>
          <div>
            <label className="form-label">Natureza</label>
            <input value={form.natureza} onChange={f('natureza')} className="form-input" />
          </div>
          <div>
            <label className="form-label">UGR</label>
            <input value={form.ugr} onChange={f('ugr')} className="form-input" />
          </div>
          <div className="col-span-2">
            <label className="form-label">Plano Interno</label>
            <input value={form.plano_interno} onChange={f('plano_interno')} className="form-input" />
          </div>
        </div>
      </section>

      {/* Itens da NE */}
      <section className="card p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Itens da NE</h3>
        <div className="hidden sm:grid grid-cols-12 gap-2 text-[10px] uppercase tracking-wide text-steel-400 font-semibold mb-2 px-1">
          <span className="col-span-5">Descrição</span>
          <span className="col-span-2">Quantidade</span>
          <span className="col-span-2">Valor Unit.</span>
          <span className="col-span-2">Total</span>
          <span className="col-span-1" />
        </div>
        <div className="space-y-2">
          {items.map((item, index) => (
            <div key={index} className="grid grid-cols-12 gap-2 items-center">
              <input
                value={item.description}
                onChange={(e) => updateItem(index, 'description', e.target.value)}
                className="form-input col-span-12 sm:col-span-5"
                placeholder="Descrição do item"
              />
              <DecimalInput
                value={parseFloat(item.quantity) || 0}
                onChange={(v) => updateItem(index, 'quantity', String(v))}
                className="form-input col-span-4 sm:col-span-2"
                fractionDigits={2}
                min={0.0001}
              />
              <CurrencyInput
                value={parseFloat(item.unit_price) || 0}
                onChange={(v) => updateItem(index, 'unit_price', String(v))}
                className="form-input col-span-4 sm:col-span-2"
              />
              <input
                value={lineTotal(item).toFixed(2)}
                className="form-input col-span-3 sm:col-span-2 bg-navy-800/50"
                disabled
              />
              <button
                type="button"
                onClick={() => removeItem(index)}
                disabled={items.length <= 1}
                className="col-span-1 p-1.5 rounded hover:bg-signal-red-600/10 text-steel-500 hover:text-red-600 disabled:opacity-30"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
        <button type="button" onClick={addItem} className="mt-3 btn-secondary text-sm">
          <Plus size={14} /> Adicionar Item
        </button>
        <div className="flex justify-end mt-4 pt-3 border-t border-steel-600/20">
          <div className="text-right">
            {pdfDeclaredTotal != null && Math.abs(totalGeral - pdfDeclaredTotal) > 0.05 && (
              <p className="text-xs text-accent-orange mb-1">
                Total no PDF: {formatCurrency(pdfDeclaredTotal)}
              </p>
            )}
            <p className="text-xs text-steel-400">Total Geral</p>
            <p className="text-xl font-bold text-ink">{formatCurrency(totalGeral)}</p>
          </div>
        </div>
      </section>

      {/* Informações Adicionais */}
      <section className="card p-4">
        <h3 className="text-sm font-semibold text-ink mb-3">Informações Adicionais</h3>
        <div className="space-y-3">
          <div>
            <label className="form-label">Local de Entrega</label>
            <input value={form.delivery_location} onChange={f('delivery_location')} className="form-input" />
          </div>
          <div>
            <label className="form-label">Informações Complementares</label>
            <textarea
              value={form.complementary_info}
              onChange={f('complementary_info')}
              className="form-input min-h-[80px] resize-none"
            />
          </div>
        </div>
      </section>

      {error && <p className="form-error">{error}</p>}

      <div className="flex justify-end gap-3 pb-2">
        <button type="button" onClick={onCancel} className="btn-secondary">Cancelar</button>
        <button type="button" onClick={handleSave} disabled={saving} className="btn-primary">
          {saving ? (
            <><Loader2 size={15} className="animate-spin" /> Salvando...</>
          ) : (
            <><Save size={15} /> {isEdit ? 'Salvar alterações' : 'Salvar Nota de Empenho'}</>
          )}
        </button>
      </div>
    </div>
  );
}

export async function openCommitmentPdf(path: string) {
  const url = await getSignedDocumentUrl(path);
  if (url) window.open(url, '_blank');
}
