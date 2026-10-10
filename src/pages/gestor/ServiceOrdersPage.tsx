import { useEffect, useMemo, useState } from 'react';
import { Download, Edit2, Loader2, MapPin, Plus, Printer, Scale, Search, Send, CheckCircle, Wallet } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { AssetType, ClientSummary, Contract, Credenciado, IndicatedWorkshop, MaintenanceType, NearbyWorkshop, OsAttachmentCategory, OsStatus, PreventivePlan, ServiceOrder, Vehicle, Vessel } from '../../types';
import Modal from '../../components/Modal';
import OsAttachmentsPanel from '../../components/service-orders/OsAttachmentsPanel';
import NearbyCredenciadosMap from '../../components/service-orders/NearbyCredenciadosMap';
import ClientPaymentModal from '../../components/service-orders/ClientPaymentModal';
import ExportModal from '../../components/ExportModal';
import FleetMobileCard from '../../components/ui/FleetMobileCard';
import DecimalInput from '../../components/ui/DecimalInput';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import type { ExportColumn, ExportSummaryItem } from '../../lib/export';
import { OS_STATUS_COLORS, OS_STATUS_LABELS, formatCurrency, formatDate, formatDatetime, getMaintenanceTypeBadgeClass, getMaintenanceTypeLabel, getOsStatusLabel } from '../../lib/utils';
import { PREVENTIVE_INTERVAL_LABELS } from '../../lib/preventive';
import { toast } from '../../lib/toast';
import { resolveNotificationsForServiceOrder } from '../../lib/notifications';
import { formatDistanceKm, geocodeAddress, sortCredenciadosByProximity, type GeoPoint } from '../../lib/geo';
import { fetchNearbyWorkshops, workshopPhoneLabel } from '../../lib/nearby-workshops';
import { useAuth } from '../../contexts/AuthContext';
import {
  consumeOpenChamadoRequest,
  consumeOpenPreventiveOsDraft,
  consumeOpenServiceOrderId,
  OPEN_TARGET_EVENT,
  requestOpenBudgetOs,
  useNavigation,
  type PreventiveOsDraft,
} from '../../contexts/NavigationContext';
import { useConfirm } from '../../components/ConfirmDialog';
import { pickDefaultAssetId, pickDefaultAssetType } from '../../lib/os-attachments';
import RegisterOsPaymentModal from '../../components/financial/RegisterOsPaymentModal';
import ValidateOsPaymentModal from '../../components/financial/ValidateOsPaymentModal';
import {
  ALL_OS_STATUSES,
  isOsOverdue,
  notifyChamadoAberto,
  notifyCredenciadoLiberacao,
  notifyOsEncaminhada,
  notifyOsStatusChange,
  osDueDate,
} from '../../lib/os-workflow';
import { printOsFormalDocumentById } from '../../lib/os-formal-document';

const CLIENT_ATTACHMENT_CATEGORIES: OsAttachmentCategory[] = ['outro', 'diagnostico', 'execucao', 'finalizacao'];

type OSWithRels = ServiceOrder & {
  clients?: ClientSummary;
  credenciados?: Credenciado;
  vehicles?: Vehicle;
  vessels?: Vessel;
};

