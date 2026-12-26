/**
 * Equipos inteligentes en el navegador: habla con /api/devices (el servidor guarda las claves de
 * Smart Life, eWeLink y Shelly y maneja los equipos) y guarda en memoria el estado de lo asignado a cada cultivo para
 * que la luz y el ambiente lo muestren.
 */
import { useSyncExternalStore } from 'react';
import { authFetch } from './apiClient';
import type { Cultivation } from '../types';
import { cycleFromLighting, cycleMs, isAlwaysOff, isDailyCycle, lightAnchor } from '../utils/lightCycle';
import type { AutoIrrigation, ClimateRole, ClimateRule, PumpConfig } from '../utils/deviceRules';
import { VENDOR_APP } from '../utils/deviceProblems';

export type DeviceRole = 'light' | 'pump' | 'climate' | 'sensor_th' | 'sensor_soil';
export type DeviceVendor = 'tuya' | 'ewelink' | 'shelly';

export interface DevicesStatus {
  tuya: { connected: boolean; mock: boolean; region: string | null; accessId: string };
  /** available: el servidor tiene la app de Cultiveta en dev.ewelink.cc (si no, solo el de prueba). */
  ewelink: { connected: boolean; mock: boolean; region: string | null; available: boolean };
  shelly: { connected: boolean; mock: boolean; server: string | null; ids: string[] };
  regions: Record<string, string>;
}

export interface LightScheduleSnapshot {
  lightHours: number;
  darkHours: number;
  anchorMs: number;
  timeZone: string;
}

export interface SensorReadings {
  temperature: number | null;
  humidity: number | null;
  soil: number | null;
  co2: number | null;
  battery: number | null;
}

export interface DeviceBindingState {
  id: string;
  deviceId: string;
  deviceName: string;
  code: string;
  label: string;
  cultivationId: string;
  cultivationName: string;
  role: DeviceRole;
  /** A qué está asignado: un cultivo o un indoor (cultivationId es el id de uno u otro). */
  targetKind?: 'cultivation' | 'indoor';
  vendor?: DeviceVendor;
  schedule?: LightScheduleSnapshot | null;
  climateRole?: ClimateRole | null;
  rule?: ClimateRule | null;
  pump?: PumpConfig | null;
  countdownCode?: string | null;
  /** Bomba: riego automático y lo último que hizo (o por qué no regó). */
  auto?: AutoIrrigation | null;
  irrigation?: { last: { at: number; seconds: number; liters: number; reason: string } | null; note: string | null } | null;
  /** Por qué está prendido o apagado (lo último que decidió el servidor). */
  lastReason?: string | null;
  /** Prendido o apagado a mano: queda así hasta "until" (el próximo cambio de su horario) y después sigue solo. */
  manual?: { value: boolean; until: number } | null;
  watering?: { at: number; seconds: number; liters: number; endsAt: number; active: boolean; auto?: boolean } | null;
  online: boolean | null;
  on: boolean | null;
  sensors: SensorReadings | null;
  readAt: number | null;
  /** Hace más de media hora que no se puede leer: "on", "online" y "sensors" son de readAt, no de ahora. */
  stale?: boolean;
  /** Por qué no se puede leer (si se sabe). */
  readError?: string | null;
  /** pending: el horario de ahora todavía no le llegó (tiene el anterior, o nada). */
  loaded: { mode: 'once' | 'daily' | 'loop' | 'server' | 'none'; until: number | null; daily: { on: string; off: string } | null; error: string | null; pending?: boolean } | null;
}

export interface DevicesOverview {
  connected: boolean;
  mock: boolean;
  bindings: DeviceBindingState[];
  lastError?: string | null;
}

export interface SmartDevice {
  id: string;
  vendor: DeviceVendor;
  name: string;
  product: string;
  category: string;
  online: boolean;
  channels: Array<{ code: string; label: string; on: boolean; hasCountdown: boolean; binding: DeviceBindingState | null }>;
  sensors: SensorReadings | null;
  sensorBindings: DeviceBindingState[];
  power: { watts: number } | null;
}

