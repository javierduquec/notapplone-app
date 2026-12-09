# 📡 Micro-Puente TCP para SinoTrack ST-905 4G • NOTAPPLONE

Este micro-servicio traduce el protocolo binario/texto crudo TCP (H02) del rastreador satelital magnético **SinoTrack ST-905** y actualiza automáticamente las coordenadas, velocidad y batería en **Supabase**, moviendo el mapa de la app **NOTAPPLONE** en tiempo real mediante WebSockets.

---

## 🚀 1. Cómo Probar el Simulador Localmente (Sin el GPS Físico)

Puedes probar la recepción y decodificación de paquetes ahora mismo en tu computador:

1. Abre una terminal dentro de esta carpeta (`d:\notapplone\notapplone-gps-bridge`):
   ```bash
   npm install
   npm start
   ```
   *Verás que el puente TCP se inicia escuchando en el puerto 5013.*

2. Abre una segunda terminal en la misma carpeta y ejecuta el simulador virtual:
   ```bash
   node simulate-gps.js
   ```
   *Verás cómo el simulador envía coordenadas por la Carrera 15 de Bogotá y el servidor las decodifica al instante a grados decimales.*

---

## ☁️ 2. Cómo Desplegar Gratis en Fly.io con IP Pública

Fly.io permite abrir puertos TCP (como el 5013) con una IPv4 pública sin costo dentro de su capa gratuita:

1. **Instalar la CLI de Fly.io** (en PowerShell):
   ```powershell
   powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"
   ```

2. **Iniciar sesión:**
   ```bash
   fly auth login
   ```

3. **Registrar y Desplegar:**
   Desde la carpeta `notapplone-gps-bridge`:
   ```bash
   fly launch --no-deploy
   fly secrets set SUPABASE_URL="https://ijcxdqnnjasrkpcidvop.supabase.co" SUPABASE_SERVICE_ROLE_KEY="TU_SERVICE_ROLE_KEY_DE_SUPABASE"
   fly deploy
   fly ips allocate-v4 --shared
   fly ips list
   ```
   *Anota la dirección IPv4 pública que te entrega `fly ips list`.*

---

## 📱 3. Configuración por SMS de la SIM Card cuando llegue el GPS

La clave de fábrica del SinoTrack es `0000`.

1. **Desactivar PIN:** Inserta la SIM primero en un celular normal y quítale el PIN. Luego insértala en el GPS.
2. **Configurar APN (según operador):**
   - **Claro:** `8030000 internet.comcel.com.co`
   - **Movistar:** `8030000 internet.movistar.com.co movistar movistar`
   - **Tigo:** `8030000 web.colombiamovil.com.co`
   - **WOM:** `8030000 internet`
3. **Apuntar al servidor:**
   - `8040000 TU_IP_FLY 5013`
4. **Intervalos para ahorro de batería:**
   - En movimiento (20s): `8050000 20`
   - En reposo (30m): `8090000 1800`
   - Activar modo GPRS: `7100000`
   - Diagnóstico de estado: `RCONF`

