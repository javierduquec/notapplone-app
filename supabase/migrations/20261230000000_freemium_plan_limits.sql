-- ============================================================================
-- NOTAPPLONE — Plan Gratuito Configurable vs. Plan Pro (RevenueCat + Wompi)
-- Reglas iniciales configurables en tabla `notapplone_plan_config`:
--   - free_max_total_assets: 3 pertenencias gratis en total
--   - free_max_per_category: 1 pertenencia gratis por categoría
-- Puedes ajustar estos números en cualquier momento desde Supabase sin recompilar.
-- ============================================================================

-- 1. Columnas de suscripción en public.profiles
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS plan_type text NOT NULL DEFAULT 'free'
    CHECK (plan_type IN ('free', 'pro')),
  ADD COLUMN IF NOT EXISTS plan_expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS plan_provider text NOT NULL DEFAULT 'free'
    CHECK (plan_provider IN ('free', 'revenuecat', 'wompi', 'manual'));

-- 2. Proteger las columnas del plan contra auto-modificación desde el cliente
CREATE OR REPLACE FUNCTION public.prevent_self_plan_escalation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF current_user IN ('anon', 'authenticated') THEN
    IF NEW.plan_type IS DISTINCT FROM OLD.plan_type THEN
      NEW.plan_type := OLD.plan_type;
    END IF;
    IF NEW.plan_expires_at IS DISTINCT FROM OLD.plan_expires_at THEN
      NEW.plan_expires_at := OLD.plan_expires_at;
    END IF;
    IF NEW.plan_provider IS DISTINCT FROM OLD.plan_provider THEN
      NEW.plan_provider := OLD.plan_provider;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_self_plan_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_self_plan_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_self_plan_escalation();

-- 3. Tabla de configuración de límites (1 sola fila editable en caliente)
CREATE TABLE IF NOT EXISTS public.notapplone_plan_config (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  free_max_total_assets integer NOT NULL DEFAULT 3 CHECK (free_max_total_assets >= 1),
  free_max_per_category integer NOT NULL DEFAULT 1 CHECK (free_max_per_category >= 1),
  pro_monthly_price_cop integer NOT NULL DEFAULT 14900,
  pro_annual_price_cop integer NOT NULL DEFAULT 119900,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.notapplone_plan_config (
  id,
  free_max_total_assets,
  free_max_per_category,
  pro_monthly_price_cop,
  pro_annual_price_cop
)
VALUES (1, 3, 1, 14900, 119900)
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.notapplone_plan_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Plan config readable by all" ON public.notapplone_plan_config;
CREATE POLICY "Plan config readable by all"
  ON public.notapplone_plan_config
  FOR SELECT
  USING (true);

-- 4. Trigger servidor: exigir límites del Plan Gratuito al insertar en notapplone_vault_assets
CREATE OR REPLACE FUNCTION public.enforce_vault_plan_limits()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_is_admin boolean := false;
  v_plan_type text := 'free';
  v_plan_expires_at timestamptz := NULL;
  v_max_total integer := 3;
  v_max_per_cat integer := 1;
  v_current_total integer := 0;
  v_current_cat integer := 0;
BEGIN
  IF NEW.owner_id IS NULL THEN
    RETURN NEW;
  END IF;

  -- Consultar plan actual del dueño
  SELECT
    COALESCE(is_admin, false),
    COALESCE(plan_type, 'free'),
    plan_expires_at
  INTO v_is_admin, v_plan_type, v_plan_expires_at
  FROM public.profiles
  WHERE id::text = NEW.owner_id::text
  LIMIT 1;

  -- Administradores y usuarios Pro vigentes tienen registros ilimitados
  IF v_is_admin OR (v_plan_type = 'pro' AND (v_plan_expires_at IS NULL OR v_plan_expires_at > now())) THEN
    RETURN NEW;
  END IF;

  -- Cargar límites configurables
  SELECT free_max_total_assets, free_max_per_category
  INTO v_max_total, v_max_per_cat
  FROM public.notapplone_plan_config
  WHERE id = 1;

  v_max_total := COALESCE(v_max_total, 3);
  v_max_per_cat := COALESCE(v_max_per_cat, 1);

  -- Contar registros actuales del usuario
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE type = NEW.type)
  INTO v_current_total, v_current_cat
  FROM public.notapplone_vault_assets
  WHERE owner_id::text = NEW.owner_id::text;

  IF v_current_cat >= v_max_per_cat THEN
    RAISE EXCEPTION 'PLAN_LIMIT_CATEGORY: En el Plan Gratuito puedes registrar máximo % elemento por categoría. Actualiza a NOTAPPLONE Pro para registros ilimitados.', v_max_per_cat;
  END IF;

  IF v_current_total >= v_max_total THEN
    RAISE EXCEPTION 'PLAN_LIMIT_TOTAL: Alcanzaste el límite de % registros gratuitos en tu Bóveda. Actualiza a NOTAPPLONE Pro para proteger más pertenencias.', v_max_total;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_vault_plan_limits ON public.notapplone_vault_assets;
CREATE TRIGGER trg_enforce_vault_plan_limits
  BEFORE INSERT ON public.notapplone_vault_assets
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_vault_plan_limits();

-- ============================================================================
-- Ejemplo para cambiar los límites en el futuro sin recompilar la app:
-- UPDATE public.notapplone_plan_config
-- SET free_max_total_assets = 4, free_max_per_category = 1, updated_at = now()
-- WHERE id = 1;
--
-- Ejemplo para activar Pro manualmente a un usuario (ej. pago Wompi / cortesía):
-- UPDATE public.profiles
-- SET plan_type = 'pro', plan_provider = 'manual', plan_expires_at = now() + interval '1 year'
-- WHERE id = (SELECT id FROM auth.users WHERE email = 'usuario@correo.com' LIMIT 1);
-- ============================================================================
