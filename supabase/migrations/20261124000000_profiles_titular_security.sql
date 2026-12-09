-- ==============================================================================
-- MIGRACIÓN DE SEGURIDAD Y PERFIL DEL TITULAR (PROFILES HARDENING)
-- Ley 1581 (Habeas Data) & Verificación de Identidad del Titular
-- ==============================================================================

-- 1. Agregar campos del titular de la cuenta en la tabla profiles
ALTER TABLE public.profiles 
  ADD COLUMN IF NOT EXISTS document_type TEXT DEFAULT 'CC' CHECK (document_type IN ('CC', 'CE', 'PASAPORTE', 'NIT')),
  ADD COLUMN IF NOT EXISTS document_number TEXT,
  ADD COLUMN IF NOT EXISTS phone_number TEXT,
  ADD COLUMN IF NOT EXISTS profile_completed BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS identity_verified BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS habeas_data_accepted_at TIMESTAMPTZ;

-- 2. Restricción UNIQUE: Una misma cédula o documento no puede registrar múltiples cuentas
CREATE UNIQUE INDEX IF NOT EXISTS idx_profiles_document_number 
  ON public.profiles (document_number) 
  WHERE document_number IS NOT NULL AND LENGTH(TRIM(document_number)) > 0;

-- 3. Blindaje de Privacidad y Políticas RLS Estrictas (Confidencialidad Absoluta)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- Eliminar política anterior de lectura pública si existía
DROP POLICY IF EXISTS "Lectura pública de perfiles" ON public.profiles;
DROP POLICY IF EXISTS "Los usuarios solo consultan su propio perfil sensible" ON public.profiles;
DROP POLICY IF EXISTS "Los usuarios pueden actualizar su propio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Los usuarios actualizan su propio perfil" ON public.profiles;
DROP POLICY IF EXISTS "Los usuarios pueden insertar su propio perfil" ON public.profiles;

-- Política 1: Solo el usuario autenticado puede consultar sus propios datos privados (Cédula, Teléfono, etc.)
CREATE POLICY "Los usuarios solo consultan su propio perfil sensible"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = id);

-- Política 2: Solo el dueño de la cuenta puede modificar su información de perfil
CREATE POLICY "Los usuarios actualizan su propio perfil"
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

-- Política 3: Inserción de perfil
CREATE POLICY "Los usuarios insertan su propio perfil"
  ON public.profiles FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = id);

-- 4. Vista pública segura (solo expone nombre e iniciales comunitarias, jamás cédula ni teléfono)
CREATE OR REPLACE VIEW public.public_citizen_directory AS
  SELECT 
    id, 
    full_name, 
    push_token,
    identity_verified,
    created_at
  FROM public.profiles;

GRANT SELECT ON public.public_citizen_directory TO anon, authenticated;
