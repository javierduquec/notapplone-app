import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '@/lib/supabase';

const AUTH_STORAGE_KEY = '@notapplone_auth_state_v1';

export type UserRole = 'citizen' | 'admin';
export type DocumentType = 'CC' | 'CE' | 'PASAPORTE' | 'NIT';

export interface UserRatingReview {
  id: string;
  fromUserId: string;
  fromUserName: string;
  alertTitle: string;
  stars: number; // 1 to 5
  feedbackTag?: string;
  date: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar: string;
  badge: string;
  phone?: string;
  joinedDate: string;
  location?: string;
  rating: number; // Promedio de 1.0 a 5.0
  ratingCount: number; // Total de calificaciones recibidas
  communityHelpsCount: number; // Total de avistamientos útiles aportados
  badges: string[];
  reviews?: UserRatingReview[];

  // 🛡️ Datos del Titular y Control de Perfil (Ley 1581)
  documentType?: DocumentType;
  documentNumber?: string;
  profileCompleted?: boolean;
  identityVerified?: boolean;
  habeasDataAcceptedAt?: string;
}

export const COMMUNITY_USERS: UserProfile[] = [
  {
    id: 'usr-101',
    name: 'Carlos Mendoza',
    email: 'carlos@comunidad.org',
    role: 'citizen',
    avatar: '👤',
    badge: 'Dueño de Mazda 3 & Max (Afectado)',
    phone: '+57 310 555 1234',
    joinedDate: '10 Oct 2026',
    location: 'Sector Central / Parque Simón Bolívar',
    profileCompleted: true,
    documentType: 'CC',
    documentNumber: '1018273645',
    identityVerified: true,
    rating: 5.0,
    ratingCount: 12,
    communityHelpsCount: 8,
    badges: ['Vecino Verificado', 'Dueño Responsable', 'Centinela'],
    reviews: [
      {
        id: 'rev-1',
        fromUserId: 'usr-102',
        fromUserName: 'Valeria Gómez',
        alertTitle: 'Bicicleta Scott Aspect',
        stars: 5,
        feedbackTag: '⚡ Aviso oportuno',
        date: '14 Oct 2026',
      },
      {
        id: 'rev-2',
        fromUserId: 'usr-103',
        fromUserName: 'Esteban Rocha',
        alertTitle: 'Mochila extraviada en ciclorruta',
        stars: 5,
        feedbackTag: '🤝 Solidaridad vecinal',
        date: '18 Oct 2026',
      },
    ],
  },
  {
    id: 'usr-102',
    name: 'Valeria Gómez',
    email: 'valeria@gmail.com',
    role: 'citizen',
    avatar: '👩',
    badge: 'Vecina Solidaria (Testigo Estrella)',
    phone: '+57 312 888 4433',
    joinedDate: '12 Oct 2026',
    location: 'Sector Norte / Av. Principal',
    rating: 4.9,
    ratingCount: 28,
    communityHelpsCount: 22,
    badges: ['Testigo de Confianza', 'Top Contribuidora', 'Ojo de Águila'],
    reviews: [
      {
        id: 'rev-3',
        fromUserId: 'usr-101',
        fromUserName: 'Carlos Mendoza',
        alertTitle: 'Mazda 3 Grand Touring',
        stars: 5,
        feedbackTag: '📸 Foto nítida y decisiva',
        date: '21 Oct 2026',
      },
      {
        id: 'rev-4',
        fromUserId: 'usr-106',
        fromUserName: 'Diana Ramírez',
        alertTitle: 'Abuelo Alberto Ramírez',
        stars: 5,
        feedbackTag: '🎯 Ubicación exacta',
        date: '19 Oct 2026',
      },
    ],
  },
  {
    id: 'usr-103',
    name: 'Esteban Rocha',
    email: 'esteban@yahoo.com',
    role: 'citizen',
    avatar: '🚴',
    badge: 'Ciclista Urbano & Patrulla Móvil',
    phone: '+57 315 222 9988',
    joinedDate: '13 Oct 2026',
    location: 'Ciclorruta Calle 80',
    rating: 4.8,
    ratingCount: 16,
    communityHelpsCount: 14,
    badges: ['Patrulla Rápida', 'Movilidad Segura'],
    reviews: [
      {
        id: 'rev-5',
        fromUserId: 'usr-104',
        fromUserName: 'Lucía Santos',
        alertTitle: 'Monopatín Xiaomi',
        stars: 5,
        feedbackTag: '⚡ Aviso oportuno',
        date: '16 Oct 2026',
      },
    ],
  },
  {
    id: 'usr-104',
    name: 'Lucía Santos',
    email: 'lucia@gmail.com',
    role: 'citizen',
    avatar: '🛴',
    badge: 'Movilidad Eléctrica Vecinal',
    phone: '+57 318 444 7766',
    joinedDate: '15 Oct 2026',
    location: 'Zona Rosa',
    rating: 4.7,
    ratingCount: 10,
    communityHelpsCount: 7,
    badges: ['Vecina Solidaria', 'Conectada'],
  },
  {
    id: 'usr-105',
    name: 'Mauricio Delgado',
    email: 'mauricio@central.com',
    role: 'citizen',
    avatar: '🏪',
    badge: 'Comerciante Afiliado Seguro',
    phone: '+57 310 555 4321',
    joinedDate: '18 Oct 2026',
    location: 'Carrera 15 # 85-30',
    rating: 4.9,
    ratingCount: 14,
    communityHelpsCount: 9,
    badges: ['Punto Seguro', 'Cámaras Afiliadas'],
  },
  {
    id: 'usr-106',
    name: 'Diana Ramírez',
    email: 'diana@familia.org',
    role: 'citizen',
    avatar: '👵',
    badge: 'Red Familiar Protegida',
    phone: '+57 320 777 3322',
    joinedDate: '19 Oct 2026',
    location: 'Barrio El Poblado',
    rating: 5.0,
    ratingCount: 6,
    communityHelpsCount: 4,
    badges: ['Familia Protegida'],
  },
  {
    id: 'usr-107',
    name: 'Transportes TransAndina',
    email: 'operaciones@transandina.com',
    role: 'citizen',
    avatar: '🚛',
    badge: 'Transporte de Carga Pesada',
    phone: '+57 300 111 5566',
    joinedDate: '20 Oct 2026',
    location: 'Terminal de Carga Occidental',
    rating: 4.6,
    ratingCount: 8,
    communityHelpsCount: 5,
    badges: ['Flota Conectada'],
  },
  {
    id: 'admin-001',
    name: 'Central de Monitoreo & Control',
    email: 'admin@app.com',
    role: 'admin',
    avatar: '🛡️',
    badge: 'Administrador Central',
    phone: 'Línea de Mando 123',
    joinedDate: '01 Oct 2026',
    location: 'Centro de Operaciones de Seguridad',
    rating: 5.0,
    ratingCount: 50,
    communityHelpsCount: 120,
    badges: ['Autoridad Oficial', 'Soporte 24/7', 'Control Maestro'],
  },
];

