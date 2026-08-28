import { useState } from 'react';
import {
  Anchor, Car, ClipboardList, DollarSign, FileText, Fuel,
  Loader2, Plane, ShieldCheck, Truck, Users,
} from 'lucide-react';
import { supabase } from '../../lib/supabase';
import ExportModal from '../../components/ExportModal';
import type { ExportColumn } from '../../lib/export';
import {
  ASSET_STATUS_LABELS, CONTRACT_STATUS_LABELS, formatDate, OS_STATUS_LABELS,
} from '../../lib/utils';
import { toast } from '../../lib/toast';
import LedgerReportModal from '../../components/financial/LedgerReportModal';
import {
  auditActionLabel,
  auditRecordLabel,
  auditRoleLabel,
  auditTableLabel,
} from '../../lib/audit';

interface ReportConfig {
  id: string;
  label: string;
  description: string;
  icon: React.ReactNode;
  filename: string;
  title: string;
  load: () => Promise<{ columns: ExportColumn[]; rows: Record<string, unknown>[] }>;
}

export default function ReportsPage() {
  const [loadingId, setLoadingId] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [ledgerReportOpen, setLedgerReportOpen] = useState(false);
  const [exportData, setExportData] = useState<{
    title: string;
    filename: string;
    columns: ExportColumn[];
    rows: Record<string, unknown>[];
  } | null>(null);

  const reports: ReportConfig[] = [
    {
      id: 'clients',
      label: 'Clientes',
      description: 'Cadastro de clientes ativos e inativos',
      icon: <Users size={22} className="text-brass-500" />,
      filename: 'clientes',
      title: 'Relatório de Clientes',
      load: async () => {
        const { data } = await supabase.from('clients').select('*').order('razao_social');
        return {
          columns: [
            { key: 'razao_social', label: 'Razão Social' },
            { key: 'cnpj', label: 'CNPJ' },
            { key: 'city', label: 'Cidade' },
            { key: 'status', label: 'Status' },
          ],
          rows: (data ?? []).map((c) => ({
            razao_social: c.razao_social,
            cnpj: c.cnpj ?? '-',
            city: c.city ?? '-',
            status: c.status,
          })),
        };
      },
    },
    {
      id: 'credenciados',
      label: 'Credenciados',
      description: 'Rede de oficinas e prestadores',
      icon: <Truck size={22} className="text-accent-orange" />,
      filename: 'credenciados',
      title: 'Relatório de Credenciados',
      load: async () => {
        const { data } = await supabase.from('credenciados').select('*').order('razao_social');
        return {
          columns: [
            { key: 'razao_social', label: 'Razão Social' },
            { key: 'type', label: 'Tipo' },
            { key: 'city', label: 'Cidade' },
            { key: 'status', label: 'Status' },
          ],
          rows: (data ?? []).map((c) => ({
            razao_social: c.razao_social,
            type: c.type,
            city: c.city ?? '-',
            status: c.status,
          })),
        };
      },
    },
    {
      id: 'contracts',
      label: 'Contratos',
      description: 'Valores contratados, empenhados e saldos',
      icon: <FileText size={22} className="text-emerald-400" />,
      filename: 'contratos',
      title: 'Relatório de Contratos',
      load: async () => {
        const { data } = await supabase.from('contracts').select('*, clients(razao_social)').order('contract_number');
        return {
          columns: [
            { key: 'number', label: 'Número' },
            { key: 'client', label: 'Cliente' },
            { key: 'total', label: 'Contratado', currency: true },
            { key: 'committed', label: 'Empenhado', currency: true },
            { key: 'status', label: 'Status' },
          ],
          rows: (data ?? []).map((c) => ({
            number: c.contract_number,
            client: c.clients?.razao_social ?? '-',
            total: c.total_value,
            committed: c.committed_value,
            status: CONTRACT_STATUS_LABELS[c.status] ?? c.status,
          })),
        };
      },
    },
    {
      id: 'vehicles',
      label: 'Veículos',
      description: 'Frota automotiva',
      icon: <Car size={22} className="text-brass-500" />,
      filename: 'veiculos',
      title: 'Relatório de Veículos',
      load: async () => {
        const { data } = await supabase.from('vehicles').select('*, clients(razao_social)').order('plate');
        return {
          columns: [
            { key: 'plate', label: 'Placa' },
            { key: 'vehicle', label: 'Veículo' },
            { key: 'client', label: 'Cliente' },
            { key: 'km', label: 'KM', numeric: true },
            { key: 'status', label: 'Status' },
          ],
          rows: (data ?? []).map((v) => ({
            plate: v.plate,
            vehicle: `${v.brand} ${v.model}`,
            client: v.clients?.razao_social ?? '-',
            km: v.current_km,
            status: ASSET_STATUS_LABELS[v.status] ?? v.status,
          })),
        };
      },
    },
    {
      id: 'vessels',
      label: 'Embarcações',
      description: 'Catálogo náutico técnico',
      icon: <Anchor size={22} className="text-brass-500" />,
      filename: 'embarcacoes',
      title: 'Relatório de Embarcações',
      load: async () => {
        const { data } = await supabase.from('vessels').select('*, clients(razao_social)').order('name');
        return {
          columns: [
            { key: 'name', label: 'Embarcação' },
            { key: 'type', label: 'Tipo' },
            { key: 'length', label: 'Comprimento (m)' },
            { key: 'passengers', label: 'Passageiros', numeric: true },
            { key: 'client', label: 'Cliente' },
          ],
          rows: (data ?? []).map((v) => ({
            name: v.name,
            type: v.vessel_type,
            length: v.length_total_m ?? '-',
            passengers: v.passenger_capacity ?? '-',
            client: v.clients?.razao_social ?? '-',
          })),
        };
      },
    },
    {
      id: 'machines',
      label: 'Máquinas e Caminhões',
      description: 'Equipamentos pesados',
      icon: <Truck size={22} className="text-accent-orange" />,
      filename: 'maquinas',
      title: 'Relatório de Máquinas e Caminhões',
      load: async () => {
        const { data } = await supabase.from('machines').select('*, clients(razao_social)').order('name');
        return {
          columns: [
            { key: 'name', label: 'Identificação' },
            { key: 'type', label: 'Tipo' },
            { key: 'plate', label: 'Placa' },
            { key: 'client', label: 'Cliente' },
            { key: 'status', label: 'Status' },
          ],
          rows: (data ?? []).map((m) => ({
            name: m.name,
            type: m.machine_type,
            plate: m.plate ?? '-',
            client: m.clients?.razao_social ?? '-',
            status: ASSET_STATUS_LABELS[m.status] ?? m.status,
          })),
        };
      },
    },
    {
      id: 'aircraft',
      label: 'Aeronaves',
      description: 'Helicópteros, aviões e drones',
      icon: <Plane size={22} className="text-indigo-600" />,
      filename: 'aeronaves',
      title: 'Relatório de Aeronaves',
      load: async () => {
        const { data } = await supabase.from('aircraft').select('*, clients(razao_social)').order('registration');
        return {
          columns: [
            { key: 'registration', label: 'Matrícula' },
            { key: 'type', label: 'Tipo' },
            { key: 'aircraft', label: 'Aeronave' },
            { key: 'hours', label: 'Horas', numeric: true },
            { key: 'client', label: 'Cliente' },
          ],
          rows: (data ?? []).map((a) => ({
            registration: a.registration,
            type: a.aircraft_type,
            aircraft: `${a.manufacturer ?? ''} ${a.model ?? ''}`.trim(),
            hours: a.flight_hours ?? 0,
            client: a.clients?.razao_social ?? '-',
          })),
        };
      },
    },
    {
      id: 'service-orders',
      label: 'Ordens de Serviço',
      description: 'Chamados e manutenções',
      icon: <ClipboardList size={22} className="text-purple-600" />,
      filename: 'ordens-servico',
      title: 'Relatório de Ordens de Serviço',
      load: async () => {
        const { data } = await supabase.from('service_orders').select('*, clients(razao_social)').order('created_at', { ascending: false });
        return {
          columns: [
            { key: 'os', label: 'OS' },
            { key: 'title', label: 'Título' },
            { key: 'client', label: 'Cliente' },
            { key: 'status', label: 'Status' },
            { key: 'value', label: 'Valor', currency: true },
          ],
          rows: (data ?? []).map((o) => ({
            os: o.os_number,
            title: o.title,
            client: o.clients?.razao_social ?? '-',
            status: OS_STATUS_LABELS[o.status] ?? o.status,
            value: o.approved_value ?? 0,
          })),
        };
      },
    },
    {
      id: 'budgets',
      label: 'Orçamentos',
      description: 'Propostas e cotações',
      icon: <DollarSign size={22} className="text-signal-green-600" />,
      filename: 'orcamentos',
      title: 'Relatório de Orçamentos',
      load: async () => {
        const { data } = await supabase.from('budgets').select('*, credenciados(razao_social), service_orders:service_orders!budgets_service_order_id_fkey(os_number)').order('created_at', { ascending: false });
        return {
          columns: [
            { key: 'os', label: 'OS' },
            { key: 'credenciado', label: 'Credenciado' },
            { key: 'total', label: 'Total', currency: true },
            { key: 'status', label: 'Status' },
          ],
          rows: (data ?? []).map((b) => ({
            os: b.service_orders?.os_number ?? '-',
            credenciado: b.credenciados?.razao_social ?? '-',
            total: b.total_value,
            status: b.status,
          })),
        };
      },
    },
    {
      id: 'fuel',
      label: 'Abastecimentos',
      description: 'Histórico de combustível',
      icon: <Fuel size={22} className="text-orange-600" />,
      filename: 'abastecimentos',
      title: 'Relatório de Abastecimentos',
      load: async () => {
        const { data } = await supabase.from('fuel_supplies').select('*').order('supply_date', { ascending: false });
        return {
          columns: [
            { key: 'date', label: 'Data' },
            { key: 'liters', label: 'Litros', numeric: true },
            { key: 'total', label: 'Total', currency: true },
            { key: 'fuel', label: 'Combustível' },
          ],
          rows: (data ?? []).map((f) => ({
            date: formatDate(f.supply_date),
            liters: f.liters,
            total: f.total_value,
            fuel: f.fuel_type ?? '-',
          })),
        };
      },
    },
    {
      id: 'ledger',
      label: 'Livro-razão',
      description: 'Movimentações financeiras por contrato e período',
      icon: <DollarSign size={22} className="text-emerald-400" />,
      filename: 'ledger',
      title: 'Livro-razão do Contrato',
      load: async () => ({ columns: [], rows: [] }),
    },
    {
      id: 'audit',
      label: 'Auditoria',
      description: 'Log de ações do sistema',
      icon: <ShieldCheck size={22} className="text-steel-400" />,
      filename: 'auditoria',
      title: 'Relatório de Auditoria',
      load: async () => {
        const { data } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(500);
        return {
          columns: [
            { key: 'date', label: 'Data' },
            { key: 'action', label: 'Ação' },
            { key: 'area', label: 'Área' },
            { key: 'role', label: 'Perfil' },
            { key: 'ref', label: 'Referência' },
          ],
          rows: (data ?? []).map((l) => ({
            date: formatDate(l.created_at),
            action: auditActionLabel(l.action),
            area: auditTableLabel(l.table_name ?? ''),
            role: auditRoleLabel(l.user_role),
            ref: auditRecordLabel(l.table_name ?? '', l.record_id, l.old_data, l.new_data),
          })),
        };
      },
    },
  ];

  async function openReport(report: ReportConfig) {
    if (report.id === 'ledger') {
      setLedgerReportOpen(true);
      return;
    }
    setLoadingId(report.id);
    try {
      const { columns, rows } = await report.load();
      setExportData({ title: report.title, filename: report.filename, columns, rows });
      setExportOpen(true);
    } catch {
      toast.error('Erro ao carregar dados do relatório.');
    }
    setLoadingId(null);
  }

  return (
    <div className="p-6 space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-fog-100">Relatórios</h1>
        <p className="text-steel-400 text-sm mt-0.5">Central de exportação — PDF ou CSV</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {reports.map((report) => (
          <button
            key={report.id}
            type="button"
            onClick={() => openReport(report)}
            disabled={loadingId === report.id}
            className="card p-5 text-left hover:shadow-md transition-shadow hover:border-brass-500/25 disabled:opacity-60"
          >
            <div className="flex items-start gap-4">
              <div className="w-11 h-11 rounded-xl bg-navy-800/50 flex items-center justify-center flex-shrink-0">
                {loadingId === report.id ? <Loader2 size={22} className="animate-spin text-brass-500" /> : report.icon}
              </div>
              <div>
                <p className="font-semibold text-fog-100">{report.label}</p>
                <p className="text-xs text-steel-400 mt-1">{report.description}</p>
              </div>
            </div>
          </button>
        ))}
      </div>

      {exportData && (
        <ExportModal
          open={exportOpen}
          onClose={() => { setExportOpen(false); setExportData(null); }}
          title={exportData.title}
          subtitle="Torre Forte - Relatórios"
          columns={exportData.columns}
          rows={exportData.rows}
          filename={exportData.filename}
          summary={[
            { label: 'Registros', value: String(exportData.rows.length) },
          ]}
        />
      )}

      <LedgerReportModal open={ledgerReportOpen} onClose={() => setLedgerReportOpen(false)} />
    </div>
  );
}
