/** Un número como se escribe acá: coma decimal y sin ceros de más (1,5 · 2 · 6,2). Sin dato: "—". */
export function dec(value: number | string | null | undefined, digits = 2): string {
  if (value === null || value === undefined || value === '') return '—';
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return '—';
  const factor = 10 ** digits;
  return String(Math.round(n * factor) / factor).replace('.', ',');
}

/** Día y mes como se leen acá: "2026-11-06" → "6/11". */
export function dayMonth(iso: string): string {
  const [, month, day] = iso.slice(0, 10).split('-');
  return `${Number(day)}/${Number(month)}`;
}

/**
 * El número que se escribió, con coma o con punto: "1,4" y "1.4" son 1,4; "1.400,5" es 1400,5. Si todavía no es un
 * número (vacío, o solo la coma): ''.
 */
export function parseDecimal(text: string): number | '' {
  const t = text.replace(/[^\d.,-]/g, '').replace(/([.,])\1+/g, '$1');
  // el último separador es el decimal; si se repite, separa miles
  const at = Math.max(t.lastIndexOf(','), t.lastIndexOf('.'));
  const thousands = at >= 0 && t.indexOf(t[at]) < at;
  if (thousands && !/^-?\d{1,3}([.,]\d{3})+$/.test(t)) return '';
  const whole = (at < 0 || thousands ? t : t.slice(0, at)).replace(/[.,]/g, '');
  const text10 = at < 0 || thousands ? whole : `${whole}.${t.slice(at + 1)}`;
  const n = /\d/.test(text10) ? Number(text10) : NaN;
  return Number.isFinite(n) ? n : '';
}
