import { useEffect, useState } from 'react';
import { ArrowLeft, Download, Edit2, Image as ImageIcon } from 'lucide-react';
import { formatDate } from '../../lib/utils';
import { getSignedInspectionPhotoUrl } from '../../lib/storage';
import { printVesselInspectionDocument } from '../../lib/vessel-inspection-document';
import {
  INSPECTION_RECORD_STATUS_LABELS,
  INSPECTION_RESULT_LABELS,
  INSPECTION_STATUS_LABELS,
  countNokItems,
  groupItemsByCategory,
} from '../../lib/vessel-inspection';
import type { InspectionFinalResult, InspectionItemStatus, VesselInspection, VesselInspectionItem } from '../../types';
import { toast } from '../../lib/toast';

interface Props {
  inspection: VesselInspection;
  items: VesselInspectionItem[];
  onBack: () => void;
  onEdit: () => void;
}

function resultClass(result?: string | null) {
  if (result === 'aprovada') return 'bg-signal-green-600/15 text-signal-green-600';
  if (result === 'aprovada_ressalvas') return 'bg-accent-orange/15 text-accent-orange';
  if (result === 'reprovada') return 'bg-signal-red-600/15 text-signal-red-600';
  return 'bg-steel-600/20 text-steel-400';
}

export default function VesselInspectionDetail({ inspection, items, onBack, onEdit }: Props) {
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});
  const nokItems = items.filter((item) => item.status === 'nok');

  useEffect(() => {
    let cancelled = false;
    async function loadPhotos() {
      const entries = await Promise.all(
        items
          .filter((item) => item.photo_path)
          .map(async (item) => {
            const url = await getSignedInspectionPhotoUrl(item.photo_path!);
            return [item.id, url] as const;
          }),
      );
      if (cancelled) return;
      setPhotoUrls(Object.fromEntries(entries.filter((entry) => entry[1]) as [string, string][]));
    }
    void loadPhotos();
    return () => { cancelled = true; };
  }, [items]);

  function handlePrint() {
    const result = printVesselInspectionDocument(inspection, items);
    if (!result.ok) toast.error(result.error);
  }

  return (
    <div className="space-y-5" data-testid="vessel-inspection-detail">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button type="button" onClick={onBack} className="inline-flex items-center gap-2 text-sm text-steel-400 hover:text-fog-100">
          <ArrowLeft size={16} /> Voltar
        </button>
        <div className="flex items-center gap-2">
          <button type="button" onClick={onEdit} className="btn-secondary gap-2">
            <Edit2 size={16} /> Editar
          </button>
          <button type="button" onClick={handlePrint} className="btn-primary gap-2" data-testid="inspection-pdf">
            <Download size={16} /> Exportar PDF
          </button>
        </div>
      </div>

      <section className="card p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-lg font-semibold text-fog-100">{inspection.vessel_name}</h2>
          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${resultClass(inspection.final_result)}`}>
            {inspection.final_result
              ? INSPECTION_RESULT_LABELS[inspection.final_result as InspectionFinalResult]
              : 'Sem resultado'}
          </span>
          <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-navy-800 text-steel-300">
            {INSPECTION_RECORD_STATUS_LABELS[inspection.status]}
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
          <p className="text-steel-400">Registro: <span className="text-fog-100">{inspection.registration_number || '—'}</span></p>
          <p className="text-steel-400">Tipo: <span className="text-fog-100">{inspection.vessel_type || '—'}</span></p>
          <p className="text-steel-400">Proprietário: <span className="text-fog-100">{inspection.owner_name || '—'}</span></p>
          <p className="text-steel-400">Data: <span className="text-fog-100">{formatDate(inspection.inspection_date)}</span></p>
          <p className="text-steel-400">Horário: <span className="text-fog-100">{inspection.inspection_time?.slice(0, 5) || '—'}</span></p>
          <p className="text-steel-400">Local: <span className="text-fog-100">{inspection.location || '—'}</span></p>
          <p className="text-steel-400">Responsável: <span className="text-fog-100">{inspection.inspector_name}</span></p>
          <p className="text-steel-400">Horímetro: <span className="text-fog-100">{inspection.hour_meter ?? '—'}</span></p>
          <p className="text-steel-400">Última inspeção: <span className="text-fog-100">{formatDate(inspection.previous_inspection_date)}</span></p>
          <p className="text-steel-400">Itens NOK: <span className="text-fog-100">{countNokItems(items)}</span></p>
        </div>
      </section>

      {nokItems.length > 0 && (
        <section className="card p-4 border border-signal-red-600/30">
          <h3 className="text-sm font-semibold text-signal-red-600 uppercase tracking-wider mb-3">Não conformidades</h3>
          <ul className="space-y-2">
            {nokItems.map((item) => (
              <li key={item.id} className="text-sm text-fog-100">
                <span className="font-medium">{item.item_label}</span>
                {item.observation ? <span className="text-steel-400"> — {item.observation}</span> : null}
              </li>
            ))}
          </ul>
        </section>
      )}

      {groupItemsByCategory(items).map((group) => (
        <section key={group.key} className="card overflow-hidden">
          <div className="px-4 py-3 border-b border-accent-gray">
            <h3 className="text-sm font-semibold uppercase tracking-wider text-fog-100">{group.label}</h3>
          </div>
          <div className="divide-y divide-steel-600/20">
            {group.items.map((item) => (
              <div
                key={item.id}
                className={`px-4 py-3 flex flex-col sm:flex-row sm:items-start gap-2 ${
                  item.status === 'nok' ? 'bg-signal-red-600/10' : ''
                }`}
              >
                <p className="flex-1 text-sm text-fog-100">{item.item_label}</p>
                <span className={`text-xs font-semibold px-2 py-1 rounded ${
                  item.status === 'ok' ? 'bg-signal-green-600/15 text-signal-green-600'
                    : item.status === 'nok' ? 'bg-signal-red-600/15 text-signal-red-600'
                      : 'bg-steel-600/20 text-steel-400'
                }`}>
                  {item.status ? INSPECTION_STATUS_LABELS[item.status as InspectionItemStatus] : '—'}
                </span>
                <p className="sm:w-64 text-sm text-steel-400">{item.observation || '—'}</p>
                {photoUrls[item.id] && (
                  <a href={photoUrls[item.id]} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-brass-400">
                    <ImageIcon size={14} /> Foto
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="card p-4">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-fog-100 mb-2">Observações gerais</h3>
        <p className="text-sm text-steel-300 whitespace-pre-wrap">
          {inspection.general_observation || 'Nenhuma observação geral registrada.'}
        </p>
      </section>
    </div>
  );
}
