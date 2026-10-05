import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPin, Navigation } from 'lucide-react';
import { formatDistanceKm, sortCredenciadosByProximity, type GeoPoint } from '../../lib/geo';
import type { Credenciado } from '../../types';

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

function pinIcon(color: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="36" viewBox="0 0 32 40">
    <path d="M16 0C9.373 0 4 5.373 4 12c0 9 12 28 12 28S28 21 28 12C28 5.373 22.627 0 16 0z" fill="${color}" stroke="white" stroke-width="2"/>
    <circle cx="16" cy="12" r="5" fill="white"/>
  </svg>`;
  return L.divIcon({ html: svg, className: '', iconSize: [28, 36], iconAnchor: [14, 36], popupAnchor: [0, -36] });
}

interface NearbyCredenciadosMapProps {
  origin: GeoPoint | null;
  credenciados: Credenciado[];
  originLabel?: string;
  onUseGps?: () => void;
  gpsLoading?: boolean;
}

export default function NearbyCredenciadosMap({
  origin,
  credenciados,
  originLabel = 'Sua posição',
  onUseGps,
  gpsLoading,
}: NearbyCredenciadosMapProps) {
  const mapDivRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.Marker[]>([]);
  const [ready, setReady] = useState(false);

  const ranked = useMemo(
    () => sortCredenciadosByProximity(credenciados, origin).slice(0, 8),
    [credenciados, origin],
  );
  const mapped = useMemo(
    () => ranked.filter((c) => c.latitude != null && c.longitude != null),
    [ranked],
  );

  const hasOrigin = origin?.latitude != null && origin?.longitude != null;

  useEffect(() => {
    if (!mapDivRef.current || mapRef.current) return;
    const map = L.map(mapDivRef.current, { zoomControl: true, attributionControl: false }).setView([-22.9, -43.2], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(map);
    mapRef.current = map;
    setReady(true);
    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    const bounds: L.LatLng[] = [];

    if (hasOrigin) {
      const marker = L.marker([origin!.latitude!, origin!.longitude!], { icon: pinIcon('#1B3A4B'), zIndexOffset: 800 })
        .bindPopup(`<strong>${originLabel}</strong>`);
      marker.addTo(map);
      markersRef.current.push(marker);
      bounds.push(L.latLng(origin!.latitude!, origin!.longitude!));
    }

    for (const c of mapped) {
      const marker = L.marker([c.latitude!, c.longitude!], { icon: pinIcon('#91AF00') })
        .bindPopup(`<strong>${c.razao_social}</strong><br/>${[c.city, c.state].filter(Boolean).join('/')}${c.distanceKm != null ? `<br/>${formatDistanceKm(c.distanceKm)}` : ''}`);
      marker.addTo(map);
      markersRef.current.push(marker);
      bounds.push(L.latLng(c.latitude!, c.longitude!));
    }

    if (bounds.length === 1) map.setView(bounds[0], 12);
    else if (bounds.length > 1) map.fitBounds(L.latLngBounds(bounds), { padding: [28, 28], maxZoom: 13 });
    window.setTimeout(() => map.invalidateSize(), 80);
    window.setTimeout(() => map.invalidateSize(), 320);
  }, [mapped, hasOrigin, origin, originLabel, ready]);

  return (
    <div className="space-y-2" data-testid="nearby-credenciados-map">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-steel-400 uppercase tracking-wide flex items-center gap-1">
          <MapPin size={14} /> Credenciados perto de você
        </p>
        {onUseGps && (
          <button type="button" className="btn-secondary text-xs py-1 gap-1" onClick={onUseGps} disabled={gpsLoading}>
            {gpsLoading ? <Loader2 size={12} className="animate-spin" /> : <Navigation size={12} />}
            Usar minha localização
          </button>
        )}
      </div>
      {!hasOrigin && (
        <p className="text-xs text-ink-muted">
          Cadastre o endereço da empresa ou permita a localização para ver a distância no mapa.
        </p>
      )}
      <div ref={mapDivRef} className="h-52 w-full rounded-lg overflow-hidden border border-steel-600/20 z-0" />
      {ranked.length > 0 && (
        <ul className="max-h-28 overflow-y-auto text-xs space-y-1">
          {ranked.map((c) => (
            <li key={c.id} className="flex justify-between gap-2 text-ink">
              <span className="truncate">{c.razao_social}</span>
              <span className="text-ink-muted whitespace-nowrap">
                {[c.city, c.state].filter(Boolean).join('/')}
                {c.distanceKm != null ? ` · ${formatDistanceKm(c.distanceKm)}` : ''}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
