import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPin, MessageCircle, Navigation, Phone } from 'lucide-react';
import { formatDistanceKm, type GeoPoint } from '../../lib/geo';
import { workshopPhoneLabel, workshopWhatsAppUrl } from '../../lib/nearby-workshops';
import type { NearbyWorkshop } from '../../types';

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

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

interface NearbyCredenciadosMapProps {
  origin: GeoPoint | null;
  workshops: NearbyWorkshop[];
  originLabel?: string;
  clientName?: string;
  selectedId?: string | null;
  onSelect?: (workshop: NearbyWorkshop) => void;
  onUseGps?: () => void;
  gpsLoading?: boolean;
}

export default function NearbyCredenciadosMap({
  origin,
  workshops,
  originLabel = 'Sua posição',
  clientName,
  selectedId,
  onSelect,
  onUseGps,
  gpsLoading,
}: NearbyCredenciadosMapProps) {
  const mapDivRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.Marker[]>([]);
  const [ready, setReady] = useState(false);

  const ranked = useMemo(() => workshops.slice(0, 40), [workshops]);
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
        .bindPopup(`<strong>${escapeHtml(originLabel)}</strong>`);
      marker.addTo(map);
      markersRef.current.push(marker);
      bounds.push(L.latLng(origin!.latitude!, origin!.longitude!));
    }

    for (const c of mapped) {
      const color = c.kind === 'rede' ? '#91AF00' : '#F07122';
      const kindLabel = c.kind === 'rede' ? 'Rede Torre Forte' : 'Oficina da região';
      const marker = L.marker([c.latitude!, c.longitude!], { icon: pinIcon(color) })
        .bindPopup(`<strong>${escapeHtml(c.name)}</strong><br/>${escapeHtml(kindLabel)}<br/>${escapeHtml([c.city, c.state].filter(Boolean).join('/'))}${c.phone ? `<br/>${escapeHtml(workshopPhoneLabel(c.phone))}` : ''}${c.distanceKm != null ? `<br/>${formatDistanceKm(c.distanceKm)}` : ''}`);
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
          <MapPin size={14} /> Oficinas perto de você
        </p>
        {onUseGps && (
          <button type="button" className="btn-secondary text-xs py-1 gap-1" onClick={onUseGps} disabled={gpsLoading}>
            {gpsLoading ? <Loader2 size={12} className="animate-spin" /> : <Navigation size={12} />}
            Usar minha localização
          </button>
        )}
      </div>
      <p className="text-[11px] text-ink-muted">
        Verde = já é da rede Torre Forte. Laranja = oficina da planilha da região. Ligue no WhatsApp e pergunte se atendem a Torre Forte. Depois indique qual deve receber o orçamento.
      </p>
      {!hasOrigin && (
        <p className="text-xs text-ink-muted">
          Cadastre o endereço da empresa ou permita a localização para ver a distância no mapa.
        </p>
      )}
      <div ref={mapDivRef} className="h-52 w-full rounded-lg overflow-hidden border border-steel-600/20 z-0" />
      {ranked.length > 0 && (
        <ul className="max-h-52 overflow-y-auto text-xs space-y-1.5">
          {ranked.map((c) => {
            const wa = workshopWhatsAppUrl(c.phone, clientName);
            const selected = selectedId === c.id;
            return (
              <li
                key={c.id}
                className={`rounded-lg border px-2 py-2 ${selected ? 'border-brass-500 bg-brass-500/10' : 'border-steel-600/20'}`}
              >
                <div className="flex justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-medium text-ink truncate">{c.name}</p>
                    <p className="text-ink-muted">
                      {c.kind === 'rede' ? 'Rede Torre Forte' : 'Oficina da região'}
                      {' · '}
                      {[c.city, c.state].filter(Boolean).join('/')}
                      {c.distanceKm != null ? ` · ${formatDistanceKm(c.distanceKm)}` : ''}
                    </p>
                    {c.phone && (
                      <p className="text-ink mt-0.5 flex items-center gap-1">
                        <Phone size={11} /> {workshopPhoneLabel(c.phone)}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      className="btn-secondary text-[11px] py-0.5 px-2 gap-1"
                    >
                      <MessageCircle size={11} /> WhatsApp
                    </a>
                  )}
                  {onSelect && (
                    <button
                      type="button"
                      className={`text-[11px] py-0.5 px-2 rounded-md border ${selected ? 'bg-navy-800 text-fog-100 border-navy-800' : 'border-steel-600/30 text-ink'}`}
                      onClick={() => onSelect(c)}
                    >
                      {selected ? 'Indicada para o orçamento' : 'Indicar esta oficina'}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {ranked.length === 0 && (
        <p className="text-xs text-ink-muted">Nenhuma oficina na região liberada pelo gestor. Peça para incluir as cidades vizinhas no cadastro.</p>
      )}
    </div>
  );
}
