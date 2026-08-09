import { useEffect, useState, useMemo } from 'react';
import { Anchor, Car, Download, Edit2, Fuel, Loader2, Plus, Search, Trash2, TrendingDown } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { ClientSummary, Contract, FuelStation, Vehicle, Vessel } from '../../types';
import Modal from '../../components/Modal';
import ExportModal from '../../components/ExportModal';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import {
  formatCurrency,
  formatCurrencyInput,
  formatDatetime,
  formatDecimalInput,
  parseCurrencyInput,
  parseDecimalInput,
} from '../../lib/utils';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import { notifyClientUsers } from '../../lib/notifications';
import { useConfirm } from '../../components/ConfirmDialog';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import {
  aggregateFuelMetrics,
  computeFuelMetrics,
  isVesselConsumptionPlausible,
  meterDelta,
} from '../../lib/fuel-metrics';

type AssetType = 'veiculo' | 'embarcacao';

interface FuelSupply {
  id: string;
  client_id: string;
  contract_id?: string;
  asset_type: AssetType;
  vehicle_id?: string;
  vessel_id?: string;
  equipment_name?: string;
  cost_center?: string;
  fuel_type: string;
  driver_name?: string;
  odometer_start?: number | null;
  odometer_reading?: number;
  distance_traveled?: number;
  liters: number;
  price_per_liter: number;
  total_cost: number;
  fuel_station?: string;
  payment_method?: string;
  fuel_consumption?: number;
  operating_cost_rate?: number | null;
  tank_capacity_liters?: number | null;
  full_tank: boolean;
  supply_date: string;
  notes?: string;
  created_at: string;
  clients?: ClientSummary;
  vehicles?: Vehicle;
  vessels?: Vessel;
}

type VehicleWithClient = Vehicle & { clients?: ClientSummary };
type VesselWithClient = Vessel & { clients?: ClientSummary };

const EMPTY_FORM: Partial<FuelSupply> = {
  asset_type: 'veiculo',
  vehicle_id: undefined,
  vessel_id: undefined,
  equipment_name: '',
  cost_center: '',
  fuel_type: 'diesel',
  driver_name: '',
  odometer_start: 0,
  odometer_reading: 0,
  distance_traveled: 0,
  liters: 0,
  price_per_liter: 0,
  fuel_station: '',
  payment_method: 'À Vista',
  fuel_consumption: 0,
  tank_capacity_liters: 0,
  full_tank: false,
  supply_date: new Date().toISOString().slice(0, 16),
  notes: '',
  client_id: '',
  contract_id: undefined,
};

