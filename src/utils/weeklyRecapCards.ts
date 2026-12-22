/**
 * "Tu semana": lo que dice cada tarjeta, armado al instante con los registros de la persona. Módulo puro.
 * Lo único que no sale de acá son los comentarios de las fotos: los hace la IA en el servidor
 * (src/server/recap/weeklyRecapService.ts).
 */
import type { Cultivation, DiaryEntry, EnvironmentRecord, Genetics, Harvest, Indoor, PhotoRecord, Watering } from '../types';
import { calculateIrrigationForecast } from '../services/irrigationForecastService';
import { ambientHistory, targetsForStages } from './ambientEvaluation';
import { CROP_COVER_IMAGES, getCropCoverImage, isCropDone, isFloraStage } from './cropCardInfo';
import { growMethodOf } from './growMethod';
import { activeDays, currentStreak } from './growerProgress';
import { addDays, daysBetween } from './growthStageUtils';
import { environmentForCropType, geneticEntries } from './indoors';
import { photoScopes } from './photoTags';
import { hadActivity, inWeek, pickPhotoPairs, recapClock, weekPhotos, weekWaterings, type PhotoComment, type PhotoPair, type WeekRange } from './weeklyRecap';

export interface RecapInput {
  cultivations: Cultivation[];
  indoors: Indoor[];
  waterings: Watering[];
  envRecords: EnvironmentRecord[];
  photos: PhotoRecord[];
  diaryEntries: DiaryEntry[];
  harvests: Harvest[];
  geneticsList?: Genetics[];
}

export interface WateringWeek {
  /** Solo los días en que se regó. */
  days: { date: string; count: number; liters: number }[];
  count: number;
  liters: number;
  /** Cuántos hubo la semana anterior (null: es la primera). */
  previous: number | null;
}

export interface ClimateWeek {
  id: string;
  place: string;
  /** Al aire libre no hay un clima ideal: se mira si hubo calor o frío de riesgo. */
  outdoors: boolean;
  /** Los 7 días, con la mínima y la máxima de cada uno (null: sin mediciones). */
  days: { date: string; range: [number, number] | null }[];
  readings: number;
  avgTemp: number;
  avgHumidity: number;
  idealTemp: [number, number];
  idealHumidity: [number, number];
  /** El día que más se fue de lo ideal (o de lo seguro, al aire libre). */
  worst: { date: string; value: number; hot: boolean } | null;
  /** Cuántos días se fue. */
  daysOff: number;
}

export interface RecapTodo {
  id: string;
  title: string;
  why: string;
  cultivationId: string;
  /** Ya aparece solo en "Para hoy" cuando llega el día (el riego): no hay que sumarlo. */
  automatic?: boolean;
}

export interface WeekRecap {
  week: WeekRange;
  /** false: no hizo nada esa semana, no hay resumen. */
  active: boolean;
  cover: string;
  waterings: WateringWeek | null;
  /** Controles del tanque (hidroponía). */
  tank: WateringWeek | null;
  climates: ClimateWeek[];
  photos: PhotoRecord[];
  /** Nombre de cada cultivo, por id. */
  cropNames: Record<string, string>;
  pairs: PhotoPair[];
  harvests: { id: string; name: string; grams: number }[];
  todos: RecapTodo[];
  nextHarvest: { name: string; days: number } | null;
  /** Los números del afiche: hasta 4, los más importantes primero. */
  numbers: { value: string; label: string }[];
}

const MAX_CLIMATES = 3;
/** Al aire libre, los mismos límites que las alertas de clima exterior (server.ts). */
const OUTDOOR_RANGES = { temp: [11, 35] as [number, number], rh: [25, 75] as [number, number] };
/** Sin un riego en tantos días, el próximo no se sugiere: el cultivo dejó de anotarse. */
const WATERING_FORGOTTEN_DAYS = 14;
export const MAX_TODOS = 3;

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);
const round1 = (n: number) => Math.round(n * 10) / 10;
export const weekDays = (week: WeekRange): string[] => Array.from({ length: 7 }, (_, i) => addDays(week.from, i));

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
/** "viernes" */
export const dayName = (date: string): string => DAYS[new Date(`${date.slice(0, 10)}T00:00:00Z`).getUTCDay()];
/** 31.5 → "31,5" */
export const num = (n: number, decimals = 1): string => n.toLocaleString('es-AR', { maximumFractionDigits: decimals });

function wateringWeek(all: Watering[], week: WeekRange, tank: boolean): WateringWeek | null {
  const list = weekWaterings(all, week, tank);
  if (!list.length) return null;
  const days = weekDays(week)
    .map((date) => ({ date, today: list.filter((w) => w.date.slice(0, 10) === date) }))
    .filter((d) => d.today.length)
    .map(({ date, today }) => ({ date, count: today.length, liters: round1(sum(today.map((w) => Number(w.volumeLiters) || 0))) }));
  const isFirst = !all.some((w) => (w.kind === 'tanque') === tank && w.date < week.from);
  return {
    days,
    count: list.length,
    liters: round1(sum(days.map((d) => d.liters))),
    previous: isFirst ? null : weekWaterings(all, { from: addDays(week.from, -7), to: addDays(week.to, -7) }, tank).length,
  };
}

