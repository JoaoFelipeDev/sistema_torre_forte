import { useEffect, useRef, useState } from 'react';
import { Camera, Loader2, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import {
  deleteAssetPhotoFile,
  getSignedAssetPhotoUrl,
  uploadAssetPhoto,
} from '../../lib/storage';
import { toast } from '../../lib/toast';

interface AssetPhotoFieldProps {
  assetKind: 'vehicle' | 'vessel';
  assetId: string;
  photoPath?: string | null;
  onPhotoUpdated?: (path: string | null) => void;
  canEdit?: boolean;
}

export default function AssetPhotoField({
  assetKind,
  assetId,
  photoPath,
  onPhotoUpdated,
  canEdit = true,
}: AssetPhotoFieldProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const table = assetKind === 'vehicle' ? 'vehicles' : 'vessels';

  useEffect(() => {
    let active = true;
    if (!photoPath) {
      setPreviewUrl(null);
      return () => { active = false; };
    }
    getSignedAssetPhotoUrl(photoPath).then((url) => {
      if (active) setPreviewUrl(url);
    });
    return () => { active = false; };
  }, [photoPath]);

  async function handleFileSelected(files: FileList | null) {
    if (!files?.length || !canEdit) return;
    const file = files[0];
    setUploading(true);

    const upload = await uploadAssetPhoto(assetKind, assetId, file);
    if ('error' in upload) {
      toast.error(upload.error);
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    if (photoPath && photoPath !== upload.path) {
      await deleteAssetPhotoFile(photoPath);
    }

    const { error } = await supabase
      .from(table)
      .update({ photo_path: upload.path, updated_at: new Date().toISOString() })
      .eq('id', assetId);

    setUploading(false);
    if (fileInputRef.current) fileInputRef.current.value = '';

    if (error) {
      await deleteAssetPhotoFile(upload.path);
      toast.error('Erro ao salvar a foto do ativo.');
      return;
    }

    toast.success('Foto do ativo atualizada.');
    onPhotoUpdated?.(upload.path);
  }

  async function handleRemove() {
    if (!canEdit || !photoPath) return;
    setUploading(true);
    const { error } = await supabase
      .from(table)
      .update({ photo_path: null, updated_at: new Date().toISOString() })
      .eq('id', assetId);

    if (error) {
      toast.error('Erro ao remover a foto.');
      setUploading(false);
      return;
    }

    await deleteAssetPhotoFile(photoPath);
    toast.success('Foto removida.');
    onPhotoUpdated?.(null);
    setUploading(false);
  }

  return (
    <div className="space-y-2" data-testid="asset-photo-field">
      <p className="text-xs font-semibold text-steel-400 uppercase tracking-wide flex items-center gap-1.5">
        <Camera size={14} /> Foto do ativo
      </p>
      <div className="flex flex-col sm:flex-row gap-4 items-start">
        <div className="w-full sm:w-48 aspect-[4/3] rounded-lg border border-steel-600/20 bg-navy-800/50 overflow-hidden flex items-center justify-center">
          {previewUrl ? (
            <img src={previewUrl} alt="Foto do ativo" className="w-full h-full object-cover" />
          ) : (
            <div className="text-center p-4 text-steel-500 text-xs">
              <Camera size={28} className="mx-auto mb-2 opacity-50" />
              Nenhuma foto
            </div>
          )}
        </div>
        {canEdit && (
          <div className="flex flex-col gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => void handleFileSelected(e.target.files)}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="btn-secondary text-xs py-1.5 gap-1.5"
              data-testid="asset-photo-upload"
            >
              {uploading ? <Loader2 size={14} className="animate-spin" /> : <Camera size={14} />}
              {photoPath ? 'Trocar foto' : 'Enviar foto'}
            </button>
            {photoPath && (
              <button
                type="button"
                disabled={uploading}
                onClick={() => void handleRemove()}
                className="btn-secondary text-xs py-1.5 gap-1.5 text-red-400 hover:text-red-300"
              >
                <Trash2 size={14} /> Remover
              </button>
            )}
            <p className="text-[10px] text-steel-500 max-w-[200px]">JPG, PNG ou WebP — até 5 MB</p>
          </div>
        )}
      </div>
    </div>
  );
}
