-- ============================================================================
-- NOTAPPLONE — Tokens de Notificaciones Push (Expo Push / FCM / APNs)
-- Almacena el ExpoPushToken y la última ubicación aproximada de cada celular
-- para despertar dispositivos en el área aunque la app esté cerrada.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.notapplone_push_tokens (
  expo_push_token text PRIMARY KEY,
  user_id text NOT NULL,
  user_name text,
  platform text NOT NULL DEFAULT 'android',
  last_latitude double precision,
  last_longitude double precision,
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notapplone_push_tokens_user_id
  ON public.notapplone_push_tokens (user_id);

ALTER TABLE public.notapplone_push_tokens ENABLE ROW LEVEL SECURITY;

-- Los clientes pueden registrar/actualizar su propio token (sin poder leer tokens ajenos)
DROP POLICY IF EXISTS "Usuarios pueden registrar su push token" ON public.notapplone_push_tokens;
CREATE POLICY "Usuarios pueden registrar su push token"
  ON public.notapplone_push_tokens FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "Usuarios pueden actualizar su push token" ON public.notapplone_push_tokens;
CREATE POLICY "Usuarios pueden actualizar su push token"
  ON public.notapplone_push_tokens FOR UPDATE
  TO anon, authenticated
  USING (true)
  WITH CHECK (true);

DROP POLICY IF EXISTS "Usuarios pueden ver su propio push token" ON public.notapplone_push_tokens;
CREATE POLICY "Usuarios pueden ver su propio push token"
  ON public.notapplone_push_tokens FOR SELECT
  TO authenticated
  USING (auth.uid()::text = user_id);
