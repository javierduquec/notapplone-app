-- ============================================================================
-- NOTAPPLONE — Unicidad Global de Vehículos/Seriales y Cédula del Titular
-- Impide que otra persona registre una placa, serial o cédula ya inscrita.
-- Al borrar el objeto de La Bóveda, la placa/serial queda libre de nuevo.
-- ============================================================================

-- 1. Asegurar columnas de serial y documento confidencial en La Bóveda
ALTER TABLE public.notapplone_vault_assets
  ADD COLUMN IF NOT EXISTS serial_number text,
  ADD COLUMN IF NOT EXISTS national_id_number text;

-- 2. Índice único parcial para placas de vehículos y camiones (ignora espacios/guiones y mayúsculas)
CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_unique_vehicle_plate
  ON public.notapplone_vault_assets (upper(regexp_replace(identifier, '[^a-zA-Z0-9]', '', 'g')))
  WHERE type IN ('vehicle', 'truck')
    AND identifier IS NOT NULL
    AND length(regexp_replace(identifier, '[^a-zA-Z0-9]', '', 'g')) >= 4;

-- 3. Índice único parcial para serial de marco de bicicletas/movilidad
CREATE UNIQUE INDEX IF NOT EXISTS idx_vault_unique_bicycle_serial
  ON public.notapplone_vault_assets (upper(regexp_replace(serial_number, '[^a-zA-Z0-9]', '', 'g')))
  WHERE type = 'bicycle'
    AND serial_number IS NOT NULL
    AND length(regexp_replace(serial_number, '[^a-zA-Z0-9]', '', 'g')) >= 4;

-- 4. RPC segura (SECURITY DEFINER): verifica si un vehículo/serial ya está registrado
--    Solo responde TRUE/FALSE sin exponer datos del propietario actual.
CREATE OR REPLACE FUNCTION public.check_asset_already_registered(
  p_type text,
  p_identifier text,
  p_serial_number text DEFAULT NULL,
  p_national_id text DEFAULT NULL,
  p_exclude_asset_id text DEFAULT NULL
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_norm_id text := upper(regexp_replace(coalesce(p_identifier, ''), '[^a-zA-Z0-9]', '', 'g'));
  v_norm_serial text := upper(regexp_replace(coalesce(p_serial_number, ''), '[^a-zA-Z0-9]', '', 'g'));
  v_norm_dni text := upper(regexp_replace(coalesce(p_national_id, ''), '[^a-zA-Z0-9]', '', 'g'));
BEGIN
  IF p_type IN ('vehicle', 'truck') AND length(v_norm_id) >= 4 THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.notapplone_vault_assets
      WHERE type IN ('vehicle', 'truck')
        AND upper(regexp_replace(coalesce(identifier, ''), '[^a-zA-Z0-9]', '', 'g')) = v_norm_id
        AND (p_exclude_asset_id IS NULL OR id <> p_exclude_asset_id)
    );
  END IF;

  IF p_type = 'bicycle' AND length(v_norm_serial) >= 4 THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.notapplone_vault_assets
      WHERE type = 'bicycle'
        AND upper(regexp_replace(coalesce(serial_number, ''), '[^a-zA-Z0-9]', '', 'g')) = v_norm_serial
        AND (p_exclude_asset_id IS NULL OR id <> p_exclude_asset_id)
    );
  END IF;

  IF p_type = 'person' AND length(v_norm_dni) >= 5 THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.notapplone_vault_assets
      WHERE type = 'person'
        AND upper(regexp_replace(coalesce(national_id_number, ''), '[^a-zA-Z0-9]', '', 'g')) = v_norm_dni
        AND (p_exclude_asset_id IS NULL OR id <> p_exclude_asset_id)
    );
  END IF;

  RETURN FALSE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_asset_already_registered(text, text, text, text, text) TO anon, authenticated;

-- 5. RPC segura (SECURITY DEFINER): verifica si una cédula/identificación ya está registrada en otra cuenta
CREATE OR REPLACE FUNCTION public.check_document_number_in_use(
  p_document_number text,
  p_exclude_user_id text DEFAULT NULL
)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE upper(regexp_replace(coalesce(document_number, ''), '[^a-zA-Z0-9]', '', 'g'))
        = upper(regexp_replace(coalesce(p_document_number, ''), '[^a-zA-Z0-9]', '', 'g'))
      AND length(regexp_replace(coalesce(p_document_number, ''), '[^a-zA-Z0-9]', '', 'g')) >= 5
      AND (p_exclude_user_id IS NULL OR id::text <> p_exclude_user_id)
  );
$$;

GRANT EXECUTE ON FUNCTION public.check_document_number_in_use(text, text) TO anon, authenticated;