const EMPTY: DevicesOverview = { connected: false, mock: false, bindings: [] };
let current: DevicesOverview = EMPTY;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());

async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await authFetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* sin cuerpo, o una página en vez de la API (un servidor sin estas rutas) */
  }
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  if (data == null || typeof data !== 'object') throw new Error('El servidor de Cultiveta no tiene todavía la parte de equipos.');
  return data as T;
}

/** Lo que el servidor necesita del horario de la luz: horas y un encendido calculado con la hora local. */
export function scheduleSnapshot(cultivation: Pick<Cultivation, 'lighting'>, nowMs = Date.now()): LightScheduleSnapshot | null {
  const cycle = cycleFromLighting(cultivation.lighting);
  // 0 horas de luz: siempre apagada, aunque no tenga hora de encendido
  if (isAlwaysOff(cycle)) return { ...cycle, anchorMs: lightAnchor({ lightsOnTime: '00:00' }, nowMs)!, timeZone: localTimeZone() };
  const daily = isDailyCycle(cycle);
  const date = daily ? '' : cultivation.lighting?.lightsOnDate || '';
  if (!daily && !date) return null;
  const anchorMs = lightAnchor({ lightsOnTime: cultivation.lighting?.lightsOnTime, lightsOnDate: date }, nowMs);
  if (anchorMs == null) return null;
  return { lightHours: cycle.lightHours, darkHours: cycle.darkHours, anchorMs, timeZone: localTimeZone() };
}

/**
 * El horario que hay que mandarle a la luz o a la bomba de un lugar; undefined si no hay nada que mandar. Sin la hora o el
 * día de un encendido no hay horario (null): a la bomba se le saca, pero a una luz no, porque quedaría como esté, prendida
 * o apagada.
 */
export function scheduleToPush(
  owner: Pick<Cultivation, 'lighting'>,
  b: Pick<DeviceBindingState, 'cultivationId' | 'schedule'>,
  bindings: Array<Pick<DeviceBindingState, 'cultivationId' | 'role'>>,
  nowMs = Date.now()
): LightScheduleSnapshot | null | undefined {
  const next = scheduleSnapshot(owner, nowMs);
  if (sameSchedule(next, b.schedule ?? null)) return undefined;
  // se manda por lugar: sacárselo a la bomba se lo sacaría también a la luz de ahí
  if (!next && bindings.some((x) => x.role === 'light' && x.cultivationId === b.cultivationId)) return undefined;
  return next;
}

/** Zona horaria del navegador (con la que se cargan los horarios y el riego automático). */
export function localTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Argentina/Buenos_Aires';
  } catch {
    return 'America/Argentina/Buenos_Aires';
  }
}

/** ¿Es el mismo horario? (el encendido puede venir de otro día del mismo ciclo). */
export function sameSchedule(a?: LightScheduleSnapshot | null, b?: LightScheduleSnapshot | null): boolean {
  if (!a || !b) return !a && !b;
  if (!(a.lightHours > 0) && !(b.lightHours > 0)) return true; // las dos, siempre apagada
  const total = cycleMs(a).totalMs;
  return a.lightHours === b.lightHours && a.darkHours === b.darkHours && a.timeZone === b.timeZone && total > 0 && ((a.anchorMs - b.anchorMs) % total + total) % total === 0;
}

export const lightBindingFor = (o: DevicesOverview, cultivationId: string) => o.bindings.find((b) => b.cultivationId === cultivationId && b.role === 'light') || null;
export const pumpBindingFor = (o: DevicesOverview, cultivationId: string) => o.bindings.find((b) => b.cultivationId === cultivationId && b.role === 'pump') || null;
export const climateBindingsFor = (o: DevicesOverview, cultivationId: string) => o.bindings.filter((b) => b.cultivationId === cultivationId && b.role === 'climate');
export const sensorBindingFor = (o: DevicesOverview, cultivationId: string, role: 'sensor_th' | 'sensor_soil') =>
  o.bindings.find((b) => b.cultivationId === cultivationId && b.role === role) || null;

