-- ==============================================================================
-- MIGRACIÓN: SOPORTE PARA DISPOSITIVOS GPS FÍSICOS SINOTRACK ST-905 4G
-- Permite vincular un GPS magnético opcional a vehículos, mascotas o cargas
-- actualizando coordenadas en tiempo real a través del micro-puente TCP.
-- ==============================================================================

-- 1. AGREGAR COLUMNAS GPS A LA TABLA DE ALERTAS (notapplone_alerts)
ALTER TABLE public.notapplone_alerts ADD COLUMN IF NOT EXISTS has_gps_device BOOLEAN DEFAULT FALSE;
ALTER TABLE public.notapplone_alerts ADD COLUMN IF NOT EXISTS gps_imei TEXT;
ALTER TABLE public.notapplone_alerts ADD COLUMN IF NOT EXISTS gps_model TEXT DEFAULT 'SinoTrack ST-905';
ALTER TABLE public.notapplone_alerts ADD COLUMN IF NOT EXISTS gps_velocidad DOUBLE PRECISION DEFAULT 0;
ALTER TABLE public.notapplone_alerts ADD COLUMN IF NOT EXISTS gps_bateria INT DEFAULT 100;
ALTER TABLE public.notapplone_alerts ADD COLUMN IF NOT EXISTS gps_conectado BOOLEAN DEFAULT FALSE;
ALTER TABLE public.notapplone_alerts ADD COLUMN IF NOT EXISTS gps_ultimo_reporte TIMESTAMPTZ;

-- Índice para búsquedas veloces por IMEI desde el micro-puente TCP
CREATE INDEX IF NOT EXISTS idx_alerts_gps_imei ON public.notapplone_alerts (gps_imei);

-- 2. TABLA PARA PERTENENCIAS REGISTRADAS EN LA BÓVEDA CON GPS (notapplone_vault_assets)
CREATE TABLE IF NOT EXISTS public.notapplone_vault_assets (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    owner_name TEXT,
    owner_email TEXT,
    type TEXT NOT NULL,
    identifier TEXT NOT NULL,
    color TEXT,
    brand_or_breed TEXT,
    features TEXT,
    photo_uri TEXT,
    document_uri TEXT,
    status TEXT DEFAULT 'verified',
    created_at TEXT,
    
    -- Campos GPS SinoTrack (Opcionales)
    has_gps_device BOOLEAN DEFAULT FALSE,
    gps_imei TEXT,
    gps_model TEXT DEFAULT 'SinoTrack ST-905',
    gps_lat DOUBLE PRECISION,
    gps_lng DOUBLE PRECISION,
    gps_velocidad DOUBLE PRECISION DEFAULT 0,
    gps_bateria INT DEFAULT 100,
    gps_conectado BOOLEAN DEFAULT FALSE,
    gps_ultimo_reporte TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_vault_gps_imei ON public.notapplone_vault_assets (gps_imei);

-- 3. POLÍTICAS RLS (Row Level Security)
ALTER TABLE public.notapplone_vault_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura y escritura publica de boveda" ON public.notapplone_vault_assets;
CREATE POLICY "Lectura y escritura publica de boveda"
    ON public.notapplone_vault_assets FOR ALL
    USING (true)
    WITH CHECK (true);

-- 4. PUBLICACIÓN EN SUPABASE REALTIME
DO $$
BEGIN
    BEGIN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.notapplone_vault_assets;
    EXCEPTION WHEN duplicate_object THEN
        NULL;
    END;
END $$;

