-- ==============================================================================
-- MIGRACIÓN: REGISTRO DE RECUPERACIÓN POR EL TITULAR Y PERSISTENCIA DE BÓVEDA
-- ==============================================================================

ALTER TABLE public.notapplone_vault_assets
  ADD COLUMN IF NOT EXISTS is_live_captured BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS captured_at_iso TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS forensic_hash_sha256 TEXT,
  ADD COLUMN IF NOT EXISTS document_scanned_code TEXT,
  ADD COLUMN IF NOT EXISTS document_verification_status TEXT DEFAULT 'none',
  ADD COLUMN IF NOT EXISTS recovered_at_iso TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS recovery_photo_uri TEXT,
  ADD COLUMN IF NOT EXISTS recovery_forensic_hash TEXT,
  ADD COLUMN IF NOT EXISTS recovery_notes TEXT;

