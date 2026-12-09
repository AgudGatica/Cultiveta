import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  signInWithCustomToken,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  User,
  updateProfile,
  GoogleAuthProvider
} from 'firebase/auth';
import { doc, setDoc, getDoc, updateDoc } from 'firebase/firestore';
import { auth, googleProvider, calendarGoogleProvider, db, GOOGLE_SIGN_IN_REDIRECT } from '../firebase/config';
import { UserProfile } from '../types';
import { cleanFirestoreData } from '../utils/firestoreUtils';

let cachedAccessToken: string | null = null;
const authListeners: ((user: User | null) => void)[] = [];

/** Para qué se fue a Google por redirección (app instalada del iPhone): se lee al volver. */
export type GoogleRedirectPurpose = 'login' | 'calendar' | 'delete';
const REDIRECT_KEY = 'cultiveta_google_redirect';
const REDIRECT_MAX_AGE_MS = 15 * 60 * 1000;

export function markGoogleRedirect(purpose: GoogleRedirectPurpose): void {
  try {
    localStorage.setItem(REDIRECT_KEY, JSON.stringify({ purpose, at: Date.now() }));
  } catch {
    /* sin almacenamiento: al volver se toma como inicio de sesión */
  }
}

function takeGoogleRedirect(): GoogleRedirectPurpose | null {
  try {
    const raw = localStorage.getItem(REDIRECT_KEY);
    localStorage.removeItem(REDIRECT_KEY);
    if (!raw) return null;
    const { purpose, at } = JSON.parse(raw) as { purpose?: string; at?: number };
    if (!at || Date.now() - at > REDIRECT_MAX_AGE_MS) return null;
    return purpose === 'calendar' || purpose === 'delete' || purpose === 'login' ? purpose : null;
  } catch {
    return null;
  }
}

export interface LegacyLocalUserData {
  uid: string;
  email: string | null;
  displayName: string | null;
  profile?: UserProfile | null;
  timestamp: string;
}

