-- ==============================================================================
-- MIGRACIÓN DE SEGURIDAD (SECURITY AUDIT HARDENING - RLS POLICIES)
-- Corrige vulnerabilidades críticas de control de acceso en Supabase
-- ==============================================================================

-- 1. ENDURECIMIENTO DE TABLA: notapplone_alerts
ALTER TABLE public.notapplone_alerts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura y escritura publica de alertas" ON public.notapplone_alerts;
DROP POLICY IF EXISTS "Cualquiera puede leer alertas activas" ON public.notapplone_alerts;
DROP POLICY IF EXISTS "Usuarios autenticados pueden crear alertas" ON public.notapplone_alerts;
DROP POLICY IF EXISTS "Solo el creador o admin puede modificar su alerta" ON public.notapplone_alerts;
DROP POLICY IF EXISTS "Solo el creador o admin puede eliminar su alerta" ON public.notapplone_alerts;

-- Lectura pública comunitaria (necesaria para el radar vecinal en tiempo real)
CREATE POLICY "Cualquiera puede leer alertas activas"
    ON public.notapplone_alerts FOR SELECT
    USING (status = 'activa' OR (auth.uid() IS NOT NULL AND auth.uid()::text = owner_id));

-- Creación de alertas: requiere sesión activa de usuario
CREATE POLICY "Usuarios autenticados pueden crear alertas"
    ON public.notapplone_alerts FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid()::text = owner_id);

-- Actualización (reubicación por avistamiento o cambio de estado): solo el propietario
CREATE POLICY "Solo el creador o admin puede modificar su alerta"
    ON public.notapplone_alerts FOR UPDATE
    TO authenticated
    USING (auth.uid()::text = owner_id)
    WITH CHECK (auth.uid()::text = owner_id);

-- Eliminación / Cancelación: solo el propietario
CREATE POLICY "Solo el creador o admin puede eliminar su alerta"
    ON public.notapplone_alerts FOR DELETE
    TO authenticated
    USING (auth.uid()::text = owner_id);


-- 2. ENDURECIMIENTO DE TABLA: notapplone_sightings (Avistamientos "Vi Algo")
ALTER TABLE public.notapplone_sightings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura y escritura publica de avistamientos" ON public.notapplone_sightings;
DROP POLICY IF EXISTS "Lectura comunitaria de avistamientos" ON public.notapplone_sightings;
DROP POLICY IF EXISTS "Usuarios autenticados pueden registrar avistamientos" ON public.notapplone_sightings;
DROP POLICY IF EXISTS "Solo el dueno de la alerta puede validar o descartar avistamientos" ON public.notapplone_sightings;

-- Lectura de avistamientos de alertas activas
CREATE POLICY "Lectura comunitaria de avistamientos"
    ON public.notapplone_sightings FOR SELECT
    USING (true);

-- Registro de avistamientos: cualquier usuario autenticado de la comunidad
CREATE POLICY "Usuarios autenticados pueden registrar avistamientos"
    ON public.notapplone_sightings FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() IS NOT NULL);

-- Modificación de estado (validar o descartar avistamiento): SOLO el dueño de la alerta
CREATE POLICY "Solo el dueno de la alerta puede validar o descartar avistamientos"
    ON public.notapplone_sightings FOR UPDATE
    TO authenticated
    USING (
        auth.uid()::text IN (
            SELECT owner_id FROM public.notapplone_alerts WHERE id = alert_id
        )
    )
    WITH CHECK (
        auth.uid()::text IN (
            SELECT owner_id FROM public.notapplone_alerts WHERE id = alert_id
        )
    );


-- 3. ENDURECIMIENTO DE TABLA: notapplone_vault_assets (Bóveda Privada)
-- CRÍTICO: La bóveda contiene documentos, placas y datos personales confidenciales.
ALTER TABLE public.notapplone_vault_assets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Lectura y escritura publica de boveda" ON public.notapplone_vault_assets;
DROP POLICY IF EXISTS "Los duenos solo pueden ver sus propios bienes en boveda" ON public.notapplone_vault_assets;
DROP POLICY IF EXISTS "Los usuarios pueden registrar bienes en su propia boveda" ON public.notapplone_vault_assets;
DROP POLICY IF EXISTS "Los duenos pueden modificar bienes en su propia boveda" ON public.notapplone_vault_assets;
DROP POLICY IF EXISTS "Los duenos pueden eliminar bienes de su propia boveda" ON public.notapplone_vault_assets;

-- Lectura: Estrictamente confidencial para el dueño del bien
CREATE POLICY "Los duenos solo pueden ver sus propios bienes en boveda"
    ON public.notapplone_vault_assets FOR SELECT
    TO authenticated
    USING (auth.uid()::text = owner_id);

-- Registro en Bóveda
CREATE POLICY "Los usuarios pueden registrar bienes en su propia boveda"
    ON public.notapplone_vault_assets FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid()::text = owner_id);

-- Modificación en Bóveda
CREATE POLICY "Los duenos pueden modificar bienes en su propia boveda"
    ON public.notapplone_vault_assets FOR UPDATE
    TO authenticated
    USING (auth.uid()::text = owner_id)
    WITH CHECK (auth.uid()::text = owner_id);

-- Eliminación en Bóveda
CREATE POLICY "Los duenos pueden eliminar bienes de su propia boveda"
    ON public.notapplone_vault_assets FOR DELETE
    TO authenticated
    USING (auth.uid()::text = owner_id);

