import { useEffect, useState } from 'react';
import { Download, Edit2, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Client } from '../../types';
import Modal from '../../components/Modal';
import ClientAttachmentsPanel from '../../components/clients/ClientAttachmentsPanel';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import CnpjLookupField from '../../components/CnpjLookupField';
import type { CnpjCompany } from '../../lib/cnpj';

const EMPTY_CLIENT: Omit<Client, 'id' | 'created_at'> = {
  razao_social: '', cnpj: '', email: '', phone: '', address: '', city: '', state: '', contact_name: '', status: 'ativo', notes: '',
};

export default function ClientsPage() {
  const { confirm } = useConfirm();
  const [clients, setClients] = useState<Client[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState({ ...EMPTY_CLIENT });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => { loadClients(); }, []);

  async function loadClients() {
    setLoading(true);
    const { data } = await supabase.from('clients').select('*').order('razao_social');
    setClients(data ?? []);
    setLoading(false);
  }

  function openCreate() { setEditing(null); setForm({ ...EMPTY_CLIENT }); setError(''); setModalOpen(true); }
  function openEdit(c: Client) { setEditing(c); setForm({ razao_social: c.razao_social, cnpj: c.cnpj ?? '', email: c.email ?? '', phone: c.phone ?? '', address: c.address ?? '', city: c.city ?? '', state: c.state ?? '', contact_name: c.contact_name ?? '', status: c.status, notes: c.notes ?? '' }); setError(''); setModalOpen(true); }

  async function handleSave() {
    if (!form.razao_social.trim()) { setError('Razão social é obrigatória.'); return; }
    setSaving(true);
    setError('');

    if (editing) {
      const { error: e } = await supabase.from('clients').update({ ...form, updated_at: new Date().toISOString() }).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar cliente.'); setSaving(false); return; }
      toast.success('Cliente atualizado.');
    } else {
      const { data, error: e } = await supabase.from('clients').insert(form).select('*').single();
      if (e) { setError('Erro ao criar cliente.'); setSaving(false); return; }
      setEditing(data as Client);
      setForm({
        razao_social: data.razao_social,
        cnpj: data.cnpj ?? '',
        email: data.email ?? '',
        phone: data.phone ?? '',
        address: data.address ?? '',
        city: data.city ?? '',
        state: data.state ?? '',
        contact_name: data.contact_name ?? '',
        status: data.status,
        notes: data.notes ?? '',
      });
      toast.success('Cliente criado. Anexe os documentos de cadastro abaixo.');
      setSaving(false);
      loadClients();
      return;
    }
    setSaving(false);
    setModalOpen(false);
    loadClients();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir cliente',
      description: 'Deseja realmente excluir este cliente? Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('clients').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'cliente'));
      return;
    }
    toast.success('Cliente excluído.');
    loadClients();
  }

  const filtered = clients.filter((c) =>
    c.razao_social.toLowerCase().includes(search.toLowerCase()) ||
    (c.cnpj ?? '').includes(search) ||
    (c.email ?? '').toLowerCase().includes(search.toLowerCase())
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
    { key: 'cnpj', label: 'CNPJ' },
    { key: 'email', label: 'E-mail' },
    { key: 'phone', label: 'Telefone' },
    { key: 'contact_name', label: 'Contato' },
    { key: 'city', label: 'Cidade' },
    { key: 'state', label: 'UF' },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((c) => ({
    razao_social: c.razao_social,
    cnpj: c.cnpj ?? '-',
    email: c.email ?? '-',
    phone: c.phone ?? '-',
    contact_name: c.contact_name ?? '-',
    city: c.city ?? '-',
    state: c.state ?? '-',
    status: c.status === 'ativo' ? 'Ativo' : 'Inativo',
  }));

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Clientes</h1>
          <p className="text-steel-400 text-sm mt-0.5">Empresas contratantes cadastradas</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary">
            <Plus size={16} /> Novo Cliente
          </button>
        </div>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            type="text"
            placeholder="Buscar por razão social, CNPJ ou e-mail..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9"
          />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <Loader2 size={24} className="animate-spin text-brass-500" />
          </div>
        ) : (
          <table className="w-full text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase tracking-wide">Razão Social</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase tracking-wide">CNPJ</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase tracking-wide">Contato</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase tracking-wide">Cidade/UF</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase tracking-wide">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-steel-500">
                  {search ? 'Nenhum cliente encontrado para sua busca.' : 'Nenhum cliente cadastrado ainda.'}
                </td></tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="table-row-hover">
                    <td className="px-5 py-3 font-medium text-fog-100">{c.razao_social}</td>
                    <td className="px-5 py-3 text-steel-400 font-mono text-xs">{c.cnpj || '-'}</td>
                    <td className="px-5 py-3 text-steel-400">{c.contact_name || c.email || '-'}</td>
                    <td className="px-5 py-3 text-steel-400">{c.city ? `${c.city}/${c.state}` : '-'}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${c.status === 'ativo' ? 'bg-emerald-500/15 text-emerald-400' : 'bg-navy-800 text-steel-400'}`}>
                        {c.status === 'ativo' ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(c)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors">
                          <Edit2 size={15} />
                        </button>
                        <button onClick={() => handleDelete(c.id)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors">
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Cliente' : 'Novo Cliente'} size={editing ? 'xl' : 'lg'}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="form-label">Razão Social *</label>
              <input value={form.razao_social} onChange={f('razao_social')} className="form-input" placeholder="Nome da empresa" />
            </div>
            <div className="col-span-2">
              <CnpjLookupField
                value={form.cnpj}
                onChange={(cnpj) => setForm((prev) => ({ ...prev, cnpj }))}
                onFound={applyCnpjCompany}
              />
            </div>
            <div>
              <label className="form-label">Status</label>
              <select value={form.status} onChange={f('status')} className="form-select">
                <option value="ativo">Ativo</option>
                <option value="inativo">Inativo</option>
              </select>
            </div>
            <div>
              <label className="form-label">E-mail</label>
              <input value={form.email} onChange={f('email')} className="form-input" type="email" placeholder="contato@empresa.com" />
            </div>
            <div>
              <label className="form-label">Telefone</label>
              <input value={form.phone} onChange={f('phone')} className="form-input" placeholder="(00) 00000-0000" />
            </div>
            <div>
              <label className="form-label">Nome do Contato</label>
              <input value={form.contact_name} onChange={f('contact_name')} className="form-input" placeholder="Responsável" />
            </div>
            <div>
              <label className="form-label">Cidade</label>
              <input value={form.city} onChange={f('city')} className="form-input" placeholder="Cidade" />
            </div>
            <div>
              <label className="form-label">UF</label>
              <input value={form.state} onChange={f('state')} className="form-input" placeholder="SP" maxLength={2} />
            </div>
            <div className="col-span-2">
              <label className="form-label">Endereço</label>
              <input value={form.address} onChange={f('address')} className="form-input" placeholder="Rua, número, bairro" />
            </div>
            <div className="col-span-2">
              <label className="form-label">Observações</label>
              <textarea value={form.notes} onChange={f('notes')} className="form-input min-h-[80px] resize-none" placeholder="Informações adicionais..." />
            </div>
          </div>

          {editing && (
            <div className="border-t border-steel-600/20 pt-4">
              <ClientAttachmentsPanel clientId={editing.id} canUpload canDelete />
            </div>
          )}
          {!editing && (
            <p className="text-xs text-steel-500 bg-navy-800/40 rounded-lg px-3 py-2">
              Salve o cliente para arquivar documentos de cadastro (contrato, CNPJ, certidões, alvará, CNH, etc.).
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
        title="Relatório de Clientes"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={search ? { Busca: search } : {}}
        filename="clientes"
      />
    </div>
  );
}
