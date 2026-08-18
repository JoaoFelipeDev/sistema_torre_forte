import { Plus, Trash2 } from 'lucide-react';
import type { VesselEngineDraft } from '../../lib/vessel-engines';

interface VesselEnginesEditorProps {
  engines: VesselEngineDraft[];
  onChange: (engines: VesselEngineDraft[]) => void;
  readOnlyHourMeter?: boolean;
}

export default function VesselEnginesEditor({ engines, onChange, readOnlyHourMeter }: VesselEnginesEditorProps) {
  function updateEngine(index: number, patch: Partial<VesselEngineDraft>) {
    onChange(engines.map((engine, i) => (i === index ? { ...engine, ...patch } : engine)));
  }

  function addEngine() {
    onChange([
      ...engines,
      {
        name: '',
        manufacturer: '',
        model: '',
        power_hp: '',
        serial_number: '',
        fuel_type: '',
        contract_hour_meter: 0,
        hour_meter: '',
        notes: '',
      },
    ]);
  }

  function removeEngine(index: number) {
    onChange(engines.filter((_, i) => i !== index));
  }

  return (
    <div className="col-span-2 space-y-3" data-testid="vessel-engines-editor">
      {engines.length === 0 ? (
        <div className="rounded-lg border border-dashed border-steel-600/30 bg-navy-800/30 px-4 py-6 text-center text-sm text-steel-500">
          Nenhum motor cadastrado. Clique em &quot;Adicionar motor&quot; para incluir o primeiro.
        </div>
      ) : (
        engines.map((engine, index) => (
          <div
            key={engine.id ?? `draft-${index}`}
            className="rounded-xl border border-steel-600/25 bg-navy-800/20 p-4 space-y-3"
            data-testid={`vessel-engine-card-${index}`}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="text-sm font-semibold text-fog-100">
                Motor {index + 1}
                {engine.name.trim() ? ` — ${engine.name.trim()}` : ''}
              </p>
              <button
                type="button"
                onClick={() => removeEngine(index)}
                className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-500 transition-colors"
                title="Remover motor"
                data-testid={`vessel-engine-remove-${index}`}
              >
                <Trash2 size={15} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="form-label">Nome / identificação *</label>
                <input
                  value={engine.name}
                  onChange={(e) => updateEngine(index, { name: e.target.value })}
                  className="form-input"
                  placeholder="Ex: Motor babor Cummins 330 HP"
                />
              </div>
              <div>
                <label className="form-label">Fabricante</label>
                <input
                  value={engine.manufacturer}
                  onChange={(e) => updateEngine(index, { manufacturer: e.target.value })}
                  className="form-input"
                  placeholder="Ex: Cummins"
                />
              </div>
              <div>
                <label className="form-label">Modelo</label>
                <input
                  value={engine.model}
                  onChange={(e) => updateEngine(index, { model: e.target.value })}
                  className="form-input"
                  placeholder="Ex: QSB 6.7"
                />
              </div>
              <div>
                <label className="form-label">Potência (HP)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={engine.power_hp}
                  onChange={(e) => updateEngine(index, { power_hp: e.target.value === '' ? '' : Number(e.target.value) })}
                  className="form-input"
                  placeholder="Ex: 330"
                />
              </div>
              <div>
                <label className="form-label">Combustível</label>
                <input
                  value={engine.fuel_type}
                  onChange={(e) => updateEngine(index, { fuel_type: e.target.value })}
                  className="form-input"
                  placeholder="Ex: Diesel"
                />
              </div>
              <div>
                <label className="form-label">Nº de série</label>
                <input
                  value={engine.serial_number}
                  onChange={(e) => updateEngine(index, { serial_number: e.target.value })}
                  className="form-input"
                  placeholder="Opcional"
                />
              </div>
              <div>
                <label className="form-label">Horímetro inicial — contrato (h)</label>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  value={engine.contract_hour_meter}
                  onChange={(e) => updateEngine(index, {
                    contract_hour_meter: e.target.value === '' ? '' : Number(e.target.value),
                  })}
                  className="form-input"
                />
              </div>
              <div>
                <label className="form-label">Horímetro atual (h)</label>
                {readOnlyHourMeter && engine.id ? (
                  <>
                    <input
                      type="text"
                      readOnly
                      value={toHourLabel(engine.hour_meter, engine.contract_hour_meter)}
                      className="form-input bg-navy-900/50 cursor-not-allowed"
                    />
                    <p className="text-xs text-steel-500 mt-1">Atualizado por abastecimentos e preventivas</p>
                  </>
                ) : (
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={engine.hour_meter}
                    onChange={(e) => updateEngine(index, {
                      hour_meter: e.target.value === '' ? '' : Number(e.target.value),
                    })}
                    className="form-input"
                  />
                )}
              </div>
              <div className="sm:col-span-2">
                <label className="form-label">Observações</label>
                <input
                  value={engine.notes}
                  onChange={(e) => updateEngine(index, { notes: e.target.value })}
                  className="form-input"
                  placeholder="Reversor, hélice, revisões, etc."
                />
              </div>
            </div>
          </div>
        ))
      )}

      <button
        type="button"
        onClick={addEngine}
        className="btn-secondary w-full sm:w-auto"
        data-testid="vessel-engine-add"
      >
        <Plus size={16} />
        Adicionar motor
      </button>
    </div>
  );
}

function toHourLabel(current: number | '', contract: number | ''): string {
  const value = current === '' ? contract : current;
  if (value === '' || value == null) return '0,0';
  return Number(value).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
