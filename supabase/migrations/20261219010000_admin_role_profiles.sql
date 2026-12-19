-- ============================================================================
-- NOTAPPLONE — Rol Administrador Seguro en Supabase (Opción A)
-- Solo las cuentas con is_admin = true ven el acceso a la Central Admin.
-- Ningún usuario ciudadano puede auto-asignarse is_admin desde la app.
-- ============================================================================

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS is_admin boolean NOT NULL DEFAULT false;

-- Proteger la columna is_admin contra auto-elevación desde el cliente:
-- Si un usuario intenta cambiar su propio is_admin por API, el trigger lo bloquea.
CREATE OR REPLACE FUNCTION public.prevent_self_admin_escalation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') AND NEW.is_admin IS DISTINCT FROM OLD.is_admin THEN
    NEW.is_admin := OLD.is_admin;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_self_admin_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_self_admin_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_self_admin_escalation();

-- Para activar tu cuenta de administrador, ejecuta en SQL Editor cambiando tu correo:
-- UPDATE public.profiles
-- SET is_admin = true
-- WHERE id = (SELECT id FROM auth.users WHERE email = 'TU_CORREO@gmail.com' LIMIT 1);
