import { useEffect, useState } from 'react';
import { Edit2, Loader2, Plus, Search, UserCheck, UserX } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Profile, UserRole } from '../../types';
import Modal from '../../components/Modal';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../../lib/toast';

interface ProfileRow extends Profile {
  clients?: { razao_social: string } | null;
  credenciados?: { razao_social: string } | null;
}

const ROLE_LABELS: Record<UserRole, string> = {
  gestor: 'Gestor',
  cliente: 'Cliente',
  credenciado: 'Credenciado',
};

const EMPTY_CREATE = {
  email: '',
  password: '',
  full_name: '',
  role: 'cliente' as UserRole,
  client_id: '',
  credenciado_id: '',
  active: true,
};

export default function UsersPage() {
  const { user: currentUser } = useAuth();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [credenciados, setCredenciados] = useState<{ id: string; razao_social: string }[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProfileRow | null>(null);
  const [saving, setSaving] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');
  const [createError, setCreateError] = useState('');
  const [form, setForm] = useState({
    role: 'cliente' as UserRole,
    client_id: '',
    credenciado_id: '',
    active: true,
  });
  const [createForm, setCreateForm] = useState({ ...EMPTY_CREATE });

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

  function openCreate() {
    setCreateForm({ ...EMPTY_CREATE });
    setCreateError('');
    setCreateModalOpen(true);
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
      toast.warning('Você não pode desativar sua própria conta.');
      return;
    }
    const { error: e } = await supabase
      .from('profiles')
      .update({ active: !p.active, updated_at: new Date().toISOString() })
      .eq('id', p.id);
    if (e) {
      toast.error('Erro ao alterar status.');
      return;
    }
    toast.success(p.active ? 'Usuário desativado.' : 'Usuário ativado.');
    loadData();
  }

  async function handleCreate() {
    if (!createForm.full_name.trim()) {
      setCreateError('Nome completo é obrigatório.');
      return;
    }
    if (!createForm.email.trim()) {
      setCreateError('E-mail é obrigatório.');
      return;
    }
    if (createForm.password.length < 6) {
      setCreateError('Senha deve ter no mínimo 6 caracteres.');
      return;
    }
    if (createForm.role === 'cliente' && !createForm.client_id) {
      setCreateError('Selecione o cliente vinculado.');
      return;
    }
    if (createForm.role === 'credenciado' && !createForm.credenciado_id) {
      setCreateError('Selecione o credenciado vinculado.');
      return;
    }

    setCreating(true);
    setCreateError('');

    const { data, error: fnError } = await supabase.functions.invoke('create-user', {
      body: {
        email: createForm.email.trim(),
        password: createForm.password,
        full_name: createForm.full_name.trim(),
        role: createForm.role,
        client_id: createForm.role === 'cliente' ? createForm.client_id : null,
        credenciado_id: createForm.role === 'credenciado' ? createForm.credenciado_id : null,
        active: createForm.active,
      },
    });

    setCreating(false);

    const responseError =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: string }).error)
        : null;

    if (fnError) {
      setCreateError(responseError ?? fnError.message ?? 'Erro ao criar usuário.');
      return;
    }
    if (responseError) {
      setCreateError(responseError);
      return;
    }

    toast.success('Usuário criado com sucesso.');
    setCreateModalOpen(false);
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
    if (e) {
      setError('Erro ao salvar perfil.');
      return;
    }
    toast.success('Perfil atualizado.');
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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Usuários</h1>
          <p className="text-steel-400 text-sm mt-0.5">Gerencie perfis, vínculos e acesso ao sistema</p>
        </div>
        <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Usuário</button>
      </div>

      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por nome, e-mail ou perfil..." />
        </div>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-brass-500" /></div>
        ) : (
          <table className="w-full text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Usuário</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Perfil</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Vínculo</th>
                <th className="text-left px-5 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan={5} className="px-5 py-10 text-center text-steel-500">Nenhum usuário encontrado.</td></tr>
              ) : (
                filtered.map((p) => (
                  <tr key={p.id} className="table-row-hover">
                    <td className="px-5 py-3">
                      <p className="font-medium text-fog-100">{p.full_name}</p>
                      <p className="text-xs text-steel-400">{p.email}</p>
                    </td>
                    <td className="px-5 py-3">
                      <span className="badge bg-chart-5/10 text-cyan-300">{ROLE_LABELS[p.role]}</span>
                    </td>
                    <td className="px-5 py-3 text-steel-400 text-xs">{linkLabel(p)}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${p.active ? 'bg-emerald-500/15 text-emerald-400' : 'bg-signal-red-600/10 text-red-400'}`}>
                        {p.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => toggleActive(p)}
                          title={p.active ? 'Desativar' : 'Ativar'}
                          className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-amber-400 transition-colors"
                        >
                          {p.active ? <UserX size={15} /> : <UserCheck size={15} />}
                        </button>
                        <button onClick={() => openEdit(p)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors">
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

      <Modal open={createModalOpen} onClose={() => setCreateModalOpen(false)} title="Novo Usuário" size="md">
        <div className="space-y-4">
          <div>
            <label className="form-label">Nome completo *</label>
            <input value={createForm.full_name} onChange={(e) => setCreateForm((p) => ({ ...p, full_name: e.target.value }))} className="form-input" placeholder="Nome do usuário" />
          </div>
          <div>
            <label className="form-label">E-mail *</label>
            <input type="email" value={createForm.email} onChange={(e) => setCreateForm((p) => ({ ...p, email: e.target.value }))} className="form-input" placeholder="usuario@empresa.com" />
          </div>
          <div>
            <label className="form-label">Senha inicial *</label>
            <input type="password" value={createForm.password} onChange={(e) => setCreateForm((p) => ({ ...p, password: e.target.value }))} className="form-input" placeholder="Mínimo 6 caracteres" minLength={6} />
          </div>
          <div>
            <label className="form-label">Perfil (Role) *</label>
            <select
              value={createForm.role}
              onChange={(e) => setCreateForm((p) => ({ ...p, role: e.target.value as UserRole, client_id: '', credenciado_id: '' }))}
              className="form-select"
            >
              <option value="gestor">Gestor</option>
              <option value="cliente">Cliente</option>
              <option value="credenciado">Credenciado</option>
            </select>
          </div>
          {createForm.role === 'cliente' && (
            <div>
              <label className="form-label">Cliente vinculado *</label>
              <select value={createForm.client_id} onChange={(e) => setCreateForm((p) => ({ ...p, client_id: e.target.value }))} className="form-select">
                <option value="">Selecione...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
              </select>
            </div>
          )}
          {createForm.role === 'credenciado' && (
            <div>
              <label className="form-label">Credenciado vinculado *</label>
              <select value={createForm.credenciado_id} onChange={(e) => setCreateForm((p) => ({ ...p, credenciado_id: e.target.value }))} className="form-select">
                <option value="">Selecione...</option>
                {credenciados.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
              </select>
            </div>
          )}
          <div className="flex items-center gap-3">
            <input
              type="checkbox"
              id="create-active"
              checked={createForm.active}
              onChange={(e) => setCreateForm((p) => ({ ...p, active: e.target.checked }))}
              className="rounded border-steel-600/30"
            />
            <label htmlFor="create-active" className="text-sm text-fog-200">Conta ativa (pode acessar o sistema)</label>
          </div>
          {createError && <p className="form-error">{createError}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setCreateModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleCreate} disabled={creating} className="btn-primary">
              {creating ? <><Loader2 size={15} className="animate-spin" /> Criando...</> : 'Criar Usuário'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Editar Usuário" size="md">
        {editing && (
          <div className="space-y-4">
            <div className="p-3 bg-navy-800/50 rounded-lg">
              <p className="font-medium text-fog-100">{editing.full_name}</p>
              <p className="text-sm text-steel-400">{editing.email}</p>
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
                className="rounded border-steel-600/30"
              />
              <label htmlFor="active" className="text-sm text-fog-200">Conta ativa (pode acessar o sistema)</label>
            </div>
            {error && <p className="form-error">{error}</p>}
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
