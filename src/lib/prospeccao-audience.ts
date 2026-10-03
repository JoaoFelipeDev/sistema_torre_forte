export interface AudienceFilter {
  states: string[];
  city?: string | null;
  cities?: string[];
}

export interface AudienceLead {
  city?: string | null;
  state?: string | null;
  is_sandbox?: boolean;
}

export const BRAZIL_UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA',
  'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN',
  'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const;

export type BrazilUf = (typeof BRAZIL_UFS)[number];

export const UF_LABELS: Record<BrazilUf, string> = {
  AC: 'Acre',
  AL: 'Alagoas',
  AP: 'Amapá',
  AM: 'Amazonas',
  BA: 'Bahia',
  CE: 'Ceará',
  DF: 'Distrito Federal',
  ES: 'Espírito Santo',
  GO: 'Goiás',
  MA: 'Maranhão',
  MT: 'Mato Grosso',
  MS: 'Mato Grosso do Sul',
  MG: 'Minas Gerais',
  PA: 'Pará',
  PB: 'Paraíba',
  PR: 'Paraná',
  PE: 'Pernambuco',
  PI: 'Piauí',
  RJ: 'Rio de Janeiro',
  RN: 'Rio Grande do Norte',
  RS: 'Rio Grande do Sul',
  RO: 'Rondônia',
  RR: 'Roraima',
  SC: 'Santa Catarina',
  SP: 'São Paulo',
  SE: 'Sergipe',
  TO: 'Tocantins',
};

export const BRAZIL_REGIONS: Record<string, BrazilUf[]> = {
  Norte: ['AC', 'AP', 'AM', 'PA', 'RO', 'RR', 'TO'],
  Nordeste: ['AL', 'BA', 'CE', 'MA', 'PB', 'PE', 'PI', 'RN', 'SE'],
  'Centro-Oeste': ['DF', 'GO', 'MT', 'MS'],
  Sudeste: ['ES', 'MG', 'RJ', 'SP'],
  Sul: ['PR', 'RS', 'SC'],
};

const UF_SET = new Set<string>(BRAZIL_UFS);

const UF_BY_NAME = new Map<string, BrazilUf>(
  Object.entries(UF_LABELS).flatMap(([uf, label]) => [
    [normalizeCity(label), uf as BrazilUf],
    [uf.toLowerCase(), uf as BrazilUf],
  ]),
);

export function normalizeCity(raw?: string | null): string {
  return (raw ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function normalizeUf(raw?: string | null): BrazilUf | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  const compact = trimmed.toUpperCase().replace(/[^A-Z]/g, '');
  if (compact.length === 2 && UF_SET.has(compact)) return compact as BrazilUf;
  const byName = UF_BY_NAME.get(normalizeCity(trimmed));
  return byName ?? null;
}

export function emptyAudienceFilter(): AudienceFilter {
  return { states: [], city: null, cities: [] };
}

function collectCities(filter?: AudienceFilter | null): string[] {
  const raw = [
    ...(filter?.cities ?? []),
    ...(filter?.city ? [filter.city] : []),
  ];
  const unique = new Map<string, string>();
  for (const item of raw) {
    const trimmed = item.trim();
    const key = normalizeCity(trimmed);
    if (key && !unique.has(key)) unique.set(key, trimmed);
  }
  return [...unique.values()];
}

export function isEmptyAudience(filter?: AudienceFilter | null): boolean {
  if (!filter) return true;
  const states = (filter.states ?? []).map(normalizeUf).filter(Boolean);
  return states.length === 0 && collectCities(filter).length === 0;
}

export function sanitizeAudienceFilter(filter?: AudienceFilter | null): AudienceFilter {
  const states = [...new Set((filter?.states ?? []).map(normalizeUf).filter((uf): uf is BrazilUf => Boolean(uf)))];
  const cities = collectCities(filter);
  return { states, cities, city: cities[0] ?? null };
}

export function formatAudienceBadge(filter?: AudienceFilter | null): string | null {
  const clean = sanitizeAudienceFilter(filter);
  if (isEmptyAudience(clean)) return null;
  const parts: string[] = [];
  if (clean.states.length) parts.push(clean.states.join(', '));
  if (clean.cities?.length) parts.push(clean.cities.join(', '));
  return `Filtro: ${parts.join(' · ')}`;
}

export function leadMatchesAudience(
  lead: AudienceLead,
  filter?: AudienceFilter | null,
): boolean {
  if (lead.is_sandbox) return false;
  const clean = sanitizeAudienceFilter(filter);
  if (isEmptyAudience(clean)) return true;
  if (clean.states.length) {
    const uf = normalizeUf(lead.state);
    if (!uf || !clean.states.includes(uf)) return false;
  }
  if (clean.cities?.length) {
    const city = normalizeCity(lead.city);
    if (!city || !clean.cities.some((item) => normalizeCity(item) === city)) return false;
  }
  return true;
}

export function applyAudienceLeadFilters<T extends {
  in: (column: string, values: readonly string[]) => T;
  ilike: (column: string, pattern: string) => T;
}>(query: T, filter?: AudienceFilter | null): T {
  const clean = sanitizeAudienceFilter(filter);
  if (clean.states.length) query = query.in('state', clean.states);
  if (clean.cities?.length === 1) query = query.ilike('city', `%${clean.cities[0]}%`);
  else if (clean.cities && clean.cities.length > 1) query = query.in('city', clean.cities);
  return query;
}

export async function fetchRegisteredLeadCities(states: string[]): Promise<Array<{ city: string; n: number }>> {
  const { supabase } = await import('./supabase');
  const { data, error } = await supabase.rpc('prospeccao_lead_cities', { p_states: states });
  if (!error && data) {
    return ((data ?? []) as Array<{ city: string; n: number | string }>)
      .map((row) => ({ city: String(row.city ?? '').trim(), n: Number(row.n) || 0 }))
      .filter((row) => row.city);
  }

  const counts = new Map<string, number>();
  for (let from = 0; ; from += 1000) {
    let query = supabase
      .from('prospeccao_leads')
      .select('city')
      .eq('is_sandbox', false)
      .not('city', 'is', null)
      .range(from, from + 999);
    if (states.length) query = query.in('state', states);
    const { data: rows, error: selectError } = await query;
    if (selectError) throw new Error(selectError.message);
    for (const row of rows ?? []) {
      const city = String((row as { city?: string }).city ?? '').trim();
      if (!city) continue;
      counts.set(city, (counts.get(city) ?? 0) + 1);
    }
    if (!rows || rows.length < 1000) break;
  }
  return [...counts.entries()]
    .map(([city, n]) => ({ city, n }))
    .sort((a, b) => a.city.localeCompare(b.city, 'pt-BR'));
}
