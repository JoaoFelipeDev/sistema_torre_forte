import { useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import Modal from './Modal';
import { exportToCSV, exportToPDF, type ExportColumn, type ExportSummaryItem } from '../lib/export';

interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle: string;
  columns: ExportColumn[];
  rows: Record<string, unknown>[];
  filters?: Record<string, string>;
  summary?: ExportSummaryItem[];
  filename: string;
}

export default function ExportModal({
  open,
  onClose,
  title,
  subtitle,
  columns,
  rows,
  filters = {},
  summary = [],
  filename,
}: ExportModalProps) {
  const [format, setFormat] = useState<'csv' | 'pdf'>('pdf');
  const [exporting, setExporting] = useState(false);

  function handleExport() {
    if (rows.length === 0) {
      alert('Nenhum registro para exportar.');
      return;
    }
    setExporting(true);
    if (format === 'csv') {
      exportToCSV(filename, columns, rows);
    } else {
      exportToPDF(title, subtitle, columns, rows, filters, summary);
    }
    setExporting(false);
    onClose();
  }

  return (
    <Modal open={open} onClose={onClose} title="Exportar Relatório" size="md">
      <div className="space-y-5">
        <div className="bg-gray-50 rounded-lg p-4 space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">{title}</p>
          <p className="text-sm text-gray-600">{subtitle}</p>
          {Object.keys(filters).length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {Object.entries(filters).map(([k, v]) => (
                <span key={k} className="inline-flex items-center gap-1 px-2 py-0.5 bg-white rounded-md text-xs text-gray-600 border border-gray-200">
                  <span className="font-medium text-gray-500">{k}:</span> {v}
                </span>
              ))}
            </div>
          )}
        </div>

        <div>
          <label className="form-label">Formato</label>
          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => setFormat('pdf')}
              className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${format === 'pdf' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
            >
              <FileText size={24} className={format === 'pdf' ? 'text-blue-600' : 'text-gray-400'} />
              <span className={`text-sm font-medium ${format === 'pdf' ? 'text-blue-700' : 'text-gray-600'}`}>PDF (Imprimir)</span>
            </button>
            <button
              onClick={() => setFormat('csv')}
              className={`flex flex-col items-center gap-2 p-4 rounded-xl border-2 transition-all ${format === 'csv' ? 'border-blue-600 bg-blue-50' : 'border-gray-200 hover:border-gray-300'}`}
            >
              <Download size={24} className={format === 'csv' ? 'text-blue-600' : 'text-gray-400'} />
              <span className={`text-sm font-medium ${format === 'csv' ? 'text-blue-700' : 'text-gray-600'}`}>CSV (Excel)</span>
            </button>
          </div>
        </div>

        <div className="bg-gray-50 rounded-lg p-4 space-y-2">
          <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Resumo</p>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Registros a exportar:</span>
            <span className="font-semibold text-gray-900">{rows.length}</span>
          </div>
          <div className="flex justify-between text-sm">
            <span className="text-gray-600">Formato:</span>
            <span className="font-semibold text-gray-900 uppercase">{format}</span>
          </div>
        </div>

        {summary.length > 0 && (
          <div className="grid grid-cols-3 gap-3">
            {summary.map((s, i) => (
              <div key={i} className="text-center p-3 bg-blue-50 rounded-lg">
                <p className="text-xs text-gray-500">{s.label}</p>
                <p className="text-sm font-bold text-blue-700 mt-1">{s.value}</p>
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
