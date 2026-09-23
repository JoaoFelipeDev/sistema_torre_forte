import { BUDGET_STATUS_LABELS, OS_STATUS_LABELS, getMaintenanceTypeLabel } from './utils';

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
  title: 'Título',
  description: 'Descrição',
  diagnosis: 'Diagnóstico',
  razao_social: 'Razão social',
  email: 'E-mail',
  full_name: 'Nome',
  invoice_number: 'Nota fiscal',
  priority: 'Prioridade',
  maintenance_type: 'Tipo de manutenção',
  notes: 'Observações',
  total_parts: 'Peças',
  total_services: 'Serviços',
  total_labor: 'Material',
  contractual_discount_percent: 'Desconto contratual (%)',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  INSERT: 'Cadastro',
  UPDATE: 'Alteração',
  DELETE: 'Exclusão',
  APPROVE: 'Aprovação',
  REJECT: 'Reprovação',
};

/** Cores legíveis em fundo claro (texto escuro + fundo suave). */
export const AUDIT_ACTION_COLORS: Record<string, string> = {
  INSERT: 'bg-brass-500/15 text-ink border border-brass-500/25',
  UPDATE: 'bg-accent-orange/15 text-ink border border-accent-orange/25',
  DELETE: 'bg-signal-red-600/10 text-signal-red-600 border border-signal-red-600/20',
  APPROVE: 'bg-brass-500/15 text-ink border border-brass-500/25',
  REJECT: 'bg-signal-red-600/10 text-signal-red-600 border border-signal-red-600/20',
};

export const AUDIT_TABLE_LABELS: Record<string, string> = {
  service_orders: 'Ordens de serviço',
  budgets: 'Orçamentos',
  budget_items: 'Itens de orçamento',
  contracts: 'Contratos',
  contract_empenhos: 'Empenhos',
  clients: 'Clientes',
  credenciados: 'Credenciados',
  profiles: 'Usuários',
  vehicles: 'Veículos',
  vessels: 'Embarcações',
  machines: 'Máquinas',
  aircraft: 'Aeronaves',
  financial_transactions: 'Movimentações financeiras',
  fuel_supplies: 'Abastecimentos',
  fuel_stations: 'Postos',
  preventive_plans: 'Planos preventivos',
  notifications: 'Notificações',
  service_order_invites: 'Convites de cotação',
  service_order_attachments: 'Anexos da OS',
  business_expenses: 'Despesas',
  catalog_items: 'Catálogo',
  vessel_inspections: 'Inspeções de embarcação',
  vessel_inspection_items: 'Itens de inspeção',
};

export const AUDIT_ROLE_LABELS: Record<string, string> = {
  gestor: 'Gestor',
  cliente: 'Cliente',
  credenciado: 'Credenciado',
  admin: 'Administrador',
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

export function auditTableLabel(table: string): string {
  return AUDIT_TABLE_LABELS[table] ?? table.replace(/_/g, ' ');
}

export function auditRoleLabel(role?: string | null): string {
  if (!role) return '—';
  return AUDIT_ROLE_LABELS[role] ?? role.charAt(0).toUpperCase() + role.slice(1);
}

function money(n: unknown): string | null {
  if (typeof n !== 'number' || Number.isNaN(n)) return null;
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(n);
}

function pickStr(data: Record<string, unknown> | null | undefined, ...keys: string[]): string | null {
  if (!data) return null;
  for (const k of keys) {
    const v = data[k];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
}

/** Referência legível do registro (OS, contrato, nome…) em vez do UUID. */
export function auditRecordLabel(
  tableName: string,
  recordId?: string | null,
  oldData?: Record<string, unknown> | null,
  newData?: Record<string, unknown> | null,
): string {
  const data = newData ?? oldData;
  const os = pickStr(data, 'os_number');
  const title = pickStr(data, 'title');
  const contract = pickStr(data, 'contract_number');
  const name = pickStr(data, 'razao_social', 'full_name', 'name', 'plate');
  const email = pickStr(data, 'email');
  const invoice = pickStr(data, 'invoice_number');
  const status = pickStr(data, 'status');
  const amount = money(data?.amount ?? data?.approved_value ?? data?.total_value);

  switch (tableName) {
    case 'service_orders':
      if (os && title) return `${os} — ${title}`;
      if (os) return os;
      break;
    case 'budgets':
      if (os) return amount ? `Orçamento ${os} (${amount})` : `Orçamento ${os}`;
      if (amount) return `Orçamento ${amount}`;
      break;
    case 'contracts':
      if (contract) return contract;
      break;
    case 'clients':
    case 'credenciados':
      if (name) return name;
      break;
    case 'profiles':
      if (name && email) return `${name} (${email})`;
      if (name || email) return name ?? email!;
      break;
    case 'vehicles':
      if (name) return `Veículo ${name}`;
      break;
    case 'vessels':
      if (name) return name;
      break;
    case 'financial_transactions': {
      const type = pickStr(data, 'transaction_type') ?? 'Movimentação';
      return amount ? `${type} · ${amount}` : type;
    }
    case 'fuel_supplies':
      if (amount) return `Abastecimento ${amount}`;
      break;
    default:
      if (os) return os;
      if (contract) return contract;
      if (name) return name;
      if (invoice) return `NF ${invoice}`;
      if (status && amount) return `${status} · ${amount}`;
  }

  if (recordId) {
    return `ID ${recordId.slice(0, 8)}…`;
  }
  return '—';
}

function formatVal(key: string, val: unknown): string {
  if (val === null || val === undefined) return '—';
  if (typeof val === 'number' && FINANCIAL_KEYS.has(key)) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val);
  }
  if (typeof val === 'boolean') return val ? 'Sim' : 'Não';
  if (key === 'status' && typeof val === 'string') {
    return OS_STATUS_LABELS[val] ?? BUDGET_STATUS_LABELS[val] ?? val;
  }
  if (key === 'maintenance_type' && typeof val === 'string') {
    return getMaintenanceTypeLabel(val);
  }
  if (key === 'role' && typeof val === 'string') {
    return auditRoleLabel(val);
  }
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
        label: LABELS[key] ?? key.replace(/_/g, ' '),
        from: '—',
        to: formatVal(key, val),
        financial: FINANCIAL_KEYS.has(key),
      }));
  }

  if (action === 'DELETE' && oldData) {
    return [{
      field: 'id',
      label: 'Registro removido',
      from: auditRecordLabel('', null, oldData, null) !== '—'
        ? auditRecordLabel('', null, oldData, null)
        : String(oldData.id ?? '—'),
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
      label: LABELS[key] ?? key.replace(/_/g, ' '),
      from: formatVal(key, oldVal),
      to: formatVal(key, newVal),
      financial: FINANCIAL_KEYS.has(key),
    });
  });

  return changes.sort((a, b) => Number(b.financial) - Number(a.financial));
}
