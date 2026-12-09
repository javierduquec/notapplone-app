-- ==============================================================================
-- FASE 2: MIGRACIÓN BACKEND Y LÓGICA GEOESPACIAL (SUPABASE + POSTGIS)
-- Proyecto: Crowdsourcing Hiperlocal de Mascotas y Vehículos Perdidos
-- ==============================================================================

-- 1. HABILITAR EXTENSIÓN POSTGIS
CREATE EXTENSION IF NOT EXISTS postgis;

-- 2. TABLA: PROFILES (Perfiles ciudadanos y tokens Push)
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name TEXT,
    push_token TEXT,
    last_location GEOGRAPHY(POINT, 4326),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 3. TABLA: ASSETS (Pertenencias registradas en la Bóveda)
CREATE TABLE IF NOT EXISTS public.assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('pet', 'vehicle', 'bicycle')),
    name TEXT NOT NULL,
    color TEXT,
    brand_or_breed TEXT,
    details TEXT,
    photo_url TEXT,
    document_url TEXT,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected')),
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- 4. TABLA: ALERTS (Alertas de extravío con radio de proximidad)
CREATE TABLE IF NOT EXISTS public.alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    asset_id UUID NOT NULL REFERENCES public.assets(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'activa' CHECK (status IN ('activa', 'resuelta', 'cancelada')),
    origin_point GEOGRAPHY(POINT, 4326) NOT NULL,
    radius_meters FLOAT NOT NULL DEFAULT 1000,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    resolved_at TIMESTAMPTZ
);

-- 5. TABLA: SIGHTINGS (Avistamientos "Vi Algo" con verificación anti-spoofing)
CREATE TABLE IF NOT EXISTS public.sightings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    alert_id UUID NOT NULL REFERENCES public.alerts(id) ON DELETE CASCADE,
    witness_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    photo_url TEXT NOT NULL,
    location GEOGRAPHY(POINT, 4326) NOT NULL,
    verified BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

-- ==============================================================================
-- ÍNDICES GEOESPACIALES (GIST) PARA CONSULTAS DE ALTO RENDIMIENTO
-- ==============================================================================
CREATE INDEX IF NOT EXISTS idx_profiles_last_location 
    ON public.profiles USING GIST (last_location);

CREATE INDEX IF NOT EXISTS idx_alerts_origin_point 
    ON public.alerts USING GIST (origin_point);

CREATE INDEX IF NOT EXISTS idx_sightings_location 
    ON public.sightings USING GIST (location);

CREATE INDEX IF NOT EXISTS idx_alerts_status 
    ON public.alerts (status);

-- ==============================================================================
-- LÓGICA GEOESPACIAL: FUNCIONES RPC REMOTAS (PL/pgSQL)
-- ==============================================================================

