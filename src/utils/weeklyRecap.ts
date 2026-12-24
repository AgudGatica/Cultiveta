/**
 * "Tu semana" (el resumen semanal): qué semana se cuenta, si la persona hizo algo y qué fotos se comparan.
 * Módulo puro que usan la app (las tarjetas) y el servidor (a quién avisar y qué fotos mirar con la IA), para que
 * los dos hablen de lo mismo.
 */
import type { Cultivation, DiaryEntry, EnvironmentRecord, Harvest, PhotoRecord, Watering } from '../types';
import { zonedParts } from '../server/devices/tz';
import { addDays, daysBetween, formatDateOnly } from './growthStageUtils';
import { photoShowsGenetic, tagOptions } from './photoTags';

/** La misma hora para todos: domingos a las 16:20 de Argentina. */
export const RECAP_TIME_ZONE = 'America/Argentina/Buenos_Aires';
export const RECAP_MINUTE_OF_DAY = 16 * 60 + 20;
/** La app cambia de semana unos minutos antes del aviso, por si el reloj del celular atrasa. */
const EARLY_MINUTES = 5;

/** De domingo a sábado, los dos incluidos (AAAA-MM-DD). */
export interface WeekRange {
  from: string;
  to: string;
}

/** Fecha, día de la semana (0 = domingo) y minuto del día en la zona del resumen. */
export function recapClock(now: number, timeZone: string = RECAP_TIME_ZONE) {
  const p = zonedParts(now, timeZone);
  return {
    today: formatDateOnly(p.year, p.month, p.day),
    weekday: new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay(),
    minute: p.hour * 60 + p.minute,
  };
}

/** La última semana completa, de domingo a sábado. */
export function closedWeek(now: number, timeZone?: string): WeekRange {
  const { today, weekday } = recapClock(now, timeZone);
  const from = addDays(today, -weekday - 7);
  return { from, to: addDays(from, 6) };
}

/** La semana que muestra la app: cambia los domingos, justo antes del aviso de las 16:20 (hasta ahí sigue la anterior). */
export function visibleWeek(now: number, timeZone?: string): WeekRange {
  const week = closedWeek(now, timeZone);
  const { weekday, minute } = recapClock(now, timeZone);
  if (weekday !== 0 || minute >= RECAP_MINUTE_OF_DAY - EARLY_MINUTES) return week;
  const from = addDays(week.from, -7);
  return { from, to: addDays(from, 6) };
}

/** El domingo en que sale el resumen de la semana en curso, según la que se está mostrando. */
export const nextRecapDay = (visible: WeekRange): string => addDays(visible.to, 8);

export const inWeek = (date: string | undefined, week: WeekRange): boolean => {
  const day = (date || '').slice(0, 10);
  return day >= week.from && day <= week.to;
};

/** Un riego que hizo la bomba sola (lo anota el servidor con ese texto): no es algo que hizo la persona. */
export const isAutomaticWatering = (w: Pick<Watering, 'observations'>): boolean => /^riego automático/i.test(w.observations || '');

export interface WeekRecords {
  waterings: Pick<Watering, 'date' | 'observations' | 'kind'>[];
  photos: Pick<PhotoRecord, 'id' | 'date' | 'fileSize'>[];
  envRecords: Pick<EnvironmentRecord, 'date' | 'isAutoLogged'>[];
  diaryEntries: Pick<DiaryEntry, 'date'>[];
  harvests: Pick<Harvest, 'harvestDate'>[];
}

/** ¿La persona anotó algo esa semana? Lo que se anota solo (la bomba, el clima de internet) no cuenta. */
export const hadActivity = (r: WeekRecords, week: WeekRange): boolean =>
  r.waterings.some((w) => inWeek(w.date, week) && !isAutomaticWatering(w)) ||
  r.photos.some((p) => inWeek(p.date, week)) ||
  r.envRecords.some((e) => inWeek(e.date, week) && !e.isAutoLogged) ||
  r.diaryEntries.some((d) => inWeek(d.date, week)) ||
  r.harvests.some((h) => inWeek(h.harvestDate, week));

/** Riegos de la semana (los controles del tanque de hidroponía van aparte). */
export const weekWaterings = <T extends Pick<Watering, 'date' | 'kind'>>(waterings: T[], week: WeekRange, tank = false): T[] =>
  waterings.filter((w) => inWeek(w.date, week) && (w.kind === 'tanque') === tank);

