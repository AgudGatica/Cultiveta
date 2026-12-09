import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  reauthenticateWithRedirect,
  signOut,
} from 'firebase/auth';
import { auth, googleProvider, GOOGLE_SIGN_IN_REDIRECT } from '../firebase/config';
import { markGoogleRedirect } from './authService';
import { saveFile, type SaveFileResult } from '../utils/saveFile';
import { authFetch } from './apiClient';
import { localStore } from './localStore';

const OFFLINE_DB_NAME = 'cultiveta_offline_db';

/** Proveedor con el que se inició sesión ('password', 'google.com', ...). */
export function getSignInProvider(): string | null {
  const user = auth.currentUser;
  if (!user) return null;
  return user.providerData[0]?.providerId || null;
}

async function readError(res: Response, fallback: string): Promise<Error & { code?: string }> {
  let message = fallback;
  let code: string | undefined;
  try {
    const body = await res.json();
    if (body?.error) message = body.error;
    code = body?.code;
  } catch {
    // respuesta sin JSON
  }
  const err = new Error(message) as Error & { code?: string };
  err.code = code;
  return err;
}

export const accountService = {
  /**
   * Descarga un JSON con todos los datos de la cuenta. En iPhone puede pedir otro toque ('needs_tap'):
   * `again` lo vuelve a guardar sin pedirlo de nuevo al servidor.
   */
  async exportData(): Promise<{ result: SaveFileResult; again: () => Promise<SaveFileResult> }> {
    const res = await authFetch('/api/account/export');
    if (!res.ok) throw await readError(res, 'No se pudo generar la exportación.');
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const fileName = /filename="([^"]+)"/.exec(disposition)?.[1] || 'cultiveta-export.json';
    const result = await saveFile(blob, fileName);
    return { result, again: () => saveFile(blob, fileName) };
  },

  /**
   * Borra la cuenta y todos sus datos. Antes reautentica (contraseña o Google) porque el
   * servidor exige un inicio de sesión de los últimos 5 minutos.
   */
  async deleteAccount(password?: string): Promise<void> {
    const user = auth.currentUser;
    if (!user) throw new Error('No hay una sesión activa.');

    if (getSignInProvider() === 'password') {
      if (!user.email || !password) throw new Error('Ingresá tu contraseña para confirmar.');
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
    } else if (GOOGLE_SIGN_IN_REDIRECT) {
      // App instalada del iPhone: se confirma en Google y, al volver, se termina de borrar (finishDeleteAfterGoogle)
      markGoogleRedirect('delete');
      await reauthenticateWithRedirect(user, googleProvider);
      return;
    } else {
      await reauthenticateWithPopup(user, googleProvider);
    }
    await this.deleteNow();
  },

  /** Se volvió de confirmar con Google (app instalada del iPhone): ahora sí se borra. */
  async finishDeleteAfterGoogle(): Promise<void> {
    if (!auth.currentUser) throw new Error('No hay una sesión activa.');
    await this.deleteNow();
  },

  /** Borra en el servidor (pide un inicio de sesión de los últimos 5 minutos) y limpia este dispositivo. */
  async deleteNow(): Promise<void> {
    const user = auth.currentUser;
    if (!user) throw new Error('No hay una sesión activa.');
    const uid = user.uid;
    // Token nuevo con la hora de inicio de sesión actualizada
    await user.getIdToken(true);

    const res = await authFetch('/api/account/delete', { method: 'POST' });
    if (!res.ok) throw await readError(res, 'No se pudo eliminar la cuenta.');

    this.clearLocalData(uid);
    await signOut(auth).catch(() => {});
  },

  /** Borra los datos guardados en este dispositivo para esa cuenta. */
  clearLocalData(uid: string): void {
    localStore.clearUserData(uid);
    try {
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith('cultiveta_') && (key.includes(uid) || key === 'cultiveta_last_user_id')) {
          keys.push(key);
        }
      }
      keys.forEach((k) => localStorage.removeItem(k));
    } catch {
      // almacenamiento no disponible
    }
    try {
      // Cola offline de fotos pendientes de este dispositivo
      indexedDB.deleteDatabase(OFFLINE_DB_NAME);
    } catch {
      // IndexedDB no disponible
    }
  },
};
