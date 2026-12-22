/**
 * Avisos al celular, del lado de la app: anotar este celular (Web Push), darlo de baja, las preferencias y el
 * aviso de prueba. Los manda el servidor (src/server/push/pushService.ts) aunque la app esté cerrada.
 *
 * iPhone: el push solo funciona con Cultiveta agregada a la pantalla de inicio (iOS 16.4+) y abierta desde ahí.
 */
import { authFetch } from './apiClient';
import { isIOS, isStandalone } from '../utils/platform';

export { isIOS, isStandalone };

export interface PushSettings {
  resumen: boolean;
  summaryHour: number;
  semana: boolean;
  clima: boolean;
  equipos: boolean;
  comunidad: boolean;
}

export interface PushStatus {
  /** El servidor tiene las claves para mandar avisos. */
  configured: boolean;
  /** Este celular está anotado. */
  subscribed: boolean;
  /** Celulares anotados ("Android", "iPhone"…). */
  devices: string[];
  settings: PushSettings;
  publicKey: string | null;
}

/** Qué se puede hacer en este navegador. */
export type PushSupport = 'ok' | 'ios_needs_install' | 'unsupported' | 'denied';

const PROMPT_DISMISSED_KEY = 'cultiveta_push_prompt_dismissed';

export function pushSupport(): PushSupport {
  if (typeof window === 'undefined') return 'unsupported';
  const capable = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  if (isIOS() && !isStandalone()) return 'ios_needs_install';
  if (!capable) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  return 'ok';
}

function keyBytes(base64url: string): Uint8Array {
  const pad = '='.repeat((4 - (base64url.length % 4)) % 4);
  const raw = atob((base64url + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function registration(): Promise<ServiceWorkerRegistration> {
  await navigator.serviceWorker.register('/sw.js', { scope: '/' });
  return navigator.serviceWorker.ready;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== 'ok') return null;
  try {
    return await (await registration()).pushManager.getSubscription();
  } catch {
    return null;
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await authFetch(path, init ? { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers || {}) } } : undefined);
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body?.error || 'No se pudo completar. Probá de nuevo.');
  return body as T;
}

/** Cada cuánto se le avisa al servidor que se abrió la app (para el aviso de "hace días que no entrás"). */
const SEEN_EVERY_MS = 6 * 60 * 60 * 1000;
const SEEN_KEY = 'cultiveta_push_seen_at';
/** Este celular activó los avisos (para volver a anotarlo solo si el sistema lo dio de baja). */
const ENABLED_KEY = 'cultiveta_push_enabled';
const REFRESH_KEY = 'cultiveta_push_refreshed_at';
const REFRESH_EVERY_MS = 24 * 60 * 60 * 1000;

function storageGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function storageSet(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* sin almacenamiento: no pasa nada */
  }
}

export const pushNotifications = {
  /** La app se abrió: se le avisa al servidor como mucho cada 6 horas (si falla, no pasa nada). */
  async markSeen(): Promise<void> {
    try {
      const last = Number(localStorage.getItem(SEEN_KEY) || 0);
      if (Date.now() - last < SEEN_EVERY_MS) return;
      const res = await authFetch('/api/push/seen', { method: 'POST' });
      if (res.ok) localStorage.setItem(SEEN_KEY, String(Date.now()));
    } catch {
      /* sin conexión o sin almacenamiento: se intenta la próxima vez */
    }
  },

  async status(): Promise<PushStatus> {
    const sub = await currentSubscription();
    return api<PushStatus>(`/api/push/status${sub ? `?endpoint=${encodeURIComponent(sub.endpoint)}` : ''}`);
  },

  /** Pide permiso (con el toque de la persona) y anota este celular. */
  async enable(): Promise<PushStatus> {
    // El permiso se pide primero, pegado al toque: el iPhone no muestra la pregunta si antes se espera a la red.
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      throw new Error(
        isIOS()
          ? 'Sin permiso no te podemos avisar. Si lo bloqueaste: Ajustes del iPhone → Notificaciones → Cultiveta → Permitir notificaciones.'
          : 'Sin permiso no te podemos avisar. Si lo bloqueaste, habilitalo en los ajustes del navegador.'
      );
    }
    const st = await this.status();
    if (!st.configured || !st.publicKey) throw new Error('Los avisos al celular todavía no están activos en Cultiveta.');
    const reg = await registration();
    const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(st.publicKey) }));
    const status = await api<Omit<PushStatus, 'publicKey'>>('/api/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON() }) });
    storageSet(ENABLED_KEY, '1');
    storageSet(REFRESH_KEY, String(Date.now()));
    return { ...status, publicKey: st.publicKey };
  },

  /**
   * Al abrir la app (como mucho una vez por día): si este celular tenía los avisos activados, se vuelve a anotar.
   * El iPhone a veces da de baja la suscripción sin avisar a nadie (por ejemplo, después de una actualización);
   * con el permiso ya dado no hace falta tocar nada: se renueva sola. Si falla, no pasa nada.
   */
  async keepAlive(): Promise<void> {
    try {
      if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return;
      if (Date.now() - Number(storageGet(REFRESH_KEY) || 0) < REFRESH_EVERY_MS) return;
      const reg = await registration();
      const existing = await reg.pushManager.getSubscription();
      // sin suscripción y sin haberlos activado acá: la persona no los quiere en este celular
      if (!existing && storageGet(ENABLED_KEY) !== '1') return;
      storageSet(ENABLED_KEY, '1');
      const st = await this.status();
      if (!st.configured || !st.publicKey) return;
      const sub = existing || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(st.publicKey) }));
      await api('/api/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON() }) });
      storageSet(REFRESH_KEY, String(Date.now()));
    } catch {
      /* sin conexión o sin permiso: se intenta la próxima vez */
    }
  },

  /** Deja de avisar a este celular. */
  async disable(): Promise<void> {
    storageSet(ENABLED_KEY, null);
    const sub = await currentSubscription();
    if (!sub) return;
    await api('/api/push/unsubscribe', { method: 'POST', body: JSON.stringify({ endpoint: sub.endpoint }) });
    await sub.unsubscribe().catch(() => false);
  },

  async saveSettings(partial: Partial<PushSettings>): Promise<PushSettings> {
    return (await api<{ settings: PushSettings }>('/api/push/settings', { method: 'POST', body: JSON.stringify(partial) })).settings;
  },

  async test(): Promise<void> {
    await api('/api/push/test', { method: 'POST', body: '{}' });
  },

  /** La tarjeta del Inicio ("¿Te avisamos cuándo regar?") se muestra una sola vez. */
  promptDismissed(): boolean {
    try {
      return localStorage.getItem(PROMPT_DISMISSED_KEY) === '1';
    } catch {
      return false;
    }
  },
  dismissPrompt(): void {
    try {
      localStorage.setItem(PROMPT_DISMISSED_KEY, '1');
    } catch {
      /* sin almacenamiento: vuelve a aparecer, no pasa nada */
    }
  },
};
