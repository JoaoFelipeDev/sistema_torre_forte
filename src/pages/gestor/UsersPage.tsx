import { useEffect, useState } from 'react';
import { Edit2, Loader2, Search, UserCheck, UserX } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Profile, UserRole } from '../../types';
import Modal from '../../components/Modal';
import { useAuth } from '../../contexts/AuthContext';

interface ProfileRow extends Profile {
  clients?: { razao_social: string } | null;
  credenciados?: { razao_social: string } | null;
}

const ROLE_LABELS: Record<UserRole, string> = {
  gestor: 'Gestor',
  cliente: 'Cliente',
  credenciado: 'Credenciado',
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [credenciados, setCredenciados] = useState<{ id: string; razao_social: string }[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProfileRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    role: 'cliente' as UserRole,
    client_id: '',
    credenciado_id: '',
    active: true,
  });

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [p, c, cr] = await Promise.all([
      supabase.from('profiles').select('*, clients(razao_social), credenciados(razao_social)').order('full_name'),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
      supabase.from('credenciados').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
    ]);
    setProfiles(p.data as ProfileRow[] ?? []);
    setClients(c.data as ClientSummary[] ?? []);
    setCredenciados(cr.data ?? []);
    setLoading(false);
  }

  function openEdit(p: ProfileRow) {
    setEditing(p);
    setForm({
      role: p.role,
      client_id: p.client_id ?? '',
      credenciado_id: p.credenciado_id ?? '',
      active: p.active,
    });
    setError('');
    setModalOpen(true);
  }

  async function toggleActive(p: ProfileRow) {
    if (p.id === currentUser?.id && p.active) {
      alert('Você não pode desativar sua própria conta.');
      return;
    }
    const { error: e } = await supabase
      .from('profiles')
      .update({ active: !p.active, updated_at: new Date().toISOString() })
      .eq('id', p.id);
    if (e) { alert('Erro ao alterar status.'); return; }
    loadData();
  }

  async function handleSave() {
    if (!editing) return;
    if (form.role === 'cliente' && !form.client_id) {
      setError('Selecione o cliente vinculado.');
      return;
    }
    if (form.role === 'credenciado' && !form.credenciado_id) {
      setError('Selecione o credenciado vinculado.');
      return;
    }
    if (editing.id === currentUser?.id && !form.active) {
      setError('Você não pode desativar sua própria conta.');
      return;
    }

    setSaving(true);
    setError('');

    const payload = {
      role: form.role,
      client_id: form.role === 'cliente' ? form.client_id : null,
      credenciado_id: form.role === 'credenciado' ? form.credenciado_id : null,
      active: form.active,
      updated_at: new Date().toISOString(),
    };

    const { error: e } = await supabase.from('profiles').update(payload).eq('id', editing.id);
    setSaving(false);
    if (e) { setError('Erro ao salvar perfil.'); return; }
    setModalOpen(false);
    loadData();
  }

  const filtered = profiles.filter(
    (p) =>
      p.full_name.toLowerCase().includes(search.toLowerCase()) ||
      p.email.toLowerCase().includes(search.toLowerCase()) ||
      ROLE_LABELS[p.role].toLowerCase().includes(search.toLowerCase())
  );

  function linkLabel(p: ProfileRow) {
    if (p.role === 'cliente') return p.clients?.razao_social ?? '—';
    if (p.role === 'credenciado') return p.credenciados?.razao_social ?? '—';
    return '—';
  }

  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Usuários</h1>
        <p className="text-gray-500 text-sm mt-0.5">Gerencie perfis, vínculos e acesso ao sistema</p>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por nome, e-mail ou perfil..." />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-blue-600" /></div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-100">
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Usuário</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Perfil</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Vínculo</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-400">Nenhum usuário encontrado.</td></tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="table-row-hover">
                    <td className="px-5 py-3">
                      <p className="font-medium text-gray-900">{p.full_name}</p>
                      <p className="text-xs text-gray-500">{p.email}</p>
                    </td>
                    <td className="px-5 py-3">
                      <span className="badge bg-blue-50 text-blue-700">{ROLE_LABELS[p.role]}</span>
                    </td>
                    <td className="px-5 py-3 text-gray-600 text-xs">{linkLabel(p)}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${p.active ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>
                        {p.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => toggleActive(p)}
                          title={p.active ? 'Desativar' : 'Ativar'}
                          className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-amber-600 transition-colors"
                        >
                          {p.active ? <UserX size={15} /> : <UserCheck size={15} />}
                        </button>
                        <button onClick={() => openEdit(p)} className="p-1.5 rounded hover:bg-gray-100 text-gray-500 hover:text-blue-600 transition-colors">
                          <Edit2 size={15} />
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Editar Usuário" size="md">
        {editing && (
          <div className="space-y-4">
            <div className="p-3 bg-gray-50 rounded-lg">
              <p className="font-medium text-gray-900">{editing.full_name}</p>
              <p className="text-sm text-gray-500">{editing.email}</p>
            </div>
            <div>
              <label className="form-label">Perfil (Role)</label>
              <select
                value={form.role}
                onChange={(e) => setForm((prev) => ({ ...prev, role: e.target.value as UserRole, client_id: '', credenciado_id: '' }))}
                className="form-select"
              >
                <option value="gestor">Gestor</option>
                <option value="cliente">Cliente</option>
                <option value="credenciado">Credenciado</option>
              </select>
            </div>
            {form.role === 'cliente' && (
              <div>
                <label className="form-label">Cliente vinculado *</label>
                <select value={form.client_id} onChange={(e) => setForm((prev) => ({ ...prev, client_id: e.target.value }))} className="form-select">
                  <option value="">Selecione...</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
                </select>
              </div>
            )}
            {form.role === 'credenciado' && (
              <div>
                <label className="form-label">Credenciado vinculado *</label>
                <select value={form.credenciado_id} onChange={(e) => setForm((prev) => ({ ...prev, credenciado_id: e.target.value }))} className="form-select">
                  <option value="">Selecione...</option>
                  {credenciados.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
                </select>
              </div>
            )}
            <div className="flex items-center gap-3">
              <input
                type="checkbox"
                id="active"
                checked={form.active}
                onChange={(e) => setForm((prev) => ({ ...prev, active: e.target.checked }))}
                className="rounded border-gray-300"
              />
              <label htmlFor="active" className="text-sm text-gray-700">Conta ativa (pode acessar o sistema)</label>
            </div>
            {error && <p className="text-red-600 text-sm bg-red-50 px-3 py-2 rounded-lg">{error}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
              <button onClick={handleSave} disabled={saving} className="btn-primary">
                {saving ? <><Loader2 size={15} className="animate-spin" /> Salvando...</> : 'Salvar'}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
