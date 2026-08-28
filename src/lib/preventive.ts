import { PreventivePlan, PreventiveAssetType, PreventiveIntervalType } from '../types';

export const PREVENTIVE_INTERVAL_LABELS: Record<PreventiveIntervalType, string> = {  km: 'Quilometragem (km)',
  horas: 'Horímetro (h)',
  dias: 'Calendário (dias)',
};

export const PREVENTIVE_ASSET_LABELS: Record<PreventiveAssetType, string> = {
  veiculo: 'Veículo',
  embarcacao: 'Embarcação',
  maquina: 'Máquina',
  aeronave: 'Aeronave',
};

export type PreventiveUrgency = 'ok' | 'due_soon' | 'overdue';

const DUE_SOON_DAYS = 7;
const DUE_SOON_KM_RATIO = 0.1;

export function computeNextDueFields(
  intervalType: PreventiveIntervalType,
  intervalValue: number,
  lastDoneValue?: number | null,
  lastDoneDate?: string | null,
  currentMeter?: number
): { next_due_value: number | null; next_due_date: string | null } {
  if (intervalType === 'dias') {
    const base = lastDoneDate ? new Date(lastDoneDate) : new Date();
    const next = new Date(base);
    next.setDate(next.getDate() + intervalValue);
    return {
      next_due_value: null,
      next_due_date: next.toISOString().slice(0, 10),
    };
  }

  const baseMeter = lastDoneValue ?? currentMeter ?? 0;
  return {
    next_due_value: baseMeter + intervalValue,
    next_due_date: null,
  };
}

export function getPreventiveUrgency(
  plan: Pick<
    PreventivePlan,
    'interval_type' | 'interval_value' | 'next_due_value' | 'next_due_date' | 'active'
  >,
  currentMeter?: number
): PreventiveUrgency {
  if (!plan.active) return 'ok';

  if (plan.interval_type === 'dias' && plan.next_due_date) {
    const due = new Date(plan.next_due_date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 0) return 'overdue';
    if (diffDays <= DUE_SOON_DAYS) return 'due_soon';
    return 'ok';
  }

  if (
    (plan.interval_type === 'km' || plan.interval_type === 'horas') &&
    plan.next_due_value != null &&
    currentMeter != null
  ) {
    if (currentMeter >= plan.next_due_value) return 'overdue';
    const remaining = plan.next_due_value - currentMeter;
    const threshold = Math.max(plan.interval_value * DUE_SOON_KM_RATIO, 1);
    if (remaining <= threshold) return 'due_soon';
  }

  return 'ok';
}

export function urgencyBadgeClass(urgency: PreventiveUrgency): string {
  if (urgency === 'overdue') return 'bg-signal-red-600/10 text-signal-red-600';
  if (urgency === 'due_soon') return 'bg-accent-orange/15 text-accent-orange';
  return 'bg-signal-green-600/10 text-signal-green-600';
}

export function urgencyLabel(urgency: PreventiveUrgency): string {
  if (urgency === 'overdue') return 'Atrasada';
  if (urgency === 'due_soon') return 'Vencendo';
  return 'Em dia';
}

export function formatDueSummary(
  plan: Pick<PreventivePlan, 'interval_type' | 'next_due_value' | 'next_due_date'>
): string {
  if (plan.interval_type === 'dias' && plan.next_due_date) {
    return new Date(plan.next_due_date + 'T12:00:00').toLocaleDateString('pt-BR');
  }
  if (plan.next_due_value != null) {
    const unit = plan.interval_type === 'km' ? 'km' : 'h';
    return `${plan.next_due_value.toLocaleString('pt-BR')} ${unit}`;
  }
  return '—';
}

export function countByUrgency(
  plans: Array<{ urgency: PreventiveUrgency }>
): { overdue: number; due_soon: number; ok: number } {
  return plans.reduce(
    (acc, p) => {
      acc[p.urgency === 'overdue' ? 'overdue' : p.urgency === 'due_soon' ? 'due_soon' : 'ok'] += 1;
      return acc;
    },
    { overdue: 0, due_soon: 0, ok: 0 }
  );
}

export function getPlanCurrentMeter(plan: PreventivePlan): number | undefined {
  if (plan.asset_type === 'veiculo' && plan.vehicles) return plan.vehicles.current_km;
  if (plan.asset_type === 'embarcacao' && plan.vessels) return plan.vessels.hour_meter;
  if (plan.asset_type === 'maquina' && plan.machines) {
    return plan.interval_type === 'km'
      ? (plan.machines.current_km ?? plan.machines.current_hours ?? undefined)
      : (plan.machines.current_hours ?? plan.machines.current_km ?? undefined);
  }
  if (plan.asset_type === 'aeronave' && plan.aircraft) return plan.aircraft.flight_hours ?? undefined;
  return undefined;
}

export function getPlanAssetLabel(plan: PreventivePlan): string {
  if (plan.asset_type === 'veiculo' && plan.vehicles) {
    return `${plan.vehicles.plate} — ${plan.vehicles.brand} ${plan.vehicles.model}`;
  }
  if (plan.asset_type === 'embarcacao' && plan.vessels) {
    return `${plan.vessels.name} (${plan.vessels.vessel_type})`;
  }
  if (plan.asset_type === 'maquina' && plan.machines) {
    return `${plan.machines.name} (${plan.machines.machine_type})`;
  }
  if (plan.asset_type === 'aeronave' && plan.aircraft) {
    return `${plan.aircraft.registration} (${plan.aircraft.aircraft_type})`;
  }
  return '—';
}

export function getPlanContractId(plan: PreventivePlan): string | undefined {
  if (plan.asset_type === 'veiculo') return plan.vehicles?.contract_id ?? undefined;
  if (plan.asset_type === 'embarcacao') return plan.vessels?.contract_id ?? undefined;
  if (plan.asset_type === 'maquina') return plan.machines?.contract_id ?? undefined;
  if (plan.asset_type === 'aeronave') return plan.aircraft?.contract_id ?? undefined;
  return undefined;
}

/** Recalcula campos do plano a partir da leitura REAL de conclusão da OS (nunca meter_at_open). */
export function applyPlanCompletionFromOs(
  plan: Pick<PreventivePlan, 'interval_type' | 'interval_value'>,
  completion: { meter_at_completion?: number | null; completion_due_date?: string | null },
): { last_done_value: number | null; last_done_date: string | null; next_due_value: number | null; next_due_date: string | null } {
  if (plan.interval_type === 'dias') {
    const lastDoneDate = completion.completion_due_date ?? new Date().toISOString().slice(0, 10);
    const next = computeNextDueFields(plan.interval_type, plan.interval_value, null, lastDoneDate);
    return {
      last_done_value: null,
      last_done_date: lastDoneDate,
      next_due_value: next.next_due_value,
      next_due_date: next.next_due_date,
    };
  }

  const meter = completion.meter_at_completion ?? 0;
  const next = computeNextDueFields(plan.interval_type, plan.interval_value, meter, null);
  return {
    last_done_value: Math.round(meter),
    last_done_date: null,
    next_due_value: next.next_due_value,
    next_due_date: next.next_due_date,
  };
}
