import { supabase } from './supabase';

const BUCKET = 'contract-documents';
const OS_BUCKET = 'os-attachments';
const CREDENCIADO_BUCKET = 'credenciado-documents';
const CLIENT_BUCKET = 'client-documents';
const ASSET_PHOTO_BUCKET = 'asset-photos';
const INSPECTION_BUCKET = 'vessel-inspection-attachments';

const OS_ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
];
const OS_MAX_BYTES = 5 * 1024 * 1024;

export function resolveOsAttachmentMime(file: File): string | null {
  const normalized = file.type?.toLowerCase();
  if (normalized && OS_ALLOWED_TYPES.includes(normalized)) return normalized;

  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'heic') return 'image/heic';
  if (ext === 'heif') return 'image/heif';
  if (ext === 'pdf') return 'application/pdf';
  return null;
}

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

function extensionForMime(mime: string): string {
  if (mime === 'image/jpeg') return 'jpg';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/heic') return 'heic';
  if (mime === 'image/heif') return 'heif';
  if (mime === 'application/pdf') return 'pdf';
  return 'bin';
}

export async function uploadOsAttachment(
  serviceOrderId: string,
  file: File,
): Promise<{ path: string; mimeType: string } | { error: string }> {
  const mimeType = resolveOsAttachmentMime(file);
  if (!mimeType) {
    return { error: 'Formato não permitido. Use JPG, PNG, WebP, HEIC ou PDF.' };
  }
  if (file.size > OS_MAX_BYTES) {
    return { error: 'Arquivo deve ter no máximo 5 MB.' };
  }

  const attachmentId = crypto.randomUUID();
  const ext = extensionForMime(mimeType);
  const fileName = `${serviceOrderId}/${attachmentId}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(OS_BUCKET)
    .upload(fileName, file, { upsert: false, contentType: mimeType });

  if (uploadError) {
    return { error: uploadError.message };
  }

  return { path: fileName, mimeType };
}

export async function getSignedOsAttachmentUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(OS_BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteOsAttachmentFile(path: string): Promise<{ error?: string }> {
  const { error } = await supabase.storage.from(OS_BUCKET).remove([path]);
  if (error) return { error: error.message };
  return {};
}

const CREDENCIADO_MAX_BYTES = 10 * 1024 * 1024;

export async function uploadCredenciadoDocument(
  credenciadoId: string,
  file: File,
): Promise<{ path: string; mimeType: string } | { error: string }> {
  const mimeType = resolveOsAttachmentMime(file);
  if (!mimeType) {
    return { error: 'Formato não permitido. Use JPG, PNG, WebP, HEIC ou PDF.' };
  }
  if (file.size > CREDENCIADO_MAX_BYTES) {
    return { error: 'Arquivo deve ter no máximo 10 MB.' };
  }

  const attachmentId = crypto.randomUUID();
  const ext = extensionForMime(mimeType);
  const fileName = `${credenciadoId}/${attachmentId}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(CREDENCIADO_BUCKET)
    .upload(fileName, file, { upsert: false, contentType: mimeType });

  if (uploadError) {
    return { error: uploadError.message };
  }

  return { path: fileName, mimeType };
}

export async function getSignedCredenciadoDocumentUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(CREDENCIADO_BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteCredenciadoDocumentFile(path: string): Promise<{ error?: string }> {
  const { error } = await supabase.storage.from(CREDENCIADO_BUCKET).remove([path]);
  if (error) return { error: error.message };
  return {};
}

const CLIENT_MAX_BYTES = 10 * 1024 * 1024;
const ASSET_PHOTO_MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

export function resolveAssetPhotoMime(file: File): string | null {
  const normalized = file.type?.toLowerCase();
  if (normalized && PHOTO_MIMES.includes(normalized)) return normalized;
  const ext = file.name.split('.').pop()?.toLowerCase();
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  return null;
}

export async function uploadClientDocument(
  clientId: string,
  file: File,
): Promise<{ path: string; mimeType: string } | { error: string }> {
  const mimeType = resolveOsAttachmentMime(file);
  if (!mimeType) {
    return { error: 'Formato não permitido. Use JPG, PNG, WebP, HEIC ou PDF.' };
  }
  if (file.size > CLIENT_MAX_BYTES) {
    return { error: 'Arquivo deve ter no máximo 10 MB.' };
  }

  const attachmentId = crypto.randomUUID();
  const ext = extensionForMime(mimeType);
  const fileName = `${clientId}/${attachmentId}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(CLIENT_BUCKET)
    .upload(fileName, file, { upsert: false, contentType: mimeType });

  if (uploadError) return { error: uploadError.message };
  return { path: fileName, mimeType };
}

export async function getSignedClientDocumentUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(CLIENT_BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteClientDocumentFile(path: string): Promise<{ error?: string }> {
  const { error } = await supabase.storage.from(CLIENT_BUCKET).remove([path]);
  if (error) return { error: error.message };
  return {};
}

const CONTRACT_ATTACHMENT_MAX_BYTES = 10 * 1024 * 1024;

export async function uploadContractAttachment(
  contractId: string,
  file: File,
): Promise<{ path: string; mimeType: string } | { error: string }> {
  const mimeType = resolveOsAttachmentMime(file);
  if (!mimeType) {
    return { error: 'Formato não permitido. Use JPG, PNG, WebP ou PDF.' };
  }
  if (file.size > CONTRACT_ATTACHMENT_MAX_BYTES) {
    return { error: 'Arquivo deve ter no máximo 10 MB.' };
  }

  const attachmentId = crypto.randomUUID();
  const ext = extensionForMime(mimeType);
  const fileName = `contracts/${contractId}/${attachmentId}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(BUCKET)
    .upload(fileName, file, { upsert: false, contentType: mimeType });

  if (uploadError) return { error: uploadError.message };
  return { path: fileName, mimeType };
}

export async function deleteContractAttachmentFile(path: string): Promise<{ error?: string }> {
  const { error } = await supabase.storage.from(BUCKET).remove([path]);
  if (error) return { error: error.message };
  return {};
}

export async function uploadAssetPhoto(
  assetKind: 'vehicle' | 'vessel',
  assetId: string,
  file: File,
): Promise<{ path: string; mimeType: string } | { error: string }> {
  const mimeType = resolveAssetPhotoMime(file);
  if (!mimeType) {
    return { error: 'Formato não permitido. Use JPG, PNG ou WebP.' };
  }
  if (file.size > ASSET_PHOTO_MAX_BYTES) {
    return { error: 'A foto deve ter no máximo 5 MB.' };
  }

  const folder = assetKind === 'vehicle' ? 'vehicles' : 'vessels';
  const ext = extensionForMime(mimeType);
  const fileName = `${folder}/${assetId}/photo.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from(ASSET_PHOTO_BUCKET)
    .upload(fileName, file, { upsert: true, contentType: mimeType });

  if (uploadError) return { error: uploadError.message };
  return { path: fileName, mimeType };
}

export async function getSignedAssetPhotoUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(ASSET_PHOTO_BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteAssetPhotoFile(path: string): Promise<{ error?: string }> {
  const { error } = await supabase.storage.from(ASSET_PHOTO_BUCKET).remove([path]);
  if (error) return { error: error.message };
  return {};
}

export async function uploadInspectionItemPhoto(
  inspectionId: string,
  itemKey: string,
  file: File,
): Promise<{ path: string; mimeType: string } | { error: string }> {
  const mimeType = resolveAssetPhotoMime(file);
  if (!mimeType) {
    return { error: 'Formato não permitido. Use JPG, PNG ou WebP.' };
  }
  if (file.size > ASSET_PHOTO_MAX_BYTES) {
    return { error: 'A foto deve ter no máximo 5 MB.' };
  }

  const ext = extensionForMime(mimeType);
  const fileName = `${inspectionId}/${itemKey}-${crypto.randomUUID()}.${ext}`;
  const { error: uploadError } = await supabase.storage
    .from(INSPECTION_BUCKET)
    .upload(fileName, file, { upsert: false, contentType: mimeType });

  if (uploadError) return { error: uploadError.message };
  return { path: fileName, mimeType };
}

export async function getSignedInspectionPhotoUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(INSPECTION_BUCKET).createSignedUrl(path, 3600);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteInspectionPhotoFile(path: string): Promise<{ error?: string }> {
  const { error } = await supabase.storage.from(INSPECTION_BUCKET).remove([path]);
  if (error) return { error: error.message };
  return {};
}
