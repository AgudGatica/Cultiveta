import { CultivationTask } from '../types';
import { db, auth } from '../firebase/config';
import { collection, query, where, onSnapshot } from 'firebase/firestore';
import { getLocalTodayDateOnly } from '../utils/growthStageUtils';

const NOTIFIED_TASKS_KEY = 'cultiveta_notified_env_alerts';
const CLIMATE_THROTTLE_KEY = 'cultiveta_env_alert_last_by_crop';
/** Como mucho un aviso de clima por hora (sumando todos los cultivos). */
export const CLIMATE_EVERY_MS = 60 * 60_000;
/** Margen para una alerta que se creó justo mientras se abría la app. */
export const OPEN_GRACE_MS = 60_000;
/** Las alertas que llegan juntas (una por planta, del mismo control de cada hora) van en un solo aviso. */
export /**
 * Un solo "parlante" para los sonidos de alerta. El iPhone no deja sonar nada hasta que la persona toca la
 * pantalla, y tiene un límite de parlantes abiertos: antes se creaba uno nuevo por alerta y en iPhone no sonaba.
 * Se crea y se destraba con el primer toque; después suena aunque la alerta llegue sola.
 */
let alertAudio: AudioContext | null = null;
function getAlertAudio(): AudioContext | null {
  if (alertAudio) return alertAudio;
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  try {
    alertAudio = new AudioCtx();
  } catch {
    return null;
  }
  return alertAudio;
}
if (typeof window !== 'undefined') {
  const unlock = () => {
    const ctx = getAlertAudio();
    if (!ctx) return;
    const done = () => {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    };
    if (ctx.state !== 'suspended') return done();
    ctx
      .resume()
      .then(() => {
        // un sonido mudo de un instante: así iOS lo da por habilitado
        const buffer = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(ctx.destination);
        src.start(0);
        done();
      })
      .catch(() => undefined);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

const BATCH_MS = 2_500;

const isTestAlert = (task: Pick<CultivationTask, 'id'>) => String(task.id || '').startsWith('test');

/**
 * Al abrir la app (o volver a ella) no suena nada de lo que pasó antes: eso ya llegó como aviso al celular y
 * se ve en Hoy. Solo cuenta una alerta creada con la app abierta.
 */
export function isNewSinceOpen(task: Pick<CultivationTask, 'createdAt'>, openedAt: number, now: number): boolean {
  const at = Date.parse(String(task.createdAt || ''));
  return Number.isFinite(at) && at >= openedAt - OPEN_GRACE_MS && at - now < 5 * 60_000;
}

/** Título y texto de un solo aviso para todas las alertas que llegaron juntas. */
export function climateNoticeText(tasks: CultivationTask[]): { title: string; body: string } {
  const byCrop = new Map<string, CultivationTask>();
  for (const t of tasks) if (!byCrop.has(t.cultivationId)) byCrop.set(t.cultivationId, t);
  const crops = [...byCrop.values()];
  const first = crops[0];
  if (crops.length <= 1) return { title: `🚨 ${first.title}`, body: `${first.cultivationName}: ${first.description}` };
  const names = crops.map((t) => t.cultivationName);
  const shown = names.slice(0, 3);
  const rest = names.length - shown.length;
  return {
    title: `🚨 Alerta de clima en ${crops.length} cultivos`,
    body: `${first.title}. ${shown.join(', ')}${rest > 0 ? ` y ${rest} más` : ''}.`,
  };
}

function readClimateThrottle(): Record<string, number> {
  try {
    const parsed = JSON.parse(localStorage.getItem(CLIMATE_THROTTLE_KEY) || '{}');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeClimateThrottle(map: Record<string, number>) {
  try {
    const now = Date.now();
    localStorage.setItem(CLIMATE_THROTTLE_KEY, JSON.stringify(Object.fromEntries(Object.entries(map).filter(([, at]) => now - at < 86_400_000))));
  } catch {
    // sin almacenamiento: queda el filtro por antigüedad
  }
}

class BrowserNotificationService {
  private swRegistration: ServiceWorkerRegistration | null = null;
  private sseAbortController: AbortController | null = null;
  private sseReconnectTimeout: ReturnType<typeof setTimeout> | null = null;
  private notifiedTaskIds: Set<string> = new Set();
  private isInitialized = false;
  private firestoreUnsub: (() => void) | null = null;
  public currentUserId: string | null = null;
  /** Desde cuándo está abierta (o a la vista) la app: lo de antes no suena. */
  public openedAt = Date.now();
  private pendingAlerts: CultivationTask[] = [];
  private batchTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.loadNotifiedTasks();
  }

  /**
   * Obtiene las preferencias de alertas configuradas por el usuario
   */
  public getAlertPreferences(): {
    climateAlerts: boolean;
    wateringAlerts: boolean;
    calendarReminders: boolean;
    soundEnabled: boolean;
  } {
    if (typeof window === 'undefined') {
      return { climateAlerts: true, wateringAlerts: true, calendarReminders: true, soundEnabled: true };
    }
    try {
      if (this.currentUserId) {
        const stored = localStorage.getItem(`cultiveta_profile_${this.currentUserId}`);
        if (stored) {
          const profile = JSON.parse(stored);
          const alerts = profile.preferences?.alertTypes;
          if (alerts) {
            return {
              climateAlerts: alerts.climateAlerts ?? true,
              wateringAlerts: alerts.wateringAlerts ?? true,
              calendarReminders: alerts.calendarReminders ?? true,
              soundEnabled: alerts.soundEnabled ?? true,
            };
          }
        }
      }
    } catch {}
    return { climateAlerts: true, wateringAlerts: true, calendarReminders: true, soundEnabled: true };
  }

  private loadNotifiedTasks() {
    if (typeof window === 'undefined') return;
    try {
      const stored = localStorage.getItem(NOTIFIED_TASKS_KEY);
      if (stored) {
        const arr = JSON.parse(stored);
        if (Array.isArray(arr)) {
          this.notifiedTaskIds = new Set(arr);
        }
      }
    } catch (e) {
      console.warn('[NotificationService] Error loading notified cache:', e);
    }
  }

  private saveNotifiedTasks() {
    if (typeof window === 'undefined') return;
    try {
      const arr = Array.from(this.notifiedTaskIds).slice(-100); // Guardar últimas 100
      localStorage.setItem(NOTIFIED_TASKS_KEY, JSON.stringify(arr));
    } catch (e) {
      console.warn('[NotificationService] Error saving notified cache:', e);
    }
  }

  /**
   * Comprueba si el navegador actual soporta la API de Notificaciones
   */
  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'Notification' in window;
  }

  /**
   * Obtiene el estado actual del permiso ('granted' | 'denied' | 'default')
   */
  public getPermission(): NotificationPermission {
    if (!this.isSupported()) return 'denied';
    return Notification.permission;
  }

  /**
   * Solicita permiso al usuario para mostrar notificaciones de escritorio / SO
   */
  public async requestPermission(): Promise<NotificationPermission> {
    if (!this.isSupported()) return 'denied';
    try {
      const permission = await Notification.requestPermission();
      if (permission === 'granted') {
        await this.registerServiceWorker();
      }
      return permission;
    } catch (err) {
      console.warn('[NotificationService] Error al solicitar permiso:', err);
      return Notification.permission;
    }
  }

  /**
   * Registra el Service Worker de Cultiveta (/sw.js) para notificaciones en segundo plano
   */
  public async registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      return null;
    }

    try {
      const registration = await navigator.serviceWorker.register('/sw.js', {
        scope: '/',
      });
      this.swRegistration = registration;
      console.log('[NotificationService] ✅ Service Worker registrado correctamente:', registration.scope);
      return registration;
    } catch (err) {
      console.warn('[NotificationService] Error registrando Service Worker:', err);
      return null;
    }
  }

  /**
   * Reproduce una señal acústica breve usando Web Audio API (sin archivos externos)
   */
  public playAlertSound() {
    if (typeof window === 'undefined') return;
    const prefs = this.getAlertPreferences();
    if (prefs.soundEnabled === false) return; // Silenciado según preferencia del usuario

    try {
      const ctx = getAlertAudio();
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(587.33, ctx.currentTime); // D5
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.15); // A5
      osc.frequency.exponentialRampToValueAtTime(1174.66, ctx.currentTime + 0.3); // D6

      gain.gain.setValueAtTime(0.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start();
      osc.stop(ctx.currentTime + 0.45);
    } catch {
      // Audio autoplay puede estar bloqueado hasta interacción del usuario
    }
  }

  /**
   * Una alerta de clima que llega con la app abierta (por Firestore o por el canal del servidor).
   * - Lo que pasó antes de abrir la app no suena (ya llegó como aviso al celular y se ve en Hoy).
   * - Las que llegan juntas (una por planta del mismo control) se juntan en un solo aviso.
   * Devuelve true si la alerta quedó para avisar.
   */
  public async showEnvAlertNotification(task: CultivationTask): Promise<boolean> {
    if (isTestAlert(task)) {
      this.dispatchAppEvent(task);
      this.dispatchBatchEvent([task]);
      return this.showClimateSystemNotification([task]);
    }

    // Comprobar si el usuario decidió recibir alertas climáticas
    if (this.getAlertPreferences().climateAlerts === false) return false;

    if (this.notifiedTaskIds.has(task.id)) return false; // ya avisada
    this.notifiedTaskIds.add(task.id);
    this.saveNotifiedTasks();

    if (!isNewSinceOpen(task, this.openedAt, Date.now())) return false;

    this.pendingAlerts.push(task);
    if (!this.batchTimer) this.batchTimer = setTimeout(() => void this.flushPendingAlerts(), BATCH_MS);
    return true;
  }

  /**
   * Avisa todas las alertas juntadas: un solo mensaje en la app y, si la app no está a la vista y este
   * celular no recibe los avisos del servidor, una sola notificación (como mucho una por hora).
   * Devuelve cuántas notificaciones del sistema mostró (0 o 1).
   */
  public async flushPendingAlerts(): Promise<number> {
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
    const tasks = this.pendingAlerts.splice(0);
    if (!tasks.length) return 0;
    tasks.forEach((t) => this.dispatchAppEvent(t));
    this.dispatchBatchEvent(tasks);

    // Con la app a la vista alcanza con el mensaje de la app
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') return 0;
    // El aviso al celular ya lo manda el servidor (uno solo para todos los cultivos)
    if (await this.hasPushSubscription()) return 0;

    const last = readClimateThrottle();
    if (Date.now() - (last.all || 0) < CLIMATE_EVERY_MS) return 0;
    writeClimateThrottle({ all: Date.now() });
    return (await this.showClimateSystemNotification(tasks)) ? 1 : 0;
  }

  private async hasPushSubscription(): Promise<boolean> {
    try {
      return !!(await this.swRegistration?.pushManager?.getSubscription());
    } catch {
      return false;
    }
  }

  /** Una notificación del sistema para una o varias alertas de clima. */
  private async showClimateSystemNotification(tasks: CultivationTask[]): Promise<boolean> {
    if (!this.isSupported() || Notification.permission !== 'granted' || !tasks.length) return false;
    const { title, body } = climateNoticeText(tasks);
    const single = new Set(tasks.map((t) => t.cultivationId)).size === 1;
    const options: NotificationOptions = {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      // mismo tag que el aviso del servidor: en la bandeja queda uno solo
      tag: isTestAlert(tasks[0]) ? `env-alert-${tasks[0].id}` : 'clima',
      data: {
        taskId: tasks[0].id,
        cultivationId: single ? tasks[0].cultivationId : undefined,
        url: single ? `/cultivos/${encodeURIComponent(tasks[0].cultivationId)}` : '/',
      },
    };

    // Intentar mostrar vía Service Worker para que persista fuera de la pestaña
    if (this.swRegistration && this.swRegistration.showNotification) {
      try {
        await this.swRegistration.showNotification(title, options);
        this.playAlertSound();
        return true;
      } catch (swErr) {
        console.warn('[NotificationService] Fallback a Notification clásica:', swErr);
      }
    }

    // Fallback: Notificación tradicional
    try {
      const notif = new Notification(title, options);
      this.playAlertSound();
      notif.onclick = () => {
        window.focus();
        notif.close();
      };
      return true;
    } catch (e) {
      console.warn('[NotificationService] Error lanzando notificación:', e);
      return false;
    }
  }

  /**
   * Emite un evento en la ventana para que los componentes de React se actualicen (la lista de alertas)
   */
  private dispatchAppEvent(task: CultivationTask) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('cultiveta_env_alert_received', { detail: { task } })
      );
    }
  }

  /** Un solo evento por tanda de alertas: la app muestra un solo mensaje. */
  private dispatchBatchEvent(tasks: CultivationTask[]) {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('cultiveta_env_alert_batch', { detail: { tasks } }));
    }
  }

  /**
   * Conecta al canal SSE del servidor (/api/notifications/stream) mediante fetch streaming
   * autenticado con encabezado Bearer JWT (FASE 1: transporte seguro sin JWT en URL).
   */
  public async initSSEStream(userId?: string) {
    if (typeof window === 'undefined') return;
    this.stopSSEStream();

    const currentUser = auth.currentUser;
    if (!currentUser) {
      // Sin usuario autenticado en Firebase no se consumen canales privados
      return;
    }

    try {
      const idToken = await currentUser.getIdToken();
      if (!idToken) return;

      this.sseAbortController = new AbortController();
      const signal = this.sseAbortController.signal;

      const response = await fetch('/api/notifications/stream', {
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
        signal,
      });

      if (!response.ok || !response.body) {
        console.warn('[NotificationService] Conexión a stream SSE falló:', response.status);
        return;
      }

      console.log('[NotificationService] 🟢 Conexión SSE autenticada de alertas cron establecida');

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!signal.aborted) {
        const { value, done } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const parts = buffer.split('\n\n');
        buffer = parts.pop() || '';

        for (const part of parts) {
          const lines = part.split('\n');
          for (const line of lines) {
            if (line.startsWith('data: ')) {
              const rawData = line.slice(6).trim();
              if (rawData) {
                try {
                  const payload = JSON.parse(rawData);
                  if (payload.type === 'env_alert' && payload.task) {
                    console.log('[NotificationService] 🚨 Alerta de cron job recibida por SSE:', payload.task.title);
                    this.showEnvAlertNotification(payload.task);
                  } else if (payload.type === 'test_alert') {
                    this.sendTestNotification();
                  }
                } catch {
                  // Ping o formato no-JSON
                }
              }
            }
          }
        }
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        console.warn('[NotificationService] Stream SSE desconectado, programando reconexión:', err?.message);
        if (!this.sseReconnectTimeout) {
          this.sseReconnectTimeout = setTimeout(() => {
            this.sseReconnectTimeout = null;
            this.initSSEStream(userId);
          }, 8000);
        }
      }
    }
  }

  /**
   * Cierra el canal SSE activo y cancela reintentos
   */
  public stopSSEStream() {
    if (this.sseAbortController) {
      this.sseAbortController.abort();
      this.sseAbortController = null;
    }
    if (this.sseReconnectTimeout) {
      clearTimeout(this.sseReconnectTimeout);
      this.sseReconnectTimeout = null;
    }
  }

  /**
   * Escucha la colección 'tasks' de Firestore para alertas generadas por el cron job en la nube.
   * Consulta estrictamente por el userId del usuario autenticado para respetar las reglas de seguridad
   * y garantizar aislamiento total entre cuentas.
   */
  public initFirestoreListener(userId?: string) {
    if (this.firestoreUnsub) {
      this.firestoreUnsub();
      this.firestoreUnsub = null;
    }

    if (!db || !userId) return;

    try {
      const tasksRef = collection(db, 'tasks');
      const q = query(
        tasksRef,
        where('type', '==', 'env_alert'),
        where('userId', '==', userId)
      );

      this.firestoreUnsub = onSnapshot(
        q,
        (snapshot) => {
          snapshot.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const taskData = change.doc.data() as CultivationTask;
              if (taskData && taskData.type === 'env_alert' && !taskData.isCompleted) {
                this.showEnvAlertNotification(taskData);
              }
            }
          });
        },
        (err) => {
          console.warn('[NotificationService] Listener Firestore tareas no disponible (usando fallback local):', err?.message);
        }
      );
    } catch (err) {
      console.warn('[NotificationService] Error inicializando listener de tareas:', err);
    }
  }

  /**
   * Inicializa completamente el servicio de notificaciones
   */
  public async init(userId?: string) {
    this.currentUserId = userId || null;
    // lo que pasó antes de abrir la app no suena al abrirla
    this.openedAt = Date.now();
    this.initFirestoreListener(userId);
    this.initSSEStream(userId);

    if (this.isInitialized) return;
    this.isInitialized = true;

    if (this.isSupported() && Notification.permission === 'granted') {
      await this.registerServiceWorker();
    }

    // Al volver a la app (estaba en segundo plano), lo que pasó mientras tanto tampoco suena de golpe
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') this.openedAt = Date.now();
      });
    }

    // Escuchar mensajes provenientes del Service Worker (por ejemplo, clicks en notificaciones)
    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', (event) => {
        if (event.data?.type === 'NOTIFICATION_CLICKED') {
          console.log('[NotificationService] Usuario interactuó con la alerta:', event.data.data);
          window.dispatchEvent(
            new CustomEvent('cultiveta_notification_clicked', { detail: event.data.data })
          );
        }
        // Un aviso del servidor que llegó con la app a la vista: se muestra adentro, sin notificación
        if (event.data?.type === 'PUSH_IN_APP' && event.data.msg) {
          window.dispatchEvent(new CustomEvent('cultiveta_push_in_app', { detail: event.data.msg }));
        }
      });
    }
  }

  /**
   * Dispara una notificación de riego pendiente u overdue si el usuario tiene activadas las alertas de riego
   */
  public async showWateringAlertNotification(cultivationName: string, daysOverdue: number, stage?: string): Promise<boolean> {
    if (!this.isSupported() || Notification.permission !== 'granted') return false;
    const prefs = this.getAlertPreferences();
    if (prefs.wateringAlerts === false) {
      console.log('[NotificationService] Alerta de riego suprimida según las preferencias del usuario');
      return false;
    }

    const title = `💧 Alerta de Riego: ${cultivationName}`;
    const body = `El cultivo lleva +${daysOverdue} días de retraso en su ciclo de riego (${stage || 'Etapa activa'}). Conviene hidratar el sustrato.`;
    const options: NotificationOptions = {
      body,
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">💧</text></svg>',
      tag: `watering-alert-${cultivationName}`,
    };

    if (this.swRegistration && this.swRegistration.showNotification) {
      try {
        await this.swRegistration.showNotification(title, options);
        this.playAlertSound();
        return true;
      } catch {}
    }

    try {
      new Notification(title, options);
      this.playAlertSound();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Dispara una notificación de recordatorio de calendario si el usuario tiene activados los recordatorios
   */
  public async showCalendarReminderNotification(title: string, description: string): Promise<boolean> {
    if (!this.isSupported() || Notification.permission !== 'granted') return false;
    const prefs = this.getAlertPreferences();
    if (prefs.calendarReminders === false) {
      console.log('[NotificationService] Recordatorio de calendario suprimido según las preferencias del usuario');
      return false;
    }

    const notifTitle = `📅 Recordatorio: ${title}`;
    const options: NotificationOptions = {
      body: description,
      icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text y=".9em" font-size="90">📅</text></svg>',
      tag: `calendar-reminder-${title}`,
    };

    if (this.swRegistration && this.swRegistration.showNotification) {
      try {
        await this.swRegistration.showNotification(notifTitle, options);
        this.playAlertSound();
        return true;
      } catch {}
    }

    try {
      new Notification(notifTitle, options);
      this.playAlertSound();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Envía una notificación de prueba para que el usuario verifique la recepción fuera de la pestaña
   */
  public async sendTestNotification(): Promise<boolean> {
    if (!this.isSupported()) return false;
    if (Notification.permission !== 'granted') {
      const res = await this.requestPermission();
      if (res !== 'granted') return false;
    }

    const testTask: CultivationTask = {
      id: `test-${Date.now()}`,
      cultivationId: 'test_crop',
      cultivationName: 'Demo Carpa 1',
      stage: 'Floración',
      type: 'env_alert',
      urgency: 'today',
      priority: 'critical',
      isCompleted: false,
      title: '¡Prueba de aviso de clima!',
      description: 'Esta alerta te avisará incluso si estás en otra pestaña o con el navegador minimizado.',
      dueDate: getLocalTodayDateOnly(),
      createdAt: new Date().toISOString(),
      categoryLabel: '🚨 Alerta Climática',
    };

    return this.showEnvAlertNotification(testTask);
  }

  /**
   * Limpia conexiones al desmontar
   */
  public destroy() {
    this.stopSSEStream();
    if (this.batchTimer) {
      clearTimeout(this.batchTimer);
      this.batchTimer = null;
    }
    this.pendingAlerts = [];
    if (this.firestoreUnsub) {
      this.firestoreUnsub();
      this.firestoreUnsub = null;
    }
    this.isInitialized = false;
  }
}

export const browserNotificationService = new BrowserNotificationService();
