import { supabase } from './supabase';
import type { VesselEngine } from '../types';

export interface VesselEngineDraft {
  id?: string;
  name: string;
  manufacturer: string;
  model: string;
  power_hp: number | '';
  serial_number: string;
  fuel_type: string;
  contract_hour_meter: number | '';
  hour_meter: number | '';
  notes: string;
}

export function emptyEngineDraft(partial?: Partial<VesselEngineDraft>): VesselEngineDraft {
  return {
    name: '',
    manufacturer: '',
    model: '',
    power_hp: '',
    serial_number: '',
    fuel_type: '',
    contract_hour_meter: partial?.contract_hour_meter ?? 0,
    hour_meter: partial?.hour_meter ?? '',
    notes: '',
    ...partial,
  };
}

export function legacyEngineDraft(vessel: {
  motorization?: string | null;
  engine_power_hp?: number | null;
  contract_hour_meter?: number | null;
  hour_meter?: number | null;
}): VesselEngineDraft {
  return emptyEngineDraft({
    name: vessel.motorization?.trim() || 'Motor principal',
    power_hp: vessel.engine_power_hp ?? '',
    contract_hour_meter: vessel.contract_hour_meter ?? vessel.hour_meter ?? 0,
    hour_meter: vessel.hour_meter ?? '',
  });
}

export function draftFromEngine(engine: VesselEngine): VesselEngineDraft {
  return {
    id: engine.id,
    name: engine.name,
    manufacturer: engine.manufacturer ?? '',
    model: engine.model ?? '',
    power_hp: engine.power_hp ?? '',
    serial_number: engine.serial_number ?? '',
    fuel_type: engine.fuel_type ?? '',
    contract_hour_meter: engine.contract_hour_meter ?? 0,
    hour_meter: engine.hour_meter ?? '',
    notes: engine.notes ?? '',
  };
}

export async function fetchVesselEngines(vesselId: string): Promise<VesselEngine[]> {
  const { data } = await supabase
    .from('vessel_engines')
    .select('*')
    .eq('vessel_id', vesselId)
    .order('sort_order')
    .order('created_at');
  return (data ?? []) as VesselEngine[];
}

function toNumber(value: number | '' | undefined | null, fallback = 0): number {
  if (value === '' || value == null || Number.isNaN(Number(value))) return fallback;
  return Number(value);
}

export function summarizeEngines(engines: VesselEngineDraft[]) {
  const filled = engines.filter((e) => e.name.trim());
  const contractHours = filled.map((e) => toNumber(e.contract_hour_meter, 0));
  const currentHours = filled.map((e) => toNumber(e.hour_meter, toNumber(e.contract_hour_meter, 0)));
  return {
    engine_count: filled.length,
    motorization: filled.map((e) => e.name.trim()).join('; ') || null,
    engine_power_hp: filled.length === 1 ? toNumber(filled[0].power_hp, 0) || null : null,
    contract_hour_meter: contractHours.length ? Math.max(...contractHours) : 0,
    hour_meter: currentHours.length ? Math.max(...currentHours) : 0,
  };
}

export async function saveVesselEngines(vesselId: string, engines: VesselEngineDraft[]): Promise<string | null> {
  const filled = engines
    .map((engine, index) => ({ engine, index }))
    .filter(({ engine }) => engine.name.trim());

  if (filled.length === 0) {
    await supabase.from('vessel_engines').delete().eq('vessel_id', vesselId);
    return null;
  }

  for (const { engine } of filled) {
    if (!engine.name.trim()) return 'Informe o nome de cada motor cadastrado.';
    if (toNumber(engine.contract_hour_meter, -1) < 0) return 'Horímetro inicial do motor inválido.';
  }

  const { data: existing } = await supabase
    .from('vessel_engines')
    .select('id')
    .eq('vessel_id', vesselId);

  const keepIds = new Set(filled.map(({ engine }) => engine.id).filter(Boolean) as string[]);
  const deleteIds = (existing ?? [])
    .map((row) => row.id as string)
    .filter((id) => !keepIds.has(id));

  if (deleteIds.length > 0) {
    const { error } = await supabase.from('vessel_engines').delete().in('id', deleteIds);
    if (error) return error.message;
  }

  for (const { engine, index } of filled) {
    const payload = {
      vessel_id: vesselId,
      name: engine.name.trim(),
      manufacturer: engine.manufacturer.trim() || null,
      model: engine.model.trim() || null,
      power_hp: engine.power_hp === '' ? null : Number(engine.power_hp),
      serial_number: engine.serial_number.trim() || null,
      fuel_type: engine.fuel_type.trim() || null,
      contract_hour_meter: toNumber(engine.contract_hour_meter, 0),
      hour_meter: toNumber(engine.hour_meter, toNumber(engine.contract_hour_meter, 0)),
      notes: engine.notes.trim() || null,
      sort_order: index,
      updated_at: new Date().toISOString(),
    };

    if (engine.id) {
      const { hour_meter: _hourMeter, ...updatePayload } = payload;
      const { error } = await supabase.from('vessel_engines').update(updatePayload).eq('id', engine.id);
      if (error) return error.message;
    } else {
      const { error } = await supabase.from('vessel_engines').insert(payload);
      if (error) return error.message;
    }
  }

  return null;
}
