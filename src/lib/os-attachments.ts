import type { AssetType } from '../types';

export function pickDefaultAssetType(vehicleCount: number, vesselCount: number): AssetType {
  if (vehicleCount === 0 && vesselCount > 0) return 'embarcacao';
  return 'veiculo';
}

export function pickDefaultAssetId(
  assetType: AssetType,
  vehicles: { id: string }[],
  vessels: { id: string }[],
): { vehicle_id: string; vessel_id: string } {
  if (assetType === 'embarcacao') {
    return { vehicle_id: '', vessel_id: vessels.length === 1 ? vessels[0].id : '' };
  }
  return { vehicle_id: vehicles.length === 1 ? vehicles[0].id : '', vessel_id: '' };
}
