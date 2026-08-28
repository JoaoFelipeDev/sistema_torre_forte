import { useEffect, useState } from 'react';
import { Download, Edit2, Fuel, Loader2, MapPin, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { FuelStation } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';

const SUPPLIER_TYPES: Record<string, string> = {
  posto: 'Posto de Combustível',
  distribuidora: 'Distribuidora',
  flutuante: 'Ponto Flutuante',
  outro: 'Outro',
};

const ALL_FUEL_TYPES = ['Diesel', 'Gasolina', 'Etanol', 'Flex', 'GNV', 'ARLA 32'];

const EMPTY: Partial<FuelStation> = {
  name: '',
  cnpj: '',
  supplier_type: 'posto',
  fuel_types: [],
  address: '',
  city: '',
  state: '',
  phone: '',
  contact_name: '',
  email: '',
  status: 'ativo',
  notes: '',
};

export default function FuelStationsPage() {
  const { confirm } = useConfirm();
  const [stations, setStations] = useState<FuelStation[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FuelStation | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Partial<FuelStation>>({ ...EMPTY });
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('fuel_stations').select('*').order('name');
    setStations(data as FuelStation[] ?? []);
    setLoading(false);
  }

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY });
    setError('');
    setModalOpen(true);
  }

  function openEdit(s: FuelStation) {
    setEditing(s);
    setForm({ ...s });
    setError('');
    setModalOpen(true);
  }

  async function handleSave() {
    if (!(form.name ?? '').trim()) { setError('Nome do posto é obrigatório.'); return; }
    setSaving(true);
    setError('');

    const payload = {
      name: form.name!.trim(),
      cnpj: form.cnpj || null,
      supplier_type: form.supplier_type ?? 'posto',
      fuel_types: form.fuel_types ?? [],
      address: form.address || null,
      city: form.city || null,
      state: form.state || null,
      phone: form.phone || null,
      contact_name: form.contact_name || null,
      email: form.email || null,
      status: form.status ?? 'ativo',
      notes: form.notes || null,
      updated_at: new Date().toISOString(),
    };

    const { error: e } = editing
      ? await supabase.from('fuel_stations').update(payload).eq('id', editing.id)
      : await supabase.from('fuel_stations').insert(payload);

    if (e) { setError('Erro ao salvar posto.'); setSaving(false); return; }
    setSaving(false);
    setModalOpen(false);
    load();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir posto',
      description: 'Deseja excluir este posto de combustível?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('fuel_stations').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'posto'));
      return;
    }
    toast.success('Posto excluído.');
    load();
  }

  function toggleFuelType(ft: string) {
    setForm((prev) => {
      const cur = prev.fuel_types ?? [];
      return { ...prev, fuel_types: cur.includes(ft) ? cur.filter((t) => t !== ft) : [...cur, ft] };
    });
  }

  const filtered = stations.filter((s) => {
    const q = search.toLowerCase();
    return s.name.toLowerCase().includes(q) || (s.city ?? '').toLowerCase().includes(q) || (s.cnpj ?? '').includes(q);
  });

  const f = (field: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const exportColumns: ExportColumn[] = [
    { key: 'name', label: 'Nome' },
    { key: 'type', label: 'Tipo' },
    { key: 'cnpj', label: 'CNPJ' },
    { key: 'fuels', label: 'Combustíveis' },
    { key: 'city', label: 'Cidade/UF' },
    { key: 'phone', label: 'Telefone' },
    { key: 'contact', label: 'Contato' },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((s) => ({
    name: s.name,
    type: SUPPLIER_TYPES[s.supplier_type] ?? s.supplier_type,
    cnpj: s.cnpj ?? '-',
    fuels: (s.fuel_types ?? []).join(', ') || '-',
    city: s.city ? `${s.city}/${s.state ?? ''}` : '-',
    phone: s.phone ?? '-',
    contact: s.contact_name ?? '-',
    status: s.status === 'ativo' ? 'Ativo' : 'Inativo',
  }));

  const typeColor: Record<string, string> = {
    posto: 'bg-accent-orange/15 text-accent-orange',
    distribuidora: 'bg-brass-500/15 text-brass-500',
    flutuante: 'bg-brass-500/15 text-brass-500',
    outro: 'bg-navy-800 text-steel-400',
  };

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Postos de Combustível</h1>
          <p className="text-steel-400 text-sm mt-0.5">Cadastro de fornecedores e postos utilizados nos abastecimentos</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Posto</button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Total Cadastrados</p>
          <p className="text-2xl font-bold text-fog-100">{stations.length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Ativos</p>
          <p className="text-2xl font-bold text-emerald-400">{stations.filter((s) => s.status === 'ativo').length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Postos</p>
          <p className="text-2xl font-bold text-accent-orange">{stations.filter((s) => s.supplier_type === 'posto').length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Tipos de Combustível</p>
          <p className="text-2xl font-bold text-brass-500">{new Set(stations.flatMap((s) => s.fuel_types ?? [])).size}</p>
        </div>
      </div>

      {/* Search */}
      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por nome, cidade ou CNPJ..." />
        </div>
      </div>

      {/* Table */}
      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-brass-500" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-divider">
              <thead>
                <tr className="bg-navy-800/50 border-b border-steel-600/20">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Posto</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Tipo</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Combustíveis</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Localização</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Contato</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center">
                      <div className="flex flex-col items-center gap-3">
                        <div className="w-12 h-12 bg-navy-800 rounded-full flex items-center justify-center">
                          <Fuel size={20} className="text-steel-500" />
                        </div>
                        <p className="text-steel-500">{search ? 'Nenhum posto encontrado.' : 'Nenhum posto cadastrado. Clique em "Novo Posto" para começar.'}</p>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map((s) => (
                    <tr key={s.id} className="table-row-hover">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-accent-orange/10 flex items-center justify-center flex-shrink-0">
                            <MapPin size={15} className="text-accent-orange" />
                          </div>
                          <div>
                            <p className="font-medium text-fog-100">{s.name}</p>
                            {s.cnpj && <p className="text-xs text-steel-500">{s.cnpj}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge ${typeColor[s.supplier_type] ?? 'bg-navy-800 text-steel-400'}`}>
                          {SUPPLIER_TYPES[s.supplier_type] ?? s.supplier_type}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {(s.fuel_types ?? []).map((ft) => (
                            <span key={ft} className="px-1.5 py-0.5 bg-brass-500/15 text-brass-500 text-xs rounded font-medium">{ft}</span>
                          ))}
                          {(!s.fuel_types || s.fuel_types.length === 0) && <span className="text-steel-500">-</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-steel-400">
                        {s.address ? <p className="text-xs leading-tight">{s.address}</p> : null}
                        {s.city ? <p className="text-xs text-steel-500">{s.city}/{s.state ?? ''}</p> : <span className="text-steel-500">-</span>}
                      </td>
                      <td className="px-4 py-3 text-steel-400 text-xs">
                        {s.contact_name && <p>{s.contact_name}</p>}
                        {s.phone && <p>{s.phone}</p>}
                        {!s.contact_name && !s.phone && <span className="text-steel-500">-</span>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge ${s.status === 'ativo' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-navy-800 text-steel-400'}`}>
                          {s.status === 'ativo' ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openEdit(s)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"><Edit2 size={15} /></button>
                          <button onClick={() => handleDelete(s.id)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors"><Trash2 size={15} /></button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Posto' : 'Novo Posto de Combustível'} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="form-label">Nome *</label>
              <input value={form.name ?? ''} onChange={f('name')} className="form-input" placeholder="Ex: Posto Ipiranga Centro" />
            </div>
            <div>
              <label className="form-label">Tipo de Fornecedor</label>
              <select value={form.supplier_type ?? 'posto'} onChange={f('supplier_type')} className="form-select">
                {Object.entries(SUPPLIER_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">CNPJ</label>
              <input value={form.cnpj ?? ''} onChange={f('cnpj')} className="form-input" placeholder="00.000.000/0000-00" />
            </div>

            <div className="col-span-2">
              <label className="form-label">Combustíveis Disponíveis</label>
              <div className="flex flex-wrap gap-2 mt-1">
                {ALL_FUEL_TYPES.map((ft) => {
                  const active = (form.fuel_types ?? []).includes(ft);
                  return (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => toggleFuelType(ft)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium border-2 transition-all ${active ? 'border-brass-500 bg-brass-500/15 text-brass-500' : 'border-steel-600/25 text-steel-400 hover:border-steel-600/40'}`}
                    >
                      {ft}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="col-span-2">
              <label className="form-label">Endereço</label>
              <input value={form.address ?? ''} onChange={f('address')} className="form-input" placeholder="Rua, número, bairro" />
            </div>
            <div>
              <label className="form-label">Cidade</label>
              <input value={form.city ?? ''} onChange={f('city')} className="form-input" />
            </div>
            <div>
              <label className="form-label">UF</label>
              <input value={form.state ?? ''} onChange={f('state')} className="form-input" maxLength={2} placeholder="SP" />
            </div>
            <div>
              <label className="form-label">Telefone</label>
              <input value={form.phone ?? ''} onChange={f('phone')} className="form-input" placeholder="(00) 00000-0000" />
            </div>
            <div>
              <label className="form-label">Contato</label>
              <input value={form.contact_name ?? ''} onChange={f('contact_name')} className="form-input" />
            </div>
            <div>
              <label className="form-label">E-mail</label>
              <input value={form.email ?? ''} onChange={f('email')} className="form-input" type="email" />
            </div>
            <div>
              <label className="form-label">Status</label>
              <select value={form.status ?? 'ativo'} onChange={f('status')} className="form-select">
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="form-label">Observações</label>
              <textarea value={form.notes ?? ''} onChange={f('notes')} className="form-input min-h-[64px] resize-none" />
            </div>
          </div>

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
        title="Relatório de Postos de Combustível"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="postos-combustivel"
      />
    </div>
  );
}
