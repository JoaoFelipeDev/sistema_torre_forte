import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Camera, Loader2, Save } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { supabase } from '../../lib/supabase';
import { toast } from '../../lib/toast';
import { uploadInspectionItemPhoto } from '../../lib/storage';
import {
  INSPECTION_ITEM_STATUSES,
  INSPECTION_RESULTS,
  INSPECTION_RESULT_LABELS,
  INSPECTION_STATUS_LABELS,
  VESSEL_INSPECTION_CATEGORIES,
  VESSEL_INSPECTION_TEMPLATE,
  validateInspectionDraft,
  validateInspectionForFinalize,
  type InspectionItemDraft,
} from '../../lib/vessel-inspection';
import type {
  InspectionFinalResult,
  InspectionItemStatus,
  Vessel,
  VesselInspection,
  VesselInspectionItem,
} from '../../types';
import { useConfirm } from '../ConfirmDialog';

type VesselOption = Pick<
  Vessel,
  'id' | 'name' | 'registration_number' | 'vessel_type' | 'hour_meter' | 'operation_location' | 'responsible_person'
> & { clients?: { razao_social: string } | null };

interface ItemState extends InspectionItemDraft {
  id?: string;
  categoryKey: string;
  categoryLabel: string;
  itemLabel: string;
  sortOrder: number;
  photoPath?: string | null;
  photoFile?: File | null;
}

interface Props {
  vessels: VesselOption[];
  inspection: VesselInspection | null;
  items: VesselInspectionItem[];
  onCancel: () => void;
  onSaved: (inspectionId: string) => void;
}

function nowTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function buildItemsFromTemplate(): ItemState[] {
  return VESSEL_INSPECTION_TEMPLATE.map((item) => ({
    itemKey: item.itemKey,
    categoryKey: item.categoryKey,
    categoryLabel: item.categoryLabel,
    itemLabel: item.itemLabel,
    sortOrder: item.sortOrder,
    status: null,
    observation: '',
    photoPath: null,
  }));
}

function buildItemsFromRecord(items: VesselInspectionItem[]): ItemState[] {
  const byKey = new Map(items.map((item) => [item.item_key, item]));
  return VESSEL_INSPECTION_TEMPLATE.map((template) => {
    const existing = byKey.get(template.itemKey);
    return {
      id: existing?.id,
      itemKey: template.itemKey,
      categoryKey: template.categoryKey,
      categoryLabel: template.categoryLabel,
      itemLabel: existing?.item_label ?? template.itemLabel,
      sortOrder: existing?.sort_order ?? template.sortOrder,
      status: existing?.status ?? null,
      observation: existing?.observation ?? '',
      photoPath: existing?.photo_path ?? null,
    };
  });
}

