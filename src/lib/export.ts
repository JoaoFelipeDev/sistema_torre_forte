export interface ExportColumn {
  key: string;
  label: string;
  numeric?: boolean;
  currency?: boolean;
}

export interface ExportSummaryItem {
  label: string;
  value: string;
}

export interface ExportColumnStyle {
  wrap?: boolean;
  width?: string;
  align?: 'left' | 'right' | 'center';
}

export type ExportResult = { ok: true } | { ok: false; error: string };

export function exportToCSV(
  filename: string,
  columns: ExportColumn[],
  rows: Record<string, unknown>[],
): ExportResult {
  if (rows.length === 0) {
    return { ok: false, error: 'Nenhum registro para exportar.' };
  }

  const header = columns.map((c) => c.label).join(';');
  const body = rows
    .map((row) =>
      columns
        .map((c) => {
          const val = row[c.key];
          let str: string;
          if (val === null || val === undefined) {
            str = '';
          } else if (c.currency && typeof val === 'number') {
            str = val.toFixed(2).replace('.', ',');
          } else if (c.numeric && typeof val === 'number') {
            str = String(val).replace('.', ',');
          } else {
            str = String(val).replace(/;/g, ',').replace(/\n/g, ' ');
          }
          return str;
        })
        .join(';'),
    )
    .join('\n');

  const csv = '\uFEFF' + header + '\n' + body;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 100);
  return { ok: true };
}

export function exportToPDF(
  title: string,
  subtitle: string,
  columns: ExportColumn[],
  rows: Record<string, unknown>[],
  filters: Record<string, string>,
  summary: ExportSummaryItem[] = [],
  columnStyles: Record<string, ExportColumnStyle> = {},
): ExportResult {
  if (rows.length === 0) {
    return { ok: false, error: 'Nenhum registro para exportar.' };
  }

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) {
    return { ok: false, error: 'Pop-up bloqueado. Permita pop-ups no navegador para exportar o PDF.' };
  }

  const landscape = columns.length >= 6;

  const filterHtml = Object.entries(filters)
    .map(([k, v]) => `<span style="font-weight:600">${k}:</span> ${v}`)
    .join(' &nbsp;|&nbsp; ');

  const colgroupHtml = columns
    .map((c) => {
      const style = columnStyles[c.key];
      const width = style?.width ? ` style="width:${style.width}"` : '';
      return `<col${width} />`;
    })
    .join('');

  const rowsHtml = rows
    .map((row) => {
      const cells = columns
        .map((c) => {
          const val = row[c.key];
          const style = columnStyles[c.key];
          let display: string;
          if (val === null || val === undefined) {
            display = '-';
          } else if (c.currency && typeof val === 'number') {
            display = val.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
          } else if (c.numeric && typeof val === 'number') {
            display = val.toLocaleString('pt-BR');
          } else {
            display = String(val);
          }
          const align = style?.align ?? (c.numeric || c.currency ? 'right' : 'left');
          const wrap = style?.wrap
            ? 'white-space:normal;word-break:break-word;overflow-wrap:anywhere;'
            : 'white-space:nowrap;text-overflow:ellipsis;';
          // Escape básico para não quebrar HTML do PDF
          const safe = display
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;');
          return `<td style="text-align:${align};${wrap}" title="${safe}">${safe}</td>`;
        })
        .join('');
      return `<tr>${cells}</tr>`;
    })
    .join('');

  const summaryHtml =
    summary.length > 0
      ? `<div class="summary">${summary
          .map(
            (s) =>
              `<div class="item"><div class="label">${s.label}</div><div class="value">${s.value}</div></div>`,
          )
          .join('')}</div>`
      : '';

  const pageStyle = landscape
    ? '@page { size: landscape; margin: 12mm; }'
    : '@page { margin: 16mm; }';

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  ${pageStyle}
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1f2937; padding: 24px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; border-bottom: 2px solid #2563eb; padding-bottom: 12px; }
  .header h1 { font-size: 20px; color: #1e3a5f; }
  .header .meta { text-align: right; font-size: 11px; color: #6b7280; }
  .filters { background: #f8fafc; border-radius: 8px; padding: 10px 14px; margin-bottom: 16px; font-size: 12px; color: #374151; }
  table { width: 100%; border-collapse: collapse; font-size: 9px; table-layout: fixed; }
  thead th {
    background: #1e3a5f; color: white; padding: 5px 4px; text-align: left;
    border: 1px solid #1e3a5f; font-weight: 600; font-size: 8px;
    overflow: hidden; white-space: normal; word-break: break-word; vertical-align: bottom;
  }
  tbody td {
    padding: 4px; border: 1px solid #e5e7eb; overflow: hidden;
    vertical-align: top; max-width: 0; /* força ellipsis/wrap dentro de table-layout:fixed */
  }
  tbody tr:nth-child(even) { background: #f9fafb; }
  .summary {
    display: flex; flex-wrap: wrap; gap: 12px 20px; margin-top: 16px;
    padding: 14px; background: #eff6ff; border-radius: 8px;
  }
  .summary .item { text-align: center; min-width: 110px; flex: 1 1 110px; }
  .summary .label { font-size: 9px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; }
  .summary .value { font-size: 14px; font-weight: 700; color: #1e3a5f; margin-top: 4px; word-break: break-word; }
  .footer { margin-top: 24px; text-align: center; font-size: 9px; color: #9ca3af; }
  @media print { body { padding: 0; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${title}</h1>
      <p style="font-size:12px;color:#6b7280;margin-top:4px;">${subtitle}</p>
    </div>
    <div class="meta">
      <p>Gerado em: ${new Date().toLocaleString('pt-BR')}</p>
      <p>Registros: ${rows.length}</p>
    </div>
  </div>
  ${filterHtml ? `<div class="filters">${filterHtml}</div>` : ''}
  <table>
    <colgroup>${colgroupHtml}</colgroup>
    <thead>
      <tr>${columns.map((c) => `<th>${c.label}</th>`).join('')}</tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  ${summaryHtml}
  <div class="footer">Documento gerado automaticamente pelo sistema FleetManager</div>
  <script>window.onload = function() { setTimeout(function() { window.print(); }, 300); }</script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
  return { ok: true };
}
