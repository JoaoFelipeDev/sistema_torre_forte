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

export function exportToCSV(
  filename: string,
  columns: ExportColumn[],
  rows: Record<string, unknown>[],
): void {
  if (rows.length === 0) {
    alert('Nenhum registro para exportar.');
    return;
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
}

export function exportToPDF(
  title: string,
  subtitle: string,
  columns: ExportColumn[],
  rows: Record<string, unknown>[],
  filters: Record<string, string>,
  summary: ExportSummaryItem[] = [],
): void {
  if (rows.length === 0) {
    alert('Nenhum registro para exportar.');
    return;
  }

  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) {
    alert('Pop-up bloqueado. Permita pop-ups no navegador para exportar o PDF.');
    return;
  }

  const filterHtml = Object.entries(filters)
    .map(([k, v]) => `<span style="font-weight:600">${k}:</span> ${v}`)
    .join(' &nbsp;|&nbsp; ');

  const rowsHtml = rows
    .map((row) => {
      const cells = columns
        .map((c) => {
          const val = row[c.key];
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
          const align = c.numeric || c.currency ? 'text-align:right;' : '';
          return `<td style="padding:6px 10px;border:1px solid #e5e7eb;${align}">${display}</td>`;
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

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; }
  body { font-family: 'Segoe UI', Arial, sans-serif; color: #1f2937; padding: 32px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; border-bottom: 2px solid #2563eb; padding-bottom: 16px; }
  .header h1 { font-size: 22px; color: #1e3a5f; }
  .header .meta { text-align: right; font-size: 12px; color: #6b7280; }
  .filters { background: #f8fafc; border-radius: 8px; padding: 12px 16px; margin-bottom: 20px; font-size: 13px; color: #374151; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  thead th { background: #1e3a5f; color: white; padding: 8px 10px; text-align: left; border: 1px solid #1e3a5f; font-weight: 600; white-space: nowrap; }
  tbody tr:nth-child(even) { background: #f9fafb; }
  tbody td { white-space: nowrap; }
  .summary { display: flex; gap: 24px; margin-top: 20px; padding: 16px; background: #eff6ff; border-radius: 8px; }
  .summary .item { text-align: center; }
  .summary .label { font-size: 11px; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px; }
  .summary .value { font-size: 18px; font-weight: 700; color: #1e3a5f; margin-top: 4px; }
  .footer { margin-top: 32px; text-align: center; font-size: 10px; color: #9ca3af; }
  @media print { body { padding: 0; } .no-print { display: none; } }
</style>
</head>
<body>
  <div class="header">
    <div>
      <h1>${title}</h1>
      <p style="font-size:13px;color:#6b7280;margin-top:4px;">${subtitle}</p>
    </div>
    <div class="meta">
      <p>Gerado em: ${new Date().toLocaleString('pt-BR')}</p>
      <p>Registros: ${rows.length}</p>
    </div>
  </div>
  ${filterHtml ? `<div class="filters">${filterHtml}</div>` : ''}
  <table>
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
}
