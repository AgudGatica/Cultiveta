/** Fechas y "hace cuánto", en palabras y con la hora del dispositivo. */

const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

/** "recién", "hace 12 min", "hace 5 h" o "hace 30 días". */
export function agoText(ms: number, now: number): string {
  const min = Math.max(0, Math.round((now - ms) / 60000));
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  return min < 48 * 60 ? `hace ${Math.round(min / 60)} h` : `hace ${Math.round(min / 1440)} días`;
}

/** "hoy a las 18:25", "ayer a las 18:25" o "el 25 de noviembre a las 18:25". */
export function dayTimeText(ms: number, now: number): string {
  const d = new Date(ms);
  const clock = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const today = new Date(now);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const day = d.toDateString() === today.toDateString() ? 'hoy' : d.toDateString() === yesterday.toDateString() ? 'ayer' : `el ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
  return `${day} a las ${clock}`;
}