export interface AuthState {
  role: UserRole;
  user: UserProfile;
  isLoggedIn: boolean;
  isGatewayVisible: boolean;
}

type Listener = () => void;
const listeners: Set<Listener> = new Set();

let currentRole: UserRole = 'citizen';
let currentUserId: string = 'usr-101';
let isLoggedIn: boolean = true; // Por defecto logueado para experiencia instantánea
let isGatewayVisible: boolean = false;

// Clon mutable en memoria de los perfiles para reflejar calificaciones en tiempo real
let mutableUsers: UserProfile[] = JSON.parse(JSON.stringify(COMMUNITY_USERS));

let cachedSnapshot: AuthState = {
  role: currentRole,
  user: mutableUsers[0],
  isLoggedIn,
  isGatewayVisible,
};

function updateSnapshot() {
  const user =
    currentRole === 'admin'
      ? mutableUsers.find((u) => u.role === 'admin') || mutableUsers[mutableUsers.length - 1]
      : mutableUsers.find((u) => u.id === currentUserId) || mutableUsers[0];

  cachedSnapshot = {
    role: currentRole,
    user,
    isLoggedIn,
    isGatewayVisible,
  };
}

updateSnapshot();

function persistAuthState() {
  try {
    const customUsers = mutableUsers.filter(
      (u) => !COMMUNITY_USERS.some((demo) => demo.id === u.id) || u.profileCompleted
    );
    AsyncStorage.setItem(
      AUTH_STORAGE_KEY,
      JSON.stringify({
        currentUserId,
        currentRole,
        isLoggedIn,
        customUsers,
      })
    ).catch(() => {});
  } catch {
    // Ignorar errores de almacenamiento
  }
}

