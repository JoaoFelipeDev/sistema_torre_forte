import { supabase } from './supabase';
import { OsStatus } from '../types';
import { OS_STATUS_LABELS } from './utils';

export type AssetHistoryKind = 'vehicle' | 'vessel';

export interface AssetHistoryEntry {
  id: string;
  os_number: string;
  title: string;
  status: OsStatus;
  statusLabel: string;
  opened_at: string;
  finished_at?: string | null;
  approved_value: number;
  credenciado?: string;
  maintenance_type: string;
}

const OS_SELECT = `
  id, os_number, title, status, opened_at, finished_at, approved_value, maintenance_type,
  credenciados(razao_social)
`;

export async function fetchAssetServiceHistory(
  kind: AssetHistoryKind,
  assetId: string,
): Promise<AssetHistoryEntry[]> {
  const column = kind === 'vehicle' ? 'vehicle_id' : 'vessel_id';
  const { data, error } = await supabase
    .from('service_orders')
    .select(OS_SELECT)
    .eq(column, assetId)
    .order('opened_at', { ascending: false });

  if (error) throw new Error(error.message);

  return (data ?? []).map((row) => ({
    id: row.id,
    os_number: row.os_number,
    title: row.title,
    status: row.status as OsStatus,
    statusLabel: OS_STATUS_LABELS[row.status as OsStatus] ?? row.status,
    opened_at: row.opened_at,
    finished_at: row.finished_at,
    approved_value: row.approved_value ?? 0,
    credenciado: row.credenciados?.razao_social,
    maintenance_type: row.maintenance_type,
  }));
}

export function sumApprovedValue(entries: AssetHistoryEntry[]): number {
  return entries.reduce((sum, e) => sum + (e.approved_value ?? 0), 0);
}
