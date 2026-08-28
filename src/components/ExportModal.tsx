import { useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import Modal from './Modal';
import { exportToCSV, exportToPDF, type ExportColumn, type ExportColumnStyle, type ExportSummaryItem } from '../lib/export';
import { toast } from '../lib/toast';

export interface ExportFilterField {
  key: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  columns: ExportColumn[];
  rows: Record<string, unknown>[];
  filters?: Record<string, string>;
  /** Selects interativos no modal (ex.: Equipamento / Tipo) */
  filterFields?: ExportFilterField[];
  summary?: ExportSummaryItem[];
  filename: string;
  columnStyles?: Record<string, ExportColumnStyle>;
}

export default function ExportModal({
  open,
  onClose,
  title,
  subtitle,
  columns,
  rows,
  filters = {},
  filterFields = [],
  summary = [],
  filename,
  columnStyles = {},
}: ExportModalProps) {
  const [format, setFormat] = useState<'csv' | 'pdf'>('pdf');
  const [exporting, setExporting] = useState(false);

  function handleExport() {
    setExporting(true);
    const result = format === 'csv'
      ? exportToCSV(filename, columns, rows)
      : exportToPDF(title, subtitle, columns, rows, filters, summary, columnStyles);
    setExporting(false);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    toast.success('Exportação iniciada.');
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Exportar Relatório" size="md">
      <div className="space-y-5">
        <div className="bg-navy-800/50 rounded-lg p-4 space-y-2">
          <p className="text-xs font-semibold text-steel-400 uppercase tracking-wide">{title}</p>
          <p className="text-sm text-steel-400">{subtitle}</p>
          {filterFields.length === 0 && Object.keys(filters).length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {Object.entries(filters).map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1 px-2 py-0.5 bg-navy-900 rounded-md text-xs text-steel-400 border border-steel-600/25">
                  <span className="font-medium text-steel-400">{k}:</span> {v}
                </span>
              ))}
            </div>
          )}
        </div>

        {filterFields.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filterFields.map((field) => (
              <div key={field.key}>
                <label className="form-label" htmlFor={`export-filter-${field.key}`}>{field.label}</label>
                <select
                  id={`export-filter-${field.key}`}
                  value={field.value}
                  onChange={(e) => field.onChange(e.target.value)}
                  className="form-select text-sm"
                  data-testid={`export-filter-${field.key}`}
                >
                  {field.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        )}

        <div>
          <label className="form-label">Formato</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setFormat('pdf')}
              className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${format === 'pdf' ? 'border-brass-500 bg-chart-5/10' : 'border-steel-600/25 hover:border-steel-600/40'}`}
            >
              <FileText size={24} className={format === 'pdf' ? 'text-brass-500' : 'text-steel-500'} />
              <span className={`text-sm font-medium ${format === 'pdf' ? 'text-brass-500' : 'text-steel-400'}`}>PDF (Imprimir)</span>
            </button>
            <button
              onClick={() => setFormat('csv')}
              className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${format === 'csv' ? 'border-brass-500 bg-chart-5/10' : 'border-steel-600/25 hover:border-steel-600/40'}`}
            >
              <Download size={24} className={format === 'csv' ? 'text-brass-500' : 'text-steel-500'} />
              <span className={`text-sm font-medium ${format === 'csv' ? 'text-brass-500' : 'text-steel-400'}`}>CSV (Excel)</span>
            </button>
          </div>
        </div>

        <div className="bg-navy-800/50 rounded-lg p-4 space-y-2">
          <p className="text-xs font-semibold text-steel-400 uppercase tracking-wide">Resumo</p>
          <div className="flex justify-between text-sm">
            <span className="text-steel-400">Registros a exportar:</span>
            <span className="font-semibold text-fog-100">{rows.length}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-steel-400">Formato:</span>
            <span className="font-semibold text-fog-100 uppercase">{format}</span>
          </div>
        </div>

        {summary.length > 0 && (
          <div className={`grid gap-3 ${summary.length <= 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-3'}`}>
            {summary.map((s, i) => (
              <div key={i} className="text-center p-3 bg-chart-5/10 rounded-lg min-w-0">
                <p className="text-xs text-steel-400 leading-tight">{s.label}</p>
                <p className="text-sm font-bold text-brass-500 mt-1 break-words">{s.value}</p>
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-3 pt-1">
          <button onClick={onClose} className="btn-secondary"><X size={15} /> Cancelar</button>
          <button onClick={handleExport} disabled={exporting} className="btn-primary">
            {exporting ? <><Loader2 size={15} className="animate-spin" /> Exportando...</> : <><Download size={15} /> Exportar</>}
          </button>
        </div>
      </div>
    </Modal>
  );
}
