import { useEffect, useState } from 'react';
import { Download, Edit2, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Credenciado } from '../../types';
import Modal from '../../components/Modal';
import CredenciadoAttachmentsPanel from '../../components/credenciados/CredenciadoAttachmentsPanel';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { CREDENCIADO_TYPE_LABELS } from '../../lib/utils';
import { DEFAULT_CADASTRO_FEE, DEFAULT_TAX_WITHHOLDING_PERCENT, PAYMENT_DAYS_OPTIONS } from '../../lib/credenciado-finance';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import CnpjLookupField from '../../components/CnpjLookupField';
import CurrencyInput from '../../components/ui/CurrencyInput';
import PercentInput from '../../components/ui/PercentInput';
import type { CnpjCompany } from '../../lib/cnpj';
import HorizontalScrollArea from '../../components/ui/HorizontalScrollArea';

const EMPTY: Partial<Credenciado> = {
  razao_social: '', cnpj: '', type: 'oficina_mecanica', email: '', phone: '', address: '',
  city: '', state: '', contact_name: '', specialties: '', status: 'ativo', notes: '',
  payment_methods: '', pix_key: '', bank_name: '', bank_agency: '', bank_account: '', bank_account_type: '',
  torre_fee_percent: 0, payment_days_after_close: 45, cadastro_fee: DEFAULT_CADASTRO_FEE,
  parts_discount_percent: 0, services_discount_percent: 0,
  simples_nacional: false, tax_withholding_percent: DEFAULT_TAX_WITHHOLDING_PERCENT,
};

