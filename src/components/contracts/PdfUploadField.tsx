import { Upload, FileText, X } from 'lucide-react';

interface PdfUploadFieldProps {
  label: string;
  optional?: boolean;
  file: File | null;
  existingPath?: string | null;
  onFileChange: (file: File | null) => void;
  onViewExisting?: () => void;
  disabled?: boolean;
}

export default function PdfUploadField({
  label,
  optional = false,
  file,
  existingPath,
  onFileChange,
  onViewExisting,
  disabled = false,
}: PdfUploadFieldProps) {
  return (
    <div>
      <label className="form-label">
        {label} {optional && <span className="text-steel-500 font-normal">(opcional)</span>}
      </label>
      {existingPath && !file && (
        <div className="flex items-center gap-2 mb-2 p-2 fin-tile fin-tile-info rounded-lg">
          <FileText size={16} className="text-brass-500 flex-shrink-0" />
          <span className="text-sm text-brass-500 flex-1 truncate">PDF anexado</span>
          {onViewExisting && (
            <button type="button" onClick={onViewExisting} className="text-xs text-brass-500 hover:underline">
              Visualizar
            </button>
          )}
        </div>
      )}
      {file ? (
        <div className="flex items-center gap-2 p-3 border border-emerald-500/25 bg-emerald-500/15 rounded-lg">
          <FileText size={16} className="text-emerald-400" />
          <span className="text-sm text-emerald-800 flex-1 truncate">{file.name}</span>
          {!disabled && (
            <button type="button" onClick={() => onFileChange(null)} className="p-1 hover:bg-emerald-500/15 rounded">
              <X size={14} className="text-emerald-400" />
            </button>
          )}
        </div>
      ) : (
        <label
          className={`flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed rounded-xl transition-colors ${
            disabled ? 'border-steel-600/25 bg-navy-800/50 cursor-not-allowed' : 'border-steel-600/25 hover:border-brass-500/40 hover:bg-chart-5/10/30 cursor-pointer'
          }`}
        >
          <Upload size={20} className="text-steel-500" />
          <span className="text-sm text-steel-400">Selecione o arquivo PDF</span>
          {!disabled && (
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(e) => onFileChange(e.target.files?.[0] ?? null)}
            />
          )}
        </label>
      )}
    </div>
  );
}
