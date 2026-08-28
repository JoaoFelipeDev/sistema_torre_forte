import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle, Download, Edit2, Loader2, Plus, RotateCcw, Search, Trash2, TrendingDown,
} from 'lucide-react';
import {
  Bar, BarChart, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { supabase } from '../../lib/supabase';
import { BusinessExpense, ExpenseStatus } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import CurrencyInput from '../../components/ui/CurrencyInput';
import IntegerInput from '../../components/ui/IntegerInput';
import type { ExportColumn } from '../../lib/export';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import { formatCurrency, formatDate } from '../../lib/utils';

const CATEGORIES = [
  'Aluguel', 'Combustível', 'Energia', 'Água', 'Internet/Telefone',
  'Material de escritório', 'Ferramentas', 'Manutenção', 'Impostos',
  'Salários', 'Marketing', 'Outros',
];

const PIE_COLORS = ['#91AF00', '#A262F1', '#F07122', '#6B7280', '#A3C218', '#e64343', '#64748b', '#91AF00', '#F07122', '#A262F1', '#e64343', '#6B7280'];
const PAYMENT_METHODS = ['PIX', 'Dinheiro', 'Cartão', 'Transferência', 'Boleto'];

interface FormState {
  category: string;
  description: string;
  amount: number;
  expense_date: string;
  payment_method: string;
  supplier: string;
  status: ExpenseStatus;
  isInstallment: boolean;
  installment_count: number;
}

const EMPTY: FormState = {
  category: 'Outros',
  description: '',
  amount: 0,
  expense_date: new Date().toISOString().slice(0, 10),
  payment_method: 'PIX',
  supplier: '',
  status: 'paga',
  isInstallment: false,
  installment_count: 12,
};

function isExpenseOverdue(e: BusinessExpense): boolean {
  return e.status === 'pendente' && e.expense_date < new Date().toISOString().slice(0, 10);
}

function addMonths(dateStr: string, months: number): string {
  const d = new Date(`${dateStr}T12:00:00`);
  d.setMonth(d.getMonth() + months);
  return d.toISOString().slice(0, 10);
}

export default function ExpensesPage() {
  const { confirm } = useConfirm();
  const [expenses, setExpenses] = useState<BusinessExpense[]>([]);
  const [search, setSearch] = useState('');
  const [monthFilter, setMonthFilter] = useState(new Date().toISOString().slice(0, 7));
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ExpenseStatus>('all');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [editing, setEditing] = useState<BusinessExpense | null>(null);
  const [paying, setPaying] = useState<BusinessExpense | null>(null);
  const [form, setForm] = useState<FormState>({ ...EMPTY });
  const [payForm, setPayForm] = useState({ paid_at: new Date().toISOString().slice(0, 10), payment_method: 'PIX', notes: '' });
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
    if (statusFilter !== 'all' && e.status !== statusFilter) return false;
    const q = search.toLowerCase();
    return (
      e.category.toLowerCase().includes(q)
      || (e.description ?? '').toLowerCase().includes(q)
      || (e.supplier ?? '').toLowerCase().includes(q)
    );
  }), [expenses, monthFilter, categoryFilter, statusFilter, search]);

  const stats = useMemo(() => {
    const paid = filtered.filter((e) => e.status === 'paga');
    const pending = filtered.filter((e) => e.status === 'pendente');
    const overdue = pending.filter(isExpenseOverdue);
    return {
      paidTotal: paid.reduce((s, e) => s + Number(e.amount), 0),
      pendingTotal: pending.reduce((s, e) => s + Number(e.amount), 0),
      overdueTotal: overdue.reduce((s, e) => s + Number(e.amount), 0),
      overdueCount: overdue.length,
    };
  }, [filtered]);

  const pieData = useMemo(() => {
    const byCat: Record<string, number> = {};
    for (const e of filtered) {
      byCat[e.category] = (byCat[e.category] ?? 0) + Number(e.amount);
    }
    return Object.entries(byCat).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
  }, [filtered]);

  const barData = useMemo(() => {
    const byMonth: Record<string, { pago: number; pendente: number }> = {};
    for (const e of expenses) {
      const key = e.expense_date.slice(0, 7);
      if (!byMonth[key]) byMonth[key] = { pago: 0, pendente: 0 };
      if (e.status === 'paga') byMonth[key].pago += Number(e.amount);
      else byMonth[key].pendente += Number(e.amount);
    }
    return Object.entries(byMonth)
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([month, vals]) => ({
        month: `${month.slice(5)}/${month.slice(0, 4)}`,
        pago: vals.pago,
        pendente: vals.pendente,
      }));
  }, [expenses]);

  const installmentPreview = useMemo(() => {
    if (!form.isInstallment || form.amount <= 0 || form.installment_count < 1) return null;
    const lastDate = addMonths(form.expense_date, form.installment_count - 1);
    return `${form.installment_count}x de ${formatCurrency(form.amount)} — de ${formatDate(form.expense_date)} a ${formatDate(lastDate)}`;
  }, [form]);

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY, expense_date: monthFilter ? `${monthFilter}-01` : EMPTY.expense_date });
    setError('');
    setModalOpen(true);
  }

  function openEdit(expense: BusinessExpense) {
    if (expense.series_id) {
      toast.error('Despesas parceladas devem ser editadas parcela a parcela.');
      return;
    }
    setEditing(expense);
    setForm({
      category: expense.category,
      description: expense.description ?? '',
      amount: expense.amount,
      expense_date: expense.expense_date,
      payment_method: expense.payment_method ?? 'PIX',
      supplier: expense.supplier ?? '',
      status: expense.status ?? 'paga',
      isInstallment: false,
      installment_count: 12,
    });
    setError('');
    setModalOpen(true);
  }

  function openPay(expense: BusinessExpense) {
    setPaying(expense);
    setPayForm({
      paid_at: new Date().toISOString().slice(0, 10),
      payment_method: expense.payment_method ?? 'PIX',
      notes: '',
    });
    setError('');
    setPayModalOpen(true);
  }

  async function handleSave() {
    if (!form.category.trim()) { setError('Categoria é obrigatória.'); return; }
    if (form.amount <= 0) { setError('Informe um valor válido.'); return; }
    if (form.isInstallment && form.installment_count < 1) { setError('Número de parcelas inválido.'); return; }

    setSaving(true);
    setError('');

    if (form.isInstallment && !editing) {
      const { error: rpcError } = await supabase.rpc('create_expense_series', {
        p_description: form.description.trim() || form.category,
        p_category: form.category.trim(),
        p_supplier: form.supplier.trim() || null,
        p_payment_method: form.payment_method || null,
        p_installment_amount: form.amount,
        p_installment_count: form.installment_count,
        p_first_due_date: form.expense_date,
      });
      setSaving(false);
      if (rpcError) { setError(rpcError.message); return; }
      setModalOpen(false);
      toast.success(`${form.installment_count} parcelas geradas.`);
      load();
      return;
    }

    const payload = {
      category: form.category.trim(),
      description: form.description.trim() || null,
      amount: form.amount,
      expense_date: form.expense_date,
      payment_method: form.payment_method || null,
      supplier: form.supplier.trim() || null,
      status: form.status,
      paid_at: form.status === 'paga' ? new Date(`${form.expense_date}T12:00:00`).toISOString() : null,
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

  async function handleMarkPaid() {
    if (!paying) return;
    setSaving(true);
    setError('');
    const { error: rpcError } = await supabase.rpc('mark_expense_paid', {
      p_expense_id: paying.id,
      p_paid_at: payForm.paid_at,
      p_payment_method: payForm.payment_method,
      p_notes: payForm.notes.trim() || null,
    });
    setSaving(false);
    if (rpcError) { setError(rpcError.message); return; }
    setPayModalOpen(false);
    toast.success('Despesa marcada como paga.');
    load();
  }

  async function handleRevertPending(expense: BusinessExpense) {
    const ok = await confirm({
      title: 'Reverter para pendente?',
      description: 'A baixa de pagamento será removida.',
      confirmLabel: 'Reverter',
    });
    if (!ok) return;
    const { error } = await supabase.from('business_expenses').update({
      status: 'pendente',
      paid_at: null,
      paid_notes: null,
      updated_at: new Date().toISOString(),
    }).eq('id', expense.id);
    if (error) { toast.error(error.message); return; }
    toast.success('Despesa revertida para pendente.');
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

  function statusBadge(e: BusinessExpense) {
    if (e.status === 'paga') return { label: 'Paga', className: 'bg-signal-green-600/10 text-signal-green-600' };
    if (isExpenseOverdue(e)) return { label: 'Vencida', className: 'bg-signal-red-600/10 text-signal-red-600' };
    return { label: 'Pendente', className: 'bg-accent-orange/15 text-accent-orange' };
  }

  const exportColumns: ExportColumn[] = [
    { key: 'date', label: 'Vencimento' },
    { key: 'status', label: 'Status' },
    { key: 'paid', label: 'Pago em' },
    { key: 'category', label: 'Categoria' },
    { key: 'description', label: 'Descrição' },
    { key: 'supplier', label: 'Fornecedor' },
    { key: 'payment', label: 'Pagamento' },
    { key: 'amount', label: 'Valor' },
  ];

  const exportRows = filtered.map((e) => ({
    date: formatDate(e.expense_date),
    status: statusBadge(e).label,
    paid: e.paid_at ? formatDate(e.paid_at) : '—',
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
          <p className="text-steel-400 text-sm mt-0.5">Controle de custos, parcelas e baixas de pagamento</p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button type="button" onClick={openCreate} className="btn-primary"><Plus size={16} /> Nova Despesa</button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Pago no período</p>
          <p className="text-2xl font-bold text-emerald-400">{formatCurrency(stats.paidTotal)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Pendente no período</p>
          <p className="text-2xl font-bold text-accent-orange">{formatCurrency(stats.pendingTotal)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Vencidas</p>
          <p className="text-2xl font-bold text-red-400">{formatCurrency(stats.overdueTotal)}</p>
          <p className="text-xs text-steel-500 mt-1">{stats.overdueCount} parcela(s)</p>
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
                <Pie data={pieData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={80} label={({ name, percent }) => `${name} ${((percent ?? 0) * 100).toFixed(0)}%`}>
                  {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                </Pie>
                <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0))} />
              </PieChart>
            </ResponsiveContainer>
          )}
        </div>
        <div className="card p-4">
          <h3 className="text-sm font-semibold text-steel-400 uppercase mb-3 flex items-center gap-2">
            <TrendingDown size={16} /> Pago vs pendente por mês
          </h3>
          {barData.length === 0 ? (
            <p className="text-steel-500 text-sm py-8 text-center">Sem dados.</p>
          ) : (
            <ResponsiveContainer width="100%" height={240}>
                <BarChart data={barData}>
                <XAxis dataKey="month" tick={{ fill: '#9CA3AF', fontSize: 11 }} />
                <YAxis tick={{ fill: '#9CA3AF', fontSize: 11 }} tickFormatter={(v) => `R$${(Number(v) / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v) => formatCurrency(Number(v ?? 0))} />
                <Bar dataKey="pago" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} name="Pago" />
                <Bar dataKey="pendente" stackId="a" fill="#e64343" radius={[4, 4, 0, 0]} name="Pendente" />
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
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | ExpenseStatus)} className="form-input w-auto">
          <option value="all">Todos status</option>
          <option value="pendente">Pendente</option>
          <option value="paga">Paga</option>
        </select>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage="Nenhuma despesa encontrada."
        mobile={filtered.map((e) => {
          const badge = statusBadge(e);
          return (
            <div key={e.id} className="card p-4 space-y-2">
              <div className="flex justify-between gap-2">
                <div>
                  <p className="font-medium text-fog-100">{e.description ?? e.category}</p>
                  <p className="text-xs text-steel-500">{formatDate(e.expense_date)} · {e.supplier ?? '—'}</p>
                </div>
                <span className={`badge ${badge.className}`}>{badge.label}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="font-medium text-red-400">{formatCurrency(e.amount)}</span>
                <div className="flex gap-1">
                  {e.status === 'pendente' && (
                    <button type="button" onClick={() => openPay(e)} className="btn-secondary text-xs py-1 px-2">
                      <CheckCircle size={14} /> Pagar
                    </button>
                  )}
                  {e.status === 'paga' && (
                    <button type="button" onClick={() => void handleRevertPending(e)} className="btn-icon" title="Reverter">
                      <RotateCcw size={15} />
                    </button>
                  )}
                  <button type="button" onClick={() => openEdit(e)} className="btn-icon"><Edit2 size={15} /></button>
                  <button type="button" onClick={() => void handleDelete(e.id)} className="btn-icon text-red-400"><Trash2 size={15} /></button>
                </div>
              </div>
            </div>
          );
        })}
        desktop={(
          <div className="card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm table-divider">
                <thead>
                  <tr className="bg-navy-800/50 border-b border-steel-600/20">
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Vencimento</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Categoria</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Descrição</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Fornecedor</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Valor</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((e) => {
                    const badge = statusBadge(e);
                    return (
                      <tr key={e.id} className="table-row-hover">
                        <td className="px-4 py-3 text-steel-400">{formatDate(e.expense_date)}</td>
                        <td className="px-4 py-3">
                          <span className={`badge ${badge.className}`}>{badge.label}</span>
                          {e.paid_at && <p className="text-[10px] text-steel-500 mt-0.5">Pago {formatDate(e.paid_at)}</p>}
                        </td>
                        <td className="px-4 py-3"><span className="badge bg-red-500/10 text-red-400">{e.category}</span></td>
                        <td className="px-4 py-3 text-fog-100">{e.description ?? '—'}</td>
                        <td className="px-4 py-3 text-steel-400">{e.supplier ?? '—'}</td>
                        <td className="px-4 py-3 text-right font-medium text-red-400">{formatCurrency(e.amount)}</td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            {e.status === 'pendente' && (
                              <button type="button" onClick={() => openPay(e)} className="btn-secondary text-xs py-1 px-2" title="Marcar como paga">
                                <CheckCircle size={14} />
                              </button>
                            )}
                            {e.status === 'paga' && (
                              <button type="button" onClick={() => void handleRevertPending(e)} className="btn-icon" title="Reverter"><RotateCcw size={15} /></button>
                            )}
                            <button type="button" onClick={() => openEdit(e)} className="btn-icon"><Edit2 size={15} /></button>
                            <button type="button" onClick={() => void handleDelete(e.id)} className="btn-icon text-red-400"><Trash2 size={15} /></button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      />

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Despesa' : 'Nova Despesa'} size="md">
        <div className="space-y-4">
          {error && <p className="text-red-400 text-sm">{error}</p>}

          {!editing && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isInstallment}
                onChange={(e) => setForm((p) => ({ ...p, isInstallment: e.target.checked, status: e.target.checked ? 'pendente' : p.status }))}
                className="w-4 h-4 rounded border-steel-600/30 text-brass-500"
              />
              <span className="text-sm text-fog-200">Parcelar esta despesa</span>
            </label>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Categoria *</label>
              <select value={form.category} onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))} className="form-input">
                {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">{form.isInstallment ? '1ª parcela (vencimento) *' : 'Data *'}</label>
              <input type="date" value={form.expense_date} onChange={(e) => setForm((p) => ({ ...p, expense_date: e.target.value }))} className="form-input" />
            </div>
          </div>

          <div>
            <label className="form-label">Descrição</label>
            <input value={form.description} onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} className="form-input" placeholder="Ex.: Financiamento carro" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">{form.isInstallment ? 'Valor da parcela *' : 'Valor *'}</label>
              <CurrencyInput value={form.amount} onChange={(v) => setForm((p) => ({ ...p, amount: v }))} />
            </div>
            {form.isInstallment && !editing ? (
              <div>
                <label className="form-label">Nº de parcelas *</label>
                <IntegerInput value={form.installment_count} onChange={(v) => setForm((p) => ({ ...p, installment_count: Math.max(1, v) }))} min={1} max={360} />
              </div>
            ) : (
              <div>
                <label className="form-label">Status</label>
                <select value={form.status} onChange={(e) => setForm((p) => ({ ...p, status: e.target.value as ExpenseStatus }))} className="form-input">
                  <option value="paga">Paga</option>
                  <option value="pendente">Pendente</option>
                </select>
              </div>
            )}
          </div>

          {installmentPreview && (
            <p className="text-sm text-brass-400 bg-brass-500/10 border border-brass-500/20 rounded-lg px-3 py-2">{installmentPreview}</p>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Forma de pagamento</label>
              <select value={form.payment_method} onChange={(e) => setForm((p) => ({ ...p, payment_method: e.target.value }))} className="form-input">
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Fornecedor</label>
              <input value={form.supplier} onChange={(e) => setForm((p) => ({ ...p, supplier: e.target.value }))} className="form-input" />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button type="button" onClick={() => void handleSave()} disabled={saving} className="btn-primary">
              {saving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={payModalOpen} onClose={() => setPayModalOpen(false)} title="Marcar como paga" size="sm">
        {paying && (
          <div className="space-y-4">
            <p className="text-sm text-steel-400">{paying.description ?? paying.category} — {formatCurrency(paying.amount)}</p>
            {error && <p className="text-red-400 text-sm">{error}</p>}
            <div>
              <label className="form-label">Data da baixa *</label>
              <input type="date" value={payForm.paid_at} onChange={(e) => setPayForm((p) => ({ ...p, paid_at: e.target.value }))} className="form-input" />
            </div>
            <div>
              <label className="form-label">Forma de pagamento</label>
              <select value={payForm.payment_method} onChange={(e) => setPayForm((p) => ({ ...p, payment_method: e.target.value }))} className="form-input">
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Observação</label>
              <textarea value={payForm.notes} onChange={(e) => setPayForm((p) => ({ ...p, notes: e.target.value }))} className="form-input min-h-[60px] resize-none" />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPayModalOpen(false)} className="btn-secondary">Cancelar</button>
              <button type="button" onClick={() => void handleMarkPaid()} disabled={saving} className="btn-primary">
                {saving ? <Loader2 size={16} className="animate-spin" /> : 'Confirmar baixa'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Despesas"
        subtitle="Controle de custos"
        columns={exportColumns}
        rows={exportRows}
        filters={{ Período: monthFilter, Categoria: categoryFilter === 'all' ? 'Todas' : categoryFilter, Status: statusFilter === 'all' ? 'Todos' : statusFilter }}
        filename="despesas"
      />
    </div>
  );
}