function climateWeek(id: string, place: string, outdoors: boolean, stages: string[], records: EnvironmentRecord[], week: WeekRange): ClimateWeek | null {
  const readings = ambientHistory(records);
  if (!readings.length) return null;
  const { temp, rh } = outdoors ? OUTDOOR_RANGES : targetsForStages(stages);
  let worst: ClimateWeek['worst'] = null;
  let most = 0;
  let daysOff = 0;
  const days = weekDays(week).map((date): ClimateWeek['days'][number] => {
    const temps = records.filter((r) => r.date.slice(0, 10) === date && Number.isFinite(r.temperatureC)).map((r) => r.temperatureC);
    if (!temps.length) return { date, range: null };
    const range: [number, number] = [Math.min(...temps), Math.max(...temps)];
    const hot = range[1] - temp[1];
    const cold = temp[0] - range[0];
    if (hot > 0 || cold > 0) daysOff++;
    if (Math.max(hot, cold) > most) {
      most = Math.max(hot, cold);
      worst = { date, value: hot >= cold ? range[1] : range[0], hot: hot >= cold };
    }
    return { date, range };
  });
  return {
    id,
    place,
    outdoors,
    days,
    readings: readings.length,
    avgTemp: round1(sum(readings.map((r) => r.temp)) / readings.length),
    avgHumidity: Math.round(sum(readings.map((r) => r.rh)) / readings.length),
    idealTemp: temp,
    idealHumidity: rh,
    worst,
    daysOff,
  };
}

/** "hoy", "mañana" o "el martes". */
function whenText(date: string, today: string): string {
  const days = daysBetween(today, date);
  return days <= 0 ? 'hoy' : days === 1 ? 'mañana' : `el ${dayName(date)}`;
}

/** El próximo riego, según el ritmo de cada cultivo (el que toca antes). */
function nextWatering(crops: Cultivation[], input: RecapInput, now: number, today: string): RecapTodo | null {
  const next = crops
    .filter((c) => growMethodOf(c) !== 'hidro')
    .map((crop) => ({ crop, forecast: calculateIrrigationForecast(crop, input.waterings, input.envRecords, new Date(now)) }))
    .filter(({ forecast: f }) => f.lastWateringAt && daysBetween(f.lastWateringAt, today) <= WATERING_FORGOTTEN_DAYS && f.estimatedNextWateringAt && daysBetween(today, f.estimatedNextWateringAt) <= 6)
    .sort((a, b) => a.forecast.estimatedNextWateringAt!.localeCompare(b.forecast.estimatedNextWateringAt!))[0];
  if (!next) return null;
  const liters = next.forecast.historicalMedianVolumeLiters;
  return {
    id: 'riego',
    title: `Regar ${next.crop.name} ${whenText(next.forecast.estimatedNextWateringAt!.slice(0, 10), today)}`,
    why: liters ? `Por tu ritmo, le ${liters === 1 ? 'toca 1 litro' : `tocan unos ${num(liters)} litros`}.` : 'Es lo que sale de tus últimos riegos.',
    cultivationId: next.crop.id,
    automatic: true,
  };
}

