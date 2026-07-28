import { supabase } from './supabase';

const BUCKET = 'contract-documents';

export async function uploadContractDocument(
  contractId: string,
  file: File,
  kind: 'contract' | 'empenho',
  noteId?: string
): Promise<{ path: string; publicUrl: string } | { error: string }> {
  if (file.type !== 'application/pdf') {
    return { error: 'Apenas arquivos PDF são permitidos.' };
  }
  if (file.size > 10 * 1024 * 1024) {
    return { error: 'Arquivo deve ter no máximo 10 MB.' };
  }

  const ext = 'pdf';
  const fileName =
    kind === 'contract'
      ? `contracts/${contractId}/contrato.${ext}`
      : `empenhos/${contractId}/${noteId ?? crypto.randomUUID()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(fileName, file, { upsert: true, contentType: 'application/pdf' });

  if (uploadError) {
    return { error: uploadError.message };
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(fileName);
  return { path: fileName, publicUrl: data.publicUrl };
}

export async function getSignedDocumentUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export function isStoragePath(url: string | undefined | null): boolean {
  return !!url && !url.startsWith('http');
}