/** Una foto marcada en varios cultivos se guarda una vez en cada uno: es el mismo archivo. */
const fileKey = (p: Pick<PhotoRecord, 'id' | 'date' | 'fileSize'>) => (p.fileSize ? `${p.date}|${p.fileSize}` : p.id);

/** Las fotos de la semana, sin repetir, de la más vieja a la más nueva. */
export function weekPhotos<T extends Pick<PhotoRecord, 'id' | 'date' | 'fileSize'> & { createdAt?: string }>(photos: T[], week: WeekRange): T[] {
  const seen = new Set<string>();
  return photos
    .filter((p) => inWeek(p.date, week) && !seen.has(fileKey(p)) && seen.add(fileKey(p)))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.createdAt || '').localeCompare(b.createdAt || ''));
}

/** Dos fotos de la misma planta: la de esta semana y una anterior. */
export interface PhotoPair {
  /** "<foto de antes>_<foto de ahora>" */
  id: string;
  /** Cómo se llama lo que se ve: la genética, el cultivo o "Tus plantas". */
  plant: string;
  crop: Cultivation;
  before: PhotoRecord;
  after: PhotoRecord;
  days: number;
}

/** Lo que dijo la IA al mirar un par de fotos. */
export interface PhotoComment {
  plant: string;
  title: string;
  detail: string;
  /** Hay algo para mirar de cerca. */
  alert: boolean;
  /** Algo para hacer en la semana que viene. */
  action: string | null;
}

export const MAX_PAIRS = 6;
/** Con menos días de diferencia casi no se nota el cambio: se busca una foto un poco más vieja. */
const MIN_DAYS = 4;

const compare = (a = '', b = '') => (a < b ? -1 : a > b ? 1 : 0);

/**
 * Qué comparar: para cada genética, una foto de la semana con una anterior. Gana el par que mejor se compara: la
 * misma toma (planta con planta, flor con flor), una sola genética en la foto y unos días de diferencia.
 * La app y el servidor tienen que elegir el mismo par aunque reciban las listas en otro orden: por eso se ordenan.
 */
export function pickPhotoPairs(cropList: Cultivation[], photoList: PhotoRecord[], week: WeekRange): PhotoPair[] {
  const crops = [...cropList].sort((a, b) => compare(a.id, b.id));
  // de la más nueva a la más vieja: si dos pares valen lo mismo, queda el primero
  const photos = [...photoList].sort((a, b) => compare(b.date, a.date) || compare(b.createdAt, a.createdAt) || compare(a.id, b.id));
  const found = new Map<string, PhotoPair & { score: number }>();
  // en cuántos cultivos quedó cada archivo: una foto de toda la carpa está en varios
  const copies = new Map<string, number>();
  for (const p of photos) copies.set(fileKey(p), (copies.get(fileKey(p)) || 0) + 1);
  for (const crop of crops) {
    const options = tagOptions([crop]);
    const alone = (p: PhotoRecord) => copies.get(fileKey(p)) === 1 && (options.length === 1 || p.geneticIndexes?.length === 1);
    for (const o of options) {
      const mine = photos.filter((p) => photoShowsGenetic(p, crop.id, o.index));
      let best: (PhotoPair & { score: number }) | null = null;
      for (const after of mine) {
        if (!inWeek(after.date, week)) continue;
        for (const before of mine) {
          const days = daysBetween(before.date, after.date);
          if (days < 1) continue;
          const score =
            (before.category === after.category ? 60 : 0) +
            (alone(before) ? 15 : 0) +
            (alone(after) ? 15 : 0) +
            (after.category === 'planta completa' || after.category === 'flor' ? 6 : 0) +
            (days >= MIN_DAYS ? 40 - Math.min(days, 60) / 2 : days * 4) -
            // entre dos fotos de la semana, la más nueva
            daysBetween(after.date, week.to);
          if (!best || score > best.score) {
            best = { id: `${before.id}_${after.id}`, plant: alone(before) && alone(after) ? o.name : crop.name, crop, before, after, days, score };
          }
        }
      }
      if (!best) continue;
      const files = `${fileKey(best.before)}_${fileKey(best.after)}`;
      const same = found.get(files);
      if (!same) found.set(files, best);
      else if (same.plant !== best.plant) same.plant = 'Tus plantas';
    }
  }
  return [...found.values()].sort((a, b) => b.score - a.score || compare(a.id, b.id)).slice(0, MAX_PAIRS);
}
