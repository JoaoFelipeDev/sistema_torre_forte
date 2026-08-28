import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle, ChevronRight, FileText, Loader2, Plus, Printer, Receipt, Search, Trash2, X,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { CatalogItem, Client, DirectOrder, DirectOrderItem, DirectOrderStatus } from '../../types';
import Modal from '../../components/Modal';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast } from '../../lib/toast';
import {
  formatCurrency, formatCurrencyInput, formatDate, parseCurrencyInput, parseDecimalInput, formatDecimalInput,
} from '../../lib/utils';
import { printDirectOrderDocument } from '../../lib/direct-order-document';

const STATUS_LABELS: Record<DirectOrderStatus, string> = {
  rascunho: 'Rascunho',
  orcamento_enviado: 'Orçamento enviado',
  aprovado: 'Aprovado',
  recusado: 'Recusado',
  em_execucao: 'Em execução',
  concluido: 'Concluído',
  pago: 'Pago',
};

const STATUS_COLORS: Record<DirectOrderStatus, string> = {
  rascunho: 'bg-steel-500/15 text-steel-300',
  orcamento_enviado: 'bg-accent-orange/15 text-accent-orange',
  aprovado: 'bg-emerald-500/10 text-emerald-400',
  recusado: 'bg-red-500/10 text-red-400',
  em_execucao: 'bg-purple-500/10 text-purple-300',
  concluido: 'bg-brass-500/15 text-brass-500',
  pago: 'bg-brass-500/10 text-brass-400',
};

const NEXT_STATUS: Partial<Record<DirectOrderStatus, { next: DirectOrderStatus; label: string }>> = {
  rascunho: { next: 'orcamento_enviado', label: 'Enviar orçamento' },
  orcamento_enviado: { next: 'aprovado', label: 'Marcar aprovado' },
  aprovado: { next: 'em_execucao', label: 'Iniciar execução' },
  em_execucao: { next: 'concluido', label: 'Concluir' },
};

interface DraftItem {
  key: string;
  catalog_item_id?: string | null;
  description: string;
  quantity: number;
  unit_price: number;
}

function clientDisplay(order: DirectOrder): string {
  return order.clients?.razao_social ?? order.client_name ?? '—';
}

