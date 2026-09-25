import { useCallback, useEffect, useMemo, useState } from 'react';
import { ClipboardCheck, Eye, Plus, Search, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { toast, getDeleteErrorMessage } from '../../lib/toast';
import { formatDate } from '../../lib/utils';
import {
  INSPECTION_RECORD_STATUS_LABELS,
  INSPECTION_RESULT_LABELS,
  countNokItems,
} from '../../lib/vessel-inspection';
import type {
  InspectionFinalResult,
  InspectionRecordStatus,
  Vessel,
  VesselInspection,
  VesselInspectionItem,
} from '../../types';
import { useConfirm } from '../../components/ConfirmDialog';
import ResponsiveListTable from '../../components/ui/ResponsiveListTable';
import VesselInspectionForm from '../../components/inspections/VesselInspectionForm';
import VesselInspectionDetail from '../../components/inspections/VesselInspectionDetail';

type VesselOption = Pick<
  Vessel,
  'id' | 'name' | 'registration_number' | 'vessel_type' | 'hour_meter' | 'operation_location' | 'responsible_person'
> & { clients?: { razao_social: string } | null };

type View = 'list' | 'form' | 'detail';

function resultClass(result?: string | null) {
  if (result === 'aprovada') return 'bg-signal-green-600/15 text-signal-green-600';
  if (result === 'aprovada_ressalvas') return 'bg-accent-orange/15 text-accent-orange';
  if (result === 'reprovada') return 'bg-signal-red-600/15 text-signal-red-600';
  return 'bg-steel-600/20 text-steel-400';
}

export default function VesselInspectionsPage() {
  const { confirm } = useConfirm();
  const [view, setView] = useState<View>('list');
  const [loading, setLoading] = useState(true);
  const [inspections, setInspections] = useState<VesselInspection[]>([]);
  const [vessels, setVessels] = useState<VesselOption[]>([]);
  const [selected, setSelected] = useState<VesselInspection | null>(null);
  const [selectedItems, setSelectedItems] = useState<VesselInspectionItem[]>([]);
  const [search, setSearch] = useState('');
  const [vesselFilter, setVesselFilter] = useState('all');
  const [resultFilter, setResultFilter] = useState<'all' | InspectionFinalResult>('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [inspectorFilter, setInspectorFilter] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    const [inspectionsRes, vesselsRes] = await Promise.all([
      supabase
        .from('vessel_inspections')
        .select('*, vessels(id, name, registration_number, vessel_type), vessel_inspection_items(id, status)')
        .order('inspection_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('vessels')
        .select('id, name, registration_number, vessel_type, hour_meter, operation_location, responsible_person, clients(razao_social)')
        .order('name'),
    ]);
    if (inspectionsRes.error) {
      console.error(inspectionsRes.error);
      toast.error(
        inspectionsRes.error.code === '42P01'
          ? 'Tabela de inspeções não encontrada. Aplique a migration do checklist no Supabase.'
          : 'Não foi possível carregar as inspeções.',
      );
    }
    if (vesselsRes.error) {
      console.error(vesselsRes.error);
      toast.error('Não foi possível carregar a frota de embarcações.');
    }
    setInspections((inspectionsRes.data as VesselInspection[]) ?? []);
    setVessels((vesselsRes.data as VesselOption[]) ?? []);
    setLoading(false);
  }, []);

  function clearListFilters() {
    setSearch('');
    setVesselFilter('all');
    setResultFilter('all');
    setFromDate('');
    setToDate('');
    setInspectorFilter('all');
  }

  useEffect(() => { void load(); }, [load]);

  const inspectors = useMemo(() => {
    const names = new Set(inspections.map((item) => item.inspector_name).filter(Boolean));
    return [...names].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [inspections]);

  const filtered = useMemo(() => inspections.filter((inspection) => {
    if (vesselFilter !== 'all' && inspection.vessel_id !== vesselFilter) return false;
    if (resultFilter !== 'all' && inspection.final_result !== resultFilter) return false;
    if (inspectorFilter !== 'all' && inspection.inspector_name !== inspectorFilter) return false;
    if (fromDate && inspection.inspection_date < fromDate) return false;
    if (toDate && inspection.inspection_date > toDate) return false;
    if (!search.trim()) return true;
    const query = search.toLowerCase().trim();
    return (
      inspection.vessel_name.toLowerCase().includes(query)
      || inspection.inspector_name.toLowerCase().includes(query)
      || (inspection.registration_number ?? '').toLowerCase().includes(query)
      || (inspection.location ?? '').toLowerCase().includes(query)
      || (inspection.owner_name ?? '').toLowerCase().includes(query)
    );
  }), [inspections, vesselFilter, resultFilter, inspectorFilter, fromDate, toDate, search]);

  async function openRecord(inspection: VesselInspection, nextView: View) {
    const { data, error } = await supabase
      .from('vessel_inspection_items')
      .select('*')
      .eq('inspection_id', inspection.id)
      .order('sort_order');
    if (error) {
      toast.error('Não foi possível abrir a inspeção.');
      return;
    }
    setSelected(inspection);
    setSelectedItems((data as VesselInspectionItem[]) ?? []);
    setView(nextView);
  }

  function openCreate() {
    setSelected(null);
    setSelectedItems([]);
    setView('form');
  }

  async function handleDelete(inspection: VesselInspection) {
    const ok = await confirm({
      title: 'Excluir inspeção',
      description: `Excluir a inspeção de ${inspection.vessel_name} em ${formatDate(inspection.inspection_date)}? O histórico será removido.`,
      confirmLabel: 'Excluir',
      destructive: true,
    });
    if (!ok) return;
    const { error } = await supabase.from('vessel_inspections').delete().eq('id', inspection.id);
    if (error) {
      toast.error(getDeleteErrorMessage(error, 'inspeção'));
      return;
    }
    toast.success('Inspeção excluída.');
    if (selected?.id === inspection.id) {
      setView('list');
      setSelected(null);
    }
    void load();
  }

  if (view === 'form') {
    return (
      <div className="p-6">
        <VesselInspectionForm
          vessels={vessels}
          inspection={selected}
          items={selectedItems}
          onCancel={() => setView(selected ? 'detail' : 'list')}
          onSaved={async (id) => {
            clearListFilters();
            await load();
            const { data, error } = await supabase
              .from('vessel_inspections')
              .select('*, vessels(id, name, registration_number, vessel_type), vessel_inspection_items(id, status)')
              .eq('id', id)
              .single();
            if (error || !data) {
              console.error(error);
              toast.error('Inspeção gravada, mas não foi possível abrir o detalhe. Confira na listagem.');
              setView('list');
              return;
            }
            await openRecord(data as VesselInspection, 'detail');
          }}
        />
      </div>
    );
  }

  if (view === 'detail' && selected) {
    return (
      <div className="p-6">
        <VesselInspectionDetail
          inspection={selected}
          items={selectedItems}
          onBack={() => { setView('list'); setSelected(null); }}
          onEdit={() => setView('form')}
        />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-5" data-testid="vessel-inspections-page">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-brass-500/10 rounded-xl flex items-center justify-center">
            <ClipboardCheck size={20} className="text-brass-500" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-fog-100">Checklist Embarcação</h1>
            <p className="text-steel-400 text-sm mt-0.5">Inspeções operacionais, segurança e condições gerais</p>
          </div>
        </div>
        <button type="button" onClick={openCreate} className="btn-primary gap-2" data-testid="inspection-new">
          <Plus size={16} /> Nova inspeção
        </button>
      </div>

      <div className="card p-4 flex flex-wrap gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-steel-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="form-input pl-9"
            placeholder="Buscar por embarcação, local, registro ou responsável..."
          />
        </div>
        <select value={vesselFilter} onChange={(e) => setVesselFilter(e.target.value)} className="form-input w-auto">
          <option value="all">Todas as embarcações</option>
          {vessels.map((vessel) => (
            <option key={vessel.id} value={vessel.id}>{vessel.name}</option>
          ))}
        </select>
        <select
          value={resultFilter}
          onChange={(e) => setResultFilter(e.target.value as typeof resultFilter)}
          className="form-input w-auto"
        >
          <option value="all">Todos os resultados</option>
          <option value="aprovada">Aprovada para operação</option>
          <option value="aprovada_ressalvas">Aprovada com ressalvas</option>
          <option value="reprovada">Reprovada</option>
        </select>
        <select value={inspectorFilter} onChange={(e) => setInspectorFilter(e.target.value)} className="form-input w-auto">
          <option value="all">Todos os responsáveis</option>
          {inspectors.map((name) => (
            <option key={name} value={name}>{name}</option>
          ))}
        </select>
        <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="form-input w-auto" />
        <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="form-input w-auto" />
      </div>

      <ResponsiveListTable
        loading={loading}
        isEmpty={filtered.length === 0}
        emptyMessage={
          inspections.length > 0
            ? 'Nenhuma inspeção com os filtros atuais. Rascunhos sem resultado final somem se você filtrar por “Aprovada/Reprovada” — limpe os filtros.'
            : 'Nenhuma inspeção registrada.'
        }
        mobile={filtered.map((inspection) => {
          const nok = countNokItems(inspection.vessel_inspection_items ?? []);
          return (
            <button
              key={inspection.id}
              type="button"
              onClick={() => void openRecord(inspection, 'detail')}
              className="w-full text-left px-4 py-3 space-y-1"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium text-fog-100">{inspection.vessel_name}</p>
                <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${resultClass(inspection.final_result)}`}>
                  {inspection.final_result
                    ? INSPECTION_RESULT_LABELS[inspection.final_result]
                    : INSPECTION_RECORD_STATUS_LABELS[inspection.status as InspectionRecordStatus]}
                </span>
              </div>
              <p className="text-xs text-steel-400">
                {formatDate(inspection.inspection_date)} · {inspection.inspector_name} · {nok} NOK
              </p>
            </button>
          );
        })}
        desktop={(
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-steel-400 border-b border-steel-600/20">
                <th className="px-4 py-3 font-medium">Embarcação</th>
                <th className="px-4 py-3 font-medium">Data</th>
                <th className="px-4 py-3 font-medium">Responsável</th>
                <th className="px-4 py-3 font-medium">Resultado</th>
                <th className="px-4 py-3 font-medium">NOK</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium w-28">Ações</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((inspection) => {
                const nok = countNokItems(inspection.vessel_inspection_items ?? []);
                return (
                  <tr key={inspection.id} className="border-b border-steel-600/15 hover:bg-navy-800/30">
                    <td className="px-4 py-3 text-fog-100">
                      <p className="font-medium">{inspection.vessel_name}</p>
                      <p className="text-xs text-steel-500">{inspection.registration_number || inspection.vessel_type}</p>
                    </td>
                    <td className="px-4 py-3 text-steel-300">{formatDate(inspection.inspection_date)}</td>
                    <td className="px-4 py-3 text-steel-300">{inspection.inspector_name}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${resultClass(inspection.final_result)}`}>
                        {inspection.final_result ? INSPECTION_RESULT_LABELS[inspection.final_result] : '—'}
                      </span>
                    </td>
                    <td className={`px-4 py-3 ${nok > 0 ? 'text-signal-red-600 font-semibold' : 'text-steel-300'}`}>{nok}</td>
                    <td className="px-4 py-3 text-steel-300">
                      {INSPECTION_RECORD_STATUS_LABELS[inspection.status]}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          className="p-1.5 rounded-lg hover:bg-navy-800 text-steel-400"
                          onClick={() => void openRecord(inspection, 'detail')}
                          title="Abrir"
                        >
                          <Eye size={16} />
                        </button>
                        <button
                          type="button"
                          className="p-1.5 rounded-lg hover:bg-navy-800 text-signal-red-600"
                          onClick={() => void handleDelete(inspection)}
                          title="Excluir"
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      />

    </div>
  );
}
