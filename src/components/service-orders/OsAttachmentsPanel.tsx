import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, ImagePlus, Loader2, Trash2, ZoomIn } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { deleteOsAttachmentFile, getSignedOsAttachmentUrl, uploadOsAttachment } from '../../lib/storage';
import { OsAttachmentCategory, ServiceOrderAttachment } from '../../types';
import { toast } from '../../lib/toast';
import { formatDatetime } from '../../lib/utils';

const CATEGORY_LABELS: Record<OsAttachmentCategory, string> = {
  diagnostico: 'Diagnóstico',
  execucao: 'Execução',
  finalizacao: 'Finalização',
  nota_fiscal: 'Nota fiscal ou documento compatível',
  comprovante_pagamento: 'Comprovante de pagamento',
  outro: 'Outro',
};

interface OsAttachmentsPanelProps {
  serviceOrderId: string;
  canUpload?: boolean;
  canDelete?: boolean;
  defaultCategory?: OsAttachmentCategory;
  allowedCategories?: OsAttachmentCategory[];
  emptyHint?: string;
  onAttachmentsChange?: () => void;
}

const ALL_CATEGORIES = Object.keys(CATEGORY_LABELS) as OsAttachmentCategory[];

function isPreviewableImage(mime: string) {
  return mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp';
}

export default function OsAttachmentsPanel({
  serviceOrderId,
  canUpload = false,
  canDelete = false,
  defaultCategory = 'diagnostico',
  allowedCategories,
  emptyHint,
  onAttachmentsChange,
}: OsAttachmentsPanelProps) {
  const [attachments, setAttachments] = useState<ServiceOrderAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState<OsAttachmentCategory>(defaultCategory);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const categories = allowedCategories ?? ALL_CATEGORIES;

  useEffect(() => {
    setCategory((current) => (
      categories.includes(current) ? current : (categories.includes(defaultCategory) ? defaultCategory : categories[0] ?? 'outro')
    ));
  }, [defaultCategory, serviceOrderId, allowedCategories]);

  const loadAttachments = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('service_order_attachments')
      .select('*')
      .eq('service_order_id', serviceOrderId)
      .order('created_at', { ascending: false });
    setAttachments((data ?? []) as ServiceOrderAttachment[]);
    setLoading(false);
  }, [serviceOrderId]);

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
      const upload = await uploadOsAttachment(serviceOrderId, file);
      if ('error' in upload) {
        toast.error(`${file.name}: ${upload.error}`);
        continue;
      }

      const { error } = await supabase.from('service_order_attachments').insert({
        service_order_id: serviceOrderId,
        file_path: upload.path,
        file_name: file.name,
        mime_type: upload.mimeType,
        file_size: file.size,
        category,
        uploaded_by: userId,
      });

      if (error) {
        await deleteOsAttachmentFile(upload.path);
        toast.error(`Erro ao registrar ${file.name}.`);
        continue;
      }
      successCount++;
    }

    if (successCount > 0) {
      toast.success(`${successCount} anexo(s) enviado(s).`);
      await loadAttachments();
      onAttachmentsChange?.();
    }

    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handlePreview(att: ServiceOrderAttachment) {
    const url = await getSignedOsAttachmentUrl(att.file_path);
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

  async function handleDelete(att: ServiceOrderAttachment) {
    const { error } = await supabase.from('service_order_attachments').delete().eq('id', att.id);
    if (error) {
      toast.error('Erro ao remover anexo.');
      return;
    }
    await deleteOsAttachmentFile(att.file_path);
    toast.success('Anexo removido.');
    await loadAttachments();
    onAttachmentsChange?.();
  }

  return (
    <div className="space-y-3" data-testid="os-attachments-panel">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-semibold text-steel-500 uppercase tracking-wide">Fotos e anexos</p>
        {canUpload && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as OsAttachmentCategory)}
              className="form-select text-xs py-1.5 w-auto"
            >
              {Object.entries(CATEGORY_LABELS)
                .filter(([k]) => categories.includes(k as OsAttachmentCategory))
                .map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf,.heic,.heif"
              multiple
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary text-xs py-1.5"
              data-testid="os-attachment-upload"
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
              Adicionar
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-6">
          <Loader2 size={20} className="animate-spin text-brass-500" />
        </div>
      ) : attachments.length === 0 ? (
        <p className="text-xs text-ink-muted bg-canvas border border-accent-gray rounded-lg px-3 py-4 text-center">
          Nenhum anexo ainda.
          {canUpload && (emptyHint ?? ' Envie fotos do diagnóstico, execução ou finalização.')}
        </p>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="group relative rounded-lg border border-steel-600/20 bg-navy-800/50 overflow-hidden"
            >
              <button
                type="button"
                onClick={() => handlePreview(att)}
                className="w-full aspect-square flex flex-col items-center justify-center p-2 hover:bg-navy-800 transition-colors"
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
      )}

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
    getSignedOsAttachmentUrl(path).then((signed) => {
      if (active) setUrl(signed);
    });
    return () => { active = false; };
  }, [path]);

  if (!url) {
    return <Loader2 size={20} className="animate-spin text-steel-500" />;
  }

  return <img src={url} alt={alt} className="w-full h-full object-cover rounded" />;
}