export default function DirectOrdersPage() {
  const { confirm } = useConfirm();
  const [orders, setOrders] = useState<DirectOrder[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | DirectOrderStatus>('all');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [editing, setEditing] = useState<DirectOrder | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [useQuickClient, setUseQuickClient] = useState(true);
  const [clientId, setClientId] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [quoteValidUntil, setQuoteValidUntil] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<DraftItem[]>([]);
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [paymentNotes, setPaymentNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    const [ordersRes, clientsRes, catalogRes] = await Promise.all([
      supabase
        .from('direct_orders')
        .select('*, clients(razao_social, phone), direct_order_items(*), receipts(*)')
        .order('created_at', { ascending: false }),
      supabase.from('clients').select('id, razao_social, phone').eq('status', 'ativo').order('razao_social'),
      supabase.from('catalog_items').select('*').eq('active', true).order('name'),
    ]);
    setOrders((ordersRes.data as DirectOrder[]) ?? []);
    setClients((clientsRes.data as Client[]) ?? []);
    setCatalog((catalogRes.data as CatalogItem[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => { void load(); }, [load]);

  const filtered = useMemo(() => orders.filter((o) => {
    if (statusFilter !== 'all' && o.status !== statusFilter) return false;
    const q = search.toLowerCase();
    return (
      o.order_number.toLowerCase().includes(q)
      || clientDisplay(o).toLowerCase().includes(q)
      || (o.client_phone ?? '').includes(q)
    );
  }), [orders, search, statusFilter]);

  const draftSubtotal = items.reduce((s, it) => s + it.quantity * it.unit_price, 0);
  const draftTotal = Math.max(draftSubtotal - discountAmount, 0);

  function openCreate() {
    setEditing(null);
    setUseQuickClient(true);
    setClientId('');
    setClientName('');
    setClientPhone('');
    setQuoteValidUntil('');
    setDiscountAmount(0);
    setNotes('');
    setItems([]);
    setError('');
    setModalOpen(true);
  }

  function openEdit(order: DirectOrder) {
    setEditing(order);
    setUseQuickClient(!order.client_id);
    setClientId(order.client_id ?? '');
    setClientName(order.client_name ?? '');
    setClientPhone(order.client_phone ?? '');
    setQuoteValidUntil(order.quote_valid_until?.slice(0, 10) ?? '');
    setDiscountAmount(order.discount_amount ?? 0);
    setNotes(order.notes ?? '');
    setItems((order.direct_order_items ?? []).map((it) => ({
      key: it.id,
      catalog_item_id: it.catalog_item_id,
      description: it.description,
      quantity: Number(it.quantity),
      unit_price: Number(it.unit_price),
    })));
    setError('');
    setModalOpen(true);
  }

  function addItemFromCatalog(catalogId: string) {
    const cat = catalog.find((c) => c.id === catalogId);
    if (!cat) return;
    setItems((prev) => [...prev, {
      key: `new-${Date.now()}`,
      catalog_item_id: cat.id,
      description: cat.name,
      quantity: 1,
      unit_price: cat.default_price,
    }]);
  }

  function addBlankItem() {
    setItems((prev) => [...prev, {
      key: `new-${Date.now()}`,
      description: '',
      quantity: 1,
      unit_price: 0,
    }]);
  }

  function updateItem(key: string, patch: Partial<DraftItem>) {
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));
  }

  function removeItem(key: string) {
    setItems((prev) => prev.filter((it) => it.key !== key));
  }

  async function handleSave() {
    const hasClient = useQuickClient
      ? clientName.trim().length > 0
      : clientId.length > 0;
    if (!hasClient) { setError('Informe o cliente.'); return; }
    if (items.length === 0) { setError('Adicione ao menos um item.'); return; }
    if (items.some((it) => !it.description.trim())) { setError('Preencha a descrição de todos os itens.'); return; }

    setSaving(true);
    setError('');

    const orderPayload = {
      client_id: useQuickClient ? null : clientId,
      client_name: useQuickClient ? clientName.trim() : null,
      client_phone: clientPhone.trim() || null,
      quote_valid_until: quoteValidUntil || null,
      discount_amount: discountAmount,
      notes: notes.trim() || null,
      updated_at: new Date().toISOString(),
    };

    let orderId = editing?.id;

    if (editing) {
      const { error: e } = await supabase.from('direct_orders').update(orderPayload).eq('id', editing.id);
      if (e) { setError('Erro ao salvar pedido.'); setSaving(false); return; }
      await supabase.from('direct_order_items').delete().eq('direct_order_id', editing.id);
    } else {
      const { data, error: e } = await supabase
        .from('direct_orders')
        .insert({ ...orderPayload, status: 'rascunho' })
        .select('id')
        .single();
      if (e || !data) { setError('Erro ao criar pedido.'); setSaving(false); return; }
      orderId = data.id as string;
    }

    const itemRows = items.map((it, idx) => ({
      direct_order_id: orderId!,
      catalog_item_id: it.catalog_item_id ?? null,
      description: it.description.trim(),
      quantity: it.quantity,
      unit_price: it.unit_price,
      sort_order: idx,
    }));

    const { error: itemsErr } = await supabase.from('direct_order_items').insert(itemRows);
    if (itemsErr) { setError('Erro ao salvar itens.'); setSaving(false); return; }

    setSaving(false);
    setModalOpen(false);
    toast.success(editing ? 'Pedido atualizado.' : 'Pedido criado.');
    load();
  }

  async function advanceStatus(order: DirectOrder, next: DirectOrderStatus) {
    const { error: e } = await supabase
      .from('direct_orders')
      .update({ status: next, updated_at: new Date().toISOString() })
      .eq('id', order.id);
    if (e) { toast.error('Erro ao atualizar status.'); return; }
    toast.success(`Status: ${STATUS_LABELS[next]}`);
    load();
  }

  async function markRecusado(order: DirectOrder) {
    const ok = await confirm({
      title: 'Recusar orçamento',
      description: 'Marcar este orçamento como recusado?',
      confirmLabel: 'Recusar',
      destructive: true,
    });
    if (!ok) return;
    await advanceStatus(order, 'recusado');
  }

  function openPayment(order: DirectOrder) {
    setEditing(order);
    setPaymentMethod('PIX');
    setPaymentDate(new Date().toISOString().slice(0, 10));
    setPaymentNotes('');
    setPaymentOpen(true);
  }

  async function handlePayment() {
    if (!editing) return;
    setSaving(true);
    const { error: e } = await supabase.rpc('create_receipt_for_order', {
      p_order_id: editing.id,
      p_amount: editing.total,
      p_payment_method: paymentMethod,
      p_payment_date: paymentDate,
      p_notes: paymentNotes.trim() || null,
    });
    setSaving(false);
    if (e) { toast.error('Erro ao registrar pagamento.'); return; }
    setPaymentOpen(false);
    toast.success('Pagamento registrado e recibo emitido.');
    load();
  }

  function handlePrint(order: DirectOrder, docType: 'orcamento' | 'ordem_servico' | 'recibo') {
    const receipt = order.receipts?.[0];
    const result = printDirectOrderDocument(docType, {
      order,
      items: order.direct_order_items ?? [],
      receipt,
    });
    if (!result.ok) toast.error(result.error);
  }

  async function handleDelete(order: DirectOrder) {
    if (order.status !== 'rascunho') {
      toast.error('Só é possível excluir pedidos em rascunho.');
      return;
    }
    const ok = await confirm({
      title: 'Excluir pedido',
      description: `Excluir ${order.order_number}?`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('direct_orders').delete().eq('id', order.id);
    if (error) { toast.error('Erro ao excluir.'); return; }
    toast.success('Pedido excluído.');
    load();
  }

  const awaitingResponse = orders.filter((o) => o.status === 'orcamento_enviado').length;
  const toReceive = orders.filter((o) => ['aprovado', 'em_execucao', 'concluido'].includes(o.status))
    .reduce((s, o) => s + o.total, 0);

  return (
    <div className="p-6 space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Pedidos Avulsos</h1>
          <p className="text-steel-400 text-sm mt-0.5">Orçamentos e serviços diretos sem licitação</p>
        </div>
        <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Pedido</button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Total</p>
          <p className="text-2xl font-bold text-fog-100">{orders.length}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Aguardando resposta</p>
          <p className="text-2xl font-bold text-accent-orange">{awaitingResponse}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">A receber</p>
          <p className="text-2xl font-bold text-emerald-400">{formatCurrency(toReceive)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Pagos</p>
          <p className="text-2xl font-bold text-brass-400">{orders.filter((o) => o.status === 'pago').length}</p>
        </div>
      </div>

      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por número ou cliente..." />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="form-input w-auto">
          <option value="all">Todos os status</option>
          {(Object.keys(STATUS_LABELS) as DirectOrderStatus[]).map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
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
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Pedido</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Status</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Total</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Data</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {filtered.length === 0 ? (
                  <tr><td colSpan={6} className="px-4 py-12 text-center text-steel-500">Nenhum pedido encontrado.</td></tr>
                ) : filtered.map((order) => {
                  const nextAction = NEXT_STATUS[order.status];
                  return (
                    <tr key={order.id} className="table-row-hover">
                      <td className="px-4 py-3 font-medium text-fog-100">{order.order_number}</td>
                      <td className="px-4 py-3">
                        <p className="text-fog-100">{clientDisplay(order)}</p>
                        {order.client_phone && <p className="text-xs text-steel-500">{order.client_phone}</p>}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`badge ${STATUS_COLORS[order.status]}`}>{STATUS_LABELS[order.status]}</span>
                      </td>
                      <td className="px-4 py-3 text-right font-medium">{formatCurrency(order.total)}</td>
                      <td className="px-4 py-3 text-steel-400">{formatDate(order.created_at)}</td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1 flex-wrap">
                          <button onClick={() => openEdit(order)} className="btn-icon" title="Editar"><FileText size={15} /></button>
                          <button onClick={() => handlePrint(order, 'orcamento')} className="btn-icon" title="Imprimir orçamento"><Printer size={15} /></button>
                          {order.status !== 'rascunho' && order.status !== 'recusado' && (
                            <button onClick={() => handlePrint(order, 'ordem_servico')} className="btn-icon" title="Imprimir OS"><FileText size={15} /></button>
                          )}
                          {order.status === 'pago' && order.receipts?.[0] && (
                            <button onClick={() => handlePrint(order, 'recibo')} className="btn-icon" title="Imprimir recibo"><Receipt size={15} /></button>
                          )}
                          {nextAction && (
                            <button
                              onClick={() => advanceStatus(order, nextAction.next)}
                              className="btn-secondary text-xs py-1 px-2"
                            >
                              {nextAction.label} <ChevronRight size={14} />
                            </button>
                          )}
                          {order.status === 'orcamento_enviado' && (
                            <button onClick={() => markRecusado(order)} className="btn-secondary text-xs py-1 px-2 text-red-400">Recusar</button>
                          )}
                          {order.status === 'concluido' && (
                            <button onClick={() => openPayment(order)} className="btn-primary text-xs py-1 px-2">
                              <CheckCircle size={14} /> Registrar pagamento
                            </button>
                          )}
                          {order.status === 'rascunho' && (
                            <button onClick={() => handleDelete(order)} className="btn-icon text-red-400"><Trash2 size={15} /></button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? `Pedido ${editing.order_number}` : 'Novo Pedido'} size="lg">
        <div className="space-y-4 max-h-[70vh] overflow-y-auto pr-1">
          {error && <p className="text-red-400 text-sm">{error}</p>}

          <div className="flex gap-4 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" checked={useQuickClient} onChange={() => setUseQuickClient(true)} />
              Cadastro rápido
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" checked={!useQuickClient} onChange={() => setUseQuickClient(false)} />
              Cliente existente
            </label>
          </div>

          {useQuickClient ? (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">Nome do cliente *</label>
                <input value={clientName} onChange={(e) => setClientName(e.target.value)} className="form-input" />
              </div>
              <div>
                <label className="form-label">Telefone</label>
                <input value={clientPhone} onChange={(e) => setClientPhone(e.target.value)} className="form-input" />
              </div>
            </div>
          ) : (
            <div>
              <label className="form-label">Cliente *</label>
              <select value={clientId} onChange={(e) => setClientId(e.target.value)} className="form-input">
                <option value="">Selecione...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.razao_social}</option>
                ))}
              </select>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Validade do orçamento</label>
              <input type="date" value={quoteValidUntil} onChange={(e) => setQuoteValidUntil(e.target.value)} className="form-input" />
            </div>
            <div>
              <label className="form-label">Desconto</label>
              <input
                value={formatCurrencyInput(discountAmount)}
                onChange={(e) => setDiscountAmount(parseCurrencyInput(e.target.value))}
                className="form-input"
              />
            </div>
          </div>

          <div>
            <label className="form-label">Observações</label>
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} className="form-input min-h-[60px]" />
          </div>

          <div className="border-t border-steel-600/20 pt-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-fog-100">Itens</h3>
              <div className="flex gap-2">
                {catalog.length > 0 && (
                  <select
                    defaultValue=""
                    onChange={(e) => { if (e.target.value) { addItemFromCatalog(e.target.value); e.target.value = ''; } }}
                    className="form-input text-sm w-auto"
                  >
                    <option value="">+ Do catálogo</option>
                    {catalog.map((c) => (
                      <option key={c.id} value={c.id}>{c.name} — {formatCurrency(c.default_price)}</option>
                    ))}
                  </select>
                )}
                <button onClick={addBlankItem} className="btn-secondary text-sm"><Plus size={14} /> Item</button>
              </div>
            </div>

            {items.length === 0 ? (
              <p className="text-steel-500 text-sm">Nenhum item adicionado.</p>
            ) : (
              <div className="space-y-2">
                {items.map((it) => (
                  <div key={it.key} className="grid grid-cols-12 gap-2 items-end bg-navy-800/30 p-2 rounded-lg">
                    <div className="col-span-5">
                      <input
                        value={it.description}
                        onChange={(e) => updateItem(it.key, { description: e.target.value })}
                        className="form-input text-sm"
                        placeholder="Descrição"
                      />
                    </div>
                    <div className="col-span-2">
                      <input
                        value={formatDecimalInput(it.quantity, 2)}
                        onChange={(e) => updateItem(it.key, { quantity: parseDecimalInput(e.target.value, 2) || 0 })}
                        className="form-input text-sm"
                        placeholder="Qtd"
                      />
                    </div>
                    <div className="col-span-3">
                      <input
                        value={formatCurrencyInput(it.unit_price)}
                        onChange={(e) => updateItem(it.key, { unit_price: parseCurrencyInput(e.target.value) })}
                        className="form-input text-sm"
                        placeholder="Valor unit."
                      />
                    </div>
                    <div className="col-span-1 text-right text-sm text-steel-400">
                      {formatCurrency(it.quantity * it.unit_price)}
                    </div>
                    <div className="col-span-1 flex justify-end">
                      <button onClick={() => removeItem(it.key)} className="btn-icon text-red-400"><X size={14} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-3 text-right space-y-1 text-sm">
              <p className="text-steel-400">Subtotal: {formatCurrency(draftSubtotal)}</p>
              {discountAmount > 0 && <p className="text-steel-400">Desconto: - {formatCurrency(discountAmount)}</p>}
              <p className="text-fog-100 font-bold text-base">Total: {formatCurrency(draftTotal)}</p>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? <Loader2 size={16} className="animate-spin" /> : 'Salvar'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal open={paymentOpen} onClose={() => setPaymentOpen(false)} title="Registrar pagamento" size="sm">
        <div className="space-y-4">
          {editing && (
            <p className="text-steel-400 text-sm">
              Pedido <strong className="text-fog-100">{editing.order_number}</strong> — {formatCurrency(editing.total)}
            </p>
          )}
          <div>
            <label className="form-label">Forma de pagamento</label>
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className="form-input">
              <option value="PIX">PIX</option>
              <option value="Dinheiro">Dinheiro</option>
              <option value="Cartão">Cartão</option>
              <option value="Transferência">Transferência</option>
              <option value="Boleto">Boleto</option>
            </select>
          </div>
          <div>
            <label className="form-label">Data do pagamento</label>
            <input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} className="form-input" />
          </div>
          <div>
            <label className="form-label">Observações</label>
            <textarea value={paymentNotes} onChange={(e) => setPaymentNotes(e.target.value)} className="form-input min-h-[60px]" />
          </div>
          <div className="flex justify-end gap-2">
            <button onClick={() => setPaymentOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handlePayment} disabled={saving} className="btn-primary">
              {saving ? <Loader2 size={16} className="animate-spin" /> : 'Emitir recibo'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
