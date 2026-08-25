import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, FolderOpen, Loader2, Trash2, ZoomIn } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  deleteCredenciadoDocumentFile,
  getSignedCredenciadoDocumentUrl,
  uploadCredenciadoDocument,
} from '../../lib/storage';
import { CredenciadoAttachment, CredenciadoDocCategory } from '../../types';
import { toast } from '../../lib/toast';
import { formatDatetime } from '../../lib/utils';
import type { CnpjCompany } from '../../lib/cnpj';
import { emptyCnpjCompany } from '../../lib/cnpj';

const CATEGORY_LABELS: Record<CredenciadoDocCategory, string> = {
  contrato_social: 'Contrato social',
  cnpj: 'CNPJ / Cartão CNPJ',
  alvara: 'Alvará / Licença',
  certificado: 'Certificado',
  certidao_trabalhista: 'Certidão trabalhista',
  certidao_iss: 'Certidão ISS',
  certidao_icms: 'Certidão ICMS',
  cnh: 'CNH do responsável',
  contrato: 'Contrato da oficina',
  termo_adesao: 'Termo de adesão',
  outro: 'Outro',
};

interface CredenciadoAttachmentsPanelProps {
  credenciadoId: string;
  canUpload?: boolean;
  canDelete?: boolean;
  categories?: CredenciadoDocCategory[];
  /** Chamado quando um PDF da categoria CNPJ é lido com sucesso (preenche o cadastro). */
  onCnpjCardParsed?: (company: CnpjCompany) => void;
}

function isPreviewableImage(mime: string) {
  return mime === 'image/jpeg' || mime === 'image/png' || mime === 'image/webp';
}

export default function CredenciadoAttachmentsPanel({
  credenciadoId,
  canUpload = false,
  canDelete = false,
  categories,
  onCnpjCardParsed,
}: CredenciadoAttachmentsPanelProps) {
  const [attachments, setAttachments] = useState<CredenciadoAttachment[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [category, setCategory] = useState<CredenciadoDocCategory>(categories?.[0] ?? 'cnpj');
  const categoryKey = (categories ?? []).join(',');
  const labelEntries = categories
    ? Object.entries(CATEGORY_LABELS).filter(([k]) => categories.includes(k as CredenciadoDocCategory))
    : Object.entries(CATEGORY_LABELS);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewName, setPreviewName] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadAttachments = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('credenciado_attachments')
      .select('*')
      .eq('credenciado_id', credenciadoId)
      .order('created_at', { ascending: false });
    setAttachments(
      ((data ?? []) as CredenciadoAttachment[]).filter((att) => {
        if (!categoryKey) return true;
        return categoryKey.split(',').includes(att.category);
      }),
    );
    setLoading(false);
  }, [credenciadoId, categoryKey]);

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
      const upload = await uploadCredenciadoDocument(credenciadoId, file);
      if ('error' in upload) {
        toast.error(`${file.name}: ${upload.error}`);
        continue;
      }

      const { error } = await supabase.from('credenciado_attachments').insert({
        credenciado_id: credenciadoId,
        file_path: upload.path,
        file_name: file.name,
        mime_type: upload.mimeType,
        file_size: file.size,
        category,
        uploaded_by: userId,
      });

      if (error) {
        await deleteCredenciadoDocumentFile(upload.path);
        toast.error(`Erro ao registrar ${file.name}.`);
        continue;
      }
      successCount++;

      // Cartão CNPJ em PDF: tenta ler os dados e oferece preencher o cadastro.
      if (category === 'cnpj' && onCnpjCardParsed && upload.mimeType === 'application/pdf') {
        try {
          const { parseCnpjCardPdf } = await import('../../lib/cnpj-pdf');
          const { company } = await parseCnpjCardPdf(file);
          onCnpjCardParsed(emptyCnpjCompany({
            cnpj: company.cnpj,
            razaoSocial: company.razaoSocial ?? '',
            nomeFantasia: company.nomeFantasia ?? '',
            email: company.email ?? '',
            phone: company.phone ?? '',
            address: company.address ?? '',
            city: company.city ?? '',
            state: company.state ?? '',
            situacaoCadastral: company.situacaoCadastral ?? '',
            porte: company.porte ?? '',
            naturezaJuridica: company.naturezaJuridica ?? '',
            cnaePrincipal: company.cnaePrincipal ?? '',
            cnaesSecundarios: company.cnaesSecundarios ?? '',
            cep: company.cep ?? '',
            openingDate: company.openingDate ?? '',
            situacaoCadastralData: company.situacaoCadastralData ?? '',
            situacaoCadastralMotivo: company.situacaoCadastralMotivo ?? '',
            situacaoEspecial: company.situacaoEspecial ?? '',
            situacaoEspecialData: company.situacaoEspecialData ?? '',
            enteFederativoResponsavel: company.enteFederativoResponsavel ?? '',
          }));
        } catch {
          toast.error(`${file.name}: não consegui ler os dados do cartão CNPJ (arquivo anexado mesmo assim).`);
        }
      }
    }

    if (successCount > 0) {
      toast.success(`${successCount} documento(s) arquivado(s).`);
      await loadAttachments();
    }

    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  async function handlePreview(att: CredenciadoAttachment) {
    const url = await getSignedCredenciadoDocumentUrl(att.file_path);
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

  async function handleDelete(att: CredenciadoAttachment) {
    const { error } = await supabase.from('credenciado_attachments').delete().eq('id', att.id);
    if (error) {
      toast.error('Erro ao remover documento.');
      return;
    }
    await deleteCredenciadoDocumentFile(att.file_path);
    toast.success('Documento removido.');
    await loadAttachments();
  }

  return (
    <div className="space-y-3" data-testid="credenciado-attachments-panel">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <p className="text-xs font-semibold text-steel-400 uppercase tracking-wide flex items-center gap-1.5">
          <FolderOpen size={14} /> Documentos de cadastro
        </p>
        {canUpload && (
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as CredenciadoDocCategory)}
              className="form-select text-xs py-1.5 w-auto"
            >
              {labelEntries.map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf,.pdf"
              multiple
              className="hidden"
              onChange={(e) => handleFilesSelected(e.target.files)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary text-xs py-1.5"
              data-testid="credenciado-doc-upload"
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />}
              Anexar
            </button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-6">
          <Loader2 size={20} className="animate-spin text-brass-500" />
        </div>
      ) : attachments.length === 0 ? (
        <p className="text-xs text-steel-500 bg-navy-800/40 rounded-lg px-3 py-4 text-center">
          Nenhum documento arquivado.
          {canUpload && ' Anexe CNPJ, contrato social, alvarás e certificados (PDF ou imagem, até 10 MB).'}
        </p>
      ) : (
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
    getSignedCredenciadoDocumentUrl(path).then((signed) => {
      if (active) setUrl(signed);
    });
    return () => { active = false; };
  }, [path]);

  if (!url) {
    return <Loader2 size={20} className="animate-spin text-steel-500" />;
  }

  return <img src={url} alt={alt} className="w-full h-full object-cover rounded" />;
}
