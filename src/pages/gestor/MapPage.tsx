import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Loader2, MapPin, RefreshCw, Truck, Fuel, Eye, EyeOff, AlertCircle } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { Credenciado, FuelStation } from '../../types';
import { CREDENCIADO_TYPE_LABELS } from '../../lib/utils';

// Fix Leaflet default marker icon path issue with bundlers
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface MapEntity {
  id: string;
  kind: 'credenciado' | 'posto';
  name: string;
  address: string;
  city: string;
  state: string;
  phone?: string;
  extra?: string;
  status: string;
  latitude?: number | null;
  longitude?: number | null;
}

function buildAddress(e: { address?: string; city?: string; state?: string }) {
  return [e.address, e.city, e.state, 'Brasil'].filter(Boolean).join(', ');
}

async function geocode(address: string): Promise<{ lat: number; lng: number } | null> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(address)}&limit=1`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'pt-BR', 'User-Agent': 'FleetManager/1.0' } });
    const data = await res.json();
    if (data.length > 0) return { lat: parseFloat(data[0].lat), lng: parseFloat(data[0].lon) };
  } catch { /* ignore */ }
  return null;
}

function createIcon(kind: 'credenciado' | 'posto', status: string) {
  const isInactive = status !== 'ativo';
  const colors = {
    credenciado: isInactive ? '#94a3b8' : '#2563eb',
    posto:       isInactive ? '#94a3b8' : '#d97706',
  };
  const color = colors[kind];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="40" viewBox="0 0 32 40">
    <path d="M16 0C9.373 0 4 5.373 4 12c0 9 12 28 12 28S28 21 28 12C28 5.373 22.627 0 16 0z" fill="${color}" stroke="white" stroke-width="2"/>
    <circle cx="16" cy="12" r="6" fill="white"/>
    ${kind === 'credenciado'
      ? `<path d="M13 9h6M13 12h6M13 15h4" stroke="${color}" stroke-width="1.8" stroke-linecap="round"/>`
      : `<circle cx="16" cy="12" r="3" fill="${color}"/>`
    }
  </svg>`;
  return L.divIcon({
    html: svg,
    className: '',
    iconSize: [32, 40],
    iconAnchor: [16, 40],
    popupAnchor: [0, -40],
  });
}

