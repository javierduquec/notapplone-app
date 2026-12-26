-- ============================================================================
-- NOTAPPLONE — Cumplimiento Tiendas (Apple App Store & Google Play)
-- 1. Eliminación permanente de cuenta y datos (Guideline 5.1.1(v) / Account Deletion)
-- 2. Moderación UGC: Reporte de contenido y Bloqueo de usuarios (Guideline 1.2 / UGC)
-- ============================================================================

-- 1. TABLA DE REPORTES DE CONTENIDO INAPROPIADO / FALSO (UGC)
CREATE TABLE IF NOT EXISTS public.notapplone_content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id text NOT NULL,
  reported_user_id text,
  target_type text NOT NULL CHECK (target_type IN ('alert', 'sighting', 'user')),
  target_id text NOT NULL,
  reason text NOT NULL,
  details text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notapplone_content_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuarios autenticados pueden reportar contenido" ON public.notapplone_content_reports;
CREATE POLICY "Usuarios autenticados pueden reportar contenido"
  ON public.notapplone_content_reports FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid()::text = reporter_id);

DROP POLICY IF EXISTS "Solo administradores leen reportes" ON public.notapplone_content_reports;
CREATE POLICY "Solo administradores leen reportes"
  ON public.notapplone_content_reports FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles
      WHERE id = auth.uid() AND is_admin = true
    )
  );

-- 2. TABLA DE USUARIOS BLOQUEADOS (UGC)
CREATE TABLE IF NOT EXISTS public.notapplone_user_blocks (
  blocker_id text NOT NULL,
  blocked_user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_user_id)
);

ALTER TABLE public.notapplone_user_blocks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Usuarios gestionan sus propios bloqueos" ON public.notapplone_user_blocks;
CREATE POLICY "Usuarios gestionan sus propios bloqueos"
  ON public.notapplone_user_blocks FOR ALL
  TO authenticated
  USING (auth.uid()::text = blocker_id)
  WITH CHECK (auth.uid()::text = blocker_id);

-- 3. FUNCIÓN RPC SEGURA PARA ELIMINAR LA PROPIA CUENTA Y TODOS LOS DATOS ASOCIADOS
--    Solo puede ser invocada por el propio usuario autenticado (auth.uid()).
CREATE OR REPLACE FUNCTION public.delete_my_account()
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_uid_text text := auth.uid()::text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Debes iniciar sesión para eliminar tu cuenta.';
  END IF;

  -- Eliminar avistamientos asociados a alertas del usuario
  DELETE FROM public.notapplone_sightings
  WHERE alert_id IN (
    SELECT id FROM public.notapplone_alerts WHERE owner_id = v_uid_text
  );

  -- Eliminar alertas, bienes de bóveda, tokens push, bloqueos, reportes y perfil
  DELETE FROM public.notapplone_alerts WHERE owner_id = v_uid_text;
  DELETE FROM public.notapplone_vault_assets WHERE owner_id = v_uid_text;
  DELETE FROM public.notapplone_push_tokens WHERE user_id = v_uid_text;
  DELETE FROM public.notapplone_user_blocks WHERE blocker_id = v_uid_text OR blocked_user_id = v_uid_text;
  DELETE FROM public.notapplone_content_reports WHERE reporter_id = v_uid_text;
  DELETE FROM public.profiles WHERE id = v_uid;

  -- Eliminar definitivamente el usuario en auth.users
  DELETE FROM auth.users WHERE id = v_uid;

  RETURN TRUE;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_my_account() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.delete_my_account() TO authenticated;
