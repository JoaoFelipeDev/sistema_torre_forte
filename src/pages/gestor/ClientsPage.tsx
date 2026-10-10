import { useEffect, useState } from 'react';
import { Download, Edit2, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Client } from '../../types';
import { fetchRegisteredLeadCities, normalizeUf } from '../../lib/prospeccao-audience';
import Modal from '../../components/Modal';
import ClientAttachmentsPanel from '../../components/clients/ClientAttachmentsPanel';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import CnpjLookupField from '../../components/CnpjLookupField';
import type { CnpjCompany } from '../../lib/cnpj';
import { brDateToIso } from '../../lib/cnpj';
import HorizontalScrollArea from '../../components/ui/HorizontalScrollArea';

const EMPTY_CLIENT: Omit<Client, 'id' | 'created_at'> = {
  razao_social: '',
  cnpj: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  contact_name: '',
  status: 'ativo',
  notes: '',
  see_nearby_credenciados: false,
  nearby_radius_km: 30,
  nearby_cities: [],
  nome_fantasia: '',
  porte: '',
  natureza_juridica: '',
  cnae_principal: '',
  cnaes_secundarios: '',
  cep: '',
  opening_date: '',
  situacao_cadastral: '',
  situacao_cadastral_data: '',
  situacao_cadastral_motivo: '',
  situacao_especial: '',
  situacao_especial_data: '',
  ente_federativo_responsavel: '',
};

function clientToForm(c: Client): Omit<Client, 'id' | 'created_at'> {
  return {
    razao_social: c.razao_social,
    cnpj: c.cnpj ?? '',
    email: c.email ?? '',
    phone: c.phone ?? '',
    address: c.address ?? '',
    city: c.city ?? '',
    state: c.state ?? '',
    contact_name: c.contact_name ?? '',
    status: c.status,
    notes: c.notes ?? '',
    see_nearby_credenciados: c.see_nearby_credenciados === true,
    nearby_radius_km: c.nearby_radius_km ?? 30,
    nearby_cities: c.nearby_cities ?? [],
    nome_fantasia: c.nome_fantasia ?? '',
    porte: c.porte ?? '',
    natureza_juridica: c.natureza_juridica ?? '',
    cnae_principal: c.cnae_principal ?? '',
    cnaes_secundarios: c.cnaes_secundarios ?? '',
    cep: c.cep ?? '',
    opening_date: c.opening_date ?? '',
    situacao_cadastral: c.situacao_cadastral ?? '',
    situacao_cadastral_data: c.situacao_cadastral_data ?? '',
    situacao_cadastral_motivo: c.situacao_cadastral_motivo ?? '',
    situacao_especial: c.situacao_especial ?? '',
    situacao_especial_data: c.situacao_especial_data ?? '',
    ente_federativo_responsavel: c.ente_federativo_responsavel ?? '',
  };
}

const DATE_FIELDS = ['opening_date', 'situacao_cadastral_data', 'situacao_especial_data'] as const;

