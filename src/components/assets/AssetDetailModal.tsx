import { useEffect, useState } from 'react';
import { Anchor, Car } from 'lucide-react';
import Modal from '../Modal';
import AssetHistoryTimeline from './AssetHistoryTimeline';
import { AssetHistoryKind } from '../../lib/asset-history';
import { fetchVesselEngines } from '../../lib/vessel-engines';
import { Vehicle, Vessel, VesselEngine } from '../../types';
import { ASSET_STATUS_LABELS } from '../../lib/utils';

type Tab = 'dados' | 'historico';

interface AssetDetailModalProps {
  open: boolean;
  onClose: () => void;
  kind: AssetHistoryKind;
  vehicle?: Vehicle | null;
  vessel?: Vessel | null;
  clientName?: string;
}

export default function AssetDetailModal({
  open,
  onClose,
  kind,
  vehicle,
  vessel,
  clientName,
}: AssetDetailModalProps) {
  const [tab, setTab] = useState<Tab>('historico');
  const [engines, setEngines] = useState<VesselEngine[]>([]);

  useEffect(() => {
    if (!open || kind !== 'vessel' || !vessel?.id) {
      setEngines([]);
      return;
    }
    void fetchVesselEngines(vessel.id).then(setEngines);
  }, [open, kind, vessel?.id]);

  const asset = kind === 'vehicle' ? vehicle : vessel;
  if (!open || !asset) return null;

  const title =
    kind === 'vehicle'
      ? `${(vehicle as Vehicle).plate} — ${vehicle!.brand} ${vehicle!.model}`
      : (vessel as Vessel).name;

  const assetId = asset.id;

  return (
    <Modal open={open} onClose={onClose} title={title} size="xl">
      <div className="flex border-b border-steel-600/25 mb-4">
        <button
          type="button"
          onClick={() => setTab('dados')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'dados' ? 'border-brass-500 text-brass-500' : 'border-transparent text-steel-400 hover:text-fog-200'
          }`}
        >
          Dados
        </button>
        <button
          type="button"
          onClick={() => setTab('historico')}
          className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
            tab === 'historico' ? 'border-brass-500 text-brass-500' : 'border-transparent text-steel-400 hover:text-fog-200'
          }`}
        >
          Histórico de OS
        </button>
      </div>

      {tab === 'dados' ? (
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div className="col-span-2 flex items-center gap-2 text-steel-400">
            {kind === 'vehicle' ? <Car size={18} /> : <Anchor size={18} />}
            <span>{clientName ?? '—'}</span>
            <span className="badge bg-navy-800 text-steel-400 ml-auto">
              {ASSET_STATUS_LABELS[asset.status] ?? asset.status}
            </span>
          </div>
          {kind === 'vehicle' && vehicle && (
            <>
              <Info label="Placa" value={vehicle.plate} />
              <Info label="Renavam" value={vehicle.renavam ?? '—'} />
              <Info label="Marca / Modelo" value={`${vehicle.brand} ${vehicle.model}`} />
              <Info label="Ano" value={String(vehicle.year)} />
              <Info label="KM atual" value={vehicle.current_km?.toLocaleString('pt-BR') ?? '—'} />
              <Info label="Cap. tanque" value={vehicle.tank_capacity_liters ? `${vehicle.tank_capacity_liters.toLocaleString('pt-BR')} L` : '—'} />
              <Info label="Combustível" value={vehicle.fuel_type ?? '—'} />
            </>
          )}
          {kind === 'vessel' && vessel && (
            <>
              <Info label="Nome" value={vessel.name} />
              <Info label="Registro" value={vessel.registration_number ?? '—'} />
              <Info label="Tipo" value={vessel.vessel_type ?? '—'} />
              <Info label="Fabricante" value={vessel.manufacturer ?? '—'} />
              <Info label="Horímetro atual (embarcação)" value={vessel.hour_meter?.toLocaleString('pt-BR') ?? '—'} />
              <Info label="Horímetro início contrato" value={vessel.contract_hour_meter?.toLocaleString('pt-BR') ?? '—'} />
              <Info label="Cap. tanque" value={vessel.tank_capacity_liters ? `${vessel.tank_capacity_liters.toLocaleString('pt-BR')} L` : '—'} />
              {engines.length > 0 && (
                <div className="col-span-2 space-y-2">
                  <p className="text-xs text-steel-500 uppercase">Motores ({engines.length})</p>
                  <div className="space-y-2">
                    {engines.map((engine) => (
                      <div key={engine.id} className="bg-navy-800/50 rounded-lg p-3 text-sm">
                        <p className="font-medium text-fog-100">{engine.name}</p>
                        <p className="text-steel-400 text-xs mt-1">
                          {[engine.manufacturer, engine.model].filter(Boolean).join(' ') || '—'}
                          {engine.power_hp ? ` · ${engine.power_hp} HP` : ''}
                          {` · ${engine.hour_meter.toLocaleString('pt-BR')} h`}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
          {asset.notes && (
            <div className="col-span-2">
              <p className="text-xs text-steel-500 uppercase mb-1">Observações</p>
              <p className="text-fog-200 bg-navy-800/50 rounded-lg p-3">{asset.notes}</p>
            </div>
          )}
        </div>
      ) : (
        <AssetHistoryTimeline kind={kind} assetId={assetId} />
      )}
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-navy-800/50 rounded-lg p-3">
      <p className="text-xs text-steel-500 mb-0.5">{label}</p>
      <p className="font-medium text-fog-100">{value}</p>
    </div>
  );
}
