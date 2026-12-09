-- ==============================================================================
-- NOTAPPLONE: SINCRONIZACIÓN EN TIEMPO REAL EN LA NUBE (SUPABASE REALTIME)
-- Permite que múltiples celulares en diferentes ubicaciones compartan alertas
-- y fotografías de avistamientos instantáneamente mediante 4G / Wi-Fi.
-- ==============================================================================

-- 1. TABLA: notapplone_alerts
CREATE TABLE IF NOT EXISTS public.notapplone_alerts (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    original_latitude DOUBLE PRECISION,
    original_longitude DOUBLE PRECISION,
    original_address TEXT,
    address TEXT,
    radius_meters DOUBLE PRECISION DEFAULT 1000,
    base_radius_meters DOUBLE PRECISION DEFAULT 1000,
    expansion_interval_minutes INT DEFAULT 5,
    meters_per_expansion DOUBLE PRECISION DEFAULT 800,
    max_radius_meters DOUBLE PRECISION DEFAULT 20000,
    created_at_ms BIGINT,
    timestamp TEXT,
    urgency TEXT DEFAULT 'high',
    reported_by TEXT,
    owner_id TEXT,
    identifier TEXT,
    brand_or_breed TEXT,
    color TEXT,
    features TEXT,
    photo_uri TEXT,
    contact_phone TEXT,
    pending_sightings_count INT DEFAULT 0,
    confirmed_sightings_count INT DEFAULT 0,
    has_relocated_by_sighting BOOLEAN DEFAULT FALSE,
    status TEXT DEFAULT 'activa',
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. TABLA: notapplone_sightings
CREATE TABLE IF NOT EXISTS public.notapplone_sightings (
    id TEXT PRIMARY KEY,
    alert_id TEXT NOT NULL,
    photo_uri TEXT,
    photo_base64 TEXT,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    captured_at TEXT,
    captured_timestamp BIGINT,
    reported_by TEXT,
    is_verified_live_camera BOOLEAN DEFAULT TRUE,
    status TEXT DEFAULT 'pending_owner_validation',
    address TEXT,
    distance_from_origin_meters DOUBLE PRECISION,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. POLÍTICAS DE SEGURIDAD (RLS) - Permisivas para pruebas de comunidad
ALTER TABLE public.notapplone_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notapplone_sightings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura y escritura publica de alertas" ON public.notapplone_alerts;
CREATE POLICY "Lectura y escritura publica de alertas"
    ON public.notapplone_alerts FOR ALL
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "Lectura y escritura publica de avistamientos" ON public.notapplone_sightings;
CREATE POLICY "Lectura y escritura publica de avistamientos"
    ON public.notapplone_sightings FOR ALL
    USING (true)
    WITH CHECK (true);

-- 4. HABILITAR PUBLICACIÓN SUPABASE REALTIME
DO $$
BEGIN
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.notapplone_alerts;
    EXCEPTION WHEN duplicate_object THEN
        NULL;
    END;

    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.notapplone_sightings;
    EXCEPTION WHEN duplicate_object THEN
        NULL;
    END;
END $$;

