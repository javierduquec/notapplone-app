-- ============================================================================
-- NOTAPPLONE — Consentimiento Explícito y Anti-Stalkerware para Registro de Personas
-- Registra la base legal de autorización y fecha/hora exacta de declaración jurada
-- (Cumplimiento Google Play Stalkerware Policy, Apple 5.1.1/5.1.2 y Ley 1581 Art. 7).
-- ============================================================================

ALTER TABLE public.notapplone_vault_assets
  ADD COLUMN IF NOT EXISTS person_consent_basis text CHECK (
    person_consent_basis IS NULL OR person_consent_basis IN (
      'explicit_adult_consent',
      'parent_legal_guardian_minor',
      'legal_representative_vulnerable'
    )
  ),
  ADD COLUMN IF NOT EXISTS person_consent_accepted_at timestamptz;