/** Postgres rejeita "" em colunas date — envia null quando vazio. */
function payloadFromForm(form: Omit<Client, 'id' | 'created_at'>) {
  const payload: Record<string, unknown> = { ...form };
  for (const key of DATE_FIELDS) {
    const value = payload[key];
    if (value === '' || value == null) payload[key] = null;
  }
  for (const [key, value] of Object.entries(payload)) {
    if (value === '') payload[key] = null;
  }
  return payload;
}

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
  const [cityOptions, setCityOptions] = useState<Array<{ city: string; n: number }>>([]);
  const [citySearch, setCitySearch] = useState('');

  useEffect(() => { loadClients(); }, []);

  useEffect(() => {
    if (!modalOpen || !form.see_nearby_credenciados) return;
    const uf = normalizeUf(form.state);
    void fetchRegisteredLeadCities(uf ? [uf] : []).then(setCityOptions).catch(() => setCityOptions([]));
  }, [modalOpen, form.see_nearby_credenciados, form.state]);

  async function loadClients() {
    setLoading(true);
    const { data } = await supabase.from('clients').select('*').order('razao_social');
    setClients(data ?? []);
    setLoading(false);
  }

  function openCreate() { setEditing(null); setForm({ ...EMPTY_CLIENT }); setError(''); setModalOpen(true); }
  function openEdit(c: Client) { setEditing(c); setForm(clientToForm(c)); setError(''); setModalOpen(true); }

  async function handleSave() {
    if (!form.razao_social.trim()) { setError('Razão social é obrigatória.'); return; }
    setSaving(true);
    setError('');

    const payload = payloadFromForm(form);

    if (editing) {
      const { error: e } = await supabase
        .from('clients')
        .update({ ...payload, updated_at: new Date().toISOString() })
        .eq('id', editing.id);
      if (e) { setError(e.message || 'Erro ao atualizar cliente.'); setSaving(false); return; }
      toast.success('Cliente atualizado.');
    } else {
      const { data, error: e } = await supabase.from('clients').insert(payload).select('*').single();
      if (e) { setError(e.message || 'Erro ao criar cliente.'); setSaving(false); return; }
      setEditing(data as Client);
      setForm(clientToForm(data as Client));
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
      nome_fantasia: company.nomeFantasia || prev.nome_fantasia,
      email: company.email || prev.email,
      phone: company.phone || prev.phone,
      address: company.address || prev.address,
      city: company.city || prev.city,
      state: company.state || prev.state,
      cep: company.cep || prev.cep,
      contact_name: prev.contact_name || company.contactName,
      porte: company.porte || prev.porte,
      natureza_juridica: company.naturezaJuridica || prev.natureza_juridica,
      cnae_principal: company.cnaePrincipal || prev.cnae_principal,
      cnaes_secundarios: company.cnaesSecundarios || prev.cnaes_secundarios,
      opening_date: company.openingDate ? brDateToIso(company.openingDate) || prev.opening_date : prev.opening_date,
      situacao_cadastral: company.situacaoCadastral || prev.situacao_cadastral,
      situacao_cadastral_data: company.situacaoCadastralData ? brDateToIso(company.situacaoCadastralData) || prev.situacao_cadastral_data : prev.situacao_cadastral_data,
      situacao_cadastral_motivo: company.situacaoCadastralMotivo || prev.situacao_cadastral_motivo,
      situacao_especial: company.situacaoEspecial || prev.situacao_especial,
      situacao_especial_data: company.situacaoEspecialData ? brDateToIso(company.situacaoEspecialData) || prev.situacao_especial_data : prev.situacao_especial_data,
      ente_federativo_responsavel: company.enteFederativoResponsavel || prev.ente_federativo_responsavel,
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
          <HorizontalScrollArea>
          <table className="w-full min-w-[800px] text-sm table-divider">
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
          </HorizontalScrollArea>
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
                value={form.cnpj ?? ''}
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
              <label className="text-sm text-ink flex items-center gap-2">
                <input
                  type="checkbox"
                  data-testid="client-see-nearby-credenciados"
                  checked={form.see_nearby_credenciados === true}
                  onChange={(e) => setForm((prev) => ({ ...prev, see_nearby_credenciados: e.target.checked }))}
                />
                Cliente pode ver oficinas da região no mapa ao abrir chamado
              </label>
              <p className="text-[11px] text-ink-muted mt-1">
                Mostra a rede Torre Forte e as oficinas da planilha. O cliente liga no WhatsApp e indica quem deve orçar.
              </p>
            </div>
            {form.see_nearby_credenciados && (
              <div className="col-span-2 space-y-2 rounded-lg border border-steel-600/20 p-3">
                <div>
                  <label className="form-label">Raio em km (quando houver GPS ou lat/lng)</label>
                  <input
                    type="number"
                    min={5}
                    max={150}
                    value={form.nearby_radius_km ?? 30}
                    onChange={(e) => setForm((prev) => ({ ...prev, nearby_radius_km: Number(e.target.value) || 30 }))}
                    className="form-input max-w-[140px]"
                  />
                </div>
                <p className="text-[11px] text-ink-muted">
                  Marque as cidades da região (ex.: Itaguaí, Mangaratiba, Seropédica, Campo Grande). Sem isso, vale só a cidade do cadastro.
                </p>
                <input
                  value={citySearch}
                  onChange={(e) => setCitySearch(e.target.value)}
                  className="form-input"
                  placeholder="Buscar cidade da planilha..."
                />
                <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                  {(form.nearby_cities ?? []).map((city) => (
                    <button
                      key={city}
                      type="button"
                      className="text-[11px] px-2 py-1 rounded-full bg-brass-500/15 text-brass-500 border border-brass-500/30"
                      onClick={() => setForm((prev) => ({
                        ...prev,
                        nearby_cities: (prev.nearby_cities ?? []).filter((item) => item !== city),
                      }))}
                    >
                      {city} ×
                    </button>
                  ))}
                  {cityOptions
                    .filter((opt) => {
                      const selected = (form.nearby_cities ?? []).some((item) => item.toLowerCase() === opt.city.toLowerCase());
                      if (selected) return false;
                      if (!citySearch.trim()) return opt.n > 0;
                      return opt.city.toLowerCase().includes(citySearch.trim().toLowerCase());
                    })
                    .slice(0, 24)
                    .map((opt) => (
                      <button
                        key={opt.city}
                        type="button"
                        className="text-[11px] px-2 py-1 rounded-full border border-steel-600/30 text-ink"
                        onClick={() => setForm((prev) => ({
                          ...prev,
                          nearby_cities: [...(prev.nearby_cities ?? []), opt.city],
                        }))}
                      >
                        {opt.city} ({opt.n})
                      </button>
                    ))}
                </div>
              </div>
            )}
            <div>
              <label className="form-label">CEP</label>
              <input value={form.cep ?? ''} onChange={f('cep')} className="form-input" placeholder="00000-000" />
            </div>
            <div>
              <label className="form-label">Nome Fantasia</label>
              <input value={form.nome_fantasia ?? ''} onChange={f('nome_fantasia')} className="form-input" placeholder="Nome de fantasia" />
            </div>
          </div>

          <details className="rounded-lg border border-steel-600/20 bg-navy-800/20">
            <summary className="px-4 py-3 cursor-pointer text-sm font-semibold text-steel-400 select-none">
              Dados da Receita Federal (Cartão CNPJ)
            </summary>
            <div className="px-4 pb-4 grid grid-cols-2 gap-4 border-t border-steel-600/15 pt-4">
              <div>
                <label className="form-label">Porte</label>
                <input value={form.porte ?? ''} onChange={f('porte')} className="form-input" placeholder="Ex.: DEMAIS" />
              </div>
              <div>
                <label className="form-label">Data de Abertura</label>
                <input type="date" value={form.opening_date ?? ''} onChange={f('opening_date')} className="form-input" />
              </div>
              <div className="col-span-2">
                <label className="form-label">Natureza Jurídica</label>
                <input value={form.natureza_juridica ?? ''} onChange={f('natureza_juridica')} className="form-input" placeholder="205-4 - Sociedade Anônima Fechada" />
              </div>
              <div className="col-span-2">
                <label className="form-label">Atividade Econômica Principal (CNAE)</label>
                <input value={form.cnae_principal ?? ''} onChange={f('cnae_principal')} className="form-input" placeholder="30.11-3/01 - Construção de embarcações..." />
              </div>
              <div className="col-span-2">
                <label className="form-label">Atividades Econômicas Secundárias</label>
                <textarea value={form.cnaes_secundarios ?? ''} onChange={f('cnaes_secundarios')} className="form-input min-h-[72px] resize-y" placeholder="Uma atividade por linha" />
              </div>
              <div>
                <label className="form-label">Situação Cadastral</label>
                <input value={form.situacao_cadastral ?? ''} onChange={f('situacao_cadastral')} className="form-input" placeholder="ATIVA" />
              </div>
              <div>
                <label className="form-label">Data da Situação Cadastral</label>
                <input type="date" value={form.situacao_cadastral_data ?? ''} onChange={f('situacao_cadastral_data')} className="form-input" />
              </div>
              <div className="col-span-2">
                <label className="form-label">Motivo da Situação Cadastral</label>
                <input value={form.situacao_cadastral_motivo ?? ''} onChange={f('situacao_cadastral_motivo')} className="form-input" />
              </div>
              <div>
                <label className="form-label">Situação Especial</label>
                <input value={form.situacao_especial ?? ''} onChange={f('situacao_especial')} className="form-input" placeholder="Ex.: RECUPERACAO JUDICIAL" />
              </div>
              <div>
                <label className="form-label">Data da Situação Especial</label>
                <input type="date" value={form.situacao_especial_data ?? ''} onChange={f('situacao_especial_data')} className="form-input" />
              </div>
              <div className="col-span-2">
                <label className="form-label">Ente Federativo Responsável (EFR)</label>
                <input value={form.ente_federativo_responsavel ?? ''} onChange={f('ente_federativo_responsavel')} className="form-input" />
              </div>
            </div>
          </details>

          <div className="grid grid-cols-2 gap-4">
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