export default function CredenciadosPage() {
  const { confirm } = useConfirm();
  const [list, setList] = useState<Credenciado[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Credenciado | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('credenciados').select('*').order('razao_social');
    setList(data ?? []);
    setLoading(false);
  }

  function openCreate() { setEditing(null); setForm({ ...EMPTY }); setError(''); setModalOpen(true); }
  function openEdit(c: Credenciado) { setEditing(c); setForm({ ...c }); setError(''); setModalOpen(true); }

  async function handleSave() {
    if (!form.razao_social?.trim()) { setError('Razão social é obrigatória.'); return; }
    setSaving(true);
    setError('');
    const fee = Math.min(35, Math.max(0, Number(form.torre_fee_percent) || 0));
    const days = PAYMENT_DAYS_OPTIONS.includes(Number(form.payment_days_after_close) as 15)
      ? Number(form.payment_days_after_close)
      : 45;
    const cadastro = Math.max(0, Number(form.cadastro_fee) || 0);
    const partsDisc = Math.min(100, Math.max(0, Number(form.parts_discount_percent) || 0));
    const servicesDisc = Math.min(100, Math.max(0, Number(form.services_discount_percent) || 0));
    const withholding = Math.min(100, Math.max(0, Number(form.tax_withholding_percent) || 0));
    const payload = {
      ...form,
      torre_fee_percent: fee,
      payment_days_after_close: days,
      cadastro_fee: cadastro,
      parts_discount_percent: partsDisc,
      services_discount_percent: servicesDisc,
      simples_nacional: form.simples_nacional === true,
      tax_withholding_percent: withholding,
    };
    if (editing) {
      const { error: e } = await supabase.from('credenciados').update({ ...payload, updated_at: new Date().toISOString() }).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar credenciado.'); setSaving(false); return; }
      toast.success('Credenciado atualizado.');
    } else {
      const { data, error: e } = await supabase.from('credenciados').insert(payload).select('*').single();
      if (e) { setError('Erro ao criar credenciado.'); setSaving(false); return; }
      setEditing(data as Credenciado);
      setForm(data as Credenciado);
      toast.success('Credenciado criado. Anexe os documentos de cadastro abaixo.');
      setSaving(false);
      load();
      return;
    }
    setSaving(false);
    setModalOpen(false);
    load();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir credenciado',
      description: 'Deseja excluir este credenciado?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('credenciados').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'credenciado'));
      return;
    }
    toast.success('Credenciado excluído.');
    load();
  }

  const filtered = list.filter(
    (c) =>
      c.razao_social.toLowerCase().includes(search.toLowerCase()) ||
      (c.cnpj ?? '').includes(search) ||
      (c.city ?? '').toLowerCase().includes(search.toLowerCase())
  );

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  function applyCnpjCompany(company: CnpjCompany) {
    setForm((prev) => ({
      ...prev,
      cnpj: company.cnpj,
      razao_social: company.razaoSocial || prev.razao_social,
      email: company.email || prev.email,
      phone: company.phone || prev.phone,
      address: company.address || prev.address,
      city: company.city || prev.city,
      state: company.state || prev.state,
      contact_name: prev.contact_name || company.contactName,
    }));
  }

  const exportColumns: ExportColumn[] = [
    { key: 'razao_social', label: 'Razão Social' },
    { key: 'type', label: 'Tipo' },
    { key: 'cnpj', label: 'CNPJ' },
    { key: 'contact', label: 'Contato' },
    { key: 'city', label: 'Cidade/UF' },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((c) => ({
    razao_social: c.razao_social,
    type: CREDENCIADO_TYPE_LABELS[c.type] ?? c.type,
    cnpj: c.cnpj ?? '-',
    contact: c.contact_name || c.email || '-',
    city: c.city ? `${c.city}/${c.state}` : '-',
    status: c.status === 'ativo' ? 'Ativo' : 'Inativo',
  }));

  const TYPE_COLORS: Record<string, string> = {
    oficina_mecanica: 'bg-brass-500/15 text-brass-500',
    empresa_nautica: 'bg-brass-500/15 text-brass-500',
    estaleiro: 'bg-slate-500/15 text-slate-800',
    prestador: 'bg-accent-orange/15 text-accent-orange',
  };

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Credenciados</h1>
          <p className="text-steel-400 text-sm mt-0.5">Oficinas, estaleiros e prestadores de serviço</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Credenciado</button>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por razão social, CNPJ ou cidade..." />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-brass-500" /></div>
        ) : (
          <HorizontalScrollArea>
          <table className="w-full min-w-[900px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Razão Social</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Tipo</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">CNPJ</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Contato</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Cidade/UF</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-steel-500">{search ? 'Nenhum credenciado encontrado.' : 'Nenhum credenciado cadastrado.'}</td></tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="table-row-hover">
                    <td className="px-5 py-3 font-medium text-fog-100">{c.razao_social}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${TYPE_COLORS[c.type] ?? 'bg-navy-800 text-steel-400'}`}>{CREDENCIADO_TYPE_LABELS[c.type]}</span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-steel-400">{c.cnpj || '-'}</td>
                    <td className="px-5 py-3 text-steel-400">{c.contact_name || c.email || '-'}</td>
                    <td className="px-5 py-3 text-steel-400">{c.city ? `${c.city}/${c.state}` : '-'}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${c.status === 'ativo' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-navy-800 text-steel-400'}`}>
                        {c.status === 'ativo' ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </HorizontalScrollArea>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Credenciado' : 'Novo Credenciado'} size={editing ? 'xl' : 'lg'}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="form-label">Razão Social *</label>
              <input value={form.razao_social ?? ''} onChange={f('razao_social')} className="form-input" placeholder="Nome da empresa" />
            </div>
            <div>
              <label className="form-label">Tipo *</label>
              <select value={form.type ?? 'oficina_mecanica'} onChange={f('type')} className="form-select">
                <option value="oficina_mecanica">Oficina Mecânica</option>
                <option value="empresa_nautica">Empresa Náutica</option>
                <option value="estaleiro">Estaleiro</option>
                <option value="prestador">Prestador</option>
              </select>
            </div>
            <div className="col-span-2">
              <CnpjLookupField
                value={form.cnpj ?? ''}
                onChange={(cnpj) => setForm((prev) => ({ ...prev, cnpj }))}
                onFound={applyCnpjCompany}
              />
            </div>
            <div>
              <label className="form-label">E-mail</label>
              <input value={form.email ?? ''} onChange={f('email')} className="form-input" type="email" />
            </div>
            <div>
              <label className="form-label">Telefone</label>
              <input value={form.phone ?? ''} onChange={f('phone')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Contato</label>
              <input value={form.contact_name ?? ''} onChange={f('contact_name')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Cidade</label>
              <input value={form.city ?? ''} onChange={f('city')} className="form-input" />
            </div>
            <div>
              <label className="form-label">UF</label>
              <input value={form.state ?? ''} onChange={f('state')} className="form-input" maxLength={2} />
            </div>
            <div className="col-span-2">
              <label className="form-label">Endereço</label>
              <input value={form.address ?? ''} onChange={f('address')} className="form-input" placeholder="Rua, número, bairro" />
            </div>
            <div>
              <label className="form-label">Status</label>
              <select value={form.status ?? 'ativo'} onChange={f('status')} className="form-select">
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="form-label">Especialidades</label>
              <input value={form.specialties ?? ''} onChange={f('specialties')} className="form-input" placeholder="Ex: Motores Diesel, Suspensão, Freios..." />
            </div>
            <div className="col-span-2">
              <label className="form-label">Observações</label>
              <textarea value={form.notes ?? ''} onChange={f('notes')} className="form-input min-h-[70px] resize-none" />
            </div>
            <div className="col-span-2 border-t border-steel-600/20 pt-4 mt-1">
              <p className="text-xs font-semibold text-steel-400 uppercase mb-3">Contrato da oficina — taxas e prazo</p>
            </div>
            <div>
              <label className="form-label">Taxa Torre (%) *</label>
              <PercentInput
                value={form.torre_fee_percent ?? 0}
                onChange={(v) => setForm((prev) => ({ ...prev, torre_fee_percent: v }))}
                min={0}
                max={35}
              />
              <p className="text-[11px] text-steel-500 mt-1">0 a 35% sobre o orçamento aprovado. Exibido ao credenciado como Desconto Gestor × Credenciado.</p>
            </div>
            <div>
              <label className="form-label">Prazo após fechamento</label>
              <select
                value={form.payment_days_after_close ?? 45}
                onChange={f('payment_days_after_close')}
                className="form-select"
              >
                {PAYMENT_DAYS_OPTIONS.map((d) => (
                  <option key={d} value={d}>{d} dias corridos</option>
                ))}
              </select>
              <p className="text-[11px] text-steel-500 mt-1">NF no mês fecha no dia 30; o prazo começa daí.</p>
            </div>
            <div className="col-span-2">
              <label className="form-label">Taxa de manutenção de cadastro (R$)</label>
              <CurrencyInput
                value={form.cadastro_fee ?? 0}
                onChange={(v) => setForm((prev) => ({ ...prev, cadastro_fee: v }))}
              />
              <p className="text-[11px] text-steel-500 mt-1">
                Padrão R$ 169,99. Cobra 1 vez no mês com OS faturada. Sem serviço, não cobra e não acumula — não é assinatura.
              </p>
            </div>
            <div className="col-span-2 flex items-start gap-3 rounded-lg border border-steel-600/20 bg-navy-800/30 px-3 py-2.5">
              <input
                id="simples_nacional"
                type="checkbox"
                className="mt-0.5"
                checked={form.simples_nacional === true}
                onChange={(e) => setForm((prev) => ({ ...prev, simples_nacional: e.target.checked }))}
              />
              <label htmlFor="simples_nacional" className="cursor-pointer">
                <span className="text-sm font-medium text-fog-100">Optante pelo Simples Nacional</span>
                <p className="text-[11px] text-steel-500 mt-0.5">Isenta a retenção de impostos federais no extrato e na cotação da oficina.</p>
              </label>
            </div>
            <div className="col-span-2">
              <label className="form-label">Retenção impostos federais (%)</label>
              <PercentInput
                value={form.tax_withholding_percent ?? DEFAULT_TAX_WITHHOLDING_PERCENT}
                onChange={(v) => setForm((prev) => ({ ...prev, tax_withholding_percent: v }))}
                min={0}
                max={100}
                disabled={form.simples_nacional === true}
              />
              <p className="text-[11px] text-steel-500 mt-1">
                {form.simples_nacional
                  ? 'Ignorada enquanto o credenciado for optante pelo Simples Nacional.'
                  : `Padrão ${DEFAULT_TAX_WITHHOLDING_PERCENT.toLocaleString('pt-BR')}% (IR + PIS + COFINS + CSLL). Aplicada sobre o valor aprovado da OS.`}
              </p>
            </div>
            <div>
              <label className="form-label">Desconto peças (%)</label>
              <PercentInput
                value={form.parts_discount_percent ?? 0}
                onChange={(v) => setForm((prev) => ({ ...prev, parts_discount_percent: v }))}
                min={0}
                max={100}
              />
              <p className="text-[11px] text-steel-500 mt-1">Usado na cotação quando o contrato não define desconto de peças/serviços.</p>
            </div>
            <div>
              <label className="form-label">Desconto serviços / M.O. (%)</label>
              <PercentInput
                value={form.services_discount_percent ?? 0}
                onChange={(v) => setForm((prev) => ({ ...prev, services_discount_percent: v }))}
                min={0}
                max={100}
              />
              <p className="text-[11px] text-steel-500 mt-1">Usado na cotação quando o contrato não define desconto de serviços/M.O.</p>
            </div>
            <div className="col-span-2 border-t border-steel-600/20 pt-4 mt-1">
              <p className="text-xs font-semibold text-steel-400 uppercase mb-3">Pagamento — documento formal da OS</p>
            </div>
            <div className="col-span-2">
              <label className="form-label">Meios de pagamento</label>
              <input value={form.payment_methods ?? ''} onChange={f('payment_methods')} className="form-input" placeholder="Boleto, transferência, PIX, cartão..." />
            </div>
            <div>
              <label className="form-label">Chave PIX</label>
              <input value={form.pix_key ?? ''} onChange={f('pix_key')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Banco</label>
              <input value={form.bank_name ?? ''} onChange={f('bank_name')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Agência</label>
              <input value={form.bank_agency ?? ''} onChange={f('bank_agency')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Conta</label>
              <input value={form.bank_account ?? ''} onChange={f('bank_account')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Tipo de conta</label>
              <select value={form.bank_account_type ?? ''} onChange={f('bank_account_type')} className="form-select">
                <option value="">—</option>
                <option value="Corrente">Corrente</option>
                <option value="Poupança">Poupança</option>
              </select>
            </div>
          </div>
          {editing && (
            <div className="border-t border-steel-600/20 pt-4">
              <CredenciadoAttachmentsPanel
                credenciadoId={editing.id}
                canUpload
                canDelete
                onCnpjCardParsed={(company) => {
                  applyCnpjCompany(company);
                  toast.success('Dados do cartão CNPJ aplicados ao cadastro — confira antes de salvar.');
                }}
              />
            </div>
          )}
          {!editing && (
            <p className="text-xs text-steel-500 bg-navy-800/40 rounded-lg px-3 py-2">
              Salve o credenciado para arquivar documentos de cadastro (CNPJ, contrato social, alvarás, etc.).
            </p>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? <><Loader2 size={15} className="animate-spin" /> Salvando...</> : 'Salvar'}
            </button>
          </div>
        </div>
      </Modal>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Credenciados"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="credenciados"
      />
    </div>
  );
}
