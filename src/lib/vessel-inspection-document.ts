import { formatDate } from './utils';
import {
  INSPECTION_RESULT_LABELS,
  INSPECTION_STATUS_LABELS,
  groupItemsByCategory,
  type InspectionFinalResult,
  type InspectionItemStatus,
} from './vessel-inspection';
import type { VesselInspection, VesselInspectionItem } from '../types';

function esc(value: string | undefined | null): string {
  if (!value) return '';
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatTime(value: string | null | undefined): string {
  if (!value) return '—';
  return value.slice(0, 5);
}

function statusLabel(status: string | null | undefined): string {
  if (!status) return '—';
  return INSPECTION_STATUS_LABELS[status as InspectionItemStatus] ?? status.toUpperCase();
}

function resultLabel(result: string | null | undefined): string {
  if (!result) return '—';
  return INSPECTION_RESULT_LABELS[result as InspectionFinalResult] ?? result;
}

function buildCategoryTables(items: VesselInspectionItem[]): string {
  return groupItemsByCategory(items).map((group) => {
    const rows = group.items.map((item) => {
      const nokClass = item.status === 'nok' ? ' class="nok"' : '';
      return `
        <tr${nokClass}>
          <td>${esc(item.item_label)}</td>
          <td class="center">${esc(statusLabel(item.status))}</td>
          <td>${esc(item.observation || '—')}</td>
        </tr>`;
    }).join('');
    return `
      <h2>${esc(group.label.toUpperCase())}</h2>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th class="center">Status</th>
            <th>Observação</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`;
  }).join('');
}

export function printVesselInspectionDocument(
  inspection: VesselInspection,
  items: VesselInspectionItem[],
): { ok: true } | { ok: false; error: string } {
  const win = window.open('', '_blank', 'width=920,height=800');
  if (!win) {
    return { ok: false, error: 'Pop-up bloqueado. Permita pop-ups para exportar o PDF.' };
  }

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<title>Checklist de inspeção — ${esc(inspection.vessel_name)}</title>
<style>
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111; font-size: 11px; line-height: 1.45; }
  h1 { font-size: 18px; color: #1e3a5f; margin-bottom: 4px; }
  h2 { font-size: 12px; color: #1e3a5f; margin: 16px 0 6px; letter-spacing: .04em; }
  .meta { color: #555; font-size: 10px; margin-bottom: 10px; }
  .header { border-bottom: 2px solid #1e3a5f; padding-bottom: 10px; margin-bottom: 14px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 16px; }
  .grid p { font-size: 11px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 4px; }
  th { background: #1e3a5f; color: #fff; font-size: 9px; padding: 5px; text-align: left; }
  td { border: 1px solid #ddd; padding: 5px; font-size: 10px; vertical-align: top; }
  td.center, th.center { text-align: center; width: 70px; }
  tr.nok td { background: #fde8e8; color: #8a1f1f; font-weight: 600; }
  .box { margin-top: 16px; border: 1px solid #ccc; padding: 10px; }
  .sign { margin-top: 28px; display: grid; grid-template-columns: 1fr 1fr; gap: 24px; }
  .line { margin-top: 28px; border-top: 1px solid #333; padding-top: 4px; font-size: 10px; color: #555; }
  .footer { margin-top: 28px; text-align: center; font-size: 10px; color: #666; }
</style>
</head>
<body>
  <div class="header">
    <h1>CHECKLIST DE INSPEÇÃO DE EMBARCAÇÃO</h1>
    <p class="meta">Torre Forte · Meu Negócio</p>
  </div>

  <h2>IDENTIFICAÇÃO DA EMBARCAÇÃO</h2>
  <div class="grid">
    <p><strong>Nome:</strong> ${esc(inspection.vessel_name)}</p>
    <p><strong>Nº/Registro:</strong> ${esc(inspection.registration_number || '—')}</p>
    <p><strong>Tipo:</strong> ${esc(inspection.vessel_type || '—')}</p>
    <p><strong>Proprietário/Empresa:</strong> ${esc(inspection.owner_name || '—')}</p>
    <p><strong>Data:</strong> ${esc(formatDate(inspection.inspection_date))}</p>
    <p><strong>Horário:</strong> ${esc(formatTime(inspection.inspection_time))}</p>
    <p><strong>Local:</strong> ${esc(inspection.location || '—')}</p>
    <p><strong>Responsável:</strong> ${esc(inspection.inspector_name)}</p>
    <p><strong>Horímetro:</strong> ${inspection.hour_meter != null ? esc(String(inspection.hour_meter)) : '—'}</p>
    <p><strong>Última inspeção:</strong> ${esc(formatDate(inspection.previous_inspection_date))}</p>
  </div>

  ${buildCategoryTables(items)}

  <div class="box">
    <h2 style="margin-top:0">RESULTADO DA INSPEÇÃO</h2>
    <p><strong>${esc(resultLabel(inspection.final_result))}</strong></p>
  </div>

  <div class="box">
    <h2 style="margin-top:0">OBSERVAÇÕES / NÃO CONFORMIDADES</h2>
    <p>${esc(inspection.general_observation || 'Nenhuma observação geral registrada.')}</p>
  </div>

  <div class="sign">
    <div>
      <div class="line">Responsável: ${esc(inspection.inspector_name)}</div>
    </div>
    <div>
      <div class="line">Assinatura / Data: ${esc(formatDate(inspection.inspection_date))} ${esc(formatTime(inspection.inspection_time))}</div>
    </div>
  </div>

  <div class="footer">
    <p>Documento gerado em ${new Date().toLocaleString('pt-BR')}</p>
  </div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 350); };</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return { ok: true };
}
