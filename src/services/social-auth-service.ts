import { Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as AppleAuthentication from 'expo-apple-authentication';
import { supabase } from '@/lib/supabase';
import { AuthStore, UserProfile } from '@/services/auth-store';

// Completa la sesión si el navegador redirige a la aplicación
WebBrowser.maybeCompleteAuthSession();

export type SocialProvider = 'google' | 'apple';

export interface SocialAuthResult {
  success: boolean;
  user?: UserProfile;
  error?: string;
  isFallback?: boolean;
  needsConfiguration?: boolean;
  provider?: SocialProvider;
}

/**
 * Servicio profesional de Autenticación Social (Google & Apple)
 * Cumple con Apple Human Interface Guidelines y Google Identity Standards.
 */
export async function signInWithSocial(
  provider: SocialProvider
): Promise<SocialAuthResult> {
  const providerLabel = provider === 'google' ? 'Google' : 'Apple';

  try {
    // 0. Sign in with Apple NATIVO en iOS (Apple App Store Guideline 4.8)
    if (provider === 'apple' && Platform.OS === 'ios') {
      const isAvailable = await AppleAuthentication.isAvailableAsync();
      if (!isAvailable) {
        return {
          success: false,
          error: 'Sign in with Apple no está disponible en este dispositivo.',
        };
      }

      try {
        const credential = await AppleAuthentication.signInAsync({
          requestedScopes: [
            AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
            AppleAuthentication.AppleAuthenticationScope.EMAIL,
          ],
        });

        if (!credential.identityToken) {
          return {
            success: false,
            error: 'Apple no devolvió un token de identidad válido.',
          };
        }

        const { data: appleSession, error: appleError } = await supabase.auth.signInWithIdToken({
          provider: 'apple',
          token: credential.identityToken,
        });

        if (appleError || !appleSession?.user) {
          return {
            success: false,
            error: appleError?.message || 'No se pudo validar tu cuenta de Apple.',
          };
        }

        const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
          .filter(Boolean)
          .join(' ')
          .trim();

        const user = await AuthStore.loginWithSocial('apple', {
          supabaseUserId: appleSession.user.id,
          email: appleSession.user.email || credential.email || undefined,
          name:
            fullName ||
            appleSession.user.user_metadata?.full_name ||
            appleSession.user.email?.split('@')[0] ||
            'Usuario Apple',
        });

        return { success: true, user };
      } catch (appleErr: any) {
        if (appleErr?.code === 'ERR_REQUEST_CANCELED') {
          return { success: false, error: 'Inicio de sesión con Apple cancelado.' };
        }
        return {
          success: false,
          error: appleErr?.message || 'Error al iniciar sesión con Apple.',
        };
      }
    }

    const redirectUrl = Linking.createURL('auth/callback');

    // 1. Solicita la URL de autorización OAuth al backend de Supabase
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider,
      options: {
        redirectTo: redirectUrl,
        skipBrowserRedirect: true,
      },
    });

    // 2. Si Supabase devolvió la URL, validamos si el proveedor está habilitado antes de abrir el navegador
    if (!error && data?.url) {
      let isProviderActive = true;
      try {
        const probeResponse = await fetch(data.url, {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });

        if (probeResponse.status === 400) {
          const probeText = await probeResponse.text();
          if (
            probeText.includes('provider is not enabled') ||
            probeText.includes('validation_failed') ||
            probeText.includes('Unsupported provider')
          ) {
            isProviderActive = false;
          }
        }
      } catch {
        // En caso de error de red en el probe, procedemos con cautela
      }

      if (!isProviderActive) {
        // El proveedor no está encendido en Supabase Console
        return {
          success: false,
          needsConfiguration: true,
          provider,
          error: `El proveedor de ${providerLabel} aún no está activado en tu panel de Supabase.`,
        };
      }

      const authResult = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl);

      if (authResult.type === 'success' && authResult.url) {
        // Extrae tokens de la URL de retorno de forma segura
        const urlStr = authResult.url;
        let accessToken: string | null = null;
        let refreshToken: string | null = null;

        const hashPart = urlStr.includes('#') ? urlStr.split('#')[1] : '';
        const queryPart = urlStr.includes('?') ? urlStr.split('?')[1].split('#')[0] : '';
        const paramsString = hashPart || queryPart;

        if (paramsString) {
          const matchAccess = paramsString.match(/access_token=([^&]*)/);
          const matchRefresh = paramsString.match(/refresh_token=([^&]*)/);
          if (matchAccess) accessToken = decodeURIComponent(matchAccess[1]);
          if (matchRefresh) refreshToken = decodeURIComponent(matchRefresh[1]);
        }

        if (accessToken && refreshToken) {
          const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (!sessionError && sessionData?.user) {
            const user = await AuthStore.loginWithSocial(provider, {
              supabaseUserId: sessionData.user.id,
              email: sessionData.user.email,
              name:
                sessionData.user.user_metadata?.full_name ||
                sessionData.user.user_metadata?.name ||
                sessionData.user.email?.split('@')[0],
              avatar: sessionData.user.user_metadata?.avatar_url,
            });

            return { success: true, user };
          }
        }
      } else if (authResult.type === 'cancel' || authResult.type === 'dismiss') {
        return { success: false, error: 'Inicio de sesión cancelado.' };
      }
    }

    // 3. Control de Fallback de Desarrollo vs Producción (Hardening de Seguridad)
    // En producción (__DEV__ === false), NUNCA se debe realizar bypass de autenticación.
    // Solo en entorno de depuración local controlado se permite mock para pruebas de interfaz.
    if (!__DEV__) {
      return {
        success: false,
        error: `No se pudo completar la autenticación con ${providerLabel}. Por favor intenta nuevamente.`,
      };
    }

    // Modo Desarrollo Local únicamente:
    console.warn(`[SocialAuth DEV ONLY] Simulando sesión de ${providerLabel} para pruebas locales.`);
    const fallbackUser = await AuthStore.loginWithSocial(provider, {
      name: provider === 'google' ? 'Usuario de Google (Dev)' : 'Usuario de Apple (Dev)',
      email:
        provider === 'google'
          ? 'usuario.google.dev@notapplone.local'
          : 'usuario.apple.dev@notapplone.local',
    });

    return { success: true, user: fallbackUser, isFallback: true };
  } catch (err: unknown) {
    const errorMsg = err instanceof Error ? err.message : 'Error desconocido al autenticar.';
    console.warn(`[SocialAuth] Error en flujo de ${providerLabel}:`, errorMsg);

    if (!__DEV__) {
      return {
        success: false,
        error: `Error al conectar con ${providerLabel}: ${errorMsg}`,
      };
    }

    const fallbackUser = await AuthStore.loginWithSocial(provider);
    return { success: true, user: fallbackUser, isFallback: true };
  }
}

