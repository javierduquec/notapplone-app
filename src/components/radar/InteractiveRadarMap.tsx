import React, { useRef, useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { AlertItem, UserLocation } from '@/types/radar';

export interface InteractiveRadarMapProps {
  userLocation: UserLocation | null;
  activeAlerts: AlertItem[];
  selectedAlert: AlertItem | null;
  onSelectAlert: (alert: AlertItem | null) => void;
  onMapPress?: (latitude: number, longitude: number) => void;
  centerCoords?: { latitude: number; longitude: number; zoom?: number; timestamp?: number } | null;
}

const WebViewComponent = WebView as unknown as React.ComponentType<any>;

export function InteractiveRadarMap({
  userLocation,
  activeAlerts,
  selectedAlert,
  onSelectAlert,
  onMapPress,
  centerCoords,
}: InteractiveRadarMapProps) {
  const webViewRef = useRef<any>(null);
  const [initialCoords] = useState(() => ({
    lat: centerCoords?.latitude ?? selectedAlert?.latitude ?? userLocation?.latitude ?? 4.6768,
    lng: centerCoords?.longitude ?? selectedAlert?.longitude ?? userLocation?.longitude ?? -74.0482,
    zoom: centerCoords?.zoom ?? (selectedAlert ? 16 : (userLocation ? 15 : 14)),
  }));

  // Memorizamos el HTML para que el WebView de Android NUNCA se recargue cuando llegan nuevas coordenadas GPS
  const htmlContent = useMemo(() => {
    const initialLat = initialCoords.lat;
    const initialLng = initialCoords.lng;
    const initialZoom = initialCoords.zoom;
    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
  <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    html, body, #map { width: 100%; height: 100%; background: #F8FAFC; overflow: hidden; }
    
    /* Pulso amigable de usuario */
    .user-marker {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    .user-dot {
      width: 18px;
      height: 18px;
      background: #0B192C;
      border: 3px solid #38BDF8;
      border-radius: 50%;
      box-shadow: 0 0 16px rgba(56, 189, 248, 0.7);
      animation: pulseUser 2s infinite ease-in-out;
    }
    .user-label {
      background: rgba(255, 255, 255, 0.88);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      color: #0B192C;
      font-size: 10.5px;
      font-weight: 800;
      padding: 4px 10px;
      border-radius: 999px;
      border: 1px solid rgba(255, 255, 255, 0.8);
      margin-top: 4px;
      white-space: nowrap;
      box-shadow: 0 4px 16px rgba(11, 25, 44, 0.08);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    @keyframes pulseUser {
      0% { transform: scale(0.95); box-shadow: 0 0 8px rgba(56, 189, 248, 0.5); }
      50% { transform: scale(1.15); box-shadow: 0 0 22px rgba(56, 189, 248, 0.8); }
      100% { transform: scale(0.95); box-shadow: 0 0 8px rgba(56, 189, 248, 0.5); }
    }

    /* Marcador amigable de alerta con acento ámbar */
    .alert-marker {
      display: flex;
      flex-direction: column;
      align-items: center;
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
    }
    .alert-beacon {
      width: 28px;
      height: 28px;
      background: #FF6500;
      border: 3px solid #FFFFFF;
      border-radius: 50%;
      box-shadow: 0 4px 16px rgba(255, 101, 0, 0.5);
      animation: pulseAlert 1.4s infinite ease-in-out;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      cursor: pointer;
    }
    .alert-label {
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      color: #0B192C;
      font-size: 10.5px;
      font-weight: 800;
      padding: 5px 10px;
      border-radius: 18px;
      border: 1px solid rgba(255, 255, 255, 0.9);
      margin-top: 4px;
      white-space: nowrap;
      box-shadow: 0 8px 24px rgba(11, 25, 44, 0.12);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      cursor: pointer;
    }
    @keyframes pulseAlert {
      0% { transform: scale(0.92); box-shadow: 0 0 10px rgba(255, 101, 0, 0.4); }
      50% { transform: scale(1.18); box-shadow: 0 0 26px rgba(255, 101, 0, 0.7); }
      100% { transform: scale(0.92); box-shadow: 0 0 10px rgba(255, 101, 0, 0.4); }
    }

    /* Marcador de Punto de Robo / Origen */
    .origin-marker {
      display: flex;
      flex-direction: column;
      align-items: center;
      cursor: pointer;
      user-select: none;
      -webkit-user-select: none;
    }
    .origin-beacon {
      width: 24px;
      height: 24px;
      background: #D97706;
      border: 2px solid #FFFFFF;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      box-shadow: 0 4px 14px rgba(217, 119, 6, 0.4);
      cursor: pointer;
    }
    .origin-label {
      background: rgba(255, 255, 255, 0.94);
      backdrop-filter: blur(16px);
      -webkit-backdrop-filter: blur(16px);
      color: #0B192C;
      font-size: 9px;
      font-weight: 800;
      padding: 3px 8px;
      border-radius: 14px;
      border: 1px solid rgba(255, 255, 255, 0.9);
      margin-top: 3px;
      white-space: nowrap;
      text-align: center;
      box-shadow: 0 4px 16px rgba(11, 25, 44, 0.08);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      cursor: pointer;
    }

    .layer-switcher {
      position: absolute;
      bottom: 110px;
      right: 16px;
      z-index: 1000;
      background: rgba(255, 255, 255, 0.85);
      backdrop-filter: blur(20px);
      -webkit-backdrop-filter: blur(20px);
      border: 1px solid rgba(255, 255, 255, 0.7);
      border-radius: 999px;
      padding: 8px 16px;
      color: #0B192C;
      font-size: 12px;
      font-weight: 800;
      cursor: pointer;
      box-shadow: 0 8px 24px rgba(11, 25, 44, 0.1);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
  </style>
</head>
<body>
  <div id="map"></div>
  <button id="layerBtn" class="layer-switcher" onclick="toggleMapLayer()">🛰️ Satélite</button>
  <script>
    var map = L.map('map', {
      zoomControl: false,
      attributionControl: false
    }).setView([${initialLat}, ${initialLng}], ${initialZoom});

    map.on('click', function(e) {
      if (window.ReactNativeWebView && e && e.latlng) {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'MAP_CLICK',
          lat: e.latlng.lat,
          lng: e.latlng.lng
        }));
      }
    });

    // 1. Capa de Calles (OpenStreetMap - Gratuita, sin marca de agua, con todos los nombres de calles)
    var streetLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap'
    }).addTo(map);

    // 2. Capa de Satélite de Alta Definición (ESRI - Gratuita, sin API key)
    var satLayer = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {
      maxZoom: 19,
      attribution: '© Esri'
    });

    var isSatellite = false;
    function toggleMapLayer() {
      var btn = document.getElementById('layerBtn');
      if (!isSatellite) {
        map.removeLayer(streetLayer);
        satLayer.addTo(map);
        btn.innerText = '🗺️ Calles';
        isSatellite = true;
      } else {
        map.removeLayer(satLayer);
        streetLayer.addTo(map);
        btn.innerText = '🛰️ Satélite';
        isSatellite = false;
      }
    }

    var userMarker = null;
    var alertMarkers = {};
    var alertCircles = {};
    var vectorLines = {};
    var originMarkers = {};
    var trajectoryLines = {};

    function notifyNativeSelect(alertId) {
      if (window.ReactNativeWebView && window.ReactNativeWebView.postMessage) {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'SELECT_ALERT', id: alertId }));
      }
    }
    window.notifyNativeSelect = notifyNativeSelect;

    function updateUserLocation(lat, lng) {
      if (!userMarker) {
        var userIcon = L.divIcon({
          className: 'user-marker',
          html: '<div class="user-dot"></div><div class="user-label">📍 TÚ ESTÁS AQUÍ</div>',
          iconSize: [120, 48],
          iconAnchor: [60, 9]
        });
        userMarker = L.marker([lat, lng], { icon: userIcon, zIndexOffset: 1000 }).addTo(map);
      } else {
        userMarker.setLatLng([lat, lng]);
      }
      updateVectorLines();
    }

    function escapeHtml(value) {
      if (value === null || value === undefined) return '';
      return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    }

    function updateAlerts(alertsList, selectedId) {
      // Limpiar anteriores
      Object.keys(alertMarkers).forEach(function(id) {
        map.removeLayer(alertMarkers[id]);
        if (alertCircles[id]) {
          map.removeLayer(alertCircles[id].outer);
          map.removeLayer(alertCircles[id].inner);
        }
      });
      alertMarkers = {};
      alertCircles = {};

      Object.keys(originMarkers).forEach(function(id) {
        map.removeLayer(originMarkers[id]);
      });
      originMarkers = {};

      Object.keys(trajectoryLines).forEach(function(id) {
        map.removeLayer(trajectoryLines[id]);
      });
      trajectoryLines = {};

      alertsList.forEach(function(alert) {
        var emojiMap = { pet: '🐶', vehicle: '🚗', bicycle: '🚲', business: '🏪', person: '👤', truck: '🚛' };
        var emoji = emojiMap[alert.type || alert.assetType] || '📍';
        var safeTitle = escapeHtml(alert.title || '');
        var safeAddress = escapeHtml(alert.address || '');
        var addressHtml = safeAddress
          ? '<div style="font-size:8px;color:#94a3b8;margin-top:2px;max-width:160px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📍 ' + safeAddress + '</div>'
          : '';
        var radiusKm = ((alert.radiusMeters || 1000) / 1000).toFixed(1);
        var radiusHtml = '<div style="font-size:8px;color:#facc15;margin-top:2px;font-weight:900;">📡 Radio: ' + radiusKm + ' km</div>';

        // Si el punto fue reubicado por avistamiento confirmado:
        var relocatedBadge = alert.hasRelocatedBySighting
          ? '<div style="font-size:8px;color:#dc2626;font-weight:900;letter-spacing:0.5px;">🎯 ÚLTIMA UBICACIÓN VISTA</div>'
          : '';
        var gpsBadge = alert.hasGpsDevice
          ? '<div style="font-size:8px;color:#16a34a;font-weight:900;letter-spacing:0.5px;">🛰️ SEÑAL GPS SATELITAL</div>'
          : '';

        var om = null;
        // Si tiene origen previo diferente (trayectoria de robo/escape)
        if (alert.hasRelocatedBySighting && alert.originalLatitude && (alert.originalLatitude !== alert.latitude || alert.originalLongitude !== alert.longitude)) {
          // 1. Marcador del origen del robo (el click se maneja vía Leaflet m.on('click'), sin onclick inline)
          var originIcon = L.divIcon({
            className: 'origin-marker',
            html: '<div style="cursor:pointer;display:flex;flex-direction:column;align-items:center;">' +
                  '<div class="origin-beacon">🚨</div>' +
                  '<div class="origin-label">LUGAR DE LA PÉRDIDA<br><span style="font-size:7px;color:#cbd5e1;">Toca para abrir</span></div>' +
                  '</div>',
            iconSize: [120, 48],
            iconAnchor: [60, 10]
          });
          om = L.marker([alert.originalLatitude, alert.originalLongitude], { icon: originIcon, zIndexOffset: 400 }).addTo(map);
          originMarkers[alert.id] = om;

          // 2. Línea de trayectoria del robo al nuevo punto de partida
          var trajLine = L.polyline([
            [alert.originalLatitude, alert.originalLongitude],
            [alert.latitude, alert.longitude]
          ], {
            color: '#f59e0b',
            weight: 3.5,
            dashArray: '8, 8',
            opacity: 0.95
          }).addTo(map);
          trajectoryLines[alert.id] = trajLine;
        }

        var alertIcon = L.divIcon({
          className: 'alert-marker',
          html: '<div style="cursor:pointer;display:flex;flex-direction:column;align-items:center;">' +
                '<div class="alert-beacon">' + emoji + '</div>' +
                '<div class="alert-label">' + gpsBadge + relocatedBadge + safeTitle + addressHtml + radiusHtml + '</div>' +
                '</div>',
          iconSize: [170, 75],
          iconAnchor: [85, 14]
        });

        var m = L.marker([alert.latitude, alert.longitude], { icon: alertIcon, zIndexOffset: 500 }).addTo(map);
        
        function sendSelectMessage(e) {
          if (e && e.originalEvent && e.originalEvent.stopPropagation) {
            e.originalEvent.stopPropagation();
          }
          notifyNativeSelect(alert.id);
        }

        m.on('click', sendSelectMessage);
        m.on('touchstart', sendSelectMessage);
        alertMarkers[alert.id] = m;

        if (om) {
          om.on('click', sendSelectMessage);
          om.on('touchstart', sendSelectMessage);
        }

        // Círculo rojo de rango SOLO para la alerta que el usuario está mirando/seleccionada (evita círculos montados)
        if (selectedId && alert.id === selectedId) {
          var circleColor = '#ef4444';
          var outerCircle = L.circle([alert.latitude, alert.longitude], {
            radius: alert.radiusMeters || 1000,
            color: circleColor,
            weight: 2,
            opacity: 0.85,
            fillColor: circleColor,
            fillOpacity: 0.16,
            interactive: false
          }).addTo(map);

          // Núcleo térmico
          var innerCircle = L.circle([alert.latitude, alert.longitude], {
            radius: Math.min(250, (alert.radiusMeters || 1000) * 0.25),
            color: '#f87171',
            weight: 1.5,
            opacity: 0.9,
            fillColor: circleColor,
            fillOpacity: 0.35,
            interactive: false
          }).addTo(map);

          alertCircles[alert.id] = { outer: outerCircle, inner: innerCircle };
        }
      });

      updateVectorLines();
    }

    function updateVectorLines() {
      // Limpiar líneas anteriores
      Object.keys(vectorLines).forEach(function(id) {
        map.removeLayer(vectorLines[id]);
      });
      vectorLines = {};

      if (!userMarker) return;
      var userLatLng = userMarker.getLatLng();

      Object.keys(alertMarkers).forEach(function(id) {
        var alertLatLng = alertMarkers[id].getLatLng();
        var line = L.polyline([userLatLng, alertLatLng], {
          color: '#38bdf8',
          weight: 2.5,
          opacity: 0.75,
          dashArray: '6, 8'
        }).addTo(map);
        vectorLines[id] = line;
      });
    }

    function flyToCoords(lat, lng, zoom) {
      if (!map) return;
      map.flyTo([lat, lng], zoom || 16, {
        animate: true,
        duration: 0.5
      });
    }
    window.flyToCoords = flyToCoords;

    // Exponer funciones al puente nativo de Android/iOS
    window.updateUserLocation = updateUserLocation;
    window.updateAlerts = updateAlerts;

    // Escuchar mensajes de React Native (Tanto window como document para máxima compatibilidad con Android WebView)
    function handleNativeMessage(event) {
      try {
        var rawData = event.data;
        if (typeof rawData !== 'string') return;
        var data = JSON.parse(rawData);
        if (data.type === 'UPDATE_USER') {
          updateUserLocation(data.latitude, data.longitude);
        } else if (data.type === 'UPDATE_ALERTS') {
          updateAlerts(data.alerts);
        } else if (data.type === 'FLY_TO') {
          flyToCoords(data.latitude, data.longitude, data.zoom || 16);
        }
      } catch (err) {}
    }

    window.addEventListener('message', handleNativeMessage);
    document.addEventListener('message', handleNativeMessage);
  </script>
