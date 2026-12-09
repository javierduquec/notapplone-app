-- ==============================================================================
-- MIGRACIÓN: BUCKET DE SUPABASE STORAGE PARA FOTOGRAFÍAS PERMANENTES
-- Evita que las fotos en caché local del celular desaparezcan al reinstalar o
-- limpiar caché, y permite que los vecinos vean la foto en el Radar.
-- ==============================================================================

-- 1. Crear bucket público para fotos de pertenencias, recuperaciones y evidencias
INSERT INTO storage.buckets (id, name, public)
VALUES ('notapplone-assets', 'notapplone-assets', true)
ON CONFLICT (id) DO UPDATE SET public = true;

-- 2. Políticas de acceso en storage.objects
DROP POLICY IF EXISTS "Lectura publica de fotos notapplone" ON storage.objects;
CREATE POLICY "Lectura publica de fotos notapplone"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'notapplone-assets');

DROP POLICY IF EXISTS "Subida de fotos notapplone" ON storage.objects;
CREATE POLICY "Subida de fotos notapplone"
  ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'notapplone-assets');

DROP POLICY IF EXISTS "Actualizacion de fotos notapplone" ON storage.objects;
CREATE POLICY "Actualizacion de fotos notapplone"
  ON storage.objects FOR UPDATE
  USING (bucket_id = 'notapplone-assets');
