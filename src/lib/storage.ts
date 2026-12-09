import { supabase } from '@/lib/supabase';

const ASSETS_BUCKET = 'notapplone-assets';

/**
 * Sube una fotografía local (file://...) a Supabase Storage y retorna su URL HTTPS permanente.
 * Si no hay conexión o ya es una URL http(s), retorna el valor original como respaldo.
 */
export async function uploadAssetPhotoToCloud(
  localUri: string,
  folder: 'assets' | 'documents' | 'recoveries' = 'assets',
  ownerId: string = 'anonymous'
): Promise<string> {
  if (!localUri || localUri.startsWith('http://') || localUri.startsWith('https://')) {
    return localUri;
  }

  try {
    const response = await fetch(localUri);
    const arrayBuffer = await response.arrayBuffer();

    if (!arrayBuffer || arrayBuffer.byteLength === 0) {
      return localUri;
    }

    const safeOwner = ownerId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const fileName = `${folder}/${safeOwner}/${Date.now()}-${Math.floor(
      Math.random() * 10000
    )}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from(ASSETS_BUCKET)
      .upload(fileName, arrayBuffer, {
        contentType: 'image/jpeg',
        upsert: true,
      });

    if (uploadError) {
      console.warn('[Storage Upload Error]:', uploadError.message);
      return localUri;
    }

    const { data: publicData } = supabase.storage
      .from(ASSETS_BUCKET)
      .getPublicUrl(fileName);

    return publicData?.publicUrl || localUri;
  } catch (err) {
    console.warn('[uploadAssetPhotoToCloud catch]:', err);
    return localUri;
  }
}