export default function VesselInspectionForm({ vessels, inspection, items, onCancel, onSaved }: Props) {
  const { profile } = useAuth();
  const { confirm } = useConfirm();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [vesselId, setVesselId] = useState(inspection?.vessel_id ?? '');
  const [inspectionDate, setInspectionDate] = useState(
    inspection?.inspection_date ?? new Date().toISOString().slice(0, 10),
  );
  const [inspectionTime, setInspectionTime] = useState(
    inspection?.inspection_time?.slice(0, 5) ?? nowTime(),
  );
  const [location, setLocation] = useState(inspection?.location ?? '');
  const [inspectorName, setInspectorName] = useState(inspection?.inspector_name ?? profile?.full_name ?? '');
  const [hourMeter, setHourMeter] = useState<number | ''>(inspection?.hour_meter ?? '');
  const [previousDate, setPreviousDate] = useState(inspection?.previous_inspection_date ?? '');
  const [finalResult, setFinalResult] = useState<InspectionFinalResult | ''>(inspection?.final_result ?? '');
  const [generalObservation, setGeneralObservation] = useState(inspection?.general_observation ?? '');
  const [itemStates, setItemStates] = useState<ItemState[]>(
    inspection ? buildItemsFromRecord(items) : buildItemsFromTemplate(),
  );

  const selectedVessel = vessels.find((vessel) => vessel.id === vesselId) ?? null;

  useEffect(() => {
    if (!inspection && profile?.full_name && !inspectorName.trim()) {
      setInspectorName(profile.full_name);
    }
  }, [profile?.full_name, inspection, inspectorName]);

  useEffect(() => {
    if (inspection || !vesselId) return;
    const vessel = vessels.find((item) => item.id === vesselId);
    if (!vessel) return;
    setHourMeter(vessel.hour_meter ?? '');
    if (!location) setLocation(vessel.operation_location ?? '');
    if (!inspectorName.trim() && vessel.responsible_person) {
      setInspectorName(vessel.responsible_person);
    }
    void loadPreviousDate(vessel.id);
  }, [vesselId]);

  async function loadPreviousDate(id: string) {
    const { data } = await supabase
      .from('vessel_inspections')
      .select('inspection_date')
      .eq('vessel_id', id)
      .eq('status', 'finalizada')
      .order('inspection_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    setPreviousDate(data?.inspection_date ?? '');
  }

  const headerDraft = useMemo(() => ({
    vessel_id: vesselId,
    inspection_date: inspectionDate,
    inspection_time: inspectionTime,
    location,
    inspector_name: inspectorName,
    hour_meter: hourMeter === '' ? null : Number(hourMeter),
    final_result: finalResult || null,
    general_observation: generalObservation,
  }), [vesselId, inspectionDate, inspectionTime, location, inspectorName, hourMeter, finalResult, generalObservation]);

  function updateItem(itemKey: string, patch: Partial<ItemState>) {
    setItemStates((current) => current.map((item) => (
      item.itemKey === itemKey ? { ...item, ...patch } : item
    )));
  }

  async function persist(finalize: boolean) {
    const itemDrafts = itemStates.map((item) => ({
      itemKey: item.itemKey,
      status: item.status,
      observation: item.observation,
    }));
    const errors = finalize
      ? validateInspectionForFinalize(headerDraft, itemDrafts)
      : validateInspectionDraft(headerDraft);
    if (errors.length) {
      const message = errors.join(' ');
      setError(message);
      toast.error(errors[0]);
      return;
    }

    if (finalize) {
      const nokCount = itemStates.filter((item) => item.status === 'nok').length;
      const ok = await confirm({
        title: 'Finalizar inspeção',
        description: `Resultado: ${INSPECTION_RESULT_LABELS[finalResult as InspectionFinalResult]}. ${nokCount} item(ns) NOK. Confirma a finalização?`,
        confirmLabel: 'Finalizar',
      });
      if (!ok) return;
    }

    setSaving(true);
    setError('');

    const vessel = selectedVessel;
    const payload = {
      vessel_id: vesselId,
      inspector_id: profile?.id ?? null,
      inspector_name: inspectorName.trim(),
      inspection_date: inspectionDate,
      inspection_time: `${inspectionTime}:00`.slice(0, 8),
      location: location.trim(),
      hour_meter: hourMeter === '' ? null : Number(hourMeter),
      previous_inspection_date: previousDate || null,
      vessel_name: vessel?.name ?? inspection?.vessel_name ?? '',
      registration_number: vessel?.registration_number ?? inspection?.registration_number ?? null,
      vessel_type: vessel?.vessel_type ?? inspection?.vessel_type ?? null,
      owner_name:
        (Array.isArray(vessel?.clients) ? vessel?.clients[0]?.razao_social : vessel?.clients?.razao_social)
        ?? inspection?.owner_name
        ?? null,
      final_result: finalResult || null,
      general_observation: generalObservation.trim() || null,
      updated_at: new Date().toISOString(),
    };

    let inspectionId = inspection?.id;
    if (inspectionId) {
      const { error: updateError } = await supabase
        .from('vessel_inspections')
        .update(payload)
        .eq('id', inspectionId);
      if (updateError) {
        setSaving(false);
        setError(updateError.message);
        toast.error('Não foi possível salvar a inspeção.');
        return;
      }
    } else {
      const { data, error: insertError } = await supabase
        .from('vessel_inspections')
        .insert(payload)
        .select('id')
        .single();
      if (insertError || !data) {
        setSaving(false);
        const message = insertError?.message ?? 'Erro ao criar inspeção.';
        setError(message);
        toast.error(
          insertError?.code === '42P01'
            ? 'Tabela de inspeções não existe no banco. Aplique a migration do checklist.'
            : insertError?.code === '42501'
              ? 'Sem permissão para salvar. Entre como gestor.'
              : 'Não foi possível criar a inspeção.',
        );
        return;
      }
      inspectionId = data.id;
    }

    const nextItems = [...itemStates];
    for (const item of nextItems) {
      if (!item.photoFile || !inspectionId) continue;
      const upload = await uploadInspectionItemPhoto(inspectionId, item.itemKey, item.photoFile);
      if ('error' in upload) {
        toast.error(`Foto de "${item.itemLabel}": ${upload.error}`);
        continue;
      }
      item.photoPath = upload.path;
      item.photoFile = null;
    }

    const itemRows = nextItems.map((item) => ({
      inspection_id: inspectionId,
      category_key: item.categoryKey,
      category_label: item.categoryLabel,
      item_key: item.itemKey,
      item_label: item.itemLabel,
      sort_order: item.sortOrder,
      status: item.status,
      observation: item.observation.trim() || null,
      photo_path: item.photoPath ?? null,
      updated_at: new Date().toISOString(),
    }));

    const { error: itemsError } = await supabase
      .from('vessel_inspection_items')
      .upsert(itemRows, { onConflict: 'inspection_id,item_key' });
    if (itemsError) {
      setSaving(false);
      setError(itemsError.message);
      toast.error(`Itens do checklist não foram gravados: ${itemsError.message}`);
      return;
    }

    const { count: savedItemCount, error: countError } = await supabase
      .from('vessel_inspection_items')
      .select('id', { count: 'exact', head: true })
      .eq('inspection_id', inspectionId);
    if (countError || !savedItemCount) {
      setSaving(false);
      const message = countError?.message ?? 'Nenhum item foi encontrado após salvar.';
      setError(message);
      toast.error('A inspeção foi criada, mas os itens do checklist não foram gravados.');
      return;
    }

    if (finalize && inspectionId) {
      const { error: finalizeError } = await supabase.rpc('finalize_vessel_inspection', { p_id: inspectionId });
      if (finalizeError) {
        setSaving(false);
        setError(finalizeError.message);
        toast.error(finalizeError.message);
        return;
      }
    }

    setSaving(false);
    toast.success(finalize ? 'Inspeção finalizada.' : 'Rascunho salvo.');
    onSaved(inspectionId!);
  }

  return (
    <div className="space-y-5" data-testid="vessel-inspection-form">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button type="button" onClick={onCancel} className="inline-flex items-center gap-2 text-sm text-steel-400 hover:text-fog-100">
          <ArrowLeft size={16} /> Voltar
        </button>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={saving}
            onClick={() => void persist(false)}
            className="btn-secondary gap-2"
            data-testid="inspection-save-draft"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
            Salvar rascunho
          </button>
          {inspection?.status !== 'finalizada' && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void persist(true)}
              className="btn-primary gap-2"
              data-testid="inspection-finalize"
            >
              {saving ? <Loader2 size={16} className="animate-spin" /> : null}
              Finalizar inspeção
            </button>
          )}
        </div>
      </div>

      <section className="card p-4 space-y-4">
        <h2 className="text-sm font-semibold text-fog-100 uppercase tracking-wider">Informações da inspeção</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="form-label">Embarcação</span>
            <select
              className="form-input"
              value={vesselId}
              onChange={(e) => setVesselId(e.target.value)}
              data-testid="inspection-vessel"
            >
              <option value="">Selecione</option>
              {vessels.map((vessel) => (
                <option key={vessel.id} value={vessel.id}>
                  {vessel.name}{vessel.registration_number ? ` · ${vessel.registration_number}` : ''}
                </option>
              ))}
            </select>
          </label>
          <label className="space-y-1">
            <span className="form-label">Nº/Registro</span>
            <input className="form-input" value={selectedVessel?.registration_number ?? inspection?.registration_number ?? ''} readOnly />
          </label>
          <label className="space-y-1">
            <span className="form-label">Tipo</span>
            <input className="form-input" value={selectedVessel?.vessel_type ?? inspection?.vessel_type ?? ''} readOnly />
          </label>
          <label className="space-y-1">
            <span className="form-label">Proprietário/empresa</span>
            <input
              className="form-input"
              value={
                (Array.isArray(selectedVessel?.clients)
                  ? selectedVessel?.clients[0]?.razao_social
                  : selectedVessel?.clients?.razao_social)
                ?? inspection?.owner_name
                ?? ''
              }
              readOnly
            />
          </label>
          <label className="space-y-1">
            <span className="form-label">Data da inspeção</span>
            <input type="date" className="form-input" value={inspectionDate} onChange={(e) => setInspectionDate(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="form-label">Horário</span>
            <input type="time" className="form-input" value={inspectionTime} onChange={(e) => setInspectionTime(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="form-label">Local</span>
            <input className="form-input" value={location} onChange={(e) => setLocation(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="form-label">Responsável</span>
            <input className="form-input" value={inspectorName} onChange={(e) => setInspectorName(e.target.value)} />
          </label>
          <label className="space-y-1">
            <span className="form-label">Horímetro</span>
            <input
              type="number"
              step="0.1"
              className="form-input"
              value={hourMeter}
              onChange={(e) => setHourMeter(e.target.value === '' ? '' : Number(e.target.value))}
            />
          </label>
          <label className="space-y-1">
            <span className="form-label">Última inspeção</span>
            <input className="form-input" value={previousDate ? previousDate.split('-').reverse().join('/') : '—'} readOnly />
          </label>
        </div>
      </section>

      {VESSEL_INSPECTION_CATEGORIES.map((category) => {
        const categoryItems = itemStates.filter((item) => item.categoryKey === category.key);
        return (
          <section key={category.key} className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-accent-gray bg-navy-800/40">
              <h3 className="text-sm font-semibold uppercase tracking-wider text-fog-100">{category.label}</h3>
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-steel-400">
                    <th className="px-4 py-2 font-medium">Item</th>
                    <th className="px-4 py-2 font-medium w-56">Status</th>
                    <th className="px-4 py-2 font-medium">Observação</th>
                    <th className="px-4 py-2 font-medium w-28">Foto</th>
                  </tr>
                </thead>
                <tbody>
                  {categoryItems.map((item) => (
                    <tr
                      key={item.itemKey}
                      className={`border-t border-steel-600/20 ${item.status === 'nok' ? 'bg-signal-red-600/10' : ''}`}
                    >
                      <td className="px-4 py-3 text-fog-100">{item.itemLabel}</td>
                      <td className="px-4 py-3">
                        <StatusButtons
                          value={item.status}
                          onChange={(status) => updateItem(item.itemKey, { status })}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <input
                          className="form-input"
                          placeholder={item.status === 'nok' ? 'Descreva o problema (obrigatório)' : 'Opcional'}
                          value={item.observation}
                          onChange={(e) => updateItem(item.itemKey, { observation: e.target.value })}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <PhotoField
                          item={item}
                          onFile={(file) => updateItem(item.itemKey, { photoFile: file })}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="md:hidden divide-y divide-steel-600/20">
              {categoryItems.map((item) => (
                <div
                  key={item.itemKey}
                  className={`p-4 space-y-3 ${item.status === 'nok' ? 'bg-signal-red-600/10' : ''}`}
                >
                  <p className="text-sm font-medium text-fog-100">{item.itemLabel}</p>
                  <StatusButtons
                    value={item.status}
                    onChange={(status) => updateItem(item.itemKey, { status })}
                  />
                  <label className="space-y-1 block">
                    <span className="form-label">Observação</span>
                    <textarea
                      className="form-input min-h-[72px]"
                      placeholder={item.status === 'nok' ? 'Descreva o problema (obrigatório)' : 'Opcional'}
                      value={item.observation}
                      onChange={(e) => updateItem(item.itemKey, { observation: e.target.value })}
                    />
                  </label>
                  <PhotoField item={item} onFile={(file) => updateItem(item.itemKey, { photoFile: file })} />
                </div>
              ))}
            </div>
          </section>
        );
      })}

      <section className="card p-4 space-y-4">
        <h2 className="text-sm font-semibold text-fog-100 uppercase tracking-wider">Resultado da inspeção</h2>
        <div className="flex flex-wrap gap-2">
          {INSPECTION_RESULTS.map((result) => (
            <button
              key={result}
              type="button"
              onClick={() => setFinalResult(result)}
              className={`px-3 py-2 rounded-lg text-sm font-medium border ${
                finalResult === result
                  ? 'bg-brass-500 text-white border-brass-500'
                  : 'border-steel-600/30 text-steel-300 hover:border-brass-500/50'
              }`}
            >
              {INSPECTION_RESULT_LABELS[result]}
            </button>
          ))}
        </div>
        <label className="space-y-1 block">
          <span className="form-label">Observações / não conformidades</span>
          <textarea
            className="form-input min-h-[110px]"
            value={generalObservation}
            onChange={(e) => setGeneralObservation(e.target.value)}
            placeholder="Resumo da inspeção, pendências e recomendações"
          />
        </label>
      </section>

      {error && (
        <div className="rounded-lg border border-signal-red-600/20 bg-signal-red-600/5 px-4 py-3 text-sm text-signal-red-600">
          {error}
        </div>
      )}
    </div>
  );
}

function StatusButtons({
  value,
  onChange,
}: {
  value: InspectionItemStatus | null;
  onChange: (status: InspectionItemStatus) => void;
}) {
  return (
    <div className="flex gap-1.5">
      {INSPECTION_ITEM_STATUSES.map((status) => {
        const active = value === status;
        const tone = status === 'ok'
          ? 'bg-signal-green-600 text-white border-signal-green-600'
          : status === 'nok'
            ? 'bg-signal-red-600 text-white border-signal-red-600'
            : 'bg-steel-600 text-white border-steel-600';
        return (
          <button
            key={status}
            type="button"
            onClick={() => onChange(status)}
            className={`px-2.5 py-1.5 rounded-md text-xs font-semibold border ${
              active ? tone : 'border-steel-600/30 text-steel-400'
            }`}
          >
            {INSPECTION_STATUS_LABELS[status]}
          </button>
        );
      })}
    </div>
  );
}

function PhotoField({
  item,
  onFile,
}: {
  item: ItemState;
  onFile: (file: File) => void;
}) {
  return (
    <label className="inline-flex items-center gap-2 text-xs text-steel-400 cursor-pointer">
      <Camera size={14} />
      <span>{item.photoFile || item.photoPath ? 'Foto anexada' : 'Anexar foto'}</span>
      <input
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
