import { useEffect, useMemo, useState } from 'react';
import { Edit2, Loader2, Plus, Search, Trash2, UserCheck, UserX, X } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Profile, UserRole } from '../../types';
import Modal from '../../components/Modal';
import { useConfirm } from '../../components/ConfirmDialog';
import { useAuth } from '../../contexts/AuthContext';
import { toast } from '../../lib/toast';
import HorizontalScrollArea from '../../components/ui/HorizontalScrollArea';

interface ProfileRow extends Profile {
  clients?: { razao_social: string } | null;
  credenciados?: { razao_social: string } | null;
}

const ROLE_LABELS: Record<UserRole, string> = {
  gestor: 'Gestor',
  cliente: 'Cliente',
  credenciado: 'Credenciado',
};

/** Contraste legível no tema claro */
const ROLE_BADGE: Record<UserRole, string> = {
  gestor: 'bg-brass-500/15 text-brass-500',
  cliente: 'bg-steel-500/15 text-steel-400',
  credenciado: 'bg-accent-orange/15 text-accent-orange',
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
  const { confirm } = useConfirm();
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [credenciados, setCredenciados] = useState<{ id: string; razao_social: string }[]>([]);
  const [search, setSearch] = useState('');
  const [filterRole, setFilterRole] = useState<'all' | UserRole>('all');
  const [filterLink, setFilterLink] = useState('all'); // client:<id> | credenciado:<id> | all
  const [filterStatus, setFilterStatus] = useState<'all' | 'ativo' | 'inativo'>('all');
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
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

  function translateAuthError(msg: string): string {
    const m = msg.toLowerCase();
    if (m.includes('invalid format') || m.includes('unable to validate email')) return 'E-mail inválido. Verifique o formato (ex.: nome@dominio.com.br).';
    if (m.includes('already registered') || m.includes('already been registered') || m.includes('already exists')) return 'Já existe um usuário cadastrado com este e-mail.';
    if (m.includes('password should be at least')) return 'Senha deve ter no mínimo 6 caracteres.';
    return msg;
  }

  async function edgeFunctionErrorMessage(fnError: unknown): Promise<string | null> {
    const ctx = (fnError as { context?: unknown } | null)?.context;
    if (ctx instanceof Response) {
      try {
        const body = (await ctx.clone().json()) as { error?: string; msg?: string; message?: string };
        const raw = body?.error ?? body?.msg ?? body?.message;
        if (raw) return translateAuthError(String(raw));
      } catch {
        // corpo não-JSON; usa mensagem genérica
      }
    }
    return null;
  }

  async function handleDelete(p: ProfileRow) {
    if (p.id === currentUser?.id) {
      toast.warning('Você não pode excluir a própria conta.');
      return;
    }

    const ok = await confirm({
      title: 'Excluir usuário',
      description: `Excluir permanentemente "${p.full_name}" (${p.email})? O acesso será removido e a ação não pode ser desfeita. Prefira desativar se quiser apenas bloquear o login.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;

    setDeletingId(p.id);
    const { data, error: fnError } = await supabase.functions.invoke('delete-user', {
      body: { user_id: p.id },
    });
    setDeletingId(null);

    const responseError =
      data && typeof data === 'object' && 'error' in data
        ? String((data as { error: string }).error)
        : null;

    if (fnError) {
      const detailed = responseError ?? (await edgeFunctionErrorMessage(fnError));
      toast.error(detailed ?? fnError.message ?? 'Erro ao excluir usuário.');
      return;
    }
    if (responseError) {
      toast.error(responseError);
      return;
    }

    toast.success('Usuário excluído.');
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
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(createForm.email.trim())) {
      setCreateError('E-mail inválido. Verifique o formato (ex.: nome@dominio.com.br).');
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
      const detailed = responseError ?? (await edgeFunctionErrorMessage(fnError));
      setCreateError(detailed ?? fnError.message ?? 'Erro ao criar usuário.');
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

  function linkLabel(p: ProfileRow) {
    if (p.role === 'cliente') return p.clients?.razao_social ?? '—';
    if (p.role === 'credenciado') return p.credenciados?.razao_social ?? '—';
    return '—';
  }

  const linkOptions = useMemo(() => {
    const opts: { value: string; label: string; group: string }[] = [];
    clients.forEach((c) => {
      opts.push({ value: `client:${c.id}`, label: c.razao_social, group: 'Clientes' });
    });
    credenciados.forEach((c) => {
      opts.push({ value: `credenciado:${c.id}`, label: c.razao_social, group: 'Credenciados' });
    });
    return opts.sort((a, b) => a.label.localeCompare(b.label, 'pt-BR'));
  }, [clients, credenciados]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return profiles.filter((p) => {
      if (filterRole !== 'all' && p.role !== filterRole) return false;
      if (filterStatus === 'ativo' && !p.active) return false;
      if (filterStatus === 'inativo' && p.active) return false;
      if (filterLink !== 'all') {
        if (filterLink.startsWith('client:') && p.client_id !== filterLink.slice('client:'.length)) return false;
        if (filterLink.startsWith('credenciado:') && p.credenciado_id !== filterLink.slice('credenciado:'.length)) return false;
      }
      if (!q) return true;
      const haystack = [
        p.full_name,
        p.email,
        ROLE_LABELS[p.role],
        linkLabel(p),
      ].join(' ').toLowerCase();
      return haystack.includes(q);
    });
  }, [profiles, search, filterRole, filterLink, filterStatus]);

  const hasAdvancedFilters = filterRole !== 'all' || filterLink !== 'all' || filterStatus !== 'all';

  function clearFilters() {
    setSearch('');
    setFilterRole('all');
    setFilterLink('all');
    setFilterStatus('all');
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

      <div className="card p-4 space-y-3" data-testid="users-filters">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9"
            placeholder="Buscar por nome, e-mail, perfil ou vínculo..."
            autoComplete="off"
          />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="text-[10px] uppercase tracking-wider text-steel-500 mb-1 block">Perfil</label>
            <select
              value={filterRole}
              onChange={(e) => setFilterRole(e.target.value as 'all' | UserRole)}
              className="form-select text-sm py-2"
              data-testid="users-filter-role"
            >
              <option value="all">Todos os perfis</option>
              <option value="gestor">Gestor</option>
              <option value="cliente">Cliente</option>
              <option value="credenciado">Credenciado</option>
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="text-[10px] uppercase tracking-wider text-steel-500 mb-1 block">Vínculo</label>
            <select
              value={filterLink}
              onChange={(e) => setFilterLink(e.target.value)}
              className="form-select text-sm py-2"
              data-testid="users-filter-link"
            >
              <option value="all">Todos os vínculos</option>
              <optgroup label="Clientes">
                {linkOptions.filter((o) => o.group === 'Clientes').map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </optgroup>
              <optgroup label="Credenciados">
                {linkOptions.filter((o) => o.group === 'Credenciados').map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </optgroup>
            </select>
          </div>
          <div>
            <label className="text-[10px] uppercase tracking-wider text-steel-500 mb-1 block">Status</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as 'all' | 'ativo' | 'inativo')}
              className="form-select text-sm py-2"
              data-testid="users-filter-status"
            >
              <option value="all">Todos</option>
              <option value="ativo">Ativo</option>
              <option value="inativo">Inativo</option>
            </select>
          </div>
          <div className="flex items-end">
            {(hasAdvancedFilters || search) && (
              <button
                type="button"
                onClick={clearFilters}
                className="btn-secondary text-xs w-full justify-center"
              >
                <X size={14} /> Limpar filtros
              </button>
            )}
          </div>
        </div>
        <p className="text-xs text-steel-500">
          {filtered.length} usuário{filtered.length !== 1 ? 's' : ''}
          {hasAdvancedFilters || search ? ' com os filtros atuais' : ''}
        </p>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-brass-500" /></div>
        ) : (
          <HorizontalScrollArea>
          <table className="w-full min-w-[720px] text-sm table-divider">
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
                      <span className={`badge ${ROLE_BADGE[p.role]}`}>{ROLE_LABELS[p.role]}</span>
                    </td>
                    <td className="px-5 py-3 text-ink text-xs font-medium">{linkLabel(p)}</td>
                    <td className="px-5 py-3">
                      <span className={`badge ${p.active ? 'bg-signal-green-600/15 text-signal-green-600' : 'bg-signal-red-600/10 text-signal-red-600'}`}>
                        {p.active ? 'Ativo' : 'Inativo'}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => toggleActive(p)}
                          title={p.active ? 'Desativar' : 'Ativar'}
                          className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-accent-orange transition-colors"
                          data-testid="users-toggle-active"
                        >
                          {p.active ? <UserX size={15} /> : <UserCheck size={15} />}
                        </button>
                        <button
                          onClick={() => openEdit(p)}
                          title="Editar"
                          className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"
                          data-testid="users-edit"
                        >
                          <Edit2 size={15} />
                        </button>
                        <button
                          onClick={() => void handleDelete(p)}
                          title="Excluir"
                          disabled={deletingId === p.id || p.id === currentUser?.id}
                          className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          data-testid="users-delete"
                        >
                          {deletingId === p.id ? <Loader2 size={15} className="animate-spin" /> : <Trash2 size={15} />}
                        </button>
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