/** Una marca que dejó de responder: desde cuándo, por qué y qué equipos asignados quedaron sin leer. */
export interface DownBrand {
  vendor: DeviceVendor;
  since: number | null;
  reason: string | null;
  bindings: DeviceBindingState[];
}
/** Las marcas de las que no se puede leer ningún equipo asignado (si falla uno solo, lo dice ese equipo). */
export function downBrands(o: DevicesOverview): DownBrand[] {
  return (Object.keys(VENDOR_APP) as DeviceVendor[])
    .map((vendor) => {
      const bindings = o.bindings.filter((b) => (b.vendor || 'tuya') === vendor);
      return { vendor, bindings, since: Math.max(0, ...bindings.map((b) => b.readAt || 0)) || null, reason: bindings.find((b) => b.readError)?.readError || null };
    })
    .filter((d) => d.bindings.length > 0 && d.bindings.every((b) => b.stale));
}

export const devicesService = {
  getOverview: () => current,
  subscribe(fn: () => void) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  async refreshOverview(): Promise<DevicesOverview> {
    try {
      const next = await api<DevicesOverview>('GET', '/api/devices/overview');
      if (Array.isArray(next?.bindings)) current = next;
    } catch {
      /* sin servidor o sin sesión: queda lo último que se leyó */
    }
    notify();
    return current;
  },
  reset() {
    current = EMPTY;
    notify();
  },
  status: () => api<DevicesStatus>('GET', '/api/devices/status'),
  async connectTuya(body: { accessId?: string; accessSecret?: string; region?: string; mock?: boolean }) {
    const r = await api<{ devices: number; warning: string | null }>('POST', '/api/devices/tuya/connect', body);
    await devicesService.refreshOverview();
    return r;
  },
  async disconnectTuya() {
    await api('DELETE', '/api/devices/tuya');
    await devicesService.refreshOverview();
  },
  /** Página de inicio de sesión de eWeLink (vuelve a /equipos con el código). */
  ewelinkLoginUrl: () => api<{ url: string }>('GET', '/api/devices/ewelink/login').then((r) => r.url),
  async connectEwelink(body: { code?: string; region?: string; state?: string; mock?: boolean }) {
    const r = await api<{ devices: number; warning: string | null }>('POST', '/api/devices/ewelink/connect', body);
    await devicesService.refreshOverview();
    return r;
  },
  async disconnectEwelink() {
    await api('DELETE', '/api/devices/ewelink');
    await devicesService.refreshOverview();
  },
  async connectShelly(body: { server?: string; authKey?: string; ids?: string; mock?: boolean }) {
    const r = await api<{ devices: number; warning: string | null }>('POST', '/api/devices/shelly/connect', body);
    await devicesService.refreshOverview();
    return r;
  },
  async disconnectShelly() {
    await api('DELETE', '/api/devices/shelly');
    await devicesService.refreshOverview();
  },
  listDevices: () => api<{ devices: SmartDevice[] }>('GET', '/api/devices').then((r) => r.devices),
  /** Los equipos y, si una marca falló, su error y la última vez que se la pudo leer (las otras se ven igual). */
  listDevicesWithErrors: () =>
    api<{ devices: SmartDevice[]; errors?: Partial<Record<DeviceVendor, string>>; lastReadAt?: Partial<Record<DeviceVendor, number | null>> }>('GET', '/api/devices').then((r) => ({
      devices: r.devices || [],
      errors: r.errors || {},
      lastReadAt: r.lastReadAt || {},
    })),
  async bind(body: { deviceId: string; code: string; role: DeviceRole; cultivationId: string; cultivationName: string; targetKind?: 'cultivation' | 'indoor'; schedule?: LightScheduleSnapshot | null; climateRole?: ClimateRole; rule?: ClimateRule; pump?: PumpConfig }) {
    await api('POST', '/api/devices/bindings', body);
    await devicesService.refreshOverview();
  },
  async unbind(id: string) {
    await api('DELETE', `/api/devices/bindings/${encodeURIComponent(id)}`);
    await devicesService.refreshOverview();
  },
  async setRule(bindingId: string, rule: ClimateRule) {
    await api('POST', `/api/devices/bindings/${encodeURIComponent(bindingId)}/rule`, { rule });
    await devicesService.refreshOverview();
  },
  async setPump(bindingId: string, pump: PumpConfig) {
    await api('POST', `/api/devices/bindings/${encodeURIComponent(bindingId)}/pump`, { pump });
    await devicesService.refreshOverview();
  },
  async setAuto(bindingId: string, auto: AutoIrrigation) {
    await api('POST', `/api/devices/bindings/${encodeURIComponent(bindingId)}/auto`, { auto });
    await devicesService.refreshOverview();
  },
  /** Riega N segundos con la bomba (se apaga sola). */
  async water(bindingId: string, seconds: number) {
    const r = await api<{ seconds: number; liters: number; endsAt: number; cultivationId: string }>('POST', `/api/devices/bindings/${encodeURIComponent(bindingId)}/water`, { seconds });
    await devicesService.refreshOverview();
    return r;
  },
  async stopWater(bindingId: string) {
    await api('POST', `/api/devices/bindings/${encodeURIComponent(bindingId)}/water/stop`, {});
    await devicesService.refreshOverview();
  },
  command: (deviceId: string, code: string, value: boolean) => api('POST', `/api/devices/${encodeURIComponent(deviceId)}/command`, { code, value }),
  /**
   * Prender o apagar a mano un toma asignado (la luz o un equipo de clima): queda así hasta el próximo
   * cambio de su horario y después sigue solo. Devuelve hasta cuándo (null = volvió a su horario).
   */
  async setPower(deviceId: string, code: string, value: boolean) {
    const r = await api<{ manual?: { value: boolean; until: number } | null }>('POST', `/api/devices/${encodeURIComponent(deviceId)}/command`, { code, value });
    await devicesService.refreshOverview();
    return r.manual ?? null;
  },
  pushSchedule: (cultivationId: string, schedule: LightScheduleSnapshot | null) => api<{ changed: boolean }>('POST', '/api/devices/schedule', { cultivationId, schedule }),
};

