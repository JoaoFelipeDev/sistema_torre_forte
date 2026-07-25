import { useEffect, useState } from 'react';
import { Download, Edit2, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Credenciado } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { CREDENCIADO_TYPE_LABELS } from '../../lib/utils';

const EMPTY: Partial<Credenciado> = {
  razao_social: '', cnpj: '', type: 'oficina_mecanica', email: '', phone: '', address: '',
  city: '', state: '', contact_name: '', specialties: '', status: 'ativo', notes: '',
};

export default function CredenciadosPage() {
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
    if (editing) {
      const { error: e } = await supabase.from('credenciados').update({ ...form, updated_at: new Date().toISOString() }).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar credenciado.'); setSaving(false); return; }
    } else {
      const { error: e } = await supabase.from('credenciados').insert(form);
      if (e) { setError('Erro ao criar credenciado.'); setSaving(false); return; }
    }
    setSaving(false);
    setModalOpen(false);
    load();
  }

  async function handleDelete(id: string) {
    if (!confirm('Excluir este credenciado?')) return;
    await supabase.from('credenciados').delete().eq('id', id);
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
    oficina_mecanica: 'bg-blue-50 text-blue-700',
    empresa_nautica: 'bg-cyan-50 text-cyan-700',
    estaleiro: 'bg-slate-100 text-slate-700',
    prestador: 'bg-amber-50 text-amber-700',
  };

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Credenciados</h1>
          <p className="text-gray-500 text-sm mt-0.5">Oficinas, estaleiros e prestadores de serviço</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Credenciado</button>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por razão social, CNPJ ou cidade..." />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-blue-600" /></div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Razão Social</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Tipo</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">CNPJ</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Contato</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Cidade/UF</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-gray-400">{search ? 'Nenhum credenciado encontrado.' : 'Nenhum credenciado cadastrado.'}</td></tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="table-row-hover">
                    <td className="px-5 py-3 font-medium text-gray-900">{c.razao_social}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${TYPE_COLORS[c.type] ?? 'bg-gray-100 text-gray-600'}`}>{CREDENCIADO_TYPE_LABELS[c.type]}</span>
                    </td>
                    <td className="px-5 py-3 font-mono text-xs text-gray-600">{c.cnpj || '-'}</td>
                    <td className="px-5 py-3 text-gray-600">{c.contact_name || c.email || '-'}</td>
                    <td className="px-5 py-3 text-gray-600">{c.city ? `${c.city}/${c.state}` : '-'}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${c.status === 'ativo' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
                        {c.status === 'ativo' ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-blue-600 transition-colors"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-red-600 transition-colors"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Credenciado' : 'Novo Credenciado'} size="lg">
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
            <div>
              <label className="form-label">CNPJ</label>
              <input value={form.cnpj ?? ''} onChange={f('cnpj')} className="form-input" placeholder="00.000.000/0000-00" />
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
          </div>
          {error && <p className="text-red-600 text-sm bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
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