</body>
</html>
  `;
  }, [initialCoords]);

  // Actualizar ubicación del usuario en tiempo real sin recargar el WebView (V8 directo para Android)
  useEffect(() => {
    if (userLocation && webViewRef.current) {
      const jsCode = `
        if (typeof window.updateUserLocation === 'function') {
          window.updateUserLocation(${userLocation.latitude}, ${userLocation.longitude});
        }
        true;
      `;
      webViewRef.current.injectJavaScript(jsCode);
    }
  }, [userLocation]);

  // Actualizar alertas, pines GPS y círculo rojo únicamente de la alerta seleccionada
  useEffect(() => {
    if (webViewRef.current) {
      const encoded = encodeURIComponent(JSON.stringify(activeAlerts));
      const encodedSelectedId = selectedAlert?.id ? encodeURIComponent(selectedAlert.id) : '';
      const jsCode = `
        try {
          if (typeof window.updateAlerts === 'function') {
            window.updateAlerts(
              JSON.parse(decodeURIComponent('${encoded}')),
              '${encodedSelectedId}' ? decodeURIComponent('${encodedSelectedId}') : null
            );
          }
        } catch (e) {}
        true;
      `;
      webViewRef.current.injectJavaScript(jsCode);
    }
  }, [activeAlerts, selectedAlert?.id]);

  // Centrar mapa si cambian las coordenadas solicitadas (ejecución directa en V8 para Android)
  useEffect(() => {
    if (centerCoords && webViewRef.current) {
      const targetZoom = centerCoords.zoom || 16;
      const jsCode = `
        if (typeof window.flyToCoords === 'function') {
          window.flyToCoords(${centerCoords.latitude}, ${centerCoords.longitude}, ${targetZoom});
        }
        true;
      `;
      webViewRef.current.injectJavaScript(jsCode);

      const msg = JSON.stringify({
        type: 'FLY_TO',
        latitude: centerCoords.latitude,
        longitude: centerCoords.longitude,
        zoom: targetZoom,
      });
      webViewRef.current.postMessage(msg);
    }
  }, [centerCoords]);

  const handleMessage = (event: any) => {
    try {
      const rawData = event.nativeEvent.data;
      if (!rawData) return;
      const data = JSON.parse(rawData);
      if (data.type === 'SELECT_ALERT') {
        const found = activeAlerts.find((a) => a.id === data.id);
        if (found) {
          onSelectAlert(found);
        }
      } else if (data.type === 'MAP_CLICK' && typeof data.lat === 'number' && typeof data.lng === 'number') {
        onMapPress?.(data.lat, data.lng);
      }
    } catch {
      // Ignorar mensajes mal formateados
    }
  };

  return (
    <View style={styles.container}>
      <WebViewComponent
        ref={webViewRef}
        originWhitelist={['*']}
        source={{ html: htmlContent }}
        style={styles.webView}
        javaScriptEnabled
        domStorageEnabled
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        onMessage={handleMessage}
        onLoadEnd={() => {
          if (!webViewRef.current) return;
          if (userLocation) {
            webViewRef.current.injectJavaScript(`
              if (typeof window.updateUserLocation === 'function') {
                window.updateUserLocation(${userLocation.latitude}, ${userLocation.longitude});
              }
              true;
            `);
          }
          if (activeAlerts.length > 0) {
            const encoded = encodeURIComponent(JSON.stringify(activeAlerts));
            const encodedSelectedId = selectedAlert?.id ? encodeURIComponent(selectedAlert.id) : '';
            webViewRef.current.injectJavaScript(`
              try {
                if (typeof window.updateAlerts === 'function') {
                  window.updateAlerts(
                    JSON.parse(decodeURIComponent('${encoded}')),
                    '${encodedSelectedId}' ? decodeURIComponent('${encodedSelectedId}') : null
                  );
                }
              } catch (e) {}
              true;
            `);
          }
          if (centerCoords) {
            const targetZoom = centerCoords.zoom || 16;
            const js = `
              if (typeof window.flyToCoords === 'function') {
                window.flyToCoords(${centerCoords.latitude}, ${centerCoords.longitude}, ${targetZoom});
              }
              true;
            `;
            webViewRef.current.injectJavaScript(js);
          }
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#F8FAFC',
  },
  webView: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: '#F8FAFC',
  },
});
