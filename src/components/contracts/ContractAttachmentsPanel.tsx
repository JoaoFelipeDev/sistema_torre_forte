import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, FolderOpen, Loader2, Trash2, ZoomIn } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  deleteContractAttachmentFile,
  getSignedDocumentUrl,
  uploadContractAttachment,
} from '../../lib/storage';
import { ContractAttachment, ContractDocCategory } from '../../types';
import { toast } from '../../lib/toast';
import { formatDatetime } from '../../lib/utils';

const CATEGORY_LABELS: Record<ContractDocCategory, string> = {
  contrato: 'Contrato assinado',
  aditivo: 'Aditivo',
  termo: 'Termo / convênio',
  anexo: 'Anexo',
  outro: 'Outro',
};

interface ContractAttachmentsPanelProps {
  contractId: string;
  canUpload?: boolean;
  canDelete?: boolean;
  legacyAttachmentUrl?: string | null;
}

function isPreviewableImage(mime: string) {
  return mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp';
}

export default function ContractAttachmentsPanel({
  contractId,
  canUpload = false,
  canDelete = false,
  legacyAttachmentUrl,
}: ContractAttachmentsPanelProps) {
  const [attachments, setAttachments] = useState<ContractAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState<ContractDocCategory>('contrato');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAttachments = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('contract_attachments')
      .select('*')
      .eq('contract_id', contractId)
      .order('created_at', { ascending: false });
    setAttachments((data ?? []) as ContractAttachment[]);
    setLoading(false);
  }, [contractId]);

  useEffect(() => {
    void loadAttachments();
  }, [loadAttachments]);

  async function handleFilesSelected(files: FileList | null) {
    if (!files?.length || !canUpload) return;
    setUploading(true);

    const { data: userData } = await supabase.auth.getUser();
    const userId = userData.user?.id;
    if (!userId) {
      toast.error('Sessão expirada. Faça login novamente.');
      setUploading(false);
      return;
    }

    let successCount = 0;
    for (const file of Array.from(files)) {
      const upload = await uploadContractAttachment(contractId, file);
      if ('error' in upload) {
        toast.error(`${file.name}: ${upload.error}`);
        continue;
      }

      const { error } = await supabase.from('contract_attachments').insert({
        contract_id: contractId,
        file_path: upload.path,
        file_name: file.name,
        mime_type: upload.mimeType,
        file_size: file.size,
        category,
        uploaded_by: userId,
      });

      if (error) {
        await deleteContractAttachmentFile(upload.path);
        toast.error(`Erro ao registrar ${file.name}.`);
        continue;
      }

      if (category === 'contrato') {
        await supabase
          .from('contracts')
          .update({ attachment_url: upload.path, updated_at: new Date().toISOString() })
          .eq('id', contractId);
      }

      successCount++;
    }

    if (successCount > 0) {
      toast.success(`${successCount} arquivo(s) anexado(s).`);
      await loadAttachments();
    }

    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handlePreview(att: ContractAttachment) {
    const url = await getSignedDocumentUrl(att.file_path);
    if (!url) {
      toast.error('Não foi possível abrir o arquivo.');
      return;
    }
    if (isPreviewableImage(att.mime_type)) {
      setPreviewUrl(url);
      setPreviewName(att.file_name);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  }

  async function handlePreviewLegacy() {
    if (!legacyAttachmentUrl) return;
    const url = await getSignedDocumentUrl(legacyAttachmentUrl);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function handleDelete(att: ContractAttachment) {
    const { error } = await supabase.from('contract_attachments').delete().eq('id', att.id);
    if (error) {
      toast.error('Erro ao remover anexo.');
      return;
    }
    await deleteContractAttachmentFile(att.file_path);
    toast.success('Anexo removido.');
    await loadAttachments();
  }

  const showLegacy = legacyAttachmentUrl
    && !attachments.some((a) => a.file_path === legacyAttachmentUrl);

  return (
    <div className="space-y-3" data-testid="contract-attachments-panel">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-semibold text-steel-400 uppercase tracking-wide flex items-center gap-1.5">
          <FolderOpen size={14} /> Documentos do contrato
        </p>
        {canUpload && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ContractDocCategory)}
              className="form-select text-xs py-1.5 w-auto"
            >
              {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp,.pdf"
              multiple
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary text-xs py-1.5"
              data-testid="contract-doc-upload"
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
              Anexar
            </button>
          </div>
        )}
      </div>

      {showLegacy && (
        <div className="flex items-center gap-2 p-2 fin-tile fin-tile-info rounded-lg text-xs">
          <FileText size={14} className="text-brass-500 shrink-0" />
          <span className="text-steel-400 flex-1">PDF legado do contrato</span>
          <button type="button" onClick={() => void handlePreviewLegacy()} className="text-brass-500 hover:underline">
            Visualizar
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-6">
          <Loader2 size={20} className="animate-spin text-brass-500" />
        </div>
      ) : attachments.length === 0 && !showLegacy ? (
        <p className="text-xs text-steel-500 bg-navy-800/40 rounded-lg px-3 py-4 text-center">
          Nenhum documento anexado.
          {canUpload && ' Anexe o contrato assinado, aditivos e demais PDFs (até 10 MB).'}
        </p>
      ) : attachments.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="group relative rounded-lg border border-steel-600/20 bg-navy-800/50 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => handlePreview(att)}
                className="w-full aspect-[4/3] flex flex-col items-center justify-center p-2 hover:bg-navy-800 transition-colors"
              >
                {isPreviewableImage(att.mime_type) ? (
                  <AttachmentThumb path={att.file_path} alt={att.file_name} />
                ) : (
                  <FileText size={32} className="text-brass-500" />
                )}
                <p className="text-[10px] text-steel-400 mt-2 truncate w-full text-center">{att.file_name}</p>
                <span className="text-[9px] text-steel-500 mt-0.5">{CATEGORY_LABELS[att.category]}</span>
              </button>
              <div className="absolute top-1 right-1 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                  type="button"
                  onClick={() => handlePreview(att)}
                  className="p-1 rounded bg-navy-900/90 text-steel-300 hover:text-fog-100"
                  title="Visualizar"
                >
                  <ZoomIn size={12} />
                </button>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDelete(att)}
                    className="p-1 rounded bg-navy-900/90 text-red-400 hover:text-red-300"
                    title="Remover"
                  >
                    <Trash2 size={12} />
                  </button>
                )}
              </div>
              <p className="text-[9px] text-steel-600 px-2 pb-1.5">{formatDatetime(att.created_at)}</p>
            </div>
          ))}
        </div>
      ) : null}

      {previewUrl && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="relative max-w-4xl max-h-[90vh]" onClick={(e) => e.stopPropagation()}>
            <img src={previewUrl} alt={previewName} className="max-h-[85vh] max-w-full rounded-lg object-contain" />
            <p className="text-center text-sm text-steel-300 mt-2">{previewName}</p>
            <button
              type="button"
              onClick={() => setPreviewUrl(null)}
              className="absolute -top-2 -right-2 btn-secondary text-xs py-1 px-2"
            >
              Fechar
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AttachmentThumb({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getSignedDocumentUrl(path).then((signed) => {
      if (active) setUrl(signed);
    });
    return () => { active = false; };
  }, [path]);

  if (!url) {
    return <Loader2 size={20} className="animate-spin text-steel-500" />;
  }

  return <img src={url} alt={alt} className="w-full h-full object-cover rounded" />;
}
