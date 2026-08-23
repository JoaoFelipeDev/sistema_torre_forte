import { useCallback, useEffect, useMemo, useState } from 'react';
import { Download, Edit2, Loader2, Plus, Search, Trash2, TrendingDown } from 'lucide-react';
import {
  Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { supabase } from '../../lib/supabase';
import { BusinessExpense } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import { formatCurrency, formatCurrencyInput, formatDate, parseCurrencyInput } from '../../lib/utils';

const CATEGORIES = [
  'Aluguel',
  'Combustível',
  'Energia',
  'Água',
  'Internet/Telefone',
  'Material de escritório',
  'Ferramentas',
  'Manutenção',
  'Impostos',
  'Salários',
  'Marketing',
  'Outros',
];

const PIE_COLORS = ['#91AF00', '#A262F1', '#F07122', '#6B7280', '#A3C218', '#e64343', '#38bdf8', '#f59e0b', '#10b981', '#8b5cf6', '#ec4899', '#64748b'];

interface FormState {
  category: string;
  description: string;
  amount: number;
  expense_date: string;
  payment_method: string;
  supplier: string;
}

const EMPTY: FormState = {
  category: 'Outros',
  description: '',
  amount: 0,
  expense_date: new Date().toISOString().slice(0, 10),
  payment_method: 'PIX',
  supplier: '',
};

export default function ExpensesPage() {
  const { confirm } = useConfirm();
  const [expenses, setExpenses] = useState<BusinessExpense[]>([]);
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editing, setEditing] = useState<BusinessExpense | null>(null);
  const [form, setForm] = useState<FormState>({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('business_expenses')
      .select('*')
      .order('expense_date', { ascending: false });
    setExpenses((data as BusinessExpense[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => expenses.filter((e) => {
    if (monthFilter && !e.expense_date.startsWith(monthFilter)) return false;
    if (categoryFilter !== 'all' && e.category !== categoryFilter) return false;
    const q = search.toLowerCase();
    return (
      e.category.toLowerCase().includes(q)
      || (e.description ?? '').toLowerCase().includes(q)
      || (e.supplier ?? '').toLowerCase().includes(q)
    );
  }), [expenses, monthFilter, categoryFilter, search]);

  const monthTotal = filtered.reduce((s, e) => s + Number(e.amount), 0);

  const pieData = useMemo(() => {
    const byCat: Record<string, number> = {};
    for (const e of filtered) {
      byCat[e.category] = (byCat[e.category] ?? 0) + Number(e.amount);
    }
    return Object.entries(byCat)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filtered]);

  const barData = useMemo(() => {
    const byMonth: Record<string, number> = {};
    for (const e of expenses) {
      const key = e.expense_date.slice(0, 7);
      byMonth[key] = (byMonth[key] ?? 0) + Number(e.amount);
    }
    return Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, total]) => ({
        month: `${month.slice(5)}/${month.slice(0, 4)}`,
        total,
      }));
  }, [expenses]);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, expense_date: monthFilter ? `${monthFilter}-01` : EMPTY.expense_date });
    setError('');
    setModalOpen(true);
  }

  function openEdit(expense: BusinessExpense) {
    setEditing(expense);
    setForm({
      category: expense.category,
      description: expense.description ?? '',
      amount: expense.amount,
      expense_date: expense.expense_date,
      payment_method: expense.payment_method ?? 'PIX',
      supplier: expense.supplier ?? '',
    });
    setError('');
    setModalOpen(true);
  }

  async function handleSave() {
    if (!form.category.trim()) { setError('Categoria é obrigatória.'); return; }
    if (form.amount <= 0) { setError('Informe um valor válido.'); return; }

    setSaving(true);
    setError('');

    const payload = {
      category: form.category.trim(),
      description: form.description.trim() || null,
      amount: form.amount,
      expense_date: form.expense_date,
      payment_method: form.payment_method || null,
      supplier: form.supplier.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const { error: e } = editing
      ? await supabase.from('business_expenses').update(payload).eq('id', editing.id)
      : await supabase.from('business_expenses').insert(payload);

    setSaving(false);
    if (e) { setError('Erro ao salvar despesa.'); return; }
    setModalOpen(false);
    toast.success(editing ? 'Despesa atualizada.' : 'Despesa registrada.');
    load();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir despesa',
      description: 'Deseja excluir esta despesa?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('business_expenses').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'despesa'));
      return;
    }
    toast.success('Despesa excluída.');
    load();
  }

  const exportColumns: ExportColumn[] = [
    { key: 'date', label: 'Data' },
    { key: 'category', label: 'Categoria' },
    { key: 'description', label: 'Descrição' },
    { key: 'supplier', label: 'Fornecedor' },
    { key: 'payment', label: 'Pagamento' },
    { key: 'amount', label: 'Valor' },
  ];

  const exportRows = filtered.map((e) => ({
    date: formatDate(e.expense_date),
    category: e.category,
    description: e.description ?? '-',
    supplier: e.supplier ?? '-',
    payment: e.payment_method ?? '-',
    amount: formatCurrency(e.amount),
  }));

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Despesas</h1>
          <p className="text-steel-400 text-sm mt-0.5">Controle de custos do seu negócio</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Nova Despesa</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Total no período</p>
          <p className="text-2xl font-bold text-red-400">{formatCurrency(monthTotal)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Lançamentos</p>
          <p className="text-2xl font-bold text-fog-100">{filtered.length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Categorias</p>
          <p className="text-2xl font-bold text-brass-400">{pieData.length}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="card p-4">
          <h3 className="text-sm font-semibold text-steel-400 uppercase mb-3">Por categoria</h3>
          {pieData.length === 0 ? (
            <p className="text-steel-500 text-sm py-8 text-center">Sem dados no período.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <PieChart>
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                  {pieData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="card p-4">
          <h3 className="text-sm font-semibold text-steel-400 uppercase mb-3 flex items-center gap-2">
            <TrendingDown size={16} /> Por mês
          </h3>
          {barData.length === 0 ? (
            <p className="text-steel-500 text-sm py-8 text-center">Sem dados.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={barData}>
                <XAxis dataKey="month" tick={{ fill: '#9CA3AF', fontSize: 11 }} />
                <YAxis tick={{ fill: '#9CA3AF', fontSize: 11 }} tickFormatter={(v) => `R$${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => formatCurrency(v)} />
                <Bar dataKey="total" fill="#e64343" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[180px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar..." />
        </div>
        <input type="month" value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)} className="form-input w-auto" />
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="form-input w-auto">
          <option value="all">Todas categorias</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      <div className="card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 size={24} className="animate-spin text-brass-500" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-divider">
              <thead>
                <tr className="bg-navy-800/50 border-b border-steel-600/20">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Data</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Categoria</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Descrição</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Fornecedor</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Valor</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-12 text-center text-steel-500">Nenhuma despesa encontrada.</td></tr>
                ) : filtered.map((e) => (
                  <tr key={e.id} className="table-row-hover">
                    <td className="px-4 py-3 text-steel-400">{formatDate(e.expense_date)}</td>
                    <td className="px-4 py-3"><span className="badge bg-red-500/10 text-red-400">{e.category}</span></td>
                    <td className="px-4 py-3 text-fog-100">{e.description ?? '—'}</td>
                    <td className="px-4 py-3 text-steel-400">{e.supplier ?? '—'}</td>
                    <td className="px-4 py-3 text-right font-medium text-red-400">{formatCurrency(e.amount)}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => openEdit(e)} className="btn-icon"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(e.id)} className="btn-icon text-red-400"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Despesa' : 'Nova Despesa'} size="md">
        <div className="space-y-4">
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Categoria *</label>
              <select value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))} className="form-input">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Data *</label>
              <input type="date" value={form.expense_date} onChange={(e) => setForm((p) => ({ ...p, expense_date: e.target.value }))} className="form-input" />
            </div>
          </div>
          <div>
            <label className="form-label">Descrição</label>
            <input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className="form-input" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Valor *</label>
              <input
                value={formatCurrencyInput(form.amount)}
                onChange={(e) => setForm((p) => ({ ...p, amount: parseCurrencyInput(e.target.value) }))}
                className="form-input"
              />
            </div>
            <div>
              <label className="form-label">Forma de pagamento</label>
              <select value={form.payment_method} onChange={(e) => setForm((p) => ({ ...p, payment_method: e.target.value }))} className="form-input">
                <option value="PIX">PIX</option>
                <option value="Dinheiro">Dinheiro</option>
                <option value="Cartão">Cartão</option>
                <option value="Transferência">Transferência</option>
                <option value="Boleto">Boleto</option>
              </select>
            </div>
          </div>
          <div>
            <label className="form-label">Fornecedor</label>
            <input value={form.supplier} onChange={(e) => setForm((p) => ({ ...p, supplier: e.target.value }))} className="form-input" />
          </div>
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
        title="Despesas"
        subtitle="Controle de custos"
        columns={exportColumns}
        rows={exportRows}
        filters={{ Período: monthFilter, Categoria: categoryFilter === 'all' ? 'Todas' : categoryFilter }}
        filename="despesas"
      />
    </div>
  );
}
