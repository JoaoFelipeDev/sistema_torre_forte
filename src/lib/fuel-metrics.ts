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
  /**
   * Veículo: km percorridos.
   * Embarcação: horas navegadas (modelo do cliente: litros ÷ horas).
   * Tem prioridade sobre a diferença de hodômetro/horímetro.
   */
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
  const directUsage = positive(input.distanceTraveled);
  // Embarcação: horas navegadas diretas (ex.: 50 h) OU delta do horímetro
  // Veículo: km diretos OU delta do hodômetro
  const usageUnits = directUsage > 0 ? directUsage : fromMeters;

  const manual = positive(input.manualConsumption);
  let consumption = 0;
  if (manual > 0) {
    // Override explícito no formulário (não usar em agregados)
    consumption = manual;
  } else if (usageUnits > 0 && liters > 0) {
    consumption = isVehicle ? usageUnits / liters : liters / usageUnits;
  }

  // Custo/unidade sempre pelo uso real (custo ÷ km ou h)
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

/** Faixa plausível de consumo para embarcações (L/h) — aviso não bloqueante no formulário */
export const VESSEL_CONSUMPTION_MIN_LH = 1;
export const VESSEL_CONSUMPTION_MAX_LH = 500;

export function isVesselConsumptionPlausible(lh: number): boolean {
  return lh >= VESSEL_CONSUMPTION_MIN_LH && lh <= VESSEL_CONSUMPTION_MAX_LH;
}

/** Agrega métricas: totais de litros/custo somam todos os registros; L/h e R$/h só dos com uso válido. */
export function aggregateFuelMetrics(
  assetType: FuelAssetKind,
  rows: Array<{
    liters: number;
    pricePerLiter: number;
    totalCost?: number | null;
    odometerStart?: number | null;
    odometerEnd?: number | null;
    distanceTraveled?: number | null;
    tankCapacityLiters?: number | null;
  }>,
): {
  totalLiters: number;
  totalCost: number;
  totalUsage: number;
  avgPrice: number;
  avgConsumption: number;
  avgCostRate: number;
  avgAutonomy: number;
  hasAutonomy: boolean;
} {
  let totalLiters = 0;
  let totalCost = 0;
  let pairedLiters = 0;
  let pairedCost = 0;
  let pairedUsage = 0;
  let sumAutonomyWeighted = 0;
  let autonomyWeight = 0;

  for (const row of rows) {
    const liters = Number(row.liters) || 0;
    const price = Number(row.pricePerLiter) || 0;
    const rowCost = Number(row.totalCost) > 0 ? Number(row.totalCost) : liters * price;
    const m = computeFuelMetrics({
      assetType,
      liters,
      pricePerLiter: price,
      odometerStart: row.odometerStart,
      odometerEnd: row.odometerEnd,
      distanceTraveled: row.distanceTraveled,
      tankCapacityLiters: row.tankCapacityLiters,
    });

    totalLiters += liters;
    totalCost += rowCost;

    if (m.usageUnits > 0) {
      pairedLiters += liters;
      pairedCost += rowCost;
      pairedUsage += m.usageUnits;

      if (m.autonomy != null && m.autonomy > 0) {
        sumAutonomyWeighted += m.autonomy * m.usageUnits;
        autonomyWeight += m.usageUnits;
      }
    }
  }

  const isVehicle = assetType === 'veiculo';
  const avgPrice = totalLiters > 0 ? totalCost / totalLiters : 0;
  const avgConsumption =
    pairedUsage > 0 && pairedLiters > 0
      ? isVehicle
        ? pairedUsage / pairedLiters
        : pairedLiters / pairedUsage
      : 0;
  const avgCostRate = pairedUsage > 0 ? pairedCost / pairedUsage : 0;
  const avgAutonomy = autonomyWeight > 0 ? sumAutonomyWeighted / autonomyWeight : 0;

  return {
    totalLiters,
    totalCost,
    totalUsage: pairedUsage,
    avgPrice,
    avgConsumption,
    avgCostRate,
    avgAutonomy,
    hasAutonomy: autonomyWeight > 0,
  };
}
