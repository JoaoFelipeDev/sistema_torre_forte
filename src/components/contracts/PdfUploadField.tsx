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
        {label} {optional && <span className="text-gray-400 font-normal">(opcional)</span>}
      </label>
      {existingPath && !file && (
        <div className="flex items-center gap-2 mb-2 p-2 bg-blue-50 border border-blue-100 rounded-lg">
          <FileText size={16} className="text-blue-600 flex-shrink-0" />
          <span className="text-sm text-blue-700 flex-1 truncate">PDF anexado</span>
          {onViewExisting && (
            <button type="button" onClick={onViewExisting} className="text-xs text-blue-600 hover:underline">
              Visualizar
            </button>
          )}
        </div>
      )}
      {file ? (
        <div className="flex items-center gap-2 p-3 border border-emerald-200 bg-emerald-50 rounded-lg">
          <FileText size={16} className="text-emerald-600" />
          <span className="text-sm text-emerald-800 flex-1 truncate">{file.name}</span>
          {!disabled && (
            <button type="button" onClick={() => onFileChange(null)} className="p-1 hover:bg-emerald-100 rounded">
              <X size={14} className="text-emerald-700" />
            </button>
          )}
        </div>
      ) : (
        <label
          className={`flex flex-col items-center justify-center gap-2 p-6 border-2 border-dashed rounded-xl transition-colors ${
            disabled ? 'border-gray-200 bg-gray-50 cursor-not-allowed' : 'border-gray-200 hover:border-blue-400 hover:bg-blue-50/30 cursor-pointer'
          }`}
        >
          <Upload size={20} className="text-gray-400" />
          <span className="text-sm text-gray-500">Selecione o arquivo PDF</span>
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
