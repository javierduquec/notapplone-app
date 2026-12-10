-- ============================================================================
-- NOTAPPLONE — Unicidad de IMEI GPS SinoTrack en La Bóveda
-- Evita que dos cuentas u objetos registren el mismo rastreador físico GPS.
-- Al desvincular el GPS o borrar el objeto de La Bóveda, el IMEI queda libre.
-- ============================================================================

-- 1. Normalizar cadenas vacías a NULL para que no colisionen en el índice único
UPDATE public.notapplone_vault_assets
SET gps_imei = NULL
WHERE gps_imei IS NOT NULL AND trim(gps_imei) = '';

-- 2. Índice único parcial: cada IMEI activo solo puede pertenecer a un único objeto
CREATE UNIQUE INDEX IF NOT EXISTS idx_notapplone_vault_assets_unique_gps_imei
  ON public.notapplone_vault_assets (gps_imei)
  WHERE gps_imei IS NOT NULL AND gps_imei <> '';

-- 3. Función RPC segura (SECURITY DEFINER) que solo responde TRUE/FALSE
--    sin exponer datos privados ni el dueño del otro objeto.
CREATE OR REPLACE FUNCTION public.check_gps_imei_in_use(
  p_imei text,
  p_exclude_asset_id text DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.notapplone_vault_assets
    WHERE gps_imei = trim(p_imei)
      AND gps_imei IS NOT NULL
      AND gps_imei <> ''
      AND (p_exclude_asset_id IS NULL OR id <> p_exclude_asset_id)
  );
$$;

GRANT EXECUTE ON FUNCTION public.check_gps_imei_in_use(text, text) TO anon, authenticated;
