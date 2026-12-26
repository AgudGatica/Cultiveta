/**
 * Cuando una marca de equipos deja de responder (la usan el servidor y las pantallas).
 *
 * El caso que más dura es el de Smart Life: la prueba gratis de IoT Core en iot.tuya.com vence cada tanto y,
 * hasta que la persona la renueva, Cultiveta no puede leer ni manejar sus equipos. Mientras tanto, cada enchufe
 * sigue solo con lo último que se le cargó: eso es lo que hay que contar.
 */
import type { DeviceBindingState, DeviceVendor } from '../services/devicesService';
import { dayTimeText } from './timeText';

/** Cómo se llama la app de cada marca. */
export const VENDOR_APP: Record<DeviceVendor, string> = { tuya: 'Smart Life', ewelink: 'eWeLink', shelly: 'Shelly' };

export const TUYA_EXPIRED = 'Venció el servicio gratis de Tuya (IoT Core) que le deja a Cultiveta ver y manejar tus equipos. Se renueva gratis en iot.tuya.com.';

/** ¿Es la prueba de IoT Core vencida? (también en inglés, como la guardaban las versiones de antes). */
export const isTuyaExpired = (text?: string | null): boolean => !!text && (text.includes(TUYA_EXPIRED) || /subscription\b.*\bexpired/i.test(text));

/** Dónde se renueva y la explicación de Tuya (en inglés). */
export const TUYA_PLATFORM_URL = 'https://iot.tuya.com';
export const TUYA_RENEW_HELP_URL = 'https://support.tuya.com/en/help/_detail/Kc3n6kr7kllhc';

/** Lo que hace (o deja de hacer) un equipo asignado mientras su marca no responde. */
export function whileDown(b: Pick<DeviceBindingState, 'role' | 'vendor' | 'loaded' | 'auto'>, now: number): string {
  if (b.role === 'pump') return b.auto && b.auto.mode !== 'off' ? 'No está regando sola: regá a mano mientras tanto.' : 'No se puede prender desde Cultiveta.';
  if (b.role === 'sensor_th' || b.role === 'sensor_soil') return 'Cultiveta no puede leer lo que mide.';
  const l = b.loaded;
  if (l?.mode === 'server') return 'Shelly no guarda horarios: hizo el último cambio que tenía programado y quedó así.';
  if (l?.mode === 'loop') return 'Sigue solo con el ciclo que tiene guardado.';
  if (l?.mode === 'daily' && l.daily) return `Sigue solo con lo último que se le cargó: prende a las ${l.daily.on} y apaga a las ${l.daily.off}, todos los días.`;
  if (l?.mode === 'once' && l.until) {
    return l.until > now
      ? `Sigue solo con los encendidos y apagados que ya tenía cargados, hasta ${dayTimeText(l.until, now)}.`
      : `Lo que tenía cargado llegaba hasta ${dayTimeText(l.until, now)}: desde entonces quedó como estaba.`;
  }
  return 'No tiene un horario cargado: quedó como estaba.';
}

/** Un cambio hecho en Cultiveta que no le llegó al equipo, y qué hacer mientras tanto (null si tiene lo último). */
export function pendingText(b: Pick<DeviceBindingState, 'role' | 'vendor' | 'loaded' | 'schedule'>): string | null {
  if (!b.loaded?.pending) return null;
  const app = VENDOR_APP[b.vendor || 'tuya'];
  return b.role === 'light' && b.schedule?.lightHours === 0
    ? `En Cultiveta la luz quedó siempre apagada, pero al enchufe no le llegó: apagalo desde la app ${app}.`
    : `Lo último que cambiaste en Cultiveta no le llegó: mientras tanto, manejalo desde la app ${app}.`;
}
