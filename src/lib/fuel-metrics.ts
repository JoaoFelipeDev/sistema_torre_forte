/** Métricas de abastecimento (modelo do vídeo): consumo, custo/unidade e autonomia. */

export type FuelAssetKind = 'veiculo' | 'embarcacao';

export interface FuelMetricsInput {
  assetType: FuelAssetKind;
  liters: number;
  pricePerLiter: number;
  /** Hodômetro/horímetro inicial */
  odometerStart?: number | null;
  /** Hodômetro/horímetro final */
  odometerEnd?: number | null;
  /** Km informados manualmente (veículo); tem prioridade sobre a diferença de hodômetro */
  distanceTraveled?: number | null;
  /** Capacidade do tanque em litros (opcional) */
  tankCapacityLiters?: number | null;
  /** Se > 0, usa como consumo em vez da fórmula automática */
  manualConsumption?: number | null;
}

export interface FuelMetricsResult {
  /** Horas navegadas ou km percorridos */
  usageUnits: number;
  /** L/h (embarcação) ou km/L (veículo) */
  consumption: number;
  totalCost: number;
  /** R$/h ou R$/km */
  costRate: number;
  /** Autonomia em h ou km — null se sem capacidade ou sem consumo */
  autonomy: number | null;
  consumptionUnit: 'l/h' | 'km/l';
  costRateUnit: 'R$/h' | 'R$/km';
  autonomyUnit: 'h' | 'km';
}

function positive(n: number | null | undefined): number {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? v : 0;
}

/** Diferença final − inicial quando ambos válidos e final > inicial */
export function meterDelta(start?: number | null, end?: number | null): number {
  const s = Number(start);
  const e = Number(end);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
  const d = e - s;
  return d > 0 ? d : 0;
}

export function computeFuelMetrics(input: FuelMetricsInput): FuelMetricsResult {
  const liters = positive(input.liters);
  const price = positive(input.pricePerLiter);
  const totalCost = liters * price;
  const isVehicle = input.assetType === 'veiculo';

  const fromMeters = meterDelta(input.odometerStart, input.odometerEnd);
  const distance = positive(input.distanceTraveled);
  const usageUnits = isVehicle ? (distance > 0 ? distance : fromMeters) : fromMeters;

  const manual = positive(input.manualConsumption);
  let consumption = 0;
  if (manual > 0) {
    consumption = manual;
  } else if (usageUnits > 0 && liters > 0) {
    consumption = isVehicle ? usageUnits / liters : liters / usageUnits;
  }

  const costRate = usageUnits > 0 && totalCost > 0 ? totalCost / usageUnits : 0;

  const capacity = positive(input.tankCapacityLiters);
  let autonomy: number | null = null;
  if (capacity > 0 && consumption > 0) {
    autonomy = isVehicle ? capacity * consumption : capacity / consumption;
  }

  return {
    usageUnits,
    consumption,
    totalCost,
    costRate,
    autonomy,
    consumptionUnit: isVehicle ? 'km/l' : 'l/h',
    costRateUnit: isVehicle ? 'R$/km' : 'R$/h',
    autonomyUnit: isVehicle ? 'km' : 'h',
  };
}