export const authService = {
  async getIdToken(): Promise<string | null> {
    if (!auth.currentUser) return null;
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  },

  getAccessToken(): string | null {
    return cachedAccessToken;
  },

  setAccessToken(token: string | null) {
    cachedAccessToken = token;
  },

  hasCalendarAccess(): boolean {
    return !!cachedAccessToken;
  },

  notifyListeners(user: User | null) {
    authListeners.forEach((cb) => cb(user));
  },

  /**
   * Suscribe a los cambios reales de Firebase Auth sin generar usuarios ficticios
   */
  onAuthStateChanged(callback: (user: User | null) => void) {
    authListeners.push(callback);

    const unsubFirebase = onAuthStateChanged(auth, (user) => {
      if (!user) {
        cachedAccessToken = null;
        callback(null);
      } else {
        if (typeof window !== 'undefined') {
          localStorage.setItem('cultiveta_last_user_id', user.uid);
        }
        callback(user);
      }
    });

    return () => {
      const idx = authListeners.indexOf(callback);
      if (idx !== -1) authListeners.splice(idx, 1);
      unsubFirebase();
    };
  },

  onStateChanged(callback: (user: User | null) => void) {
    return this.onAuthStateChanged(callback);
  },

  /** En la app instalada del iPhone se entra con Google yendo y volviendo (sin ventana emergente). */
  usesGoogleRedirect(): boolean {
    return GOOGLE_SIGN_IN_REDIRECT;
  },

  /**
   * Al abrir la app: si se volvió de Google (app instalada del iPhone), termina lo que se estaba haciendo.
   * Devuelve para qué se había ido, o null si no se volvía de Google.
   */
  async completeGoogleRedirect(): Promise<{ purpose: GoogleRedirectPurpose; user: User } | null> {
    if (!GOOGLE_SIGN_IN_REDIRECT) return null;
    const purpose = takeGoogleRedirect();
    const result = await getRedirectResult(auth);
    if (!result) return null;
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (credential?.accessToken) cachedAccessToken = credential.accessToken;
    const user = result.user;
    if (typeof window !== 'undefined') localStorage.setItem('cultiveta_last_user_id', user.uid);
    if (purpose !== 'delete') await this.syncUserProfile(user);
    return { purpose: purpose || 'login', user };
  },

  async loginWithGoogle(): Promise<{ user: User; accessToken: string | null }> {
    if (GOOGLE_SIGN_IN_REDIRECT) {
      markGoogleRedirect('login');
      return signInWithRedirect(auth, googleProvider);
    }
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      cachedAccessToken = credential?.accessToken || null;
      const user = result.user;
      if (typeof window !== 'undefined') {
        localStorage.setItem('cultiveta_last_user_id', user.uid);
      }
      await this.syncUserProfile(user);
      return { user, accessToken: cachedAccessToken };
    } catch (err: unknown) {
      console.warn('Google signInWithPopup error:', err);
      throw err;
    }
  },

  async connectGoogleCalendar(): Promise<string> {
    if (GOOGLE_SIGN_IN_REDIRECT) {
      // vuelve a esta misma pantalla con el permiso del calendario (ver completeGoogleRedirect)
      markGoogleRedirect('calendar');
      return signInWithRedirect(auth, calendarGoogleProvider);
    }
    const result = await signInWithPopup(auth, calendarGoogleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('No se pudo obtener el token de acceso para Google Calendar.');
    }
    cachedAccessToken = credential.accessToken;
    return cachedAccessToken;
  },

  async registerWithEmail(email: string, pass: string, name: string): Promise<User> {
    const cred = await createUserWithEmailAndPassword(auth, email, pass);
    const user = cred.user;
    if (typeof window !== 'undefined') {
      localStorage.setItem('cultiveta_last_user_id', user.uid);
    }
    if (name) {
      await updateProfile(user, { displayName: name });
    }
    await this.syncUserProfile(user, name);
    return user;
  },

  async loginWithEmail(email: string, pass: string): Promise<User> {
    const cred = await signInWithEmailAndPassword(auth, email, pass);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cultiveta_last_user_id', cred.user.uid);
    }
    await this.syncUserProfile(cred.user);
    return cred.user;
  },

  /**
   * Ingreso como invitado explícito utilizando autenticación anónima nativa de Firebase.
   * No utiliza credenciales compartidas ni inventa usuarios locales fingidos.
   */
  async loginAsDemoGuest(): Promise<User> {
    const cred = await signInAnonymously(auth);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cultiveta_last_user_id', cred.user.uid);
    }
    await this.syncUserProfile(cred.user, 'Cultivador Invitado');
    return cred.user;
  },

  /**
   * Autenticación segura mediante token personalizado (Custom Token) emitido por Firebase Admin.
   * Utilizado para entornos de prueba y sesiones autenticadas directas.
   */
  async loginWithCustomToken(token: string): Promise<User> {
    const cred = await signInWithCustomToken(auth, token);
    if (typeof window !== 'undefined') {
      localStorage.setItem('cultiveta_last_user_id', cred.user.uid);
    }
    await this.syncUserProfile(cred.user, 'Cultivador E2E');
    return cred.user;
  },

  async logout(): Promise<void> {
    cachedAccessToken = null;
    this.notifyListeners(null);
    await signOut(auth);
  },

  async signOutUser(): Promise<void> {
    await this.logout();
  },

  async resetPassword(email: string): Promise<void> {
    await sendPasswordResetEmail(auth, email);
  },

  /**
   * Verifica si existen datos de usuarios locales anteriores en el dispositivo
   * para permitir su recuperación o exportación sin borrarlos (FASE 1).
   */
  hasLegacyLocalData(): boolean {
    if (typeof window === 'undefined') return false;
    return !!localStorage.getItem('cultiveta_local_user');
  },

  /**
   * Exporta datos de usuario local legado a un objeto seguro para su descarga o migración.
   */
  exportLegacyLocalData(): LegacyLocalUserData | null {
    if (typeof window === 'undefined') return null;
    try {
      const raw = localStorage.getItem('cultiveta_local_user');
      if (!raw) return null;
      const data = JSON.parse(raw);
      const profileRaw = localStorage.getItem(`cultiveta_profile_${data.uid}`);
      const profile = profileRaw ? JSON.parse(profileRaw) : null;
      return {
        uid: data.uid,
        email: data.email || null,
        displayName: data.displayName || null,
        profile,
        timestamp: new Date().toISOString(),
      };
    } catch {
      return null;
    }
  },

  async syncUserProfile(user: User, customName?: string): Promise<UserProfile> {
    const fallbackProfile: UserProfile = {
      uid: user.uid,
      email: user.email,
      displayName: customName || user.displayName || user.email?.split('@')[0] || 'Cultivador',
      photoURL: user.photoURL,
      createdAt: new Date().toISOString(),
      role: 'user',
      isCreator: false,
      preferences: {
        advancedMode: false,
        tempUnit: 'C',
        volumeUnit: 'L',
        alertTypes: {
          climateAlerts: true,
          wateringAlerts: true,
          calendarReminders: true,
          soundEnabled: true,
        },
      },
    };

    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(`cultiveta_profile_${user.uid}`);
      if (!stored) {
        localStorage.setItem(`cultiveta_profile_${user.uid}`, JSON.stringify(fallbackProfile));
      }
    }

    try {
      const userRef = doc(db, 'users', user.uid);
      const snap = await getDoc(userRef);

      if (!snap.exists()) {
        await setDoc(userRef, cleanFirestoreData(fallbackProfile)).catch(() => {});
        return fallbackProfile;
      } else {
        const cloudData = snap.data() as UserProfile;
        if (typeof window !== 'undefined') {
          localStorage.setItem(`cultiveta_profile_${user.uid}`, JSON.stringify(cloudData));
        }
        return cloudData;
      }
    } catch (err) {
      console.warn('Could not sync user profile to Firestore (using local fallback):', err);
      return fallbackProfile;
    }
  },

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(`cultiveta_profile_${uid}`);
      if (stored) {
        try {
          return JSON.parse(stored) as UserProfile;
        } catch {
          // invalid json
        }
      }
    }
    try {
      const userRef = doc(db, 'users', uid);
      const snap = await getDoc(userRef);
      return snap.exists() ? (snap.data() as UserProfile) : null;
    } catch (err) {
      console.warn('Could not get user profile from Firestore:', err);
      return null;
    }
  },

  async updateUserPreferences(uid: string, preferences: Partial<UserProfile['preferences']>): Promise<void> {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem(`cultiveta_profile_${uid}`);
      if (stored) {
        try {
          const current = JSON.parse(stored) as UserProfile;
          current.preferences = { ...current.preferences, ...preferences };
          localStorage.setItem(`cultiveta_profile_${uid}`, JSON.stringify(current));
        } catch {
          // ignore
        }
      }
    }
    try {
      const userRef = doc(db, 'users', uid);
      await updateDoc(userRef, { preferences }).catch(() => {});
    } catch (err) {
      console.warn('Could not update preferences in Firestore:', err);
    }
  },

  // El borrado de cuenta vive en accountService.deleteAccount (borra todos los datos en el servidor).
};

if (typeof window !== 'undefined') {
  (window as any).__cultivetaAuth = authService;
}
