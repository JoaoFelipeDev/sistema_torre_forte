import { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { supabase } from '../lib/supabase';

export interface ClientFleetAccess {
  vessels: boolean;
  vehicles: boolean;
  machines: boolean;
  aircraft: boolean;
  loading: boolean;
}

const EMPTY: ClientFleetAccess = {
  vessels: false,
  vehicles: false,
  machines: false,
  aircraft: false,
  loading: true,
};

/** Tipos de frota visíveis no menu do cliente (com base nos ativos cadastrados no contrato). */
export function useClientFleetAccess(): ClientFleetAccess | null {
  const { profile } = useAuth();
  const [access, setAccess] = useState<ClientFleetAccess>(EMPTY);

  useEffect(() => {
    if (profile?.role !== 'cliente' || !profile.client_id) {
      return;
    }

    let cancelled = false;
    const clientId = profile.client_id;

    async function load() {
      setAccess((prev) => ({ ...prev, loading: true }));
      const [vehicles, vessels, machines, aircraft] = await Promise.all([
        supabase.from('vehicles').select('id', { count: 'exact', head: true }).eq('client_id', clientId),
        supabase.from('vessels').select('id', { count: 'exact', head: true }).eq('client_id', clientId),
        supabase.from('machines').select('id', { count: 'exact', head: true }).eq('client_id', clientId),
        supabase.from('aircraft').select('id', { count: 'exact', head: true }).eq('client_id', clientId),
      ]);

      if (cancelled) return;
      setAccess({
        vehicles: (vehicles.count ?? 0) > 0,
        vessels: (vessels.count ?? 0) > 0,
        machines: (machines.count ?? 0) > 0,
        aircraft: (aircraft.count ?? 0) > 0,
        loading: false,
      });
    }

    void load();
    return () => { cancelled = true; };
  }, [profile?.role, profile?.client_id]);

  if (profile?.role !== 'cliente') return null;
  return access;
}

export const FLEET_MODULE_ACCESS: Record<string, keyof Omit<ClientFleetAccess, 'loading'>> = {
  vessels: 'vessels',
  vehicles: 'vehicles',
  machines: 'machines',
  aircraft: 'aircraft',
};

export function isFleetModuleAllowed(module: string, access: ClientFleetAccess | null): boolean {
  const key = FLEET_MODULE_ACCESS[module];
  if (!key) return true;
  if (!access || access.loading) return true;
  return access[key];
}