export default function ServiceOrdersPage() {
  const { user, profile } = useAuth();
  const navigate = useNavigation();
  const { confirm } = useConfirm();
  const [orders, setOrders] = useState<OSWithRels[]>([]);
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [vessels, setVessels] = useState<Vessel[]>([]);
  const [credenciados, setCredenciados] = useState<Credenciado[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedOS, setSelectedOS] = useState<OSWithRels | null>(null);
  const [editing, setEditing] = useState<OSWithRels | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [exportOpen, setExportOpen] = useState(false);
  const [filteredContracts, setFilteredContracts] = useState<Contract[]>([]);
  const [filteredVehicles, setFilteredVehicles] = useState<Vehicle[]>([]);
  const [filteredVessels, setFilteredVessels] = useState<Vessel[]>([]);
  const [linkedClientName, setLinkedClientName] = useState('');
  const [fleetLoading, setFleetLoading] = useState(false);
  const [forwardCredenciadoIds, setForwardCredenciadoIds] = useState<string[]>([]);
  const [forwarding, setForwarding] = useState(false);
  const [clientLocation, setClientLocation] = useState<GeoPoint | null>(null);
  const [seeNearbyCredenciados, setSeeNearbyCredenciados] = useState(false);
  const [mapOrigin, setMapOrigin] = useState<GeoPoint | null>(null);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [clientAddress, setClientAddress] = useState('');
  const [nearbyWorkshops, setNearbyWorkshops] = useState<NearbyWorkshop[]>([]);
  const [indicatedWorkshop, setIndicatedWorkshop] = useState<IndicatedWorkshop | null>(null);
  const [releaseDeadline, setReleaseDeadline] = useState('');
  const [releaseNotes, setReleaseNotes] = useState('');
  const [releasing, setReleasing] = useState(false);
  const [releaseError, setReleaseError] = useState('');
  const [preventivePlans, setPreventivePlans] = useState<PreventivePlan[]>([]);
  const [finalizeModalOpen, setFinalizeModalOpen] = useState(false);
  const [finalizeTarget, setFinalizeTarget] = useState<OSWithRels | null>(null);
  const [finalizeMeter, setFinalizeMeter] = useState(0);
  const [finalizeDate, setFinalizeDate] = useState('');
  const [paymentOs, setPaymentOs] = useState<OSWithRels | null>(null);
  const [clientPaymentOs, setClientPaymentOs] = useState<OSWithRels | null>(null);
  const [validatePaymentOs, setValidatePaymentOs] = useState<OSWithRels | null>(null);
  const [finalizeError, setFinalizeError] = useState('');
  const [finalizing, setFinalizing] = useState(false);
  const [pendingProposalCount, setPendingProposalCount] = useState(0);
  const [printingFormal, setPrintingFormal] = useState(false);
  const [confirmingServiceId, setConfirmingServiceId] = useState<string | null>(null);
  const [form, setForm] = useState({
    client_id: '', contract_id: '', asset_type: 'veiculo', vehicle_id: '', vessel_id: '',
    credenciado_id: '', maintenance_type: 'corretiva', title: '', description: '',
    diagnosis: '', status: 'aberta', priority: 'normal', notes: '',
    preventive_plan_id: '', meter_at_open: '' as number | '',
  });

  useEffect(() => {
    if (!profile) return;
    void loadData();
  }, [profile?.id, profile?.role, profile?.client_id]);

  useEffect(() => {
    if (!form.client_id || modalOpen) return;
    setFilteredContracts(contracts.filter((c) => c.client_id === form.client_id));
    setFilteredVehicles(vehicles.filter((v) => v.client_id === form.client_id));
    setFilteredVessels(vessels.filter((v) => v.client_id === form.client_id));
  }, [form.client_id, contracts, vehicles, vessels, modalOpen]);

  function applyFleetDefaults(
    fleet: { contracts: Contract[]; vehicles: Vehicle[]; vessels: Vessel[] },
    base: Partial<typeof form> = {},
  ) {
    const assetType = pickDefaultAssetType(fleet.vehicles.length, fleet.vessels.length);
    const assetIds = pickDefaultAssetId(assetType, fleet.vehicles, fleet.vessels);
    setForm((prev) => ({
      ...prev,
      ...base,
      asset_type: assetType,
      contract_id: fleet.contracts.length === 1 ? fleet.contracts[0].id : (base.contract_id ?? prev.contract_id ?? ''),
      vehicle_id: assetIds.vehicle_id,
      vessel_id: assetIds.vessel_id,
    }));
  }

  useEffect(() => {
    if (!loading && profile) {
      if (profile.role === 'cliente' && consumeOpenChamadoRequest()) {
        void openCreate();
        return;
      }
      const draft = consumeOpenPreventiveOsDraft();
      if (draft && (profile.role === 'gestor' || profile.role === 'cliente')) {
        void openCreateWithDraft(draft);
        return;
      }
      const openOsId = consumeOpenServiceOrderId();
      if (openOsId) {
        void openDetailById(openOsId);
      }
    }
  }, [loading, profile?.role]);

  useEffect(() => {
    function onOpenTarget(e: Event) {
      const detail = (e as CustomEvent<{ kind?: string; id?: string }>).detail;
      if (detail?.kind !== 'service_order' || !detail.id) return;
      sessionStorage.removeItem('torre_forte_open_service_order');
      void openDetailById(detail.id);
    }
    window.addEventListener(OPEN_TARGET_EVENT, onOpenTarget);
    return () => window.removeEventListener(OPEN_TARGET_EVENT, onOpenTarget);
  }, [orders]);

  async function loadFleetForClient(clientId: string) {
    const [{ data: ct }, { data: v }, { data: ve }, { data: cl }] = await Promise.all([
      supabase.from('contracts').select('id, contract_number, client_id').eq('client_id', clientId).eq('status', 'ativo'),
      supabase.from('vehicles').select('id, plate, brand, model, client_id').eq('client_id', clientId).eq('status', 'ativo'),
      supabase.from('vessels').select('id, name, client_id').eq('client_id', clientId).eq('status', 'ativo'),
      supabase.from('clients').select('id, razao_social').eq('id', clientId).maybeSingle(),
    ]);
    setFilteredContracts((ct ?? []) as Contract[]);
    setFilteredVehicles((v ?? []) as Vehicle[]);
    setFilteredVessels((ve ?? []) as Vessel[]);
    if (cl?.razao_social) setLinkedClientName(cl.razao_social);
    return { contracts: (ct ?? []) as Contract[], vehicles: (v ?? []) as Vehicle[], vessels: (ve ?? []) as Vessel[] };
  }

  async function ensureClientMapOrigin() {
    if (profile?.role !== 'cliente' || !seeNearbyCredenciados) return;
    const origin = mapOrigin ?? clientLocation;
    if (origin?.latitude != null && origin?.longitude != null) {
      setMapOrigin(origin);
      return;
    }
    const query = [clientAddress, origin?.city, origin?.state, 'Brasil'].filter(Boolean).join(', ');
    const coords = await geocodeAddress(query);
    if (coords) {
      setMapOrigin({ ...(origin ?? {}), latitude: coords.lat, longitude: coords.lng });
      return;
    }
    if (origin) setMapOrigin(origin);
    try {
      const rows = await fetchNearbyWorkshops(origin);
      setNearbyWorkshops(rows);
    } catch {
      setNearbyWorkshops([]);
    }
  }

  function handleUseGps() {
    if (!navigator.geolocation) {
      toast.error('Este navegador não permite localização em tempo real.');
      return;
    }
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next = {
          ...(mapOrigin ?? clientLocation ?? {}),
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
        };
        setMapOrigin(next);
        void fetchNearbyWorkshops(next).then(setNearbyWorkshops).catch(() => setNearbyWorkshops([]));
        setGpsLoading(false);
      },
      () => {
        setGpsLoading(false);
        toast.error('Não foi possível obter a localização. Permita o acesso no navegador ou use o endereço cadastrado.');
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  async function loadData() {
    setLoading(true);
    const isClienteUser = profile?.role === 'cliente';
    const ownClientId = isClienteUser ? profile?.client_id : undefined;
    const ownClientQuery = ownClientId
      ? supabase.from('clients').select('id, razao_social, address, city, state, latitude, longitude, see_nearby_credenciados').eq('id', ownClientId)
      : supabase.from('clients').select('id, razao_social').eq('status', 'ativo').order('razao_social');
    const [os, cl, ct, v, ve, pp] = await Promise.all([
      supabase.from('service_orders').select('*, clients(razao_social), credenciados(razao_social), vehicles(plate, brand, model), vessels(name), preventive_plans(id, title, interval_type, interval_value, next_due_value, next_due_date)').order('created_at', { ascending: false }),
      ownClientQuery,
      supabase.from('contracts').select('id, contract_number, client_id').eq('status', 'ativo'),
      supabase.from('vehicles').select('id, plate, brand, model, client_id').eq('status', 'ativo'),
      supabase.from('vessels').select('id, name, client_id').eq('status', 'ativo'),
      !isClienteUser
        ? supabase.from('preventive_plans').select('id, client_id, title, interval_type, interval_value, next_due_value, next_due_date, vehicle_id, vessel_id, asset_type, active').eq('active', true)
        : Promise.resolve({ data: [] as PreventivePlan[] }),
    ]);
    setOrders(os.data as OSWithRels[] ?? []);
    const clientRows = (cl.data as ClientSummary[] ?? []);
    setClients(clientRows);
    if (ownClientId && clientRows[0]?.razao_social) setLinkedClientName(clientRows[0].razao_social);
    const own = ownClientId ? ((cl.data ?? [])[0] as (ClientSummary & {
      address?: string | null;
      city?: string | null;
      state?: string | null;
      latitude?: number | null;
      longitude?: number | null;
      see_nearby_credenciados?: boolean | null;
    }) | undefined) : undefined;
    const nearbyAllowed = own?.see_nearby_credenciados === true;
    if (isClienteUser) {
      setSeeNearbyCredenciados(nearbyAllowed);
      const geo: GeoPoint | null = own ? { city: own.city, state: own.state, latitude: own.latitude, longitude: own.longitude } : null;
      setClientLocation(geo);
      setClientAddress(own?.address ?? '');
      setMapOrigin(geo);
    } else {
      setSeeNearbyCredenciados(false);
    }
    const cr = (!isClienteUser || nearbyAllowed)
      ? await supabase.from('credenciados').select('id, razao_social, city, state, latitude, longitude, address, phone').eq('status', 'ativo').order('razao_social')
      : { data: [] as Credenciado[] };
    setContracts(ct.data as Contract[] ?? []);
    setVehicles(v.data as Vehicle[] ?? []);
    setVessels(ve.data as Vessel[] ?? []);
    setCredenciados(cr.data as Credenciado[] ?? []);
    setPreventivePlans((pp.data ?? []) as PreventivePlan[]);
    if (isClienteUser && ownClientId) {
      const { data: pendingBudgets } = await supabase
        .from('budgets')
        .select('id, service_orders:service_orders!budgets_service_order_id_fkey!inner(client_id)')
        .eq('status', 'pendente')
        .eq('service_orders.client_id', ownClientId);
      setPendingProposalCount(pendingBudgets?.length ?? 0);
    } else {
      setPendingProposalCount(0);
    }
    setLoading(false);
  }

  function handleClientChange(clientId: string) {
    const contractList = contracts.filter((c) => c.client_id === clientId);
    const vehicleList = vehicles.filter((v) => v.client_id === clientId);
    const vesselList = vessels.filter((v) => v.client_id === clientId);
    setFilteredContracts(contractList);
    setFilteredVehicles(vehicleList);
    setFilteredVessels(vesselList);
    applyFleetDefaults(
      { contracts: contractList, vehicles: vehicleList, vessels: vesselList },
      { client_id: clientId, contract_id: '', vehicle_id: '', vessel_id: '' },
    );
  }

  async function openCreateWithDraft(draft: PreventiveOsDraft) {
    setEditing(null);
    setForm({
      client_id: draft.client_id,
      contract_id: draft.contract_id ?? '',
      asset_type: draft.asset_type,
      vehicle_id: draft.vehicle_id ?? '',
      vessel_id: draft.vessel_id ?? '',
      credenciado_id: '',
      maintenance_type: 'preventiva',
      title: draft.title,
      description: draft.description,
      diagnosis: '',
      status: 'aberta',
      priority: 'normal',
      notes: '',
      preventive_plan_id: draft.preventive_plan_id,
      meter_at_open: draft.interval_type === 'dias' ? '' : (draft.meter_at_open ?? ''),
    });
    setError('');
    setModalOpen(true);
    setFleetLoading(true);
    try {
      await loadFleetForClient(draft.client_id);
    } finally {
      setFleetLoading(false);
    }
    if (profile?.role === 'cliente') void ensureClientMapOrigin();
  }

  async function openCreate() {
    setEditing(null);
    const clienteMode = profile?.role === 'cliente';
    const clientId = clienteMode ? (profile?.client_id ?? '') : '';
    setForm({
      client_id: clientId, contract_id: '', asset_type: 'veiculo', vehicle_id: '', vessel_id: '',
      credenciado_id: '', maintenance_type: 'corretiva', title: '', description: '',
      diagnosis: '', status: 'aberta', priority: 'normal', notes: '',
      preventive_plan_id: '', meter_at_open: '',
    });
    setError('');
    setIndicatedWorkshop(null);
    setModalOpen(true);
    if (clientId) {
      setFleetLoading(true);
      try {
        const fleet = await loadFleetForClient(clientId);
        applyFleetDefaults(fleet, { client_id: clientId });
      } finally {
        setFleetLoading(false);
      }
    }
    if (clienteMode) void ensureClientMapOrigin();
  }

  function openEdit(os: OSWithRels) {
    setEditing(os);
    setForm({
      client_id: os.client_id, contract_id: os.contract_id, asset_type: os.asset_type,
      vehicle_id: os.vehicle_id ?? '', vessel_id: os.vessel_id ?? '', credenciado_id: os.credenciado_id ?? '',
      maintenance_type: os.maintenance_type, title: os.title, description: os.description ?? '',
      diagnosis: os.diagnosis ?? '', status: os.status, priority: os.priority, notes: os.notes ?? '',
      preventive_plan_id: os.preventive_plan_id ?? '', meter_at_open: os.meter_at_open ?? '',
    });
    setFilteredContracts(contracts.filter((c) => c.client_id === os.client_id));
    setFilteredVehicles(vehicles.filter((v) => v.client_id === os.client_id));
    setFilteredVessels(vessels.filter((v) => v.client_id === os.client_id));
    setError('');
    setModalOpen(true);
  }

  async function openDetail(os: OSWithRels) {
    const { data: fresh } = await supabase
      .from('service_orders')
      .select('*, clients(razao_social), credenciados(razao_social), vehicles(plate, brand, model), vessels(name), preventive_plans(id, title, interval_type, interval_value, next_due_value, next_due_date)')
      .eq('id', os.id)
      .maybeSingle();
    let detail = (fresh as OSWithRels) ?? os;

    if (profile?.role === 'gestor' && detail.status === 'aberta') {
      const now = new Date().toISOString();
      const { error: updError } = await supabase
        .from('service_orders')
        .update({ status: 'em_analise', updated_at: now })
        .eq('id', detail.id);
      if (!updError) {
        detail = { ...detail, status: 'em_analise' };
        await notifyOsStatusChange(detail, 'em_analise');
        await resolveNotificationsForServiceOrder(detail.id, ['os_aberta']);
        setOrders((prev) =>
          prev.map((o) => (o.id === detail.id ? { ...o, status: 'em_analise' } : o)),
        );
      }
    }

    setSelectedOS(detail);
    setForwardCredenciadoIds(os.credenciado_id ? [os.credenciado_id] : []);
    setReleaseNotes('');
    setReleaseError('');

    let deadline = '';
    if (detail.status === 'aguardando_liberacao' && detail.approved_budget_id) {
      const { data: budget } = await supabase
        .from('budgets')
        .select('delivery_days')
        .eq('id', detail.approved_budget_id)
        .maybeSingle();
      const days = budget?.delivery_days;
      if (days && days > 0) {
        const due = new Date();
        due.setDate(due.getDate() + days);
        due.setHours(17, 0, 0, 0);
        deadline = due.toISOString().slice(0, 16);
      }
    }
    setReleaseDeadline(deadline);

    const { data: client } = await supabase
      .from('clients')
      .select('city, state, latitude, longitude')
      .eq('id', os.client_id)
      .maybeSingle();
    setClientLocation(client ?? null);
    setDetailOpen(true);
  }

  async function openDetailById(osId: string) {
    const existing = orders.find((o) => o.id === osId);
    if (existing) {
      await openDetail(existing);
      return;
    }
    const { data: fresh } = await supabase
      .from('service_orders')
      .select('*, clients(razao_social), credenciados(razao_social), vehicles(plate, brand, model), vessels(name), preventive_plans(id, title, interval_type, interval_value, next_due_value, next_due_date)')
      .eq('id', osId)
      .maybeSingle();
    if (!fresh) {
      toast.error('Chamado não encontrado ou sem permissão de acesso.');
      return;
    }
    await openDetail(fresh as OSWithRels);
  }

  const sortedCredenciados = useMemo(
    () => sortCredenciadosByProximity(credenciados, clientLocation),
    [credenciados, clientLocation]
  );

  const eligiblePreventivePlans = useMemo(() => preventivePlans.filter((p) => {
    if (p.client_id !== form.client_id) return false;
    if (p.asset_type === 'veiculo' && form.vehicle_id) return p.vehicle_id === form.vehicle_id;
    if (p.asset_type === 'embarcacao' && form.vessel_id) return p.vessel_id === form.vessel_id;
    return false;
  }), [preventivePlans, form.client_id, form.vehicle_id, form.vessel_id]);

  const selectedPreventivePlan = useMemo(
    () => preventivePlans.find((p) => p.id === form.preventive_plan_id) ?? null,
    [preventivePlans, form.preventive_plan_id],
  );

  function handlePreventivePlanChange(planId: string) {
    const plan = preventivePlans.find((p) => p.id === planId);
    setForm((prev) => ({
      ...prev,
      preventive_plan_id: planId,
      maintenance_type: planId ? 'preventiva' : prev.maintenance_type,
      meter_at_open: plan && plan.interval_type !== 'dias' ? (plan.next_due_value ?? '') : '',
    }));
  }

  async function handleSave() {
    if (!form.title.trim()) { setError('Título é obrigatório.'); return; }
    if (!form.client_id) { setError('Selecione o cliente.'); return; }
    if (!form.contract_id) { setError('Selecione o contrato.'); return; }
    if (form.asset_type === 'veiculo' && !form.vehicle_id) {
      setError(filteredVessels.length > 0 ? 'Selecione o veículo ou troque o tipo de ativo para Embarcação.' : 'Selecione o veículo.');
      return;
    }
    if (form.asset_type === 'embarcacao' && !form.vessel_id) {
      setError(filteredVehicles.length > 0 ? 'Selecione a embarcação ou troque o tipo de ativo para Veículo.' : 'Selecione a embarcação.');
      return;
    }
    if (isCliente && !form.description.trim()) { setError('Descreva o problema ou serviço solicitado.'); return; }
    if (form.preventive_plan_id && selectedPreventivePlan?.interval_type !== 'dias' && form.meter_at_open === '') {
      setError('Informe o km/horímetro previsto na abertura para OS preventiva.');
      return;
    }
    setSaving(true);
    setError('');

    const payload = {
      client_id: form.client_id, contract_id: form.contract_id, asset_type: form.asset_type as AssetType,
      vehicle_id: form.vehicle_id || null, vessel_id: form.vessel_id || null,
      credenciado_id: isCliente ? null : (form.credenciado_id || null),
      maintenance_type: form.maintenance_type as MaintenanceType, title: form.title, description: form.description,
      diagnosis: isCliente ? null : (form.diagnosis || null),
      status: (isCliente ? 'aberta' : form.status) as OsStatus,
      priority: form.priority, notes: form.notes,
      preventive_plan_id: form.preventive_plan_id || null,
      meter_at_open: form.preventive_plan_id && form.meter_at_open !== '' ? Number(form.meter_at_open) : null,
      indicated_workshop: isCliente ? indicatedWorkshop : undefined,
      updated_at: new Date().toISOString(),
    };

    if (editing) {
      const prev = editing;
      const { error: e } = await supabase.from('service_orders').update(payload).eq('id', editing.id);
      if (e) { setError('Erro ao atualizar OS.'); setSaving(false); return; }

      const notifyOs = { ...editing, ...payload, clients: editing.clients, vehicles: editing.vehicles, vessels: editing.vessels };
      if (payload.status !== prev.status) {
        await notifyOsStatusChange(notifyOs, payload.status);
      }
      if (payload.credenciado_id && payload.credenciado_id !== prev.credenciado_id && payload.status === 'aguardando_orcamento') {
        const cred = credenciados.find((c) => c.id === payload.credenciado_id);
        await notifyOsEncaminhada({ ...notifyOs, credenciado_id: payload.credenciado_id }, cred?.razao_social);
      }
    } else {
      const { data: created, error: e } = await supabase
        .from('service_orders')
        .insert({ ...payload, created_by: user?.id })
        .select('*, clients(razao_social), credenciados(razao_social), vehicles(plate, brand, model), vessels(name)')
        .maybeSingle();
      if (e || !created) { setError('Erro ao criar chamado.'); setSaving(false); return; }

      await notifyChamadoAberto(created, isCliente ? 'cliente' : 'gestor');

      if (!isCliente && payload.credenciado_id && payload.status === 'aguardando_orcamento') {
        const cred = credenciados.find((c) => c.id === payload.credenciado_id);
        await notifyOsEncaminhada(created, cred?.razao_social);
      }

      setSaving(false);
      setModalOpen(false);
      await loadData();
      if (isCliente) {
        setSelectedOS(created as OSWithRels);
        setDetailOpen(true);
      }
      return;
    }

    setSaving(false);
    setModalOpen(false);
    loadData();
  }

  async function forwardToCredenciado() {
    if (!selectedOS || forwardCredenciadoIds.length === 0) return;
    setForwarding(true);

    const { error: forwardError } = await supabase.rpc('forward_os_quotes', {
      p_service_order_id: selectedOS.id,
      p_credenciado_ids: forwardCredenciadoIds,
    });
    if (forwardError) {
      toast.error(forwardError.message);
      setForwarding(false);
      return;
    }

    for (const credId of forwardCredenciadoIds) {
      const cred = credenciados.find((c) => c.id === credId);
      await notifyOsEncaminhada(
        { ...selectedOS, credenciado_id: credId },
        cred?.razao_social,
      );
    }

    await resolveNotificationsForServiceOrder(selectedOS.id, ['os_aberta']);
    toast.success('Cotação direcionada. Alerta de novo chamado resolvido.');

    setForwarding(false);
    setForwardCredenciadoIds([]);
    setDetailOpen(false);
    setSelectedOS(null);
    loadData();
  }

  function toggleForwardCredenciado(id: string) {
    setForwardCredenciadoIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  async function releaseExecution() {
    if (!selectedOS || !releaseDeadline) {
      setReleaseError('Informe o prazo de execução.');
      return;
    }
    setReleasing(true);
    setReleaseError('');
    const deadlineIso = new Date(releaseDeadline).toISOString();
    const { error } = await supabase.rpc('release_service_order', {
      p_service_order_id: selectedOS.id,
      p_execution_deadline: deadlineIso,
      p_notes: releaseNotes.trim() || null,
    });
    if (error) {
      setReleaseError(error.message);
      setReleasing(false);
      return;
    }

    // Resolve pendências do gestor ANTES de notificar o credenciado (tipo distinto).
    await resolveNotificationsForServiceOrder(selectedOS.id, ['orcamento_aprovado', 'orcamento_enviado', 'os_aberta']);
    await Promise.all([
      notifyCredenciadoLiberacao(selectedOS, formatDatetime(deadlineIso), releaseNotes.trim() || undefined),
      notifyOsStatusChange(selectedOS, 'aprovada', { extra: `Prazo de execução: ${formatDatetime(deadlineIso)}` }),
    ]);

    setReleasing(false);
    loadData();
    setSelectedOS((prev) =>
      prev ? { ...prev, status: 'aprovada', execution_deadline: deadlineIso } : null
    );
  }

  const canPrintFormalOs = (os: OSWithRels) =>
    !!os.approved_budget_id
    || ['aguardando_aprovacao', 'aguardando_liberacao', 'aprovada', 'em_execucao', 'finalizada', 'faturada', 'paga'].includes(os.status);

  async function handlePrintFormalOs() {
    if (!selectedOS) return;
    setPrintingFormal(true);
    const result = await printOsFormalDocumentById(
      selectedOS.id,
      selectedOS.approved_budget_id ?? undefined,
      { showReceiveBreakdown: true },
    );
    setPrintingFormal(false);
    if (!result.ok) toast.error(result.error);
  }

  async function updateStatus(
    id: string,
    status: OsStatus,
    completion?: { meter_at_completion?: number; completion_due_date?: string },
  ) {
    const os = orders.find((o) => o.id === id) ?? selectedOS;
    if (!os || os.status === status) return;

    if (status === 'paga' && os.status === 'aguardando_validacao_pagamento' && !isCliente) {
      setValidatePaymentOs(os);
      return;
    }
    if (status === 'paga' && os.status === 'faturada' && !isCliente) {
      setPaymentOs(os);
      return;
    }
    if (status === 'aguardando_validacao_pagamento') {
      toast.error('Este status só é atingido quando o cliente envia o comprovante de pagamento.');
      return;
    }
    if (status === 'finalizada' && os.preventive_plan_id && !completion) {
      setFinalizeTarget(os);
      setFinalizeMeter(os.meter_at_completion ?? 0);
      setFinalizeDate(os.completion_due_date ?? new Date().toISOString().slice(0, 10));
      setFinalizeError('');
      setFinalizeModalOpen(true);
      return;
    }

    if (status === 'cancelada' || status === 'reprovada') {
      const ok = await confirm({
        title: status === 'cancelada' ? 'Cancelar ordem de serviço?' : 'Reprovar ordem de serviço?',
        description: `A OS ${os.os_number} será marcada como "${OS_STATUS_LABELS[status]}".`,
        confirmLabel: status === 'cancelada' ? 'Cancelar OS' : 'Reprovar',
        destructive: true,
      });
      if (!ok) return;
    }

    const now = new Date().toISOString();
    const patch: {
      status: OsStatus;
      updated_at: string;
      started_at?: string;
      finished_at?: string;
      meter_at_completion?: number;
      completion_due_date?: string;
    } = { status, updated_at: now };
    if (status === 'em_execucao' && !os.started_at) patch.started_at = now;
    if (status === 'finalizada' && !os.finished_at) patch.finished_at = now;
    if (completion?.meter_at_completion != null) patch.meter_at_completion = completion.meter_at_completion;
    if (completion?.completion_due_date) patch.completion_due_date = completion.completion_due_date;

    const { error: updError } = await supabase.from('service_orders').update(patch).eq('id', id);
    if (updError) {
      toast.error(updError.message);
      setFinalizeError(updError.message);
      return;
    }

    const ctx = os;

    if (status === 'aguardando_orcamento' && os.credenciado_id) {
      const cred = credenciados.find((c) => c.id === os.credenciado_id);
      await notifyOsEncaminhada(ctx, cred?.razao_social);
    } else {
      await notifyOsStatusChange(ctx, status);
    }

    if (
      (os.status === 'aberta' || os.status === 'em_analise')
      && status !== 'aberta'
      && status !== 'em_analise'
    ) {
      await resolveNotificationsForServiceOrder(os.id, ['os_aberta']);
    }

    if (status === 'finalizada' && os.preventive_plan_id) {
      toast.success('OS finalizada — plano preventivo recalculado com a leitura real.');
    }

    setFinalizeModalOpen(false);
    setFinalizeTarget(null);
    loadData();
    if (selectedOS?.id === id) {
      setSelectedOS((prev) =>
        prev
          ? {
              ...prev,
              status,
              ...(patch.started_at ? { started_at: patch.started_at } : {}),
              ...(patch.finished_at ? { finished_at: patch.finished_at } : {}),
              ...(patch.meter_at_completion != null ? { meter_at_completion: patch.meter_at_completion } : {}),
              ...(patch.completion_due_date ? { completion_due_date: patch.completion_due_date } : {}),
            }
          : null
      );
    }
  }

  async function confirmFinalize() {
    if (!finalizeTarget) return;
    const plan = finalizeTarget.preventive_plans
      ?? preventivePlans.find((p) => p.id === finalizeTarget.preventive_plan_id);
    setFinalizing(true);
    setFinalizeError('');

    if (plan?.interval_type === 'dias') {
      if (!finalizeDate) {
        setFinalizeError('Informe a data de conclusão da manutenção.');
        setFinalizing(false);
        return;
      }
      await updateStatus(finalizeTarget.id, 'finalizada', { completion_due_date: finalizeDate });
    } else {
      const meter = finalizeMeter;
      if (meter <= 0) {
        setFinalizeError('Informe o km/horímetro real na conclusão.');
        setFinalizing(false);
        return;
      }
      if (finalizeTarget.meter_at_open != null && meter < finalizeTarget.meter_at_open) {
        setFinalizeError(`Leitura na conclusão (${meter}) não pode ser menor que a prevista na abertura (${finalizeTarget.meter_at_open}).`);
        setFinalizing(false);
        return;
      }
      await updateStatus(finalizeTarget.id, 'finalizada', { meter_at_completion: meter });
    }
    setFinalizing(false);
  }

  async function handleClientConfirmService(os: OSWithRels) {
    setConfirmingServiceId(os.id);
    const { data, error: rpcError } = await supabase.rpc('confirm_os_service_by_client', { p_os_id: os.id });
    setConfirmingServiceId(null);
    if (rpcError) {
      toast.error(rpcError.message);
      return;
    }
    if (data && typeof data === 'object' && 'success' in data && !(data as { success?: boolean }).success) {
      toast.error('Não foi possível confirmar o serviço.');
      return;
    }
    await resolveNotificationsForServiceOrder(os.id, ['os_aguardando_confirmacao']);
    toast.success('Serviço confirmado — a oficina já pode enviar a nota fiscal.');
    loadData();
    if (selectedOS?.id === os.id) {
      setSelectedOS((prev) => prev ? {
        ...prev,
        status: 'finalizada',
        client_service_confirmed_at: new Date().toISOString(),
      } : null);
    }
  }

  const isClienteRole = profile?.role === 'cliente';

  const filtered = orders.filter((o) => {
    const matchSearch = o.os_number.toLowerCase().includes(search.toLowerCase()) || o.title.toLowerCase().includes(search.toLowerCase()) || (o.clients?.razao_social ?? '').toLowerCase().includes(search.toLowerCase());
    const paymentDays = o.credenciados?.payment_days_after_close ?? 45;
    const matchStatus = statusFilter === 'finalizada_sem_nf'
      ? (o.status === 'finalizada' && !!o.client_service_confirmed_at && !o.invoice_submitted_at)
      : statusFilter === 'faturada_atrasada'
        ? (o.status === 'faturada' && isOsOverdue(o, paymentDays))
        : statusFilter === 'finalizadas_pagas'
          ? o.status === 'paga'
          // Cliente: visão padrão = em andamento (OS pagas ficam em Finalizadas)
          : !statusFilter && isClienteRole
            ? o.status !== 'paga'
            : statusFilter
              ? o.status === statusFilter
              : true;
    return matchSearch && matchStatus;
  });

  const osStatusLabel = (status: string) => getOsStatusLabel(status, profile?.role);

  function renderOsStatusBadge(os: OSWithRels) {
    const paymentDays = os.credenciados?.payment_days_after_close ?? 45;
    const overdue = isOsOverdue(os, paymentDays);
    return (
      <span className="inline-flex items-center gap-1.5 flex-wrap">
        <span className={`badge ${OS_STATUS_COLORS[os.status] ?? 'bg-navy-800 text-steel-400'}`}>
          {osStatusLabel(os.status)}
        </span>
        {overdue && (
          <span className="badge bg-signal-red-600/10 text-signal-red-600">Atrasada</span>
        )}
      </span>
    );
  }

  const pendingConfirmCount = useMemo(
    () => orders.filter((o) => o.status === 'aguardando_confirmacao_cliente').length,
    [orders],
  );

  const pendingPaymentCount = useMemo(
    () => orders.filter((o) => o.status === 'faturada').length,
    [orders],
  );

  const pendingValidatePaymentCount = useMemo(
    () => orders.filter((o) => o.status === 'aguardando_validacao_pagamento').length,
    [orders],
  );

  function renderClientApproveAction(os: OSWithRels, compact = false) {
    if (!isCliente || os.status !== 'aguardando_confirmacao_cliente') return null;
    const loading = confirmingServiceId === os.id;
    return (
      <button
        type="button"
        data-testid={compact ? 'client-confirm-service-list' : 'client-confirm-service'}
        onClick={(e) => { e.stopPropagation(); void handleClientConfirmService(os); }}
        disabled={loading}
        className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors ${
          compact
            ? 'text-xs px-3 py-1.5 bg-brass-500 text-white hover:bg-brass-400 disabled:opacity-60'
            : 'btn-primary gap-2'
        }`}
      >
        {loading ? <Loader2 size={compact ? 14 : 15} className="animate-spin" /> : <CheckCircle size={compact ? 14 : 15} />}
        Aprovar serviço
      </button>
    );
  }

  function renderClientPayAction(os: OSWithRels, compact = false) {
    if (!isCliente || os.status !== 'faturada') return null;
    return (
      <button
        type="button"
        data-testid={compact ? 'client-pay-os-list' : 'client-pay-os'}
        onClick={(e) => { e.stopPropagation(); setClientPaymentOs(os); }}
        className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors ${
          compact
            ? 'text-xs px-3 py-1.5 bg-brass-500 text-white hover:bg-brass-400'
            : 'btn-primary gap-2'
        }`}
      >
        <Wallet size={compact ? 14 : 15} />
        Pagar
      </button>
    );
  }

  function renderClientChooseProposalAction(os: OSWithRels, compact = false) {
    if (!isCliente || os.status !== 'aguardando_aprovacao') return null;
    return (
      <button
        type="button"
        data-testid={compact ? 'client-choose-proposal-list' : 'client-choose-proposal'}
        onClick={(e) => {
          e.stopPropagation();
          requestOpenBudgetOs(os.id);
          navigate('budgets');
        }}
        className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors ${
          compact
            ? 'text-xs px-3 py-1.5 bg-brass-500 text-white hover:bg-brass-400'
            : 'btn-primary gap-2'
        }`}
      >
        <Scale size={compact ? 14 : 15} />
        Escolher
      </button>
    );
  }

  function renderGestorValidatePaymentAction(os: OSWithRels, compact = false) {
    if (!isGestor || os.status !== 'aguardando_validacao_pagamento') return null;
    return (
      <button
        type="button"
        data-testid={compact ? 'gestor-validate-payment-list' : 'gestor-validate-payment'}
        onClick={(e) => { e.stopPropagation(); setValidatePaymentOs(os); }}
        className={`inline-flex items-center gap-1.5 rounded-lg font-medium transition-colors ${
          compact
            ? 'text-xs px-3 py-1.5 bg-accent-orange text-white hover:bg-accent-orange/90'
            : 'btn-primary gap-2 bg-accent-orange hover:bg-accent-orange/90'
        }`}
      >
        <CheckCircle size={compact ? 14 : 15} />
        {compact ? 'Validar' : 'Validar pagamento'}
      </button>
    );
  }

  const f = (field: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }));

  const isGestor = profile?.role === 'gestor';
  const isCliente = profile?.role === 'cliente';
  const canCreate = isGestor || isCliente;
  const clientName = profile?.client_id
    ? (clients.find((c) => c.id === profile.client_id)?.razao_social ?? linkedClientName)
    : undefined;

  const exportColumns: ExportColumn[] = [
    { key: 'os_number', label: 'OS' },
    { key: 'title', label: 'Título' },
    { key: 'client', label: 'Cliente' },
    { key: 'type', label: 'Tipo' },
    { key: 'status', label: 'Status' },
    { key: 'opened', label: 'Abertura' },
    { key: 'value', label: 'Valor', currency: true },
  ];

  const exportRows = filtered.map((o) => ({
    os_number: o.os_number,
    title: o.title,
    client: o.clients?.razao_social ?? '-',
    type: getMaintenanceTypeLabel(o.maintenance_type),
    status: OS_STATUS_LABELS[o.status] ?? o.status,
    opened: formatDate(o.opened_at),
    value: o.approved_value,
  }));

  const exportSummary: ExportSummaryItem[] = [
    { label: 'Total OS', value: String(exportRows.length) },
    { label: 'Valor Total', value: formatCurrency(filtered.reduce((s, o) => s + o.approved_value, 0)) },
  ];

  if (isCliente && !profile?.client_id) {
    return (
      <div className="flex items-center justify-center h-full p-12">
        <div className="text-center max-w-md space-y-2">
          <p className="text-steel-600 text-sm">Sua conta não está vinculada a um cliente.</p>
          <p className="text-steel-500 text-xs">Peça ao gestor para vincular seu perfil antes de abrir chamados.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-fog-100">{isCliente ? 'Meus Chamados' : 'Ordens de Serviço'}</h1>
          <p className="text-steel-400 text-sm mt-0.5">
            {isCliente ? 'Abra chamados e acompanhe o andamento das manutenções' : 'Gestão das ordens de manutenção'}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isGestor && (
            <button onClick={() => setExportOpen(true)} className="btn-secondary"><Download size={16} /> Exportar</button>
          )}
          {canCreate && (
            <button onClick={openCreate} className="btn-primary">
              <Plus size={16} /> {isCliente ? 'Abrir Chamado' : 'Nova OS'}
            </button>
          )}
        </div>
      </div>

      {isCliente && pendingConfirmCount > 0 && (
        <div
          data-testid="client-pending-confirm-banner"
          className="rounded-xl border border-accent-orange/40 bg-accent-orange/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <CheckCircle size={20} className="text-accent-orange shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-accent-orange">
                {pendingConfirmCount === 1
                  ? '1 serviço aguardando a sua aprovação'
                  : `${pendingConfirmCount} serviços aguardando a sua aprovação`}
              </p>
              <p className="text-sm text-steel-500 mt-0.5">
                A oficina concluiu o trabalho. Revise fotos e anexos e clique em <strong>Aprovar serviço</strong> para liberar nota ou documento compatível.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter('aguardando_confirmacao_cliente')}
            className="btn-primary shrink-0 justify-center bg-accent-orange hover:bg-accent-orange/90"
          >
            Ver pendentes ({pendingConfirmCount})
          </button>
        </div>
      )}

      {isCliente && pendingProposalCount > 0 && (
        <div
          data-testid="client-pending-proposals-banner"
          className="rounded-xl border border-accent-orange/40 bg-accent-orange/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <Scale size={20} className="text-accent-orange shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-ink">Proposta(s) aguardando sua escolha</p>
              <p className="text-sm text-ink-muted mt-0.5">
                Um credenciado respondeu à cotação. Use <strong>Escolher</strong> na linha do chamado ou abra Cotações.
              </p>
            </div>
          </div>
          <button type="button" onClick={() => navigate('budgets')} className="btn-primary shrink-0 justify-center bg-accent-orange hover:bg-accent-orange/90">
            Ir para Cotações ({pendingProposalCount})
          </button>
        </div>
      )}

      {isCliente && pendingPaymentCount > 0 && (
        <div
          data-testid="client-pending-payment-banner"
          className="rounded-xl border border-accent-orange/40 bg-accent-orange/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <Wallet size={20} className="text-accent-orange shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-ink">
                {pendingPaymentCount === 1
                  ? '1 nota fiscal aguardando pagamento'
                  : `${pendingPaymentCount} notas fiscais aguardando pagamento`}
              </p>
              <p className="text-sm text-ink-muted mt-0.5">
                Anexe o comprovante e clique em <strong>Pagar</strong> para enviar à validação do gestor.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter('faturada')}
            className="btn-primary shrink-0 justify-center bg-accent-orange hover:bg-accent-orange/90"
          >
            Ver pendentes ({pendingPaymentCount})
          </button>
        </div>
      )}

      {isGestor && pendingValidatePaymentCount > 0 && (
        <div
          data-testid="gestor-pending-validate-payment-banner"
          className="rounded-xl border border-accent-orange/40 bg-accent-orange/10 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <CheckCircle size={20} className="text-accent-orange shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-accent-orange">
                {pendingValidatePaymentCount === 1
                  ? '1 comprovante aguardando validação'
                  : `${pendingValidatePaymentCount} comprovantes aguardando validação`}
              </p>
              <p className="text-sm text-steel-500 mt-0.5">
                O cliente enviou o comprovante. Revise e aprove ou rejeite o pagamento.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setStatusFilter('aguardando_validacao_pagamento')}
            className="btn-primary shrink-0 justify-center bg-accent-orange hover:bg-accent-orange/90"
          >
            Ver pendentes ({pendingValidatePaymentCount})
          </button>
        </div>
      )}

      <div className="card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} className="form-input pl-9" placeholder="Buscar por OS, título ou cliente..." />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="form-select w-full sm:w-52">
          <option value="">{isCliente ? 'Em andamento' : 'Todos os status'}</option>
          {isCliente && (
            <option value="aguardando_confirmacao_cliente">Aguardando a sua aprovação</option>
          )}
          <option value="finalizada_sem_nf">{isCliente ? 'Aguardando nota fiscal' : 'Finalizadas aguardando NF'}</option>
          {isCliente && (
            <option value="faturada">Pendente de pagamento</option>
          )}
          {isCliente && (
            <option value="finalizadas_pagas">Finalizadas (pagas)</option>
          )}
          {!isCliente && (
            <option value="faturada_atrasada">Faturadas atrasadas</option>
          )}
          {Object.entries(OS_STATUS_LABELS)
            .filter(([k]) => !isCliente || (
              k !== 'aguardando_confirmacao_cliente'
              && k !== 'faturada'
              && k !== 'paga'
            ))
            .map(([k]) => (
              <option key={k} value={k}>{osStatusLabel(k)}</option>
            ))}
        </select>
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={search || statusFilter ? 'Nenhuma OS encontrada.' : 'Nenhuma ordem de serviço cadastrada.'}
        mobile={filtered.map((o) => (
          <FleetMobileCard
            key={o.id}
            icon={<span className="os-ref text-xs">{o.os_number}</span>}
            title={o.title}
            subtitle={o.clients?.razao_social ?? undefined}
            badge={renderOsStatusBadge(o)}
            fields={[
              {
                label: 'Tipo',
                value: (
                  <span className={`badge ${getMaintenanceTypeBadgeClass(o.maintenance_type)}`}>
                    {getMaintenanceTypeLabel(o.maintenance_type)}
                  </span>
                ),
              },
              { label: 'Abertura', value: formatDate(o.opened_at) },
              { label: 'Valor', value: o.approved_value > 0 ? formatCurrency(o.approved_value) : '—' },
            ]}
            actions={(
              <>
                {renderClientChooseProposalAction(o, true)}
                {renderClientApproveAction(o, true)}
                {renderClientPayAction(o, true)}
                {renderGestorValidatePaymentAction(o, true)}
                <button onClick={() => openDetail(o)} className="text-xs px-3 py-1.5 rounded border border-steel-600/25 text-steel-400 hover:border-brass-500/40 hover:text-brass-500 transition-colors">Ver</button>
                {isGestor && (
                  <button onClick={() => openEdit(o)} className="p-2 rounded-lg hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"><Edit2 size={16} /></button>
                )}
              </>
            )}
          />
        ))}
        desktop={(
          <table className="w-full min-w-[900px] text-sm table-divider">
            <thead>
              <tr className="bg-navy-800/50 border-b border-steel-600/20">
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap w-[100px]">OS</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Título</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase">Cliente</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap w-[100px]">Tipo</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase w-[170px]">Status</th>
                <th className="text-left px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap w-[95px]">Abertura</th>
                <th className="text-right px-3 lg:px-4 py-3 text-xs font-semibold text-steel-400 uppercase whitespace-nowrap w-[115px]">Valor</th>
                <th className={`table-actions-th px-3 lg:px-4 py-3 ${isCliente || isGestor ? 'w-[260px]' : 'w-[88px]'}`} />
              </tr>
            </thead>
            <tbody>
              {filtered.map((o) => (
                <tr key={o.id} className="table-row-hover">
                  <td className="px-3 lg:px-4 py-3 os-ref text-xs whitespace-nowrap">{o.os_number}</td>
                  <td className="px-3 lg:px-4 py-3 font-medium text-ink min-w-0">
                    <span className="block truncate" title={o.title}>{o.title}</span>
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-ink-muted min-w-0">
                    <span className="block truncate" title={o.clients?.razao_social ?? '-'}>{o.clients?.razao_social ?? '-'}</span>
                  </td>
                  <td className="px-3 lg:px-4 py-3 whitespace-nowrap">
                    <span className={`badge ${getMaintenanceTypeBadgeClass(o.maintenance_type)}`}>
                      {getMaintenanceTypeLabel(o.maintenance_type)}
                    </span>
                  </td>
                  <td className="px-3 lg:px-4 py-3">
                    {renderOsStatusBadge(o)}
                  </td>
                  <td className="px-3 lg:px-4 py-3 text-ink-muted text-xs whitespace-nowrap">{formatDate(o.opened_at)}</td>
                  <td className="px-3 lg:px-4 py-3 text-right font-medium text-ink whitespace-nowrap">
                    {o.approved_value > 0 ? formatCurrency(o.approved_value) : '-'}
                  </td>
                  <td className="table-actions-td px-3 lg:px-4 py-3">
                    <div className="flex items-center justify-end gap-1 flex-wrap">
                      {renderClientChooseProposalAction(o, true)}
                      {renderClientApproveAction(o, true)}
                      {renderClientPayAction(o, true)}
                      {renderGestorValidatePaymentAction(o, true)}
                      <button onClick={() => openDetail(o)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors text-xs font-medium px-2">Ver</button>
                      {isGestor && (
                        <button onClick={() => openEdit(o)} className="p-1.5 rounded hover:bg-navy-800 text-steel-400 hover:text-brass-500 transition-colors"><Edit2 size={15} /></button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      />

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Editar Ordem de Serviço' : isCliente ? 'Abrir Chamado' : 'Nova Ordem de Serviço'}
        size="xl"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {isCliente ? (
              <div className="sm:col-span-2">
                <label className="form-label" htmlFor="chamado-cliente-readonly">Cliente</label>
                <input id="chamado-cliente-readonly" readOnly value={clientName || '—'} className="form-input bg-canvas text-ink" />
              </div>
            ) : (
              <div>
                <label className="form-label">Cliente *</label>
                <select value={form.client_id} onChange={(e) => handleClientChange(e.target.value)} className="form-select">
                  <option value="">Selecione...</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
                </select>
              </div>
            )}
            <div className={isCliente ? 'sm:col-span-2' : ''}>
              <label className="form-label">Contrato *</label>
              <select value={form.contract_id} onChange={f('contract_id')} className="form-select" disabled={!form.client_id || fleetLoading}>
                <option value="">
                  {!form.client_id
                    ? 'Selecione o cliente primeiro...'
                    : fleetLoading
                      ? 'Carregando contratos...'
                      : filteredContracts.length === 0
                        ? 'Nenhum contrato ativo'
                        : 'Selecione...'}
                </option>
                {filteredContracts.map((c) => <option key={c.id} value={c.id}>{c.contract_number}</option>)}
              </select>
              {form.client_id && !fleetLoading && filteredContracts.length === 0 && (
                <p className="text-[11px] text-accent-orange mt-1">Não há contrato ativo vinculado. Peça ao gestor para regularizar antes de abrir o chamado.</p>
              )}
            </div>
            <div className="sm:col-span-2">
              <label className="form-label">{isCliente ? 'Assunto do chamado *' : 'Título da OS *'}</label>
              <input value={form.title} onChange={f('title')} className="form-input" placeholder={isCliente ? 'Ex: Revisão motor lancha' : 'Ex: Revisão geral - Toyota Hilux ABC-1234'} />
            </div>
            <div>
              <label className="form-label">Tipo de Manutenção</label>
              <select value={form.maintenance_type} onChange={f('maintenance_type')} className="form-select">
                <option value="corretiva">Corretiva</option>
                <option value="preventiva">Preventiva</option>
                <option value="outros">Outros</option>
              </select>
            </div>
            <div>
              <label className="form-label">Prioridade</label>
              <select value={form.priority} onChange={f('priority')} className="form-select">
                <option value="normal">Normal</option>
                <option value="alta">Alta</option>
                <option value="urgente">Urgente</option>
              </select>
            </div>
            <div>
              <label className="form-label">Tipo de Ativo</label>
              <select
                value={form.asset_type}
                onChange={(e) => {
                  const assetType = e.target.value as AssetType;
                  const assetIds = pickDefaultAssetId(assetType, filteredVehicles, filteredVessels);
                  setForm((prev) => ({
                    ...prev,
                    asset_type: assetType,
                    vehicle_id: assetIds.vehicle_id,
                    vessel_id: assetIds.vessel_id,
                  }));
                }}
                className="form-select"
                disabled={!form.client_id || fleetLoading}
              >
                <option value="veiculo">Veículo</option>
                <option value="embarcacao">Embarcação</option>
              </select>
            </div>
            <div>
              {form.asset_type === 'veiculo' ? (
                <>
                  <label className="form-label">Veículo (frota do cliente)</label>
                  <select
                    value={form.vehicle_id}
                    onChange={f('vehicle_id')}
                    className="form-select"
                    disabled={!form.client_id || fleetLoading}
                  >
                    <option value="">
                      {!form.client_id
                        ? 'Selecione o cliente primeiro...'
                        : fleetLoading
                          ? 'Carregando frota...'
                          : filteredVehicles.length === 0
                            ? 'Nenhum veículo ativo deste cliente'
                            : 'Selecione...'}
                    </option>
                    {filteredVehicles.map((v) => (
                      <option key={v.id} value={v.id}>{v.plate} - {v.brand} {v.model}</option>
                    ))}
                  </select>
                </>
              ) : (
                <>
                  <label className="form-label">Embarcação (frota do cliente)</label>
                  <select
                    value={form.vessel_id}
                    onChange={f('vessel_id')}
                    className="form-select"
                    disabled={!form.client_id || fleetLoading}
                  >
                    <option value="">
                      {!form.client_id
                        ? 'Selecione o cliente primeiro...'
                        : fleetLoading
                          ? 'Carregando frota...'
                          : filteredVessels.length === 0
                            ? 'Nenhuma embarcação ativa deste cliente'
                            : 'Selecione...'}
                    </option>
                    {filteredVessels.map((v) => (
                      <option key={v.id} value={v.id}>{v.name}</option>
                    ))}
                  </select>
                </>
              )}
              {form.client_id && (
                <p className="text-[11px] text-steel-500 mt-1">
                  Exibindo só a frota de{' '}
                  {clients.find((c) => c.id === form.client_id)?.razao_social
                    ?? clientName
                    ?? 'este cliente'}
                  {' '}· {form.asset_type === 'veiculo' ? filteredVehicles.length : filteredVessels.length} ativo(s)
                </p>
              )}
              {form.client_id && !fleetLoading && form.asset_type === 'veiculo' && filteredVehicles.length === 0 && filteredVessels.length > 0 && (
                <p className="text-[11px] text-accent-orange mt-1">
                  Este cliente possui embarcações ativas. Troque o tipo de ativo para Embarcação.
                </p>
              )}
              {form.client_id && !fleetLoading && form.asset_type === 'embarcacao' && filteredVessels.length === 0 && filteredVehicles.length > 0 && (
                <p className="text-[11px] text-accent-orange mt-1">
                  Este cliente possui veículos ativos. Troque o tipo de ativo para Veículo.
                </p>
              )}
            </div>
            {!isCliente && (
              <>
                <div className="sm:col-span-2">
                  <label className="form-label">Plano preventivo (opcional)</label>
                  <select
                    value={form.preventive_plan_id}
                    onChange={(e) => handlePreventivePlanChange(e.target.value)}
                    className="form-select"
                    disabled={!form.client_id || (!form.vehicle_id && !form.vessel_id)}
                  >
                    <option value="">Nenhum — OS avulsa</option>
                    {eligiblePreventivePlans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title} ({PREVENTIVE_INTERVAL_LABELS[p.interval_type]})
                      </option>
                    ))}
                  </select>
                  {form.preventive_plan_id && selectedPreventivePlan && (
                    <p className="text-[11px] text-steel-500 mt-1">
                      Próx. vencimento do plano:{' '}
                      {selectedPreventivePlan.interval_type === 'dias'
                        ? (selectedPreventivePlan.next_due_date ?? '—')
                        : `${selectedPreventivePlan.next_due_value ?? '—'} ${selectedPreventivePlan.interval_type === 'km' ? 'km' : 'h'}`}
                    </p>
                  )}
                </div>
                {form.preventive_plan_id && selectedPreventivePlan?.interval_type !== 'dias' && (
                  <div>
                    <label className="form-label">Km/Horímetro previsto na abertura *</label>
                    <DecimalInput
                      value={form.meter_at_open === '' ? 0 : Number(form.meter_at_open)}
                      onChange={(v) => setForm((prev) => ({ ...prev, meter_at_open: v || '' }))}
                      fractionDigits={1}
                      min={0}
                      data-testid="os-meter-at-open"
                      placeholder="Ex.: 100,0"
                    />
                  </div>
                )}
                <div className="sm:col-span-2">
                  <label className="form-label">Credenciado</label>
                  <select value={form.credenciado_id} onChange={f('credenciado_id')} className="form-select">
                    <option value="">Selecionar depois</option>
                    {credenciados.map((c) => <option key={c.id} value={c.id}>{c.razao_social}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Status</label>
                  <select value={form.status} onChange={f('status')} className="form-select">
                    {Object.entries(OS_STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                  </select>
                </div>
              </>
            )}
            <div className="sm:col-span-2">
              <label className="form-label">Descrição da Solicitação *</label>
              <textarea value={form.description} onChange={f('description')} className="form-input min-h-[80px] resize-none" placeholder="Descreva o problema ou serviço solicitado..." />
            </div>
            {isCliente && seeNearbyCredenciados && !editing && (
              <div className="sm:col-span-2">
                <NearbyCredenciadosMap
                  origin={mapOrigin}
                  workshops={nearbyWorkshops}
                  originLabel={clientName || 'Sua posição'}
                  clientName={clientName}
                  selectedId={indicatedWorkshop?.id}
                  onSelect={(workshop) => setIndicatedWorkshop({
                    id: workshop.id,
                    name: workshop.name,
                    phone: workshop.phone,
                    city: workshop.city,
                    state: workshop.state,
                    kind: workshop.kind,
                  })}
                  onUseGps={handleUseGps}
                  gpsLoading={gpsLoading}
                />
              </div>
            )}
            {!isCliente && (
              <div className="sm:col-span-2">
                <label className="form-label">Diagnóstico Técnico</label>
                <textarea value={form.diagnosis} onChange={f('diagnosis')} className="form-input min-h-[70px] resize-none" placeholder="Laudo do credenciado..." />
              </div>
            )}
          </div>
          {isCliente && (
            <p className="text-xs text-steel-600 bg-canvas rounded-lg px-3 py-2">
              Após confirmar, você poderá anexar fotos do problema na tela de detalhes do chamado. O gestor será notificado em seguida.
            </p>
          )}
          {error && <p className="form-error">{error}</p>}
          <div className="flex justify-end gap-3 pt-2">
            <button onClick={() => setModalOpen(false)} className="btn-secondary">Cancelar</button>
            <button onClick={handleSave} disabled={saving} className="btn-primary">
              {saving ? <><Loader2 size={15} className="animate-spin" /> Salvando...</> : isCliente ? 'Confirmar chamado' : 'Salvar'}
            </button>
          </div>
        </div>
      </Modal>

      {/* Detail Modal */}
      <Modal open={detailOpen} onClose={() => setDetailOpen(false)} title={`OS ${selectedOS?.os_number}`} size="lg">
        {selectedOS && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 flex-wrap">
              {renderOsStatusBadge(selectedOS)}
              <span className={`badge ${getMaintenanceTypeBadgeClass(selectedOS.maintenance_type)}`}>{getMaintenanceTypeLabel(selectedOS.maintenance_type)}</span>
              <span className={`badge ${selectedOS.priority === 'urgente' ? 'bg-signal-red-600/10 text-red-400' : selectedOS.priority === 'alta' ? 'bg-orange-500/15 text-orange-400' : 'bg-navy-800 text-steel-400'}`}>Prioridade: {selectedOS.priority}</span>
            </div>

            {isGestor && selectedOS.status === 'aguardando_validacao_pagamento' && (
              <div className="rounded-xl border border-accent-orange/30 bg-accent-orange/10 p-4 space-y-3">
                <p className="text-sm text-accent-orange">
                  O cliente enviou o comprovante de pagamento. Revise o documento e aprove ou rejeite.
                </p>
                {renderGestorValidatePaymentAction(selectedOS)}
              </div>
            )}

            <h3 className="text-lg font-semibold text-fog-100">{selectedOS.title}</h3>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="bg-navy-800/50 rounded-lg p-3">
                <p className="text-steel-400 text-xs mb-1">Cliente</p>
                <p className="font-medium text-fog-100">{selectedOS.clients?.razao_social ?? '-'}</p>
              </div>
              <div className="bg-navy-800/50 rounded-lg p-3">
                <p className="text-steel-400 text-xs mb-1">Credenciado</p>
                <p className="font-medium text-fog-100">{selectedOS.credenciados?.razao_social ?? 'Não atribuído'}</p>
              </div>
              {selectedOS.indicated_workshop?.name && (
                <div className="bg-navy-800/50 rounded-lg p-3 col-span-2">
                  <p className="text-steel-400 text-xs mb-1">Oficina indicada pelo cliente</p>
                  <p className="font-medium text-fog-100">{selectedOS.indicated_workshop.name}</p>
                  <p className="text-xs text-steel-400 mt-0.5">
                    {selectedOS.indicated_workshop.kind === 'rede' ? 'Já é da rede Torre Forte' : 'Oficina da planilha — ainda pode não ser credenciada'}
                    {selectedOS.indicated_workshop.phone ? ` · ${workshopPhoneLabel(selectedOS.indicated_workshop.phone)}` : ''}
                    {selectedOS.indicated_workshop.city ? ` · ${selectedOS.indicated_workshop.city}/${selectedOS.indicated_workshop.state ?? ''}` : ''}
                  </p>
                </div>
              )}
              <div className="bg-navy-800/50 rounded-lg p-3">
                <p className="text-steel-400 text-xs mb-1">Ativo</p>
                <p className="font-medium text-fog-100">
                  {selectedOS.asset_type === 'veiculo'
                    ? (selectedOS.vehicles ? `${selectedOS.vehicles.plate} - ${selectedOS.vehicles.brand} ${selectedOS.vehicles.model}` : '-')
                    : (selectedOS.vessels?.name ?? '-')}
                </p>
              </div>
              <div className="bg-navy-800/50 rounded-lg p-3">
                <p className="text-steel-400 text-xs mb-1">Valor Aprovado</p>
                <p className="font-bold text-brass-500">{selectedOS.approved_value > 0 ? formatCurrency(selectedOS.approved_value) : '-'}</p>
              </div>
              <div className="bg-navy-800/50 rounded-lg p-3">
                <p className="text-steel-400 text-xs mb-1">Abertura</p>
                <p className="font-medium text-fog-100">{formatDate(selectedOS.opened_at)}</p>
              </div>
              <div className="bg-navy-800/50 rounded-lg p-3">
                <p className="text-steel-400 text-xs mb-1">Conclusão</p>
                <p className="font-medium text-fog-100">{formatDate(selectedOS.finished_at) ?? '-'}</p>
              </div>
              {selectedOS.preventive_plans && (
                <div className="bg-navy-800/50 rounded-lg p-3 col-span-2">
                  <p className="text-steel-400 text-xs mb-1">Plano preventivo</p>
                  <p className="font-medium text-fog-100">{selectedOS.preventive_plans.title}</p>
                </div>
              )}
              {selectedOS.meter_at_open != null && (
                <div className="bg-navy-800/50 rounded-lg p-3">
                  <p className="text-steel-400 text-xs mb-1">Previsto na abertura</p>
                  <p className="font-medium text-fog-100 font-mono">{selectedOS.meter_at_open.toLocaleString('pt-BR')}</p>
                </div>
              )}
              {selectedOS.meter_at_completion != null && (
                <div className="bg-navy-800/50 rounded-lg p-3">
                  <p className="text-steel-400 text-xs mb-1">Real na conclusão</p>
                  <p className="font-medium text-emerald-400 font-mono">{selectedOS.meter_at_completion.toLocaleString('pt-BR')}</p>
                </div>
              )}
              {selectedOS.approved_budget_id && (
                <div className="bg-navy-800/50 rounded-lg p-3">
                  <p className="text-steel-400 text-xs mb-1">Orçamento aprovado</p>
                  <p className="font-medium text-fog-100 font-mono text-xs">{selectedOS.approved_budget_id.slice(0, 8)}…</p>
                </div>
              )}
              {(selectedOS.invoice_number || selectedOS.invoice_submitted_at) && (
                <div className="bg-navy-800/50 rounded-lg p-3">
                  <p className="text-steel-400 text-xs mb-1">Nota fiscal (credenciado)</p>
                  <p className="font-medium text-fog-100">
                    {selectedOS.invoice_number ? `NF ${selectedOS.invoice_number}` : 'Documento anexado'}
                    {selectedOS.invoice_submitted_at && (
                      <span className="text-steel-500 text-xs font-normal ml-2">
                        enviada em {formatDate(selectedOS.invoice_submitted_at)}
                      </span>
                    )}
                  </p>
                </div>
              )}
              {(selectedOS.payment_due_date || selectedOS.status === 'faturada') && (
                <div className="bg-navy-800/50 rounded-lg p-3">
                  <p className="text-steel-400 text-xs mb-1">Previsão pgto credenciado</p>
                  <p className="font-medium text-fog-100 font-mono">
                    {formatDate(osDueDate(selectedOS, selectedOS.credenciados?.payment_days_after_close ?? 45))}
                  </p>
                  {isOsOverdue(selectedOS, selectedOS.credenciados?.payment_days_after_close ?? 45) && (
                    <p className="text-xs text-red-400 mt-1">Pagamento em atraso</p>
                  )}
                </div>
              )}
              {selectedOS.status === 'paga' && selectedOS.paid_at && (
                <div className="bg-navy-800/50 rounded-lg p-3">
                  <p className="text-steel-400 text-xs mb-1">Pagamento registrado</p>
                  <p className="font-medium text-emerald-400">{formatDate(selectedOS.paid_at)}</p>
                  {selectedOS.payment_method && (
                    <p className="text-xs text-steel-500 mt-0.5">{selectedOS.payment_method}{selectedOS.payment_reference ? ` · ${selectedOS.payment_reference}` : ''}</p>
                  )}
                </div>
              )}
            </div>

            {selectedOS.description && (
              <div>
                <p className="text-xs font-semibold text-steel-400 uppercase mb-1">Descrição</p>
                <p className="text-sm text-fog-200 bg-navy-800/50 rounded-lg p-3">{selectedOS.description}</p>
              </div>
            )}

            {selectedOS.diagnosis && (
              <div>
                <p className="text-xs font-semibold text-steel-400 uppercase mb-1">Diagnóstico</p>
                <p className="text-sm text-fog-200 bg-navy-800/50 rounded-lg p-3">{selectedOS.diagnosis}</p>
              </div>
            )}

            {isCliente && selectedOS.status === 'aguardando_aprovacao' && (
              <div className="rounded-xl border border-accent-orange/30 bg-accent-orange/10 p-4 space-y-3">
                <p className="text-sm text-ink">
                  Há proposta(s) de cotação para este chamado. Compare os valores e escolha a melhor opção.
                </p>
                {renderClientChooseProposalAction(selectedOS)}
              </div>
            )}

            {isCliente && selectedOS.status === 'aguardando_confirmacao_cliente' && (
              <div className="rounded-xl border border-accent-orange/30 bg-accent-orange/10 p-4 space-y-3">
                <p className="text-sm text-ink">
                  A oficina informou que concluiu o serviço. Revise os anexos abaixo e, se estiver tudo certo,
                  aprove para liberar nota ou documento compatível.
                </p>
                {renderClientApproveAction(selectedOS)}
              </div>
            )}

            {isCliente && selectedOS.status === 'faturada' && (
              <div className="rounded-xl border border-accent-orange/30 bg-accent-orange/10 p-4 space-y-3">
                <p className="text-sm text-ink">
                  A nota fiscal / documento foi enviada. Pague o valor de{' '}
                  <strong>{formatCurrency(selectedOS.approved_value)}</strong> e anexe o comprovante
                  para validação do gestor.
                </p>
                {selectedOS.client_payment_rejected_reason && (
                  <p className="text-sm text-signal-red-600 bg-signal-red-600/10 rounded-lg px-3 py-2">
                    Comprovante anterior rejeitado: <strong>{selectedOS.client_payment_rejected_reason}</strong>
                  </p>
                )}
                {renderClientPayAction(selectedOS)}
              </div>
            )}

            {isCliente && selectedOS.status === 'aguardando_validacao_pagamento' && (
              <div className="rounded-xl border border-accent-orange/30 bg-accent-orange/10 p-4">
                <p className="text-sm text-accent-orange">
                  Seu comprovante foi enviado em{' '}
                  <strong>{formatDate(selectedOS.client_payment_submitted_at)}</strong> e está
                  aguardando validação do gestor.
                </p>
              </div>
            )}

            {isCliente && selectedOS.status === 'aberta' && (
              <p className="text-xs text-brass-500 bg-brass-500/10 border border-brass-500/20 rounded-lg px-3 py-2">
                Você pode anexar fotos do problema abaixo para ajudar no diagnóstico.
              </p>
            )}

            <OsAttachmentsPanel
              serviceOrderId={selectedOS.id}
              canUpload={isGestor || isCliente}
              canDelete={isGestor}
              defaultCategory={isCliente ? 'outro' : 'diagnostico'}
              allowedCategories={isCliente ? CLIENT_ATTACHMENT_CATEGORIES : undefined}
              emptyHint={isCliente ? ' Use o botão Adicionar para enviar fotos ou PDFs.' : undefined}
            />

            {canPrintFormalOs(selectedOS) && (
              <button
                type="button"
                data-testid="print-formal-os"
                onClick={() => void handlePrintFormalOs()}
                disabled={printingFormal}
                className="btn-secondary gap-2 w-full sm:w-auto justify-center"
              >
                {printingFormal ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}
                Imprimir OS formal
              </button>
            )}

            {isGestor && (
              <>
                {(() => {
                  const canForwardQuotes = ['aberta', 'em_analise', 'aguardando_orcamento'].includes(selectedOS.status);
                  return (
                <div className={`border-t border-steel-600/20 pt-4 ${!canForwardQuotes ? 'opacity-60' : ''}`}>
                  <p className="text-xs font-semibold text-steel-400 uppercase mb-2 flex items-center gap-1">
                    <MapPin size={14} /> Credenciados próximos ao cliente
                  </p>
                  {!canForwardQuotes && (
                    <p className="text-xs text-steel-500 mb-2 bg-navy-800/40 rounded-lg px-3 py-2">
                      Proposta já escolhida — a seleção de credenciados não está mais disponível nesta etapa.
                    </p>
                  )}
                  {clientLocation?.city && (
                    <p className="text-xs text-steel-400 mb-2">
                      Referência: {clientLocation.city}{clientLocation.state ? `/${clientLocation.state}` : ''}
                      {clientLocation.latitude == null && ' (cadastre lat/lng do cliente no mapa para distância exata)'}
                    </p>
                  )}
                  <div className="max-h-48 overflow-y-auto border border-steel-600/25 rounded-lg p-3 space-y-2 mb-3">
                    {sortedCredenciados.map((c) => (
                      <label key={c.id} className={`flex items-center gap-2 text-sm ${canForwardQuotes ? 'cursor-pointer' : 'cursor-not-allowed'}`}>
                        <input
                          type="checkbox"
                          checked={forwardCredenciadoIds.includes(c.id)}
                          onChange={() => toggleForwardCredenciado(c.id)}
                          disabled={!canForwardQuotes}
                          className="rounded border-steel-600/30 disabled:opacity-50"
                        />
                        <span className="flex-1">{c.razao_social}</span>
                        {(c.city || c.distanceKm != null) && (
                          <span className="text-xs text-steel-500 whitespace-nowrap">
                            {[c.city, c.state].filter(Boolean).join('/')}
                            {c.distanceKm != null && ` · ${formatDistanceKm(c.distanceKm)}`}
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={forwardToCredenciado}
                    disabled={
                      !canForwardQuotes ||
                      forwardCredenciadoIds.length === 0 ||
                      forwarding
                    }
                    className="btn-primary whitespace-nowrap justify-center w-full sm:w-auto"
                  >
                    {forwarding ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                    Direcionar cotação ({forwardCredenciadoIds.length})
                  </button>
                  <p className="text-xs text-steel-500 mt-1.5">
                    Fluxo 1: selecione credenciados próximos que possam atender. Eles enviam propostas; o cliente escolhe.
                  </p>
                </div>
                  );
                })()}

                {selectedOS.status === 'aguardando_liberacao' && (
                  <div className="border border-accent-orange/40 bg-accent-orange/10 rounded-xl p-4 space-y-3">
                    <p className="text-xs font-semibold text-ink uppercase">Fluxo 3 — Liberar execução</p>
                    <p className="text-sm text-ink">
                      O cliente escolheu a proposta de <strong>{selectedOS.credenciados?.razao_social ?? 'credenciado'}</strong>
                      {selectedOS.approved_value > 0 && <> ({formatCurrency(selectedOS.approved_value)})</>}.
                      {releaseDeadline
                        ? ' O prazo abaixo foi sugerido com base no prazo de entrega informado na cotação — ajuste se necessário.'
                        : ' Notifique o credenciado e defina o prazo.'}
                    </p>
                    <div>
                      <label className="form-label">Prazo para execução *</label>
                      <input
                        type="datetime-local"
                        value={releaseDeadline}
                        onChange={(e) => setReleaseDeadline(e.target.value)}
                        className="form-input"
                        min={new Date().toISOString().slice(0, 16)}
                      />
                    </div>
                    <div>
                      <label className="form-label">Observações ao credenciado</label>
                      <textarea
                        value={releaseNotes}
                        onChange={(e) => setReleaseNotes(e.target.value)}
                        className="form-input min-h-[60px] resize-none"
                        placeholder="Instruções, local de entrega, contato..."
                      />
                    </div>
                    {releaseError && <p className="text-red-600 text-sm">{releaseError}</p>}
                    <button
                      type="button"
                      onClick={releaseExecution}
                      disabled={releasing || !releaseDeadline}
                      className="btn-primary w-full sm:w-auto justify-center"
                    >
                      {releasing ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                      Notificar credenciado e liberar execução
                    </button>
                  </div>
                )}

                <div data-testid="os-status-actions">
                  <p className="text-xs font-semibold text-steel-400 uppercase mb-2">Atualizar Status</p>
                  <div className="flex flex-wrap gap-2">
                    {ALL_OS_STATUSES.map((s) => {
                      const needsBudget = s === 'em_execucao' && !selectedOS.approved_budget_id;
                      const clientPaymentOnly = s === 'aguardando_validacao_pagamento';
                      const wrongTransition = (s === 'em_execucao' && selectedOS.status !== 'aprovada')
                        || (s === 'finalizada' && !['em_execucao', 'aguardando_confirmacao_cliente'].includes(selectedOS.status));
                      const disabled = selectedOS.status === s || needsBudget || wrongTransition || clientPaymentOnly;
                      return (
                      <button
                        key={s}
                        type="button"
                        data-testid={`os-status-${s}`}
                        onClick={() => updateStatus(selectedOS.id, s)}
                        disabled={disabled}
                        title={
                          needsBudget ? 'Requer orçamento aprovado (approve_budget)'
                          : clientPaymentOnly ? 'Só quando o cliente envia o comprovante'
                          : wrongTransition ? 'Só após status Aprovada'
                          : undefined
                        }
                        className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition-colors ${
                          selectedOS.status === s
                            ? 'bg-brass-500 text-white border-brass-500'
                            : s === 'reprovada' || s === 'cancelada'
                              ? 'border-signal-red-600/30 text-red-400 hover:border-signal-red-600/50 hover:text-red-300'
                              : disabled
                                ? 'border-steel-600/15 text-steel-600 cursor-not-allowed'
                                : 'border-steel-600/25 text-steel-400 hover:border-brass-500/40 hover:text-brass-500'
                        }`}
                      >
                        {OS_STATUS_LABELS[s]}
                      </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </Modal>

      <Modal
        open={finalizeModalOpen}
        onClose={() => { setFinalizeModalOpen(false); setFinalizeTarget(null); setFinalizeError(''); }}
        title={finalizeTarget ? `Finalizar ${finalizeTarget.os_number}` : 'Finalizar OS'}
        size="md"
      >
        {finalizeTarget && (
          <div className="space-y-4">
            <p className="text-sm text-steel-400">
              Informe a leitura <strong className="text-fog-200">real</strong> no momento da conclusão.
              O plano preventivo será recalculado a partir deste valor, não do previsto na abertura
              {finalizeTarget.meter_at_open != null && (
                <> ({finalizeTarget.meter_at_open.toLocaleString('pt-BR')} previsto)</>
              )}.
            </p>
            {(finalizeTarget.preventive_plans?.interval_type ?? preventivePlans.find((p) => p.id === finalizeTarget.preventive_plan_id)?.interval_type) === 'dias' ? (
              <div>
                <label className="form-label">Data da conclusão *</label>
                <input type="date" value={finalizeDate} onChange={(e) => setFinalizeDate(e.target.value)} className="form-input" />
              </div>
            ) : (
              <div>
                <label className="form-label">Km/Horímetro na conclusão *</label>
                <DecimalInput
                  value={finalizeMeter}
                  onChange={setFinalizeMeter}
                  fractionDigits={1}
                  min={0}
                  placeholder="Ex.: 105,0"
                  data-testid="os-completion-meter"
                />
              </div>
            )}
            {finalizeError && <p className="form-error">{finalizeError}</p>}
            <div className="flex justify-end gap-3 pt-2">
              <button type="button" onClick={() => setFinalizeModalOpen(false)} className="btn-secondary">Cancelar</button>
              <button type="button" onClick={() => void confirmFinalize()} disabled={finalizing} className="btn-primary" data-testid="os-confirm-finalize">
                {finalizing ? <Loader2 size={15} className="animate-spin" /> : 'Confirmar conclusão'}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <RegisterOsPaymentModal
        open={!!paymentOs}
        onClose={() => setPaymentOs(null)}
        os={paymentOs}
        onSuccess={() => {
          loadData();
          if (selectedOS?.id === paymentOs?.id) {
            setSelectedOS((prev) => prev ? { ...prev, status: 'paga', paid_at: new Date().toISOString() } : null);
          }
          setPaymentOs(null);
        }}
      />

      <ClientPaymentModal
        open={!!clientPaymentOs}
        onClose={() => setClientPaymentOs(null)}
        os={clientPaymentOs}
        onSuccess={() => {
          if (clientPaymentOs) {
            void resolveNotificationsForServiceOrder(clientPaymentOs.id, [
              'os_aguardando_pagamento',
              'os_pagamento_rejeitado',
            ]);
          }
          loadData();
          if (selectedOS?.id === clientPaymentOs?.id) {
            setSelectedOS((prev) => prev ? {
              ...prev,
              status: 'aguardando_validacao_pagamento',
              client_payment_submitted_at: new Date().toISOString(),
              client_payment_rejected_at: null,
              client_payment_rejected_reason: null,
            } : null);
          }
          setClientPaymentOs(null);
        }}
      />

      <ValidateOsPaymentModal
        open={!!validatePaymentOs}
        onClose={() => setValidatePaymentOs(null)}
        os={validatePaymentOs}
        onSuccess={() => {
          if (validatePaymentOs) {
            void resolveNotificationsForServiceOrder(validatePaymentOs.id, ['os_pagamento_enviado']);
          }
          loadData();
          setValidatePaymentOs(null);
          if (selectedOS?.id === validatePaymentOs?.id) {
            setDetailOpen(false);
            setSelectedOS(null);
          }
        }}
      />

      <ExportModal
        open={exportOpen}
        onClose={() => setExportOpen(false)}
        title="Relatório de Ordens de Serviço"
        subtitle="FleetManager - Gestão de Frotas"
        columns={exportColumns}
        rows={exportRows}
        filters={{ ...(search ? { Busca: search } : {}), ...(statusFilter ? { Status: OS_STATUS_LABELS[statusFilter] ?? statusFilter } : {}) }}
        summary={exportSummary}
        filename="ordens-servico"
      />
    </div>
  );
}
