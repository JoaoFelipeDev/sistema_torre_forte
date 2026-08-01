const FINANCIAL_KEYS = new Set([
  'total_value',
  'committed_value',
  'executed_value',
  'invoiced_value',
  'paid_value',
  'available_balance',
  'approved_value',
  'amount',
  'balance_before',
  'balance_after',
  'transaction_type',
  'status',
  'block_overdraft',
]);

const LABELS: Record<string, string> = {
  total_value: 'Valor contratado',
  committed_value: 'Empenhado',
  executed_value: 'Executado',
  invoiced_value: 'Faturado',
  paid_value: 'Pago',
  available_balance: 'Saldo',
  approved_value: 'Valor aprovado',
  amount: 'Valor',
  balance_before: 'Saldo antes',
  balance_after: 'Saldo depois',
  transaction_type: 'Tipo movimentação',
  status: 'Status',
  block_overdraft: 'Bloqueia estouro',
  role: 'Perfil',
  active: 'Ativo',
  os_number: 'Nº OS',
  contract_number: 'Nº contrato',
};

function formatVal(key: string, val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'number' && FINANCIAL_KEYS.has(key)) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  }
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não';
  return String(val);
}

export interface AuditChange {
  field: string;
  label: string;
  from: string;
  to: string;
  financial: boolean;
}

export function summarizeAuditChanges(
  action: string,
  oldData?: Record<string, unknown> | null,
  newData?: Record<string, unknown> | null,
): AuditChange[] {
  if (action === 'INSERT' && newData) {
    return Object.entries(newData)
      .filter(([k]) => !['created_at', 'updated_at', 'id'].includes(k))
      .slice(0, 8)
      .map(([key, val]) => ({
        field: key,
        label: LABELS[key] ?? key,
        from: '—',
        to: formatVal(key, val),
        financial: FINANCIAL_KEYS.has(key),
      }));
  }

  if (action === 'DELETE' && oldData) {
    return [{
      field: 'id',
      label: 'Registro removido',
      from: String(oldData.id ?? '—'),
      to: '—',
      financial: false,
    }];
  }

  if (action !== 'UPDATE' || !oldData || !newData) return [];

  const changes: AuditChange[] = [];
  const keys = new Set([...Object.keys(oldData), ...Object.keys(newData)]);

  keys.forEach((key) => {
    if (['updated_at', 'created_at'].includes(key)) return;
    const oldVal = oldData[key];
    const newVal = newData[key];
    if (JSON.stringify(oldVal) === JSON.stringify(newVal)) return;
    changes.push({
      field: key,
      label: LABELS[key] ?? key,
      from: formatVal(key, oldVal),
      to: formatVal(key, newVal),
      financial: FINANCIAL_KEYS.has(key),
    });
  });

  return changes.sort((a, b) => Number(b.financial) - Number(a.financial));
}
