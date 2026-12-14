-- ============================================================================
-- NOTAPPLONE — Galería de hasta 4 fotos y Foto de Seña Particular Única
-- Agrega soporte en La Bóveda y en Alertas del Radar para múltiples ángulos
-- de reconocimiento y evidencia visual de señas particulares.
-- ============================================================================

ALTER TABLE public.notapplone_vault_assets
  ADD COLUMN IF NOT EXISTS gallery_photos jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS distinctive_mark_photo_uri text;

ALTER TABLE public.notapplone_alerts
  ADD COLUMN IF NOT EXISTS gallery_photos jsonb DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS distinctive_mark_photo_uri text;