export default function FuelSuppliesPage() {
  const { confirm } = useConfirm();
  const [activeTab, setActiveTab] = useState<AssetType>('veiculo');
  const [supplies, setSupplies] = useState<FuelSupply[]>([]);
  const [vehicles, setVehicles] = useState<VehicleWithClient[]>([]);
  const [vessels, setVessels] = useState<VesselWithClient[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [stations, setStations] = useState<FuelStation[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FuelSupply | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState<Partial<FuelSupply>>({ ...EMPTY_FORM });
  const [exportOpen, setExportOpen] = useState(false);
  const [exportAssetType, setExportAssetType] = useState<AssetType>('veiculo');
  const [exportEquipment, setExportEquipment] = useState<string>('all');

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    const [fs, v, vs, c, ct, st] = await Promise.all([
      supabase.from('fuel_supplies').select('*, clients(razao_social), vehicles(plate,brand,model), vessels(name,vessel_type)').order('supply_date', { ascending: false }),
      supabase.from('vehicles').select('*, clients(razao_social)').order('plate'),
      supabase.from('vessels').select('*, clients(razao_social)').order('name'),
      supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social'),
      supabase.from('contracts').select('id, contract_number, client_id').eq('status', 'ativo'),
      supabase.from('fuel_stations').select('*').eq('status', 'ativo').order('name'),
    ]);
    setSupplies(fs.data as FuelSupply[] ?? []);
    setVehicles(v.data as VehicleWithClient[] ?? []);
    setVessels(vs.data as VesselWithClient[] ?? []);
    setClients(c.data as ClientSummary[] ?? []);
    setContracts(ct.data as Contract[] ?? []);
    setStations(st.data as FuelStation[] ?? []);
    setLoading(false);
  }

  /** Último horímetro/hodômetro do equipamento (busca fresca no banco + fallback do cadastro). */
  function getAssetTankCapacity(assetType: AssetType, equipmentId: string): number {
    if (assetType === 'veiculo') {
      return Number(vehicles.find((v) => v.id === equipmentId)?.tank_capacity_liters) || 0;
    }
    return Number(vessels.find((v) => v.id === equipmentId)?.tank_capacity_liters) || 0;
  }

  async function getLastMeterContext(assetType: AssetType, equipmentId: string) {
    const tankCapacity = getAssetTankCapacity(assetType, equipmentId);
    const col = assetType === 'veiculo' ? 'vehicle_id' : 'vessel_id';
    const { data: last } = await supabase
      .from('fuel_supplies')
      .select('odometer_start, odometer_reading, supply_date')
      .eq('asset_type', assetType)
      .eq(col, equipmentId)
      .order('supply_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (last && ((last.odometer_reading ?? 0) > 0 || (last.odometer_start ?? 0) > 0)) {
      const lastMeter = Number(last.odometer_reading) > 0
        ? Number(last.odometer_reading)
        : Number(last.odometer_start) || 0;
      return { lastMeter, tankCapacity };
    }

    if (assetType === 'veiculo') {
      const veh = vehicles.find((v) => v.id === equipmentId);
      return { lastMeter: Number(veh?.current_km) || 0, tankCapacity };
    }
    const vs = vessels.find((v) => v.id === equipmentId);
    return { lastMeter: Number(vs?.hour_meter) || 0, tankCapacity };
  }

  function openCreate() {
    setEditing(null);
    setForm({ ...EMPTY_FORM, asset_type: activeTab, client_id: clients[0]?.id ?? '' });
    setError('');
    setModalOpen(true);
  }

  function openEdit(s: FuelSupply) {
    setEditing(s);
    setForm({
      ...s,
      supply_date: s.supply_date.slice(0, 16),
      odometer_start: s.odometer_start ?? 0,
      odometer_reading: s.odometer_reading ?? 0,
      distance_traveled: s.distance_traveled ?? 0,
      tank_capacity_liters: s.tank_capacity_liters ?? 0,
      fuel_consumption: s.fuel_consumption ?? 0,
    });
    setError('');
    setModalOpen(true);
  }

  function handleAssetTypeChange(type: AssetType) {
    setForm((prev) => ({
      ...prev,
      asset_type: type,
      vehicle_id: undefined,
      vessel_id: undefined,
      odometer_start: 0,
      odometer_reading: 0,
      distance_traveled: 0,
    }));
  }

  async function handleVehicleSelect(id: string) {
    const veh = vehicles.find((v) => v.id === id);
    setForm((prev) => ({
      ...prev,
      vehicle_id: id,
      equipment_name: veh ? `${veh.plate} - ${veh.brand} ${veh.model}` : '',
      client_id: veh?.client_id ?? prev.client_id,
      cost_center: veh?.cost_center ?? prev.cost_center,
      odometer_reading: 0,
      distance_traveled: 0,
    }));
    const ctx = await getLastMeterContext('veiculo', id);
    setForm((prev) => ({
      ...prev,
      vehicle_id: id,
      // Fluxo do cliente: anterior = último registrado; usuário só lança o atual
      odometer_start: ctx.lastMeter,
      odometer_reading: 0,
      distance_traveled: 0,
      tank_capacity_liters: ctx.tankCapacity > 0 ? ctx.tankCapacity : (prev.tank_capacity_liters ?? 0),
    }));
  }

  async function handleVesselSelect(id: string) {
    const vs = vessels.find((v) => v.id === id);
    setForm((prev) => ({
      ...prev,
      vessel_id: id,
      equipment_name: vs ? vs.name : '',
      client_id: vs?.client_id ?? prev.client_id,
      odometer_reading: 0,
      distance_traveled: 0,
    }));
    const ctx = await getLastMeterContext('embarcacao', id);
    setForm((prev) => ({
      ...prev,
      vessel_id: id,
      odometer_start: ctx.lastMeter,
      odometer_reading: 0,
      distance_traveled: 0,
      tank_capacity_liters: ctx.tankCapacity > 0 ? ctx.tankCapacity : (prev.tank_capacity_liters ?? 0),
    }));
  }

  async function handleSave() {
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    if ((form.liters ?? 0) <= 0) { setError('Litros deve ser maior que zero.'); return; }
    if ((form.price_per_liter ?? 0) <= 0) { setError('Preço por litro deve ser maior que zero.'); return; }
    if (form.asset_type === 'veiculo' && !form.vehicle_id) { setError('Selecione o veículo.'); return; }
    if (form.asset_type === 'embarcacao' && !form.vessel_id) { setError('Selecione a embarcação.'); return; }

    const assetType = form.asset_type ?? 'veiculo';
    const start = Number(form.odometer_start ?? 0);
    const end = Number(form.odometer_reading ?? 0);

    if (assetType === 'embarcacao') {
      if (start <= 0 || end <= 0) {
        setError('Informe horímetro anterior e atual.');
        return;
      }
      if (end <= start) {
        setError('Horímetro final deve ser maior que o inicial.');
        return;
      }
    } else if (start > 0 && end > 0 && end <= start) {
      setError('Hodômetro final deve ser maior que o inicial.');
      return;
    }

    setSaving(true);
    setError('');

    let odometerStart = start > 0 ? start : null;
    let odometerEnd = end > 0 ? end : null;
    let distance = Number(form.distance_traveled ?? 0);

    // Veículo: fallback legado — só leitura final → usa abastecimento anterior como inicial
    if (
      assetType === 'veiculo'
      && (!odometerStart || odometerStart <= 0)
      && odometerEnd
      && odometerEnd > 0
    ) {
      const prevSupplies = supplies
        .filter((s) =>
          s.id !== editing?.id
          && s.asset_type === 'veiculo'
          && s.vehicle_id === form.vehicle_id
          && (s.odometer_reading ?? 0) > 0,
        )
        .sort((a, b) => new Date(b.supply_date).getTime() - new Date(a.supply_date).getTime());
      if (prevSupplies.length > 0) {
        odometerStart = prevSupplies[0].odometer_reading ?? null;
      }
    }

    const delta = meterDelta(odometerStart, odometerEnd);
    if (assetType === 'embarcacao') {
      distance = delta;
    } else if (delta > 0 && !(distance > 0)) {
      distance = delta;
    }

    const metrics = computeFuelMetrics({
      assetType,
      liters: form.liters ?? 0,
      pricePerLiter: form.price_per_liter ?? 0,
      odometerStart,
      odometerEnd,
      distanceTraveled: distance,
      tankCapacityLiters: form.tank_capacity_liters,
      manualConsumption: form.fuel_consumption,
    });

    const payload = {
      client_id: form.client_id,
      contract_id: form.contract_id || null,
      asset_type: assetType,
      vehicle_id: assetType === 'veiculo' ? form.vehicle_id : null,
      vessel_id: assetType === 'embarcacao' ? form.vessel_id : null,
      equipment_name: form.equipment_name,
      cost_center: form.cost_center,
      fuel_type: form.fuel_type,
      driver_name: form.driver_name,
      odometer_start: odometerStart,
      odometer_reading: odometerEnd,
      // Veículo: km | Embarcação: horas navegadas (mesmo campo)
      distance_traveled: distance || null,
      liters: form.liters,
      price_per_liter: form.price_per_liter,
      fuel_station: form.fuel_station,
      payment_method: form.payment_method,
      fuel_consumption: metrics.consumption || null,
      operating_cost_rate: metrics.costRate || null,
      tank_capacity_liters: (form.tank_capacity_liters ?? 0) > 0 ? form.tank_capacity_liters : null,
      full_tank: form.full_tank ?? false,
      supply_date: form.supply_date ? new Date(form.supply_date).toISOString() : new Date().toISOString(),
      notes: form.notes,
      updated_at: new Date().toISOString(),
    };

    if (editing) {
      const { error: e } = await supabase.from('fuel_supplies').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar abastecimento.'); setSaving(false); return; }
    } else {
      const { error: e } = await supabase.from('fuel_supplies').insert(payload);
      if (e) { setError('Erro ao registrar abastecimento.'); setSaving(false); return; }

      const assetLabel = form.asset_type === 'veiculo' ? 'veículo' : 'embarcação';
      const total = (form.liters ?? 0) * (form.price_per_liter ?? 0);
      if (form.client_id) {
        await notifyClientUsers(
          form.client_id,
          'Abastecimento registrado',
          `${form.equipment_name ?? assetLabel}: ${(form.liters ?? 0).toLocaleString('pt-BR')} L — ${formatCurrency(total)}.`,
          'abastecimento',
          'cliente-dashboard',
          { asset_type: form.asset_type, equipment_name: form.equipment_name }
        );
      }
    }

    // Atualiza medidor no cadastro da frota → próximo abastecimento já vem pré-preenchido
    if (odometerEnd && odometerEnd > 0) {
      if (assetType === 'veiculo' && form.vehicle_id) {
        await supabase.from('vehicles').update({
          current_km: odometerEnd,
          updated_at: new Date().toISOString(),
        }).eq('id', form.vehicle_id);
      }
      if (assetType === 'embarcacao' && form.vessel_id) {
        await supabase.from('vessels').update({
          hour_meter: odometerEnd,
          updated_at: new Date().toISOString(),
        }).eq('id', form.vessel_id);
      }
    }

    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function handleDelete(id: string) {
    const ok = await confirm({
      title: 'Excluir abastecimento',
      description: 'Deseja excluir este registro de abastecimento?',
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('fuel_supplies').delete().eq('id', id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'abastecimento'));
      return;
    }
    toast.success('Abastecimento excluído.');
    loadData();
  }

  const tabSupplies = useMemo(() => supplies.filter((s) => s.asset_type === activeTab), [supplies, activeTab]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return tabSupplies.filter((s) =>
      (s.equipment_name ?? '').toLowerCase().includes(q) ||
      (s.driver_name ?? '').toLowerCase().includes(q) ||
      (s.fuel_station ?? '').toLowerCase().includes(q)
    );
  }, [tabSupplies, search]);

  function supplyRowMetrics(s: FuelSupply) {
    const m = computeFuelMetrics({
      assetType: s.asset_type,
      liters: s.liters,
      pricePerLiter: s.price_per_liter,
      odometerStart: s.odometer_start,
      odometerEnd: s.odometer_reading,
      distanceTraveled: s.distance_traveled,
      tankCapacityLiters: s.tank_capacity_liters,
    });
    const hasValidUsage = m.usageUnits > 0;
    return {
      consumption: hasValidUsage && m.consumption > 0 ? m.consumption : 0,
      rate: hasValidUsage && m.costRate > 0 ? m.costRate : 0,
    };
  }

  const consumptionLabel = activeTab === 'veiculo' ? 'Km/L' : 'L/H';
  const costRateLabel = activeTab === 'veiculo' ? 'R$/Km' : 'R$/H';

  const formMetrics = useMemo(
    () =>
      computeFuelMetrics({
        assetType: form.asset_type ?? 'veiculo',
        liters: form.liters ?? 0,
        pricePerLiter: form.price_per_liter ?? 0,
        odometerStart: form.odometer_start,
        odometerEnd: form.odometer_reading,
        distanceTraveled: form.distance_traveled,
        tankCapacityLiters: form.tank_capacity_liters,
        manualConsumption: form.fuel_consumption,
      }),
    [form],
  );

  /** Horímetro/hodômetro atual → recalcula horas/km = atual − último */
  function setMeterField(field: 'odometer_start' | 'odometer_reading', raw: string) {
    const value = parseDecimalInput(raw, 1);
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      const delta = meterDelta(
        field === 'odometer_start' ? value : next.odometer_start,
        field === 'odometer_reading' ? value : next.odometer_reading,
      );
      if (delta > 0) {
        next.distance_traveled = delta;
      }
      return next;
    });
  }

  // ── Métricas ponderadas (custo÷km·h e litros↔uso), agrupadas por equipamento ──
  const consumptionStats = useMemo(() => {
    const unit = activeTab === 'veiculo' ? 'km/l' : 'l/h';
    const costUnit = activeTab === 'veiculo' ? 'R$/km' : 'R$/h';
    const autonomyUnit = activeTab === 'veiculo' ? 'km' : 'h';

    const equipMap = new Map<string, FuelSupply[]>();
    filtered.forEach((s) => {
      const key = s.vehicle_id ?? s.vessel_id ?? s.equipment_name ?? s.id;
      if (!equipMap.has(key)) equipMap.set(key, []);
      equipMap.get(key)!.push(s);
    });

    const toMetricRow = (s: FuelSupply) => ({
      liters: s.liters,
      pricePerLiter: s.price_per_liter,
      totalCost: s.total_cost,
      odometerStart: s.odometer_start,
      odometerEnd: s.odometer_reading,
      distanceTraveled: s.distance_traveled,
      tankCapacityLiters: s.tank_capacity_liters,
    });

    const overall = aggregateFuelMetrics(activeTab, filtered.map(toMetricRow));

    const equipmentRows = Array.from(equipMap.values()).map((supplyList) => {
      const name = supplyList[0]?.equipment_name ?? 'Desconhecido';
      const agg = aggregateFuelMetrics(activeTab, supplyList.map(toMetricRow));
      return {
        name,
        liters: agg.totalLiters,
        cost: agg.totalCost,
        avgConsumption: agg.avgConsumption,
        avgCostRate: agg.avgCostRate,
        avgAutonomy: agg.avgAutonomy,
        unit,
        costUnit,
        autonomyUnit,
      };
    });

    return {
      totalLiters: overall.totalLiters,
      totalCost: overall.totalCost,
      avgPrice: overall.avgPrice,
      avgConsumption: overall.avgConsumption,
      avgCostRate: overall.avgCostRate,
      avgAutonomy: overall.avgAutonomy,
      unit,
      costUnit,
      autonomyUnit,
      count: filtered.length,
      equipmentRows,
      hasAutonomy: overall.hasAutonomy,
    };
  }, [filtered, activeTab]);

  // Export
  function openExport() {
    setExportAssetType(activeTab);
    setExportEquipment('all');
    setExportOpen(true);
  }

  const exportEquipmentOptions = useMemo(() => {
    if (exportAssetType === 'veiculo') {
      return vehicles.map((v) => ({ value: v.id, label: `${v.plate} - ${v.brand} ${v.model}` }));
    }
    return vessels.map((v) => ({ value: v.id, label: v.name }));
  }, [exportAssetType, vehicles, vessels]);

  const exportSource = useMemo(() => {
    let rows = supplies.filter((s) => s.asset_type === exportAssetType);
    if (exportEquipment !== 'all') {
      rows = rows.filter((s) =>
        (exportAssetType === 'veiculo' ? s.vehicle_id : s.vessel_id) === exportEquipment,
      );
    }
    return rows;
  }, [supplies, exportAssetType, exportEquipment]);

  const exportAgg = useMemo(
    () =>
      aggregateFuelMetrics(
        exportAssetType,
        exportSource.map((s) => ({
          liters: s.liters,
          pricePerLiter: s.price_per_liter,
          totalCost: s.total_cost,
          odometerStart: s.odometer_start,
          odometerEnd: s.odometer_reading,
          distanceTraveled: s.distance_traveled,
          tankCapacityLiters: s.tank_capacity_liters,
        })),
      ),
    [exportSource, exportAssetType],
  );

  const exportUnit = exportAssetType === 'veiculo' ? 'km/l' : 'l/h';
  const exportCostUnit = exportAssetType === 'veiculo' ? 'R$/km' : 'R$/h';
  const exportAutonomyUnit = exportAssetType === 'veiculo' ? 'km' : 'h';

  const exportColumns: ExportColumn[] = [
    { key: 'data', label: 'Data/Hora' },
    { key: 'equipamento', label: 'Equipamento' },
    { key: 'combustivel', label: 'Combustível' },
    { key: 'leitura_inicial', label: exportAssetType === 'veiculo' ? 'Hod. Ant.' : 'Hor. Ant.', numeric: true },
    { key: 'leitura_final', label: exportAssetType === 'veiculo' ? 'Hod. Atual' : 'Hor. Atual', numeric: true },
    { key: 'uso', label: exportAssetType === 'veiculo' ? 'Km' : 'Horas', numeric: true },
    { key: 'litros', label: 'Litros', numeric: true },
    { key: 'preco_litro', label: 'Preço/L', currency: true },
    { key: 'custo_total', label: 'Custo', currency: true },
    { key: 'consumo', label: exportAssetType === 'veiculo' ? 'km/L' : 'L/h', numeric: true },
    { key: 'custo_taxa', label: exportAssetType === 'veiculo' ? 'R$/km' : 'R$/h', currency: true },
    { key: 'capacidade', label: 'Tanque (L)', numeric: true },
    { key: 'autonomia', label: exportAssetType === 'veiculo' ? 'Aut. km' : 'Aut. h', numeric: true },
    { key: 'motorista', label: 'Motorista' },
    { key: 'posto', label: 'Posto' },
  ];

  const exportColumnStyles = {
    data: { width: '9%' },
    equipamento: { width: '14%', wrap: true },
    combustivel: { width: '6%' },
    leitura_inicial: { width: '6%', align: 'right' as const },
    leitura_final: { width: '6%', align: 'right' as const },
    uso: { width: '5%', align: 'right' as const },
    litros: { width: '5%', align: 'right' as const },
    preco_litro: { width: '6%', align: 'right' as const },
    custo_total: { width: '7%', align: 'right' as const },
    consumo: { width: '5%', align: 'right' as const },
    custo_taxa: { width: '6%', align: 'right' as const },
    capacidade: { width: '5%', align: 'right' as const },
    autonomia: { width: '5%', align: 'right' as const },
    motorista: { width: '7%', wrap: true },
    posto: { width: '8%', wrap: true },
  };

  const exportRows = useMemo(() => {
    return exportSource.map((s) => {
      const m = computeFuelMetrics({
        assetType: exportAssetType,
        liters: s.liters,
        pricePerLiter: s.price_per_liter,
        odometerStart: s.odometer_start,
        odometerEnd: s.odometer_reading,
        distanceTraveled: s.distance_traveled,
        tankCapacityLiters: s.tank_capacity_liters,
      });
      return {
        data: formatDatetime(s.supply_date),
        equipamento: s.equipment_name ?? '-',
        combustivel: s.fuel_type,
        leitura_inicial: s.odometer_start ?? 0,
        leitura_final: s.odometer_reading ?? 0,
        uso: m.usageUnits,
        litros: s.liters,
        preco_litro: s.price_per_liter,
        custo_total: s.total_cost,
        consumo: m.consumption,
        custo_taxa: m.costRate,
        capacidade: s.tank_capacity_liters ?? 0,
        autonomia: m.autonomy ?? 0,
        motorista: s.driver_name ?? '-',
        posto: s.fuel_station ?? '-',
      };
    });
  }, [exportSource, exportAssetType]);

  const exportSummary: ExportSummaryItem[] = [
    { label: 'Total Litros', value: exportAgg.totalLiters.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) },
    { label: 'Custo Total', value: formatCurrency(exportAgg.totalCost) },
    {
      label: `Consumo Médio (${exportUnit})`,
      value: exportAgg.avgConsumption > 0
        ? exportAgg.avgConsumption.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : '-',
    },
    {
      label: `Custo Médio (${exportCostUnit})`,
      value: exportAgg.avgCostRate > 0 ? formatCurrency(exportAgg.avgCostRate) : '-',
    },
    ...(exportAgg.hasAutonomy
      ? [{
          label: `Autonomia Média (${exportAutonomyUnit})`,
          value: exportAgg.avgAutonomy.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
        }]
      : []),
  ];

  const eqLabel = exportEquipment === 'all'
    ? 'Todos'
    : (exportEquipmentOptions.find((e) => e.value === exportEquipment)?.label ?? 'Todos');
  const tipoLabel = exportAssetType === 'veiculo' ? 'Veículos' : 'Embarcações';

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const val = e.target.type === 'checkbox' ? (e.target as HTMLInputElement).checked : e.target.type === 'number' ? Number(e.target.value) : e.target.value;
    setForm((prev) => ({ ...prev, [field]: val }));
  };

  const filteredContracts = contracts.filter((c) => c.client_id === form.client_id);

  return (
    <div className="p-6 space-y-5">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">Abastecimentos</h1>
          <p className="text-steel-400 text-sm mt-0.5">Controle de combustível e consumo por equipamento</p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <button onClick={openExport} className="btn-secondary"><Download size={16} /> Exportar</button>
          <button onClick={openCreate} className="btn-primary"><Plus size={16} /> Novo Abastecimento</button>
        </div>
      </div>

      {/* Tabs */}
      <div className="card p-1.5 inline-flex gap-1">
        <button
          onClick={() => setActiveTab('veiculo')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'veiculo' ? 'bg-brass-500 text-white' : 'text-steel-400 hover:bg-navy-800'}`}
        >
          <Car size={16} /> Veículos
        </button>
        <button
          onClick={() => setActiveTab('embarcacao')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'embarcacao' ? 'bg-cyan-600 text-white' : 'text-steel-400 hover:bg-navy-800'}`}
        >
          <Anchor size={16} /> Embarcações
        </button>
      </div>

      {/* Summary cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-4">
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Registros</p>
          <p className="text-2xl font-bold text-fog-100">{consumptionStats.count}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Total Litros</p>
          <p className="text-2xl font-bold text-brass-500">{consumptionStats.totalLiters.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Custo Total</p>
          <p className="text-2xl font-bold text-fog-100">{formatCurrency(consumptionStats.totalCost)}</p>
        </div>
        <div className="card p-4">
          <p className="text-xs text-steel-400 mb-1">Preço Médio/L</p>
          <p className="text-2xl font-bold text-amber-400">{consumptionStats.avgPrice > 0 ? formatCurrency(consumptionStats.avgPrice) : '-'}</p>
        </div>
        <div className="card p-4 border-l-4 border-emerald-400">
          <div className="flex items-center gap-1 mb-1">
            <TrendingDown size={12} className="text-emerald-400" />
            <p className="text-xs text-steel-400">Consumo Médio ({consumptionStats.unit})</p>
          </div>
          <p className="text-2xl font-bold text-emerald-400">
            {consumptionStats.avgConsumption > 0
              ? consumptionStats.avgConsumption.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              : '-'}
          </p>
        </div>
        <div className="card p-4 border-l-4 border-brass-500">
          <p className="text-xs text-steel-400 mb-1">Custo Médio ({consumptionStats.costUnit})</p>
          <p className="text-2xl font-bold text-brass-500">
            {consumptionStats.avgCostRate > 0 ? formatCurrency(consumptionStats.avgCostRate) : '-'}
          </p>
        </div>
        <div className="card p-4 border-l-4 border-cyan-500">
          <p className="text-xs text-steel-400 mb-1">Autonomia Média ({consumptionStats.autonomyUnit})</p>
          <p className="text-2xl font-bold text-cyan-400">
            {consumptionStats.hasAutonomy
              ? consumptionStats.avgAutonomy.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
              : '-'}
          </p>
          {!consumptionStats.hasAutonomy && (
            <p className="text-xs text-steel-500 mt-0.5">informe a capacidade do tanque</p>
          )}
        </div>
      </div>

      {/* Per-equipment consumption breakdown */}
      {consumptionStats.equipmentRows.some((r) => r.avgConsumption > 0 || r.avgCostRate > 0) && (
        <div className="card p-4">
          <h3 className="text-sm font-semibold text-fog-200 mb-3 flex items-center gap-2">
            <TrendingDown size={16} className="text-emerald-400" />
            Métricas por Equipamento
          </h3>
          <div className="overflow-x-auto">
            <table className="w-full text-sm table-divider">
              <thead>
                <tr className="border-b border-steel-600/20">
                  <th className="text-left py-2 text-xs text-steel-400 font-semibold uppercase">Equipamento</th>
                  <th className="text-right py-2 text-xs text-steel-400 font-semibold uppercase">Litros</th>
                  <th className="text-right py-2 text-xs text-steel-400 font-semibold uppercase">Custo</th>
                  <th className="text-right py-2 text-xs text-steel-400 font-semibold uppercase">Consumo ({consumptionStats.unit})</th>
                  <th className="text-right py-2 text-xs text-steel-400 font-semibold uppercase">Custo ({consumptionStats.costUnit})</th>
                  <th className="text-right py-2 text-xs text-steel-400 font-semibold uppercase">Autonomia ({consumptionStats.autonomyUnit})</th>
                </tr>
              </thead>
              <tbody>
                {consumptionStats.equipmentRows.map((r, i) => (
                  <tr key={i}>
                    <td className="py-2 text-fog-200 font-medium">{r.name}</td>
                    <td className="py-2 text-right text-steel-400">{r.liters.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td className="py-2 text-right text-steel-400">{formatCurrency(r.cost)}</td>
                    <td className="py-2 text-right">
                      {r.avgConsumption > 0 ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-emerald-500/15 text-emerald-400 rounded-md font-semibold text-xs">
                          {r.avgConsumption.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      ) : (
                        <span className="text-steel-500 text-xs">—</span>
                      )}
                    </td>
                    <td className="py-2 text-right text-fog-200 font-medium">
                      {r.avgCostRate > 0 ? formatCurrency(r.avgCostRate) : '—'}
                    </td>
                    <td className="py-2 text-right text-cyan-400 font-medium">
                      {r.avgAutonomy > 0
                        ? r.avgAutonomy.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                        : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="card p-4">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por equipamento, motorista ou posto..." />
        </div>
      </div>

      {/* Table */}
      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={search ? 'Nenhum registro encontrado.' : 'Nenhum abastecimento registrado.'}
        mobile={filtered.map((s) => {
          const { consumption, rate } = supplyRowMetrics(s);
          return (
            <FleetMobileCard
              key={s.id}
              icon={(
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${s.asset_type === 'veiculo' ? 'bg-chart-5/10' : 'bg-cyan-500/15'}`}>
                  {s.asset_type === 'veiculo' ? <Car size={14} className="text-brass-500" /> : <Anchor size={14} className="text-cyan-400" />}
                </div>
              )}
              title={s.equipment_name ?? '—'}
              subtitle={formatDatetime(s.supply_date)}
              badge={<span className="badge bg-navy-800 text-steel-300 capitalize">{s.fuel_type}</span>}
              fields={[
                { label: 'Litros', value: s.liters.toLocaleString('pt-BR', { minimumFractionDigits: 2 }) },
                { label: 'Custo', value: formatCurrency(s.total_cost) },
                {
                  label: consumptionLabel,
                  value: consumption > 0
                    ? consumption.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : '—',
                },
                { label: costRateLabel, value: rate > 0 ? formatCurrency(rate) : '—' },
                { label: 'Posto', value: s.fuel_station ?? '—' },
              ]}
              actions={(
                <>
                  <button onClick={() => openEdit(s)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"><Edit2 size={16} /></button>
                  <button onClick={() => handleDelete(s.id)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors"><Trash2 size={16} /></button>
                </>
              )}
            />
          );
        })}
        desktop={(
          <table className="w-full min-w-[960px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Data/Hora</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Equipamento</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Combustível</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Litros</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Custo Total</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">{consumptionLabel}</th>
                <th className="text-right px-4 py-3 text-xs font-semibold text-steel-400 uppercase">{costRateLabel}</th>
                <th className="text-left px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Posto</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => {
                const { consumption, rate } = supplyRowMetrics(s);
                return (
                  <tr key={s.id} className="table-row-hover">
                    <td className="px-4 py-3 text-steel-400 whitespace-nowrap">{formatDatetime(s.supply_date)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 ${s.asset_type === 'veiculo' ? 'bg-chart-5/10' : 'bg-cyan-500/15'}`}>
                          {s.asset_type === 'veiculo' ? <Car size={14} className="text-brass-500" /> : <Anchor size={14} className="text-cyan-400" />}
                        </div>
                        <span className="font-medium text-fog-100">{s.equipment_name ?? '-'}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-steel-400 capitalize">{s.fuel_type}</td>
                    <td className="px-4 py-3 text-right text-fog-200 font-medium">{s.liters.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</td>
                    <td className="px-4 py-3 text-right font-semibold text-fog-100">{formatCurrency(s.total_cost)}</td>
                    <td className="px-4 py-3 text-right">
                      {consumption > 0 ? (
                        <span className="text-emerald-400 font-semibold">
                          {consumption.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      ) : <span className="text-steel-600">-</span>}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {rate > 0 ? (
                        <span className="text-brass-500 font-semibold">{formatCurrency(rate)}</span>
                      ) : <span className="text-steel-600">-</span>}
                    </td>
                    <td className="px-4 py-3 text-steel-400 max-w-[120px] truncate">{s.fuel_station ?? '-'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1">
                        <button onClick={() => openEdit(s)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"><Edit2 size={15} /></button>
                        <button onClick={() => handleDelete(s.id)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-red-600 transition-colors"><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      />

      {/* Create/Edit Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Editar Abastecimento' : 'Novo Abastecimento'} size="xl">
        <div className="space-y-4">
          <div className="flex gap-2 p-1.5 bg-navy-800 rounded-lg w-fit">
            <button
              onClick={() => handleAssetTypeChange('veiculo')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${form.asset_type === 'veiculo' ? 'bg-navy-900 text-brass-500 shadow-sm' : 'text-steel-400'}`}
            >
              <Car size={15} /> Veículo
            </button>
            <button
              onClick={() => handleAssetTypeChange('embarcacao')}
              className={`flex items-center gap-2 px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${form.asset_type === 'embarcacao' ? 'bg-navy-900 text-cyan-400 shadow-sm' : 'text-steel-400'}`}
            >
              <Anchor size={15} /> Embarcação
            </button>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="form-label">Cliente *</label>
              <select
                value={form.client_id ?? ''}
                onChange={f('client_id')}
                className="form-select"
                data-testid="fuel-client"
              >
                <option value="">Selecione...</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Contrato</label>
              <select value={form.contract_id ?? ''} onChange={f('contract_id')} className="form-select">
                <option value="">Nenhum</option>
                {filteredContracts.map((c) => <option key={c.id} value={c.id}>{c.contract_number}</option>)}
              </select>
            </div>

            {form.asset_type === 'veiculo' ? (
              <div className="col-span-2">
                <label className="form-label">Veículo *</label>
                <select value={form.vehicle_id ?? ''} onChange={(e) => handleVehicleSelect(e.target.value)} className="form-select">
                  <option value="">Selecione...</option>
                  {vehicles.filter((v) => !form.client_id || v.client_id === form.client_id).map((v) => (
                    <option key={v.id} value={v.id}>{v.plate} - {v.brand} {v.model}</option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="col-span-2">
                <label className="form-label">Embarcação *</label>
                <select
                  value={form.vessel_id ?? ''}
                  onChange={(e) => handleVesselSelect(e.target.value)}
                  className="form-select"
                  data-testid="fuel-vessel"
                >
                  <option value="">Selecione...</option>
                  {vessels.filter((v) => !form.client_id || v.client_id === form.client_id).map((v) => (
                    <option key={v.id} value={v.id}>{v.name}</option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="form-label">Data/Hora *</label>
              <input type="datetime-local" value={form.supply_date ?? ''} onChange={f('supply_date')} className="form-input" />
            </div>
            <div>
              <label className="form-label">Tipo de Combustível</label>
              <select value={form.fuel_type ?? 'diesel'} onChange={f('fuel_type')} className="form-select">
                <option value="diesel">Diesel</option>
                <option value="gasolina">Gasolina</option>
                <option value="etanol">Etanol</option>
                <option value="flex">Flex</option>
                <option value="gnv">GNV</option>
                <option value="arla32">ARLA 32</option>
              </select>
            </div>

            <div>
              <label className="form-label">
                {form.asset_type === 'veiculo' ? 'Litros abastecidos *' : 'Litros consumidos / abastecidos *'}
              </label>
              <input
                type="number"
                step="0.001"
                value={form.liters ?? 0}
                onChange={f('liters')}
                className="form-input"
                min="0"
                data-testid="fuel-liters"
              />
              {form.asset_type === 'embarcacao' && (
                <p className="text-xs text-steel-500 mt-1">Ex.: tanque de 1.000 L no período</p>
              )}
            </div>
            {form.asset_type === 'veiculo' && (
              <div>
                <label className="form-label">Km percorridos *</label>
                <input
                  type="number"
                  step="0.01"
                  value={form.distance_traveled ?? 0}
                  onChange={f('distance_traveled')}
                  className="form-input"
                  min="0"
                  data-testid="fuel-usage-units"
                />
                <p className="text-xs text-steel-500 mt-1">Consumo = km ÷ litros</p>
              </div>
            )}
            <div>
              <label className="form-label">Preço por Litro (R$) *</label>
              <input
                type="text"
                inputMode="numeric"
                value={formatCurrencyInput(form.price_per_liter ?? 0)}
                onChange={(e) => setForm((prev) => ({ ...prev, price_per_liter: parseCurrencyInput(e.target.value) }))}
                className="form-input"
                data-testid="fuel-price-per-liter"
              />
            </div>
            <div>
              <label className="form-label">Capacidade do Tanque (L)</label>
              <input
                type="number"
                step="0.01"
                readOnly={!!(form.vehicle_id || form.vessel_id)}
                value={form.tank_capacity_liters ?? ''}
                onChange={f('tank_capacity_liters')}
                className={`form-input ${(form.vehicle_id || form.vessel_id) ? 'bg-navy-900/50 cursor-not-allowed' : ''}`}
                min="0"
                data-testid="fuel-tank-capacity"
              />
              <p className="text-xs text-steel-500 mt-1">
                {(form.vehicle_id || form.vessel_id)
                  ? 'Capacidade cadastrada no ativo — autonomia = capacidade ÷ consumo'
                  : 'Selecione o ativo para carregar a capacidade do tanque'}
              </p>
            </div>

            <div>
              <label className="form-label">
                {form.asset_type === 'veiculo' ? 'Hodômetro anterior (km)' : 'Horímetro anterior (h) *'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={formatDecimalInput(form.odometer_start ?? 0, 1)}
                onChange={(e) => setMeterField('odometer_start', e.target.value)}
                className="form-input"
                data-testid="fuel-odometer-start"
              />
              <p className="text-xs text-steel-500 mt-1">
                Pré-preenchido com o último registro — ajuste só se necessário
              </p>
            </div>
            <div>
              <label className="form-label">
                {form.asset_type === 'veiculo' ? 'Hodômetro atual (km)' : 'Horímetro atual (h) *'}
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={formatDecimalInput(form.odometer_reading ?? 0, 1)}
                onChange={(e) => setMeterField('odometer_reading', e.target.value)}
                className="form-input"
                data-testid="fuel-odometer-end"
              />
              <p className="text-xs text-steel-500 mt-1">
                Lance só a leitura atual — o sistema calcula {form.asset_type === 'veiculo' ? 'os km' : 'as horas'} (atual − anterior)
              </p>
              {formMetrics.usageUnits > 0 && (
                <p className="text-xs text-emerald-500 mt-1" data-testid="fuel-usage-delta">
                  {form.asset_type === 'veiculo'
                    ? `${formMetrics.usageUnits.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} km no período`
                    : `${formMetrics.usageUnits.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} h navegadas no período`}
                </p>
              )}
            </div>

            <div>
              <label className="form-label">Posto de Combustível</label>
              <select value={form.fuel_station ?? ''} onChange={f('fuel_station')} className="form-select">
                <option value="">Selecione ou deixe em branco</option>
                {stations.map((st) => <option key={st.id} value={st.name}>{st.name}</option>)}
              </select>
            </div>
            <div>
              <label className="form-label">Motorista / Operador</label>
              <input value={form.driver_name ?? ''} onChange={f('driver_name')} className="form-input" />
            </div>

            <div>
              <label className="form-label">Forma de Pagamento</label>
              <select value={form.payment_method ?? 'À Vista'} onChange={f('payment_method')} className="form-select">
                <option>À Vista</option>
                <option>Cartão de Crédito</option>
                <option>Cartão de Débito</option>
                <option>Boleto</option>
                <option>Faturado</option>
                <option>Pix</option>
              </select>
            </div>
            <div>
              <label className="form-label">Centro de Custo</label>
              <input value={form.cost_center ?? ''} onChange={f('cost_center')} className="form-input" />
            </div>

            <div>
              <label className="form-label">
                Consumo Manual ({form.asset_type === 'veiculo' ? 'km/l' : 'l/h'})
              </label>
              <input type="number" step="0.01" value={form.fuel_consumption ?? 0} onChange={f('fuel_consumption')} className="form-input" min="0" />
              <p className="text-xs text-steel-500 mt-1">Deixe 0 para calcular automaticamente</p>
            </div>
            <div className="flex items-end pb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={form.full_tank ?? false} onChange={f('full_tank')} className="w-4 h-4 rounded border-steel-600/30 text-brass-500 focus:ring-blue-500" />
                <span className="text-sm text-fog-200">Tanque Cheio</span>
              </label>
            </div>

            <div className="col-span-2">
              <label className="form-label">Observações</label>
              <textarea value={form.notes ?? ''} onChange={f('notes')} className="form-input min-h-[60px] resize-none" />
            </div>
          </div>

          <div
            className="rounded-lg border border-steel-600/20 bg-navy-800/40 px-4 py-3 space-y-2"
            data-testid="fuel-metrics-preview"
          >
            <div className="flex items-center gap-2 text-sm font-medium text-fog-200">
              <Fuel size={16} className="text-brass-500" /> Métricas calculadas
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <div>
                <p className="text-xs text-steel-500">Custo total</p>
                <p className="font-semibold text-fog-100" data-testid="fuel-metric-total-cost">
                  {formatCurrency(formMetrics.totalCost)}
                </p>
              </div>
              <div>
                <p className="text-xs text-steel-500">Consumo ({formMetrics.consumptionUnit})</p>
                <p className="font-semibold text-emerald-400" data-testid="fuel-metric-consumption">
                  {formMetrics.consumption > 0
                    ? formMetrics.consumption.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-steel-500">Custo ({formMetrics.costRateUnit})</p>
                <p className="font-semibold text-brass-500" data-testid="fuel-metric-cost-rate">
                  {formMetrics.costRate > 0 ? formatCurrency(formMetrics.costRate) : '—'}
                </p>
              </div>
              <div>
                <p className="text-xs text-steel-500">Autonomia ({formMetrics.autonomyUnit})</p>
                <p className="font-semibold text-cyan-400" data-testid="fuel-metric-autonomy">
                  {formMetrics.autonomy != null && formMetrics.autonomy > 0
                    ? formMetrics.autonomy.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
                    : '—'}
                </p>
              </div>
            </div>
            {form.asset_type === 'embarcacao'
              && formMetrics.consumption > 0
              && !isVesselConsumptionPlausible(formMetrics.consumption) && (
              <p className="text-sm text-amber-400" data-testid="fuel-consumption-warning">
                Consumo fora do padrão esperado — confira o horímetro informado.
              </p>
            )}
          </div>

          {error && <p className="form-error">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? <><Loader2 size={15} className="animate-spin" /> Salvando...</> : 'Salvar'}
            </button>
          </div>
        </div>
      </Modal>

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Abastecimentos"
        subtitle={`FleetManager - ${tipoLabel}`}
        columns={exportColumns}
        rows={exportRows}
        filters={{ Equipamento: eqLabel, Tipo: tipoLabel }}
        filterFields={[
          {
            key: 'tipo',
            label: 'Tipo',
            value: exportAssetType,
            onChange: (v) => {
              setExportAssetType(v as AssetType);
              setExportEquipment('all');
            },
            options: [
              { value: 'veiculo', label: 'Veículos' },
              { value: 'embarcacao', label: 'Embarcações' },
            ],
          },
          {
            key: 'equipamento',
            label: 'Equipamento',
            value: exportEquipment,
            onChange: setExportEquipment,
            options: [
              { value: 'all', label: 'Todos' },
              ...exportEquipmentOptions,
            ],
          },
        ]}
        summary={exportSummary}
        filename={`abastecimentos-${exportAssetType}`}
        columnStyles={exportColumnStyles}
      />
    </div>
  );
}
