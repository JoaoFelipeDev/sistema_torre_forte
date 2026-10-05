/** Distância em km entre dois pontos (fórmula de Haversine). */
export function distanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function formatDistanceKm(km: number | null | undefined): string {
  if (km == null || !Number.isFinite(km)) return '';
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return `${km.toFixed(1)} km`;
}

export async function geocodeAddress(address: string): Promise<{ lat: number; lng: number } | null> {
  const query = address.trim().replace(/\*+/g, ' ').replace(/\s+/g, ' ');
  if (!query) return null;
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=1`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'pt-BR', 'User-Agent': 'TorreForte/1.0' } });
    const data = await res.json();
    if (Array.isArray(data) && data.length > 0) {
      return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
    }
  } catch {
    // ignore
  }
  return null;
}

export interface GeoPoint {
  latitude?: number | null;
  longitude?: number | null;
  city?: string | null;
  state?: string | null;
}

/** Ordena credenciados: mesma cidade/UF primeiro, depois por distância quando houver coordenadas. */
export function sortCredenciadosByProximity<T extends GeoPoint & { id: string }>(
  credenciados: T[],
  origin: GeoPoint | null | undefined
): (T & { distanceKm?: number | null })[] {
  if (!origin) return credenciados.map((c) => ({ ...c, distanceKm: null }));

  const hasOriginCoords =
    origin.latitude != null &&
    origin.longitude != null &&
    Number.isFinite(origin.latitude) &&
    Number.isFinite(origin.longitude);

  return credenciados
    .map((c) => {
      let distance: number | null = null;
      if (
        hasOriginCoords &&
        c.latitude != null &&
        c.longitude != null &&
        Number.isFinite(c.latitude) &&
        Number.isFinite(c.longitude)
      ) {
        distance = distanceKm(origin.latitude!, origin.longitude!, c.latitude, c.longitude);
      }

      const sameCity =
        origin.city &&
        c.city &&
        origin.city.toLowerCase().trim() === c.city.toLowerCase().trim();
      const sameState =
        origin.state &&
        c.state &&
        origin.state.toLowerCase().trim() === c.state.toLowerCase().trim();

      return { ...c, distanceKm: distance, sameCity, sameState };
    })
    .sort((a, b) => {
      if (a.sameCity !== b.sameCity) return a.sameCity ? -1 : 1;
      if (a.sameState !== b.sameState) return a.sameState ? -1 : 1;
      if (a.distanceKm != null && b.distanceKm != null) return a.distanceKm - b.distanceKm;
      if (a.distanceKm != null) return -1;
      if (b.distanceKm != null) return 1;
      return 0;
    })
    .map(({ sameCity: _sc, sameState: _ss, ...rest }) => rest);
}