-- Función 1: Obtener alertas activas dentro de un radio en metros (Default 1,000m)
-- Nota PostGIS: ST_MakePoint(lng, lat) recibe longitud primero, luego latitud.
CREATE OR REPLACE FUNCTION public.get_nearby_alerts(
    lat FLOAT,
    lng FLOAT,
    radius_meters FLOAT DEFAULT 1000
)
RETURNS TABLE (
    alert_id UUID,
    asset_id UUID,
    asset_type TEXT,
    asset_name TEXT,
    brand_or_breed TEXT,
    color TEXT,
    details TEXT,
    photo_url TEXT,
    origin_lat FLOAT,
    origin_lng FLOAT,
    distance_meters FLOAT,
    radius_meters FLOAT,
    status TEXT,
    owner_name TEXT,
    created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        a.id AS alert_id,
        ass.id AS asset_id,
        ass.type AS asset_type,
        ass.name AS asset_name,
        ass.brand_or_breed,
        ass.color,
        ass.details,
        ass.photo_url,
        ST_Y(a.origin_point::geometry) AS origin_lat,
        ST_X(a.origin_point::geometry) AS origin_lng,
        ROUND(ST_Distance(a.origin_point, ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography)::numeric, 1)::float AS distance_meters,
        a.radius_meters,
        a.status,
        prof.full_name AS owner_name,
        a.created_at
    FROM public.alerts a
    JOIN public.assets ass ON a.asset_id = ass.id
    JOIN public.profiles prof ON ass.owner_id = prof.id
    WHERE a.status = 'activa'
      AND ST_DWithin(
          a.origin_point,
          ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography,
          radius_meters
      )
    ORDER BY distance_meters ASC;
$$;

-- Función 2: Obtener Push Tokens de usuarios dentro del radio dinámico (Crítico para Notificaciones Push)
CREATE OR REPLACE FUNCTION public.get_users_in_radius(
    lat FLOAT,
    lng FLOAT,
    radius_meters FLOAT DEFAULT 1000
)
RETURNS TABLE (
    user_id UUID,
    push_token TEXT,
    distance_meters FLOAT
)
LANGUAGE sql
STABLE
AS $$
    SELECT
        p.id AS user_id,
        p.push_token,
        ROUND(ST_Distance(p.last_location, ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography)::numeric, 1)::float AS distance_meters
    FROM public.profiles p
    WHERE p.push_token IS NOT NULL
      AND LENGTH(TRIM(p.push_token)) > 0
      AND p.last_location IS NOT NULL
      AND ST_DWithin(
          p.last_location,
          ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography,
          radius_meters
      )
    ORDER BY distance_meters ASC;
$$;

-- Función 3: Actualizar ubicación periódica y token push del usuario
CREATE OR REPLACE FUNCTION public.update_user_location(
    lat FLOAT,
    lng FLOAT,
    token TEXT DEFAULT NULL
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    UPDATE public.profiles
    SET 
        last_location = ST_SetSRID(ST_MakePoint(lng, lat), 4326)::geography,
        push_token = COALESCE(token, push_token),
        updated_at = NOW()
    WHERE id = auth.uid();
END;
$$;

-- ==============================================================================
-- TRIGGER AUTOMÁTICO: Crear perfil público al registrarse en auth.users
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO public.profiles (id, full_name, created_at, updated_at)
    VALUES (
        new.id,
        COALESCE(new.raw_user_meta_data->>'full_name', 'Ciudadano'),
        NOW(),
        NOW()
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ==============================================================================
-- POLÍTICAS DE SEGURIDAD (RLS - ROW LEVEL SECURITY)
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sightings ENABLE ROW LEVEL SECURITY;

-- Reglas para PROFILES
CREATE POLICY "Lectura pública de perfiles"
    ON public.profiles FOR SELECT
    USING (true);

CREATE POLICY "Los usuarios pueden actualizar su propio perfil"
    ON public.profiles FOR UPDATE
    USING (auth.uid() = id);

CREATE POLICY "Los usuarios pueden insertar su propio perfil"
    ON public.profiles FOR INSERT
    WITH CHECK (auth.uid() = id);

-- Reglas para ASSETS
CREATE POLICY "Lectura pública de activos"
    ON public.assets FOR SELECT
    USING (true);

CREATE POLICY "Los dueños pueden crear sus activos"
    ON public.assets FOR INSERT
    WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Los dueños pueden actualizar sus activos"
    ON public.assets FOR UPDATE
    USING (auth.uid() = owner_id);

CREATE POLICY "Los dueños pueden eliminar sus activos"
    ON public.assets FOR DELETE
    USING (auth.uid() = owner_id);

-- Reglas para ALERTS
CREATE POLICY "Cualquiera puede leer alertas activas"
    ON public.alerts FOR SELECT
    USING (status = 'activa' OR auth.uid() IN (SELECT owner_id FROM public.assets WHERE assets.id = alerts.asset_id));

CREATE POLICY "Los dueños del activo pueden emitir alertas"
    ON public.alerts FOR INSERT
    WITH CHECK (auth.uid() IN (SELECT owner_id FROM public.assets WHERE assets.id = asset_id));

CREATE POLICY "Los dueños pueden modificar o resolver sus alertas"
    ON public.alerts FOR UPDATE
    USING (auth.uid() IN (SELECT owner_id FROM public.assets WHERE assets.id = asset_id));

-- Reglas para SIGHTINGS
CREATE POLICY "Cualquiera puede ver avistamientos"
    ON public.sightings FOR SELECT
    USING (true);

CREATE POLICY "Usuarios autenticados pueden registrar avistamientos"
    ON public.sightings FOR INSERT
    WITH CHECK (auth.uid() = witness_id);

CREATE POLICY "El testigo o dueño puede actualizar su avistamiento"
    ON public.sightings FOR UPDATE
    USING (auth.uid() = witness_id);

-- Permisos de ejecución de las funciones RPC
GRANT EXECUTE ON FUNCTION public.get_nearby_alerts(FLOAT, FLOAT, FLOAT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_users_in_radius(FLOAT, FLOAT, FLOAT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_user_location(FLOAT, FLOAT, TEXT) TO authenticated;