export default function MapPage() {
  const mapRef = useRef<L.Map | null>(null);
  const mapDivRef = useRef<HTMLDivElement>(null);
  const markersRef = useRef<L.Marker[]>([]);

  const [entities, setEntities] = useState<MapEntity[]>([]);
  const [loading, setLoading] = useState(true);
  const [geocoding, setGeocoding] = useState(false);
  const [geocodedCount, setGeocodedCount] = useState(0);
  const [showCredenciados, setShowCredenciados] = useState(true);
  const [showPostos, setShowPostos] = useState(true);
  const [totalItems, setTotalItems] = useState(0);
  const [withCoords, setWithCoords] = useState(0);

  // Load data from Supabase
  async function loadData() {
    setLoading(true);
    const [cr, ps] = await Promise.all([
      supabase.from('credenciados').select('id,razao_social,address,city,state,phone,type,status,latitude,longitude').eq('status', 'ativo'),
      supabase.from('fuel_stations').select('id,name,address,city,state,phone,supplier_type,status,latitude,longitude').eq('status', 'ativo'),
    ]);

    const items: MapEntity[] = [];
    (cr.data ?? []).forEach((c: Credenciado & { latitude?: number; longitude?: number }) => {
      items.push({
        id: c.id, kind: 'credenciado',
        name: c.razao_social,
        address: c.address ?? '',
        city: c.city ?? '',
        state: c.state ?? '',
        phone: c.phone,
        extra: CREDENCIADO_TYPE_LABELS[c.type] ?? c.type,
        status: c.status,
        latitude: c.latitude,
        longitude: c.longitude,
      });
    });
    (ps.data ?? []).forEach((p: FuelStation & { latitude?: number; longitude?: number }) => {
      items.push({
        id: p.id, kind: 'posto',
        name: p.name,
        address: p.address ?? '',
        city: p.city ?? '',
        state: p.state ?? '',
        phone: p.phone,
        extra: p.supplier_type,
        status: p.status,
        latitude: p.latitude,
        longitude: p.longitude,
      });
    });

    setEntities(items);
    setTotalItems(items.length);
    setWithCoords(items.filter((e) => e.latitude && e.longitude).length);
    setLoading(false);
  }

  // Geocode entities that don't have coordinates yet
  const geocodeAll = useCallback(async (list: MapEntity[]) => {
    const pending = list.filter((e) => !e.latitude || !e.longitude);
    if (pending.length === 0) return;
    setGeocoding(true);
    setGeocodedCount(0);

    for (let i = 0; i < pending.length; i++) {
      const e = pending[i];
      const addr = buildAddress(e);
      if (!addr.replace(',', '').trim()) continue;

      const coords = await geocode(addr);
      if (coords) {
        const table = e.kind === 'credenciado' ? 'credenciados' : 'fuel_stations';
        await supabase.from(table).update({ latitude: coords.lat, longitude: coords.lng }).eq('id', e.id);
        setEntities((prev) =>
          prev.map((x) => x.id === e.id ? { ...x, latitude: coords.lat, longitude: coords.lng } : x)
        );
      }
      setGeocodedCount(i + 1);
      // Rate-limit Nominatim (1 req/s)
      if (i < pending.length - 1) await new Promise((r) => setTimeout(r, 1100));
    }
    setGeocoding(false);
  }, []);

  // Initialize map
  useEffect(() => {
    if (!mapDivRef.current || mapRef.current) return;
    const map = L.map(mapDivRef.current, {
      center: [-15.8, -47.9],
      zoom: 5,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    return () => { map.remove(); mapRef.current = null; };
  }, []);

  // Load data on mount
  useEffect(() => { loadData(); }, []);

  // Geocode pending items after data loads
  useEffect(() => {
    if (!loading && entities.length > 0) geocodeAll(entities);
  }, [loading, entities, geocodeAll]);

  // Render/update markers whenever entities or visibility toggles change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const positioned: L.LatLng[] = [];

    entities.forEach((e) => {
      if (!e.latitude || !e.longitude) return;
      if (e.kind === 'credenciado' && !showCredenciados) return;
      if (e.kind === 'posto' && !showPostos) return;

      const icon = createIcon(e.kind, e.status);
      const marker = L.marker([e.latitude, e.longitude], { icon });

      const kindLabel = e.kind === 'credenciado' ? 'Credenciado' : 'Posto de Combustível';
      const kindColor = e.kind === 'credenciado' ? '#2563eb' : '#d97706';
      marker.bindPopup(`
        <div style="min-width:200px;font-family:system-ui,sans-serif">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">
            <span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${kindColor};flex-shrink:0"></span>
            <span style="font-size:10px;text-transform:uppercase;letter-spacing:.05em;color:${kindColor};font-weight:600">${kindLabel}</span>
          </div>
          <p style="font-weight:700;font-size:14px;color:#111;margin:0 0 4px">${e.name}</p>
          ${e.extra ? `<p style="font-size:12px;color:#6b7280;margin:0 0 2px">${e.extra}</p>` : ''}
          ${e.address ? `<p style="font-size:12px;color:#374151;margin:0 0 2px">${e.address}</p>` : ''}
          ${e.city ? `<p style="font-size:12px;color:#374151;margin:0 0 6px">${e.city}/${e.state}</p>` : ''}
          ${e.phone ? `<p style="font-size:12px;color:#374151;margin:0"><strong>Tel:</strong> ${e.phone}</p>` : ''}
        </div>
      `, { maxWidth: 280 });

      marker.addTo(map);
      markersRef.current.push(marker);
      positioned.push(L.latLng(e.latitude, e.longitude));
    });

    if (positioned.length > 0) {
      map.fitBounds(L.latLngBounds(positioned), { padding: [40, 40], maxZoom: 13 });
    }
  }, [entities, showCredenciados, showPostos]);

  const credenciadoCount = entities.filter((e) => e.kind === 'credenciado' && e.latitude).length;
  const postoCount = entities.filter((e) => e.kind === 'posto' && e.latitude).length;
  const pendingGeocode = entities.filter((e) => !e.latitude || !e.longitude).length;

  return (
    <div className="flex flex-col h-full p-6 gap-4">
      {/* Header */}
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Mapa de Credenciados e Postos</h1>
          <p className="text-gray-500 text-sm mt-0.5">Localização geográfica de credenciados e postos de combustível</p>
        </div>
        <button
          onClick={() => { loadData(); }}
          disabled={loading || geocoding}
          className="btn-secondary"
        >
          <RefreshCw size={15} className={loading || geocoding ? 'animate-spin' : ''} />
          Atualizar
        </button>
      </div>

      {/* Stats + controls */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          onClick={() => setShowCredenciados((v) => !v)}
          className={`card p-4 text-left border-l-4 transition-opacity ${showCredenciados ? 'border-blue-500' : 'border-gray-200 opacity-60'}`}
        >
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <Truck size={14} className="text-blue-600" />
              <p className="text-xs text-gray-500">Credenciados</p>
            </div>
            {showCredenciados ? <Eye size={13} className="text-gray-400" /> : <EyeOff size={13} className="text-gray-400" />}
          </div>
          <p className="text-2xl font-bold text-blue-600">{credenciadoCount}</p>
          <p className="text-xs text-gray-400">no mapa</p>
        </button>

        <button
          onClick={() => setShowPostos((v) => !v)}
          className={`card p-4 text-left border-l-4 transition-opacity ${showPostos ? 'border-amber-500' : 'border-gray-200 opacity-60'}`}
        >
          <div className="flex items-center justify-between mb-1">
            <div className="flex items-center gap-2">
              <Fuel size={14} className="text-amber-600" />
              <p className="text-xs text-gray-500">Postos</p>
            </div>
            {showPostos ? <Eye size={13} className="text-gray-400" /> : <EyeOff size={13} className="text-gray-400" />}
          </div>
          <p className="text-2xl font-bold text-amber-600">{postoCount}</p>
          <p className="text-xs text-gray-400">no mapa</p>
        </button>

        <div className="card p-4 border-l-4 border-gray-200">
          <div className="flex items-center gap-2 mb-1">
            <MapPin size={14} className="text-gray-500" />
            <p className="text-xs text-gray-500">Localizados</p>
          </div>
          <p className="text-2xl font-bold text-gray-900">{entities.filter((e) => e.latitude && e.longitude).length}</p>
          <p className="text-xs text-gray-400">de {totalItems} cadastrados</p>
        </div>

        <div className={`card p-4 border-l-4 ${geocoding ? 'border-blue-400 bg-blue-50' : pendingGeocode > 0 ? 'border-yellow-400 bg-yellow-50' : 'border-emerald-400 bg-emerald-50'}`}>
          <div className="flex items-center gap-2 mb-1">
            {geocoding
              ? <Loader2 size={14} className="text-blue-600 animate-spin" />
              : pendingGeocode > 0
              ? <AlertCircle size={14} className="text-yellow-600" />
              : <MapPin size={14} className="text-emerald-600" />
            }
            <p className="text-xs text-gray-500">Geocodificação</p>
          </div>
          {geocoding ? (
            <>
              <p className="text-sm font-semibold text-blue-700">Processando...</p>
              <p className="text-xs text-gray-400">{geocodedCount} de {entities.filter((e) => !e.latitude || !e.longitude).length + geocodedCount}</p>
            </>
          ) : pendingGeocode > 0 ? (
            <>
              <p className="text-sm font-semibold text-yellow-700">{pendingGeocode} pendentes</p>
              <p className="text-xs text-gray-400">sem endereço ou não localizado</p>
            </>
          ) : (
            <>
              <p className="text-sm font-semibold text-emerald-700">Todos localizados</p>
              <p className="text-xs text-gray-400">coordenadas salvas</p>
            </>
          )}
        </div>
      </div>

      {/* Legend */}
      <div className="card px-4 py-3 flex items-center gap-6 flex-wrap">
        <span className="text-xs font-semibold text-gray-500 uppercase">Legenda</span>
        <div className="flex items-center gap-2">
          <svg width="18" height="22" viewBox="0 0 32 40" className="flex-shrink-0">
            <path d="M16 0C9.373 0 4 5.373 4 12c0 9 12 28 12 28S28 21 28 12C28 5.373 22.627 0 16 0z" fill="#2563eb" stroke="white" strokeWidth="2"/>
            <circle cx="16" cy="12" r="6" fill="white"/>
          </svg>
          <span className="text-sm text-gray-700">Credenciado (ativo)</span>
        </div>
        <div className="flex items-center gap-2">
          <svg width="18" height="22" viewBox="0 0 32 40" className="flex-shrink-0">
            <path d="M16 0C9.373 0 4 5.373 4 12c0 9 12 28 12 28S28 21 28 12C28 5.373 22.627 0 16 0z" fill="#d97706" stroke="white" strokeWidth="2"/>
            <circle cx="16" cy="12" r="6" fill="white"/>
          </svg>
          <span className="text-sm text-gray-700">Posto de Combustível</span>
        </div>
        <div className="flex items-center gap-2">
          <svg width="18" height="22" viewBox="0 0 32 40" className="flex-shrink-0">
            <path d="M16 0C9.373 0 4 5.373 4 12c0 9 12 28 12 28S28 21 28 12C28 5.373 22.627 0 16 0z" fill="#94a3b8" stroke="white" strokeWidth="2"/>
            <circle cx="16" cy="12" r="6" fill="white"/>
          </svg>
          <span className="text-sm text-gray-700">Inativo</span>
        </div>
        <span className="text-xs text-gray-400 ml-auto">Clique nos marcadores para ver detalhes. Clique nos cards para mostrar/ocultar camadas.</span>
      </div>

      {/* Map */}
      <div className="card overflow-hidden flex-1 min-h-[500px] relative">
        {loading && (
          <div className="absolute inset-0 z-10 bg-white/80 flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <Loader2 size={28} className="animate-spin text-blue-600" />
              <p className="text-gray-500 text-sm">Carregando dados...</p>
            </div>
          </div>
        )}
        <div ref={mapDivRef} className="w-full h-full" style={{ minHeight: 500 }} />
      </div>
    </div>
  );
}