/** Estado de los equipos asignados, para cualquier componente (se actualiza solo). */
export function useDevicesOverview(): DevicesOverview {
  return useSyncExternalStore(devicesService.subscribe, devicesService.getOverview, devicesService.getOverview);
}

/**
 * La vuelta del inicio de sesión de eWeLink (/equipos?code=…&region=…&state=…). Se lee una sola vez al
 * cargar la app, antes de que el ruteo pueda cambiar la dirección, y se borra de la barra.
 */
let ewelinkReturn: { code: string; region: string; state: string } | null = null;
try {
  if (typeof window !== 'undefined' && /^\/equipos\/?$/.test(window.location.pathname)) {
    const q = new URLSearchParams(window.location.search);
    if (q.get('code') && q.get('state')) {
      ewelinkReturn = { code: q.get('code')!, region: q.get('region') || 'us', state: q.get('state')! };
      window.history.replaceState(window.history.state, '', window.location.pathname);
    }
  }
} catch {
  /* sin ventana */
}
/** Si hay una vuelta de eWeLink pendiente (sin consumirla). */
export function hasEwelinkReturn() {
  return ewelinkReturn !== null;
}

/**
 * Termina la conexión con la vuelta de eWeLink, con o sin la sesión de Cultiveta (en iPhone, con la app
 * instalada, la vuelta llega a otra ventana de Safari que no tiene la sesión).
 */
export async function completeEwelinkReturn(back: { code: string; region: string; state: string }) {
  const res = await fetch('/api/devices/ewelink/complete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(back),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* sin cuerpo */
  }
  if (!res.ok) throw new Error(data?.error || `Error ${res.status}`);
  return data as { devices: number; warning: string | null };
}

/** Se entrega una vez (a la pantalla Equipos, que termina de conectar). */
export function takeEwelinkReturn() {
  const r = ewelinkReturn;
  ewelinkReturn = null;
  return r;
}