/** Todo lo que cuenta "Tu semana" de una persona (sin los datos de ejemplo). */
export function buildWeekRecap(source: RecapInput, week: WeekRange, now: number = Date.now()): WeekRecap {
  const own = <T extends { isDemo?: boolean }>(list: T[]) => list.filter((x) => !x.isDemo);
  const input: RecapInput = {
    ...source,
    cultivations: own(source.cultivations),
    waterings: own(source.waterings),
    envRecords: own(source.envRecords),
    photos: own(source.photos),
    diaryEntries: own(source.diaryEntries),
    harvests: own(source.harvests),
  };
  const { cultivations, indoors, geneticsList = [] } = input;
  const { today } = recapClock(now);
  const growing = cultivations.filter((c) => !isCropDone(c, input.harvests));

  const waterings = wateringWeek(input.waterings, week, false);
  const tank = wateringWeek(input.waterings, week, true);
  const photos = weekPhotos(input.photos, week);
  const pairs = pickPhotoPairs(cultivations, input.photos, week);
  const weekEnv = input.envRecords.filter((e) => inWeek(e.date, week));
  const harvests = input.harvests
    .filter((h) => inWeek(h.harvestDate, week))
    .map((h) => ({ id: h.id, name: h.geneticsName || h.cultivationName, grams: round1(h.finalDryWeightGrams || 0) }));

  const places = photoScopes(cultivations, indoors).map((s) => ({
    ...s,
    climate: climateWeek(
      s.id,
      s.label,
      environmentForCropType(s.crops[0].type) === 'exterior',
      s.crops.filter((c) => !isCropDone(c, input.harvests)).map((c) => c.currentStage),
      weekEnv.filter((e) => e.indoorId === s.id || s.crops.some((c) => c.id === e.cultivationId)),
      week
    ),
  }));

  const nextHarvest = geneticEntries(growing.filter((c) => isFloraStage(c.currentStage)), geneticsList).find((g) => g.daysToHarvest > 0);

  // ---- para la que viene
  const todos: RecapTodo[] = [];
  const bad = places.find((p) => p.climate?.worst && !p.climate.outdoors);
  if (bad?.climate?.worst) {
    const { worst, idealTemp } = bad.climate;
    todos.push({
      id: `clima-${bad.id}`,
      title: `${worst.hot ? 'Bajar' : 'Subir'} la temperatura en ${bad.label}`,
      why: `El ${dayName(worst.date)} ${worst.hot ? 'llegó' : 'bajó'} a ${num(worst.value)} °C y lo ideal es ${worst.hot ? `hasta ${idealTemp[1]}` : `desde ${idealTemp[0]}`}.`,
      cultivationId: bad.crops[0].id,
    });
  }
  const watering = nextWatering(growing, input, now, today);
  if (watering) todos.push(watering);
  if (growing.length && !pairs.length) {
    todos.push({
      id: 'foto',
      title: photos.length ? 'Sacar otra foto desde el mismo lugar' : 'Sacarles una foto a tus plantas',
      why: photos.length ? 'El domingo que viene comparamos las dos.' : 'Con dos fotos te mostramos cómo van cambiando.',
      cultivationId: (growing.find((c) => c.id === photos[photos.length - 1]?.cultivationId) || growing[0]).id,
    });
  }

  // ---- los números del afiche
  const days = activeDays({ ...input, environmentRecords: input.envRecords, fertilizationSchedules: [], photoAnalyses: [] });
  const streak = currentStreak(days, week.to);
  const readings = ambientHistory(weekEnv.filter((e) => !e.isAutoLogged)).length;
  const notes = input.diaryEntries.filter((d) => inWeek(d.date, week)).length;
  const candidates: [number, string, string][] = [
    [sum(harvests.map((h) => h.grams)), 'gramo', 'gramos'],
    [waterings?.count || 0, 'riego', 'riegos'],
    [waterings?.liters || 0, 'litro', 'litros'],
    [tank?.count || 0, 'control', 'controles'],
    [photos.length, 'foto', 'fotos'],
    [streak > 1 ? streak : 0, 'día de racha', 'días de racha'],
    [readings, 'medición', 'mediciones'],
    [notes, 'nota', 'notas'],
  ];

  const main = pairs[0]?.crop || cultivations.find((c) => c.id === photos[photos.length - 1]?.cultivationId) || growing[0] || cultivations[0];
  return {
    week,
    active: hadActivity(input, week),
    cover: main ? getCropCoverImage(main) : CROP_COVER_IMAGES['indoor-vege'],
    waterings,
    tank,
    climates: places.flatMap((p) => p.climate || []).slice(0, MAX_CLIMATES),
    photos,
    cropNames: Object.fromEntries(cultivations.map((c) => [c.id, c.name])),
    pairs,
    harvests,
    todos,
    nextHarvest: nextHarvest ? { name: nextHarvest.card.name, days: nextHarvest.daysToHarvest } : null,
    numbers: candidates.filter(([n]) => n > 0).slice(0, 4).map(([n, one, many]) => ({ value: num(n, n < 100 ? 1 : 0), label: n === 1 ? one : many })),
  };
}

/** Las fotos del afiche: el antes y el ahora de la planta que mejor viene o, sin comparación, las últimas de la semana. */
export function posterPhotos(recap: WeekRecap, comments: Record<string, PhotoComment>): { photos: PhotoRecord[]; name: string } {
  const pair = recap.pairs.find((p) => !comments[p.id]?.alert) || recap.pairs[0];
  if (pair) return { photos: [pair.before, pair.after], name: pair.plant };
  const photos = recap.photos.slice(-2);
  const names = new Set(photos.map((p) => recap.cropNames[p.cultivationId]));
  return { photos, name: (names.size === 1 && [...names][0]) || '' };
}

/** Los pendientes de la semana que viene: primero lo que la IA vio en las fotos, y de eso lo que preocupa. */
export function recapTodos(recap: WeekRecap, comments: Record<string, PhotoComment>): RecapTodo[] {
  const fromPhotos = recap.pairs
    .map((p) => ({ pair: p, comment: comments[p.id] }))
    .filter(({ comment }) => comment?.action)
    .sort((a, b) => Number(b.comment.alert) - Number(a.comment.alert))
    .map(({ pair, comment }): RecapTodo => ({ id: `foto-${pair.id}`, title: comment.action!, why: `${pair.plant}: ${comment.title}`, cultivationId: pair.crop.id }));
  return [...fromPhotos, ...recap.todos].slice(0, MAX_TODOS);
}
