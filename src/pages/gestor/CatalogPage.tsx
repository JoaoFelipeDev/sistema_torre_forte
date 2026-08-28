import { useEffect, useState } from 'react';
import { Download, Edit2, Loader2, Package, Plus, Search, Trash2, Wrench } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { CatalogItem, CatalogItemKind } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import { formatCurrency, formatCurrencyInput, parseCurrencyInput } from '../../lib/utils';

const KIND_LABELS: Record<CatalogItemKind, string> = {
  produto: 'Produto',
  servico: 'Serviço',
};

const EMPTY: Partial<CatalogItem> = {
  kind: 'servico',
  name: '',
  description: '',
  unit: 'un',
  default_price: 0,
  active: true,
};

export default function CatalogPage() {
  const { confirm } = useConfirm();
  const [items, setItems] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | CatalogItemKind>('all');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Partial<CatalogItem>>({ ...EMPTY });
  const [exportOpen, setExportOpen] = useState(false);

  useEffect(() => { load(); }, []);

  async function load() {
    setLoading(true);
    const { data } = await supabase.from('catalog_items').select('*').order('name');
    setItems((data as CatalogItem[]) ?? []);
    setLoading(false);
  }

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY });
    setError('');
    setModalOpen(true);
  }

  function openEdit(item: CatalogItem) {
    setEditing(item);
    setForm({ ...item });
    setError('');
    setModalOpen(true);
  }

  async function handleSave() {
    if (!(form.name ?? '').trim()) { setError('Nome é obrigatório.'); return; }
    setSaving(true);
    setError('');

    const payload = {
      kind: form.kind ?? 'servico',
      name: form.name!.trim(),
      description: form.description?.trim() || null,
      unit: (form.unit ?? 'un').trim() || 'un',
      default_price: form.default_price ?? 0,
      active: form.active ?? true,
      updated_at: new Date().toISOString(),
    };

    const { error: e } = editing
      ? await supabase.from('catalog_items').update(payload).eq('id', editing.id)
      : await supabase.from('catalog_items').insert(payload);

    if (e) { setError('Erro ao salvar item.'); setSaving(false); return; }
    setSaving(false);
    setModalOpen(false);
    toast.success(editing ? 'Item atualizado.' : 'Item cadastrado.');
    load();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir item',
      description: 'Deseja excluir este item do catálogo?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('catalog_items').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'item'));
      return;
    }
    toast.success('Item excluído.');
    load();
  }

  const filtered = items.filter((item) => {
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    const q = search.toLowerCase();
    return item.name.toLowerCase().includes(q) || (item.description ?? '').toLowerCase().includes(q);
  });

  const exportColumns: ExportColumn[] = [
    { key: 'kind', label: 'Tipo' },
    { key: 'name', label: 'Nome' },
    { key: 'unit', label: 'Unidade' },
    { key: 'price', label: 'Preço' },
    { key: 'status', label: 'Status' },
  ];

  const exportRows = filtered.map((item) => ({
    kind: KIND_LABELS[item.kind],
    name: item.name,
    unit: item.unit,
    price: formatCurrency(item.default_price),
    status: item.active ? 'Ativo' : 'Inativo',
  }));

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Catálogo</h1>
          <p className="text-steel-400 text-sm mt-0.5">Produtos e serviços para pedidos avulsos</p>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Item</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Total</p>
          <p className="text-2xl font-bold text-fog-100">{items.length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Produtos</p>
          <p className="text-2xl font-bold text-accent-orange">{items.filter((i) => i.kind === 'produto').length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Serviços</p>
          <p className="text-2xl font-bold text-brass-500">{items.filter((i) => i.kind === 'servico').length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Ativos</p>
          <p className="text-2xl font-bold text-emerald-400">{items.filter((i) => i.active).length}</p>
        </div>
      </div>

      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9"
            placeholder="Buscar por nome ou descrição..."
          />
        </div>
        <select value={kindFilter} onChange={(e) => setKindFilter(e.target.value as typeof kindFilter)} className="form-input w-auto">
          <option value="all">Todos os tipos</option>
          <option value="produto">Produtos</option>
          <option value="servico">Serviços</option>
        </select>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16"><Loader2 size={24} className="animate-spin text-brass-500" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-divider">
              <thead>
                <tr className="bg-navy-800/50 border-b border-steel-600/20">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Item</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Tipo</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Unidade</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Preço</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-12 text-center text-steel-500">
                      {search || kindFilter !== 'all' ? 'Nenhum item encontrado.' : 'Nenhum item cadastrado.'}
                    </td>
                  </tr>
                ) : (
                  filtered.map((item) => (
                    <tr key={item.id} className="table-row-hover">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-lg bg-brass-500/10 flex items-center justify-center">
                            {item.kind === 'produto' ? <Package size={15} className="text-accent-orange" /> : <Wrench size={15} className="text-brass-500" />}
                          </div>
                          <div>
                            <p className="font-medium text-fog-100">{item.name}</p>
                            {item.description && <p className="text-xs text-steel-500 line-clamp-1">{item.description}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge ${item.kind === 'produto' ? 'bg-accent-orange/15 text-accent-orange' : 'bg-brass-500/15 text-brass-500'}`}>
                          {KIND_LABELS[item.kind]}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-steel-400">{item.unit}</td>
                      <td className="px-4 py-3 text-right font-medium text-fog-100">{formatCurrency(item.default_price)}</td>
                      <td className="px-4 py-3">
                        <span className={`badge ${item.active ? 'bg-emerald-500/10 text-emerald-400' : 'bg-navy-800 text-steel-400'}`}>
                          {item.active ? 'Ativo' : 'Inativo'}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button onClick={() => openEdit(item)} className="btn-icon" title="Editar"><Edit2 size={15} /></button>
                          <button onClick={() => handleDelete(item.id)} className="btn-icon text-red-400" title="Excluir"><Trash2 size={15} /></button>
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Item' : 'Novo Item'} size="md">
        <div className="space-y-4">
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Tipo</label>
              <select
                value={form.kind ?? 'servico'}
                onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value as CatalogItemKind }))}
                className="form-input"
              >
                <option value="servico">Serviço</option>
                <option value="produto">Produto</option>
              </select>
            </div>
            <div>
              <label className="form-label">Unidade</label>
              <input value={form.unit ?? 'un'} onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))} className="form-input" placeholder="un, h, m²..." />
            </div>
          </div>
          <div>
            <label className="form-label">Nome *</label>
            <input value={form.name ?? ''} onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} className="form-input" />
          </div>
          <div>
            <label className="form-label">Descrição</label>
            <textarea value={form.description ?? ''} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className="form-input min-h-[80px]" />
          </div>
          <div>
            <label className="form-label">Preço padrão</label>
            <input
              value={formatCurrencyInput(form.default_price ?? 0)}
              onChange={(e) => setForm((p) => ({ ...p, default_price: parseCurrencyInput(e.target.value) }))}
              className="form-input"
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-steel-400">
            <input type="checkbox" checked={form.active ?? true} onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))} />
            Item ativo
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar'}
            </button>
          </div>
        </div>
      </Modal>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Catálogo"
        subtitle="Lista de produtos e serviços"
        columns={exportColumns}
        rows={exportRows}
        filename="catalogo"
      />
    </div>
  );
}