function notify() {
  updateSnapshot();
  persistAuthState();
  listeners.forEach((cb) => cb());
}

function mergeProfileFromSupabase(userId: string, dbProfile: Record<string, any>) {
  const idx = mutableUsers.findIndex((u) => u.id === userId);
  if (idx === -1 || !dbProfile) return;

  mutableUsers[idx] = {
    ...mutableUsers[idx],
    name: dbProfile.full_name || mutableUsers[idx].name,
    documentType: (dbProfile.document_type as DocumentType) || mutableUsers[idx].documentType,
    documentNumber: dbProfile.document_number || mutableUsers[idx].documentNumber,
    phone: dbProfile.phone_number || mutableUsers[idx].phone,
    profileCompleted:
      typeof dbProfile.profile_completed === 'boolean'
        ? dbProfile.profile_completed
        : mutableUsers[idx].profileCompleted,
    identityVerified:
      typeof dbProfile.identity_verified === 'boolean'
        ? dbProfile.identity_verified
        : mutableUsers[idx].identityVerified,
    habeasDataAcceptedAt:
      dbProfile.habeas_data_accepted_at || mutableUsers[idx].habeasDataAcceptedAt,
  };
  notify();
}

export const AuthStore = {
  async init(): Promise<void> {
    try {
      const savedRaw = await AsyncStorage.getItem(AUTH_STORAGE_KEY);
      if (savedRaw) {
        const parsed = JSON.parse(savedRaw);
        if (Array.isArray(parsed.customUsers)) {
          for (const cu of parsed.customUsers as UserProfile[]) {
            const existingIdx = mutableUsers.findIndex(
              (u) => u.id === cu.id || (u.email && cu.email && u.email.toLowerCase() === cu.email.toLowerCase())
            );
            if (existingIdx !== -1) {
              mutableUsers[existingIdx] = { ...mutableUsers[existingIdx], ...cu };
            } else {
              mutableUsers.unshift(cu);
            }
          }
        }
        if (parsed.currentUserId) {
          currentUserId = parsed.currentUserId;
        }
        if (parsed.currentRole) {
          currentRole = parsed.currentRole;
        }
        if (typeof parsed.isLoggedIn === 'boolean') {
          isLoggedIn = parsed.isLoggedIn;
        }
        updateSnapshot();
        listeners.forEach((cb) => cb());
      }

      // Verificar sesión real en Supabase y sincronizar tabla profiles
      const { data: sessionData } = await supabase.auth.getSession();
      const supaUser = sessionData?.session?.user;
      if (supaUser?.id) {
        const existingIdx = mutableUsers.findIndex(
          (u) =>
            u.id === supaUser.id ||
            (supaUser.email && u.email.toLowerCase() === supaUser.email.toLowerCase())
        );

        if (existingIdx !== -1) {
          mutableUsers[existingIdx] = {
            ...mutableUsers[existingIdx],
            id: supaUser.id,
          };
          currentUserId = supaUser.id;
        } else {
          const newProfile: UserProfile = {
            id: supaUser.id,
            name:
              supaUser.user_metadata?.full_name ||
              supaUser.user_metadata?.name ||
              supaUser.email?.split('@')[0] ||
              'Ciudadano Verificado',
            email: supaUser.email || '',
            role: 'citizen',
            avatar: supaUser.user_metadata?.avatar_url || '🌐',
            badge: 'Cuenta Verificada',
            joinedDate: 'Hoy',
            rating: 5.0,
            ratingCount: 1,
            communityHelpsCount: 0,
            badges: ['Vecino Verificado', 'Centinela'],
            profileCompleted: false,
            identityVerified: false,
          };
          mutableUsers.unshift(newProfile);
          currentUserId = supaUser.id;
        }
        currentRole = 'citizen';
        isLoggedIn = true;
        updateSnapshot();
        listeners.forEach((cb) => cb());

        const { data: dbProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', supaUser.id)
          .maybeSingle();

        if (dbProfile) {
          mergeProfileFromSupabase(supaUser.id, dbProfile);
        }
      }
    } catch (err) {
      console.warn('[AuthStore.init]:', err);
    }
  },

  getSnapshot(): AuthState {
    return cachedSnapshot;
  },

  getRole(): UserRole {
    return cachedSnapshot.role;
  },

  getCurrentUser(): UserProfile {
    return cachedSnapshot.user;
  },

  isLoggedIn(): boolean {
    return cachedSnapshot.isLoggedIn;
  },

  getAllUsers(): UserProfile[] {
    return mutableUsers.filter((u) => u.role === 'citizen');
  },

  getUserById(id: string): UserProfile | undefined {
    return mutableUsers.find((u) => u.id === id);
  },

  login(userId?: string) {
    isLoggedIn = true;
    if (userId) {
      currentUserId = userId;
      const user = mutableUsers.find((u) => u.id === userId);
      if (user) {
        currentRole = user.role;
      }
    }
    notify();
  },

  async loginWithSocial(
    provider: 'google' | 'apple',
    details?: { supabaseUserId?: string; name?: string; email?: string; avatar?: string }
  ): Promise<UserProfile> {
    const providerName = provider === 'google' ? 'Google' : 'Apple';
    const email =
      details?.email ||
      (provider === 'google'
        ? 'usuario.google@gmail.com'
        : 'usuario.apple@privaterelay.appleid.com');
    const name =
      details?.name ||
      (provider === 'google' ? 'Vecino Verificado Google' : 'Vecino Verificado Apple');
    const avatar = details?.avatar || (provider === 'google' ? '🌐' : '🍎');
    const stableId =
      details?.supabaseUserId ||
      `usr-${provider}-${email.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

    const existingIndex = mutableUsers.findIndex(
      (u) =>
        (details?.supabaseUserId && u.id === details.supabaseUserId) ||
        u.email.toLowerCase() === email.toLowerCase()
    );

    let resolvedUser: UserProfile;

    if (existingIndex !== -1) {
      // Asegurar que conserve el ID estable de Supabase si ya existía localmente
      mutableUsers[existingIndex] = {
        ...mutableUsers[existingIndex],
        id: details?.supabaseUserId || mutableUsers[existingIndex].id,
      };
      currentUserId = mutableUsers[existingIndex].id;
      currentRole = mutableUsers[existingIndex].role;
      resolvedUser = mutableUsers[existingIndex];
    } else {
      resolvedUser = {
        id: stableId,
        name,
        email,
        role: 'citizen',
        avatar,
        badge: `Cuenta Verificada ${providerName}`,
        phone: '',
        joinedDate: 'Hoy',
        location: 'Bogotá / Sector Protegido',
        rating: 5.0,
        ratingCount: 1,
        communityHelpsCount: 0,
        badges: ['Vecino Verificado', `ID ${providerName}`, 'Centinela'],
        profileCompleted: false,
        identityVerified: false,
      };
      mutableUsers.unshift(resolvedUser);
      currentUserId = stableId;
      currentRole = 'citizen';
    }

    isLoggedIn = true;
    isGatewayVisible = false;
    notify();

    // Sincronizar datos del perfil desde Supabase si el usuario ya completó su perfil antes
    if (details?.supabaseUserId) {
      try {
        const { data: dbProfile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', details.supabaseUserId)
          .maybeSingle();

        if (dbProfile) {
          mergeProfileFromSupabase(details.supabaseUserId, dbProfile);
          resolvedUser = cachedSnapshot.user;
        }
      } catch (err) {
        console.warn('[loginWithSocial profile fetch]:', err);
      }
    }

    return resolvedUser;
  },

  isProfileCompleted(): boolean {
    return !!cachedSnapshot.user?.profileCompleted;
  },

  completeProfile(details: {
    documentType: DocumentType;
    documentNumber: string;
    phoneNumber: string;
    fullName?: string;
    habeasDataAccepted: boolean;
  }): UserProfile {
    const userIndex = mutableUsers.findIndex((u) => u.id === currentUserId);
    const nowIso = new Date().toISOString();

    const updatedFields = {
      documentType: details.documentType,
      documentNumber: details.documentNumber.trim(),
      phone: details.phoneNumber.trim(),
      profileCompleted: true,
      habeasDataAcceptedAt: nowIso,
      ...(details.fullName ? { name: details.fullName.trim() } : {}),
    };

    if (userIndex !== -1) {
      mutableUsers[userIndex] = {
        ...mutableUsers[userIndex],
        ...updatedFields,
      };
    }

    notify();

    // Sincronización asíncrona con Supabase profiles (upsert para crear o actualizar)
    try {
      supabase.auth.getUser().then(({ data: { user } }) => {
        if (user?.id) {
          supabase
            .from('profiles')
            .upsert(
              {
                id: user.id,
                document_type: details.documentType,
                document_number: details.documentNumber.trim(),
                phone_number: details.phoneNumber.trim(),
                profile_completed: true,
                habeas_data_accepted_at: nowIso,
                ...(details.fullName ? { full_name: details.fullName.trim() } : {}),
              },
              { onConflict: 'id' }
            )
            .then(({ error }) => {
              if (error) {
                console.warn('[Supabase Profile Sync Error]:', error.message);
              }
            });
        }
      });
    } catch (e) {
      console.warn('[completeProfile sync catch]:', e);
    }

    return cachedSnapshot.user;
  },

  logout() {
    isLoggedIn = false;
    notify();
  },

  switchRole(role: UserRole, userId?: string) {
    currentRole = role;
    if (userId) {
      currentUserId = userId;
    } else if (role === 'admin') {
      currentUserId = 'admin-001';
    } else {
      currentUserId = 'usr-101';
    }
    isLoggedIn = true;
    isGatewayVisible = false;
    notify();
  },

  selectCitizenUser(userId: string) {
    currentRole = 'citizen';
    currentUserId = userId;
    isLoggedIn = true;
    isGatewayVisible = false;
    notify();
  },

  showRoleGateway() {
    isGatewayVisible = true;
    notify();
  },

  closeRoleGateway() {
    isGatewayVisible = false;
    notify();
  },

  /**
   * ⭐ Calificar el aporte ciudadano de un vecino tras cerrar una alerta
   */
  rateUser(
    targetUserId: string,
    stars: number,
    feedbackTag?: string,
    alertTitle?: string
  ): UserProfile | undefined {
    const userIndex = mutableUsers.findIndex((u) => u.id === targetUserId);
    if (userIndex === -1) return undefined;

    const user = mutableUsers[userIndex];
    const cleanStars = Math.max(1, Math.min(5, Math.round(stars)));
    const prevCount = user.ratingCount || 0;
    const prevRating = user.rating || 5.0;

    // Promedio ponderado acumulativo
    const newCount = prevCount + 1;
    const newRating = Number((((prevRating * prevCount) + cleanStars) / newCount).toFixed(1));
    const newHelpsCount = (user.communityHelpsCount || 0) + 1;

    const newReview: UserRatingReview = {
      id: `rev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      fromUserId: cachedSnapshot.user.id,
      fromUserName: cachedSnapshot.user.name,
      alertTitle: alertTitle || 'Alerta de Seguridad Vecinal',
      stars: cleanStars,
      feedbackTag: feedbackTag || '🤝 Aporte verificado',
      date: 'Hoy',
    };

    const updatedReviews = [newReview, ...(user.reviews || [])];

    // Asignación de insignias por mérito cívico
    const currentBadges = new Set(user.badges);
    if (newHelpsCount >= 5) currentBadges.add('Centinela Activo');
    if (newHelpsCount >= 10) currentBadges.add('Testigo de Confianza');
    if (newHelpsCount >= 20) currentBadges.add('Top Contribuidor');
    if (newRating >= 4.9 && newCount >= 10) currentBadges.add('⭐ 5 Estrellas');

    mutableUsers[userIndex] = {
      ...user,
      rating: newRating,
      ratingCount: newCount,
      communityHelpsCount: newHelpsCount,
      badges: Array.from(currentBadges),
      reviews: updatedReviews,
    };

    notify();
    return mutableUsers[userIndex];
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};
