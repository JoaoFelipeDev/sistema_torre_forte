import { supabase } from './supabase';
import { formatPhoneBr, toWhatsAppPhone } from './prospeccao';
import { sortCredenciadosByProximity, type GeoPoint } from './geo';
import type { NearbyWorkshop } from '../types';

export function workshopWhatsAppUrl(phone: string | null | undefined, clientName?: string): string {
  const digits = toWhatsAppPhone(phone ?? '');
  if (!digits) return '';
  const who = clientName?.trim() || 'um cliente da Torre Forte';
  const text = `Olá! Aqui é da empresa ${who}. Vocês fazem serviços para a Torre Forte? São credenciados da Torre Forte?`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function workshopPhoneLabel(phone?: string | null): string {
  return formatPhoneBr(phone);
}

export async function fetchNearbyWorkshops(origin?: GeoPoint | null): Promise<NearbyWorkshop[]> {
  const { data, error } = await supabase.rpc('nearby_workshops_for_client', {
    p_lat: origin?.latitude ?? null,
    p_lng: origin?.longitude ?? null,
  });
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as NearbyWorkshop[];
  return sortCredenciadosByProximity(rows, origin);
}
