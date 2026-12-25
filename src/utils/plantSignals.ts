/**
 * Lo que los registros del cultivo dicen cuando algo anda mal: cómo viene el pH, la EC, el riego, lo que se le dio, el
 * clima, la luz y la etapa. Cada dato queda con su rango y con los problemas a los que apunta o que descarta
 * (ids de src/data/plantProblems).
 *
 * No usa la IA: va en el pedido para que la IA lo tenga en cuenta, arma la tarjeta «Tus datos» y ordena lo que puede ser
 * (src/utils/plantDiagnosis.ts).
 */
import type { AIPhotoAnalysis, Cultivation, EnvironmentRecord, Genetics, GrowMethod, PhotoRecord, Watering } from '../types';
import { plantProblem } from '../data/plantProblems';
import { calculateIrrigationForecast, parseWateringTimestamp } from '../services/irrigationForecastService';
import {
  FLOWER_HUMIDITY_HIGH_PCT,
  HUMIDITY_CRITICAL_LOW_PCT,
  RUNOFF_EC_RATIO_ALERT,
  TEMP_HIGH_ALERT_C,
  TEMP_LOW_ALERT_C,
  VEG_HUMIDITY_LOW_PCT,
} from './agronomicThresholds';
import { checkReading, feedPhaseFor, feedTargetFor, type FeedRange } from './feedTargets';
import { GROW_METHOD_LABEL, growMethodOf } from './growMethod';
import { buildCultivationStageSchedule, daysBetween, getLocalTodayDateOnly, isFloweringStage } from './growthStageUtils';
import { SOLUTION_CHANGE_DAYS, TANK_TEMP_RANGE } from './hydroTank';
import { savedInBrief, type SavedDiagnosis } from './plantDiagnosis';
import { ecInMs } from './readings';

export type SignalId = 'riego' | 'maceta' | 'ph' | 'ec' | 'drenaje' | 'comida' | 'agua' | 'temperatura' | 'humedad' | 'luz' | 'etapa' | 'cambio';

/** bien: en rango; bajo / alto: fuera de rango; ojo: algo para tener en cuenta; falta: no está anotado. */
export type SignalStatus = 'bien' | 'bajo' | 'alto' | 'ojo' | 'falta';

export interface PlantSignal {
  id: SignalId;
  label: string;
  /** Corto, para mostrar grande: «5,2», «hace 9 días». */
  value: string;
  status: SignalStatus;
  /** Qué quiere decir, en una oración. */
  text: string;
  /** Para dibujarlo en una regla: el rango bueno y dónde cayó. */
  gauge?: { value: number; min: number; max: number; from: number; to: number; unit?: string };
  /** Problemas a los que apunta. */
  supports: string[];
  /** Problemas que con este dato no cierran. */
  against: string[];
}

export type Since = 'hoy' | 'dias' | 'semana' | 'mas';
export type Change = 'trasplante' | 'fertilizante' | 'luz' | 'poda' | 'rociado' | 'clima' | 'ninguno';
export type SoilFeel = 'seca' | 'humeda' | 'empapada';
export type WaterKind = 'canilla' | 'filtrada' | 'lluvia' | 'pozo';
export type FeedKind = 'nada' | 'crecimiento' | 'floracion' | 'organico' | 'calmag';
export type Where = 'arriba' | 'medio' | 'abajo' | 'toda' | 'cogollo' | 'tallo' | 'raiz';

/** Lo que cuenta la persona antes de analizar. Todo es opcional. */
export interface PlantAnswers {
  where?: Where[];
  since?: Since;
  changes?: Change[];
  soil?: SoilFeel;
  water?: WaterKind;
  feeding?: FeedKind[];
  ph?: number;
  /** Una duda escrita. */
  question?: string;
}

export interface CropRecords {
  waterings: Watering[];
  envRecords: EnvironmentRecord[];
  photos?: PhotoRecord[];
  genetics?: Genetics[];
}

export interface PlantSignals {
  method: GrowMethod;
  /** «Floración, semana 5». */
  stageText: string;
  flowerWeek: number | null;
  signals: PlantSignal[];
}

/** Cuántos días para atrás se mira el clima y lo que se le dio. */
const CLIMATE_DAYS = 7;
const FEED_DAYS = 28;
/** pH: a partir de acá ya no es «un poco». */
const PH_VERY_LOW = 5.5;
const PH_VERY_HIGH = 7.2;

const LOW_PH = ['falta-calcio', 'falta-magnesio', 'falta-potasio', 'bloqueo-ph'];
const HIGH_PH = ['falta-hierro', 'falta-manganeso', 'falta-zinc', 'falta-boro', 'falta-cobre', 'bloqueo-ph'];
const HUNGRY = ['falta-nitrogeno', 'falta-potasio', 'falta-fosforo', 'falta-magnesio', 'falta-azufre'];
const TOO_MUCH = ['exceso-fertilizante', 'exceso-nitrogeno', 'exceso-amonio'];
const DROWNED = ['exceso-riego', 'raiz-podrida', 'mosquita-sustrato'];

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const dec = (v: number, digits = 1) => v.toFixed(digits).replace('.', ',');
const round = (v: number) => dec(v, Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1);
const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const ago = (days: number) => (days <= 0 ? 'hoy' : days === 1 ? 'ayer' : `hace ${days} días`);
const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

function flowerWeekOf(crop: Cultivation, genetics: Genetics[], today: string): number | null {
  const schedule = buildCultivationStageSchedule(crop, genetics);
  if (!isFloweringStage(schedule.activeStage?.name)) return null;
  const start = schedule.activeStage.actualStartDate || crop.floweringStartDate || crop.stageStartDate || schedule.activeStage.startDate;
  return start ? Math.floor(Math.max(0, daysBetween(start, today)) / 7) + 1 : null;
}

/** Lo que dicen los registros (y lo que se contestó) sobre esta planta. */
export function plantSignals(crop: Cultivation, records: CropRecords, answers: PlantAnswers = {}, now: Date = new Date()): PlantSignals {
  const method = growMethodOf(crop);
  const today = getLocalTodayDateOnly(now);
  const flowerWeek = flowerWeekOf(crop, records.genetics || [], today);
  const phase = feedPhaseFor(crop);
  const seedling = phase === 'plantula';
  const waterings = records.waterings
    .filter((w) => w.cultivationId === crop.id && w.date <= today)
    .sort((a, b) => parseWateringTimestamp(b.date, b.time) - parseWateringTimestamp(a.date, a.time));
  const target = feedTargetFor(crop, waterings);
  const signals: PlantSignal[] = [];
  const add = (s: Omit<PlantSignal, 'supports' | 'against'> & { supports?: string[]; against?: string[] }) =>
    signals.push({ ...s, supports: s.supports || [], against: s.against || [] });

  stage();
  if (method === 'hidro') tank();
  else watering();
  acidity();
  salts();
  food();
  waterKind();
  climate();
  light();
  changes();

  return { method, stageText: stageText(), flowerWeek, signals };

  function stageText(): string {
    const name = crop.currentStage || 'Vegetativo';
    if (flowerWeek) return `Floración, semana ${flowerWeek}`;
    const since = crop.stageStartDate ? Math.max(1, daysBetween(crop.stageStartDate, today) + 1) : null;
    return since ? `${name}, día ${since}` : name;
  }

  function stage() {
    if (flowerWeek && flowerWeek >= 6) {
      add({
        id: 'etapa',
        label: 'Etapa',
        value: `semana ${flowerWeek} de flora`,
        status: 'ojo',
        text: 'A esta altura es normal que las hojas grandes se pongan amarillas.',
        supports: ['envejecimiento', 'cosecha'],
        against: ['falta-nitrogeno'],
      });
    } else if (flowerWeek) {
      add({ id: 'etapa', label: 'Etapa', value: `semana ${flowerWeek} de flora`, status: 'bien', text: 'Todavía es temprano para que las hojas se apaguen solas.', against: ['envejecimiento', 'cosecha'] });
    } else if (seedling) {
      add({ id: 'etapa', label: 'Etapa', value: 'plántula', status: 'ojo', text: 'Tan chica no necesita comida: lo que más la complica es el agua de más.', supports: ['mal-de-plantula'], against: ['envejecimiento', 'cosecha', ...HUNGRY] });
    } else {
      add({ id: 'etapa', label: 'Etapa', value: stageText().toLowerCase(), status: 'bien', text: 'Está creciendo: todavía no tendría que perder hojas por edad.', against: ['envejecimiento', 'cosecha'] });
    }
  }

  /** Cada cuánto se riega, hace cuánto fue el último y cómo está la tierra. */
  function watering() {
    const feel = answers.soil;
    const real = waterings.filter((w) => w.volumeLiters > 0);
    const last = real[0];
    if (last) {
      const days = daysBetween(last.date, today);
      const forecast = calculateIrrigationForecast(crop, real, records.envRecords, now);
      const late = forecast.wateringWindowEnd ? now.getTime() > parseWateringTimestamp(...(forecast.wateringWindowEnd.split('T') as [string, string])) : false;
      const gaps = real.slice(0, 5).map((w, i) => (real[i + 1] ? daysBetween(real[i + 1].date, w.date) : null)).filter(isNum);
      const often = gaps.length >= 3 && gaps.reduce((a, b) => a + b, 0) / gaps.length < 1.6 && method !== 'sustrato' && (crop.substrate?.potVolumeLiters || 0) >= 5;
      const heavy = real.slice(0, 4).filter((w) => w.potLiftBeforeWatering === 'heavy').length;
      const flood = seedling && (crop.substrate?.potVolumeLiters || 0) > 0 && last.volumeLiters > crop.substrate.potVolumeLiters * 0.25;
      const base = { id: 'riego' as const, label: 'Último riego', value: ago(days) };
      if (late && days >= 3 && feel !== 'empapada' && feel !== 'humeda') {
        add({ ...base, status: 'alto', text: `Pasó más tiempo que el que venís dejando entre riegos.`, supports: ['falta-riego'], against: DROWNED });
      } else if (heavy >= 2 || often || flood) {
        const why = flood ? 'Le pusiste mucha agua para lo chica que es.' : heavy >= 2 ? 'Varias veces la regaste con la maceta todavía pesada.' : 'La regás casi todos los días.';
        add({ ...base, status: 'ojo', text: `${why} La raíz necesita que la tierra se seque un poco.`, supports: flood ? [...DROWNED, 'mal-de-plantula'] : DROWNED, against: ['falta-riego'] });
      } else {
        add({ ...base, status: 'bien', text: gaps.length ? `Venís regando cada ${plural(Math.round(gaps.reduce((a, b) => a + b, 0) / gaps.length) || 1, 'día', 'días')}, parejo.` : 'Es el único que hay anotado.', against: days <= 1 ? ['falta-riego'] : [] });
      }
    } else if (!feel) {
      add({ id: 'riego', label: 'Riegos', value: 'sin anotar', status: 'falta', text: 'Si los anotás, puedo decirte si es agua de más o de menos.' });
    }
    if (feel === 'empapada') add({ id: 'maceta', label: 'La tierra', value: 'empapada', status: 'alto', text: 'Mojada varios días la raíz no respira, y arriba parece sed.', supports: DROWNED, against: ['falta-riego', 'calor'] });
    if (feel === 'seca') add({ id: 'maceta', label: 'La tierra', value: 'seca', status: 'bajo', text: 'Sin agua la planta tampoco puede tomar la comida.', supports: ['falta-riego'], against: DROWNED });
    if (feel === 'humeda') add({ id: 'maceta', label: 'La tierra', value: 'apenas húmeda', status: 'bien', text: 'Está bien de agua ahora mismo.', against: ['falta-riego', 'exceso-riego'] });
  }

  /** Hidroponía: la temperatura del agua y hace cuánto se cambió. */
  function tank() {
    const temp = waterings.map((w) => w.waterTempC).find(isNum);
    if (isNum(temp)) {
      const hot = temp > TANK_TEMP_RANGE.max;
      add({
        id: 'riego',
        label: 'Agua del tanque',
        value: `${round(temp)} °C`,
        status: hot ? 'alto' : temp < 16 ? 'bajo' : 'bien',
        text: hot ? 'Tibia tiene menos oxígeno: así se pudre la raíz.' : temp < 16 ? 'Muy fría: la planta come más lento.' : 'Buena temperatura para la raíz.',
        gauge: { value: temp, min: TANK_TEMP_RANGE.min, max: TANK_TEMP_RANGE.max, from: 12, to: 30, unit: '°C' },
        supports: hot ? ['raiz-podrida', 'exceso-riego'] : temp < 16 ? ['frio', 'falta-fosforo'] : [],
        against: hot || temp < 16 ? [] : ['raiz-podrida'],
      });
    }
    const change = waterings.find((w) => w.solutionChange);
    const days = change ? daysBetween(change.date, today) : null;
    if (days !== null) {
      const late = days > SOLUTION_CHANGE_DAYS;
      add({
        id: 'maceta',
        label: 'Cambio de solución',
        value: ago(days),
        status: late ? 'alto' : 'bien',
        text: late ? 'Pasadas dos semanas quedan unas sales de más y otras de menos.' : 'Está dentro de las dos semanas.',
        supports: late ? ['exceso-fertilizante', 'bloqueo-ph'] : [],
      });
    } else if (!isNum(temp)) {
      add({ id: 'riego', label: 'El tanque', value: 'sin anotar', status: 'falta', text: 'Con la temperatura y el último cambio puedo descartar la raíz.' });
    }
  }

  function acidity() {
    // living soil: la tierra lo regula, así que solo se mira si está muy lejos
    const range: FeedRange = target?.ph || { min: 6, max: 7.2, target: 6.6 };
    const last = waterings.find((w) => isNum(w.phIn) && w.phIn! > 0);
    const out = waterings.find((w) => isNum(w.phRunoff) && w.phRunoff! > 0);
    const value = answers.ph ?? (last && daysBetween(last.date, today) <= 30 ? last.phIn : undefined);
    if (!isNum(value)) {
      if (method !== 'living_soil') add({ id: 'ph', label: 'pH del agua', value: 'sin medir', status: 'falta', text: 'Es lo primero que conviene medir: corrido, no la deja comer.' });
      return;
    }
    // si lo que sale por abajo está más lejos del rango, es lo que siente la raíz
    const drain = out && daysBetween(out.date, today) <= 30 && (out.phRunoff! < range.min - 0.3 || out.phRunoff! > range.max + 0.5) ? out.phRunoff! : null;
    const ph = drain !== null && checkReading(value, range) === 'bien' ? drain : value;
    const status = checkReading(ph, range);
    const far = ph <= PH_VERY_LOW || ph >= PH_VERY_HIGH;
    const gauge = { value: ph, min: range.min, max: range.max, from: 4.5, to: 8.5 };
    const label = ph === drain ? 'pH del drenaje' : 'pH del agua';
    const ideal = `${dec(range.min)} a ${dec(range.max)}`;
    if (status === 'bajo') {
      add({
        id: 'ph', label, value: dec(ph), status, gauge,
        text: far ? `Muy bajo (lo ideal es ${ideal}): se traban el calcio y el magnesio, y se suelta manganeso.` : `Un poco bajo: lo ideal es ${ideal}. Se empiezan a trabar el calcio y el magnesio.`,
        supports: far ? [...LOW_PH, 'falta-fosforo', 'exceso-manganeso', 'falta-molibdeno'] : LOW_PH,
        against: HIGH_PH.filter((id) => !LOW_PH.includes(id)),
      });
    } else if (status === 'alto') {
      add({
        id: 'ph', label, value: dec(ph), status, gauge,
        text: far ? `Muy alto (lo ideal es ${ideal}): el hierro y los micronutrientes quedan trabados.` : `Un poco alto: lo ideal es ${ideal}. Se empieza a trabar el hierro.`,
        supports: far ? [...HIGH_PH, 'falta-fosforo'] : HIGH_PH,
        against: ['exceso-manganeso', 'falta-molibdeno'],
      });
    } else {
      add({ id: 'ph', label, value: dec(ph), status, gauge, text: `En su lugar: lo ideal es ${ideal}.`, against: ['bloqueo-ph', 'exceso-manganeso'] });
    }
  }

  function salts() {
    if (!target) return;
    const last = waterings.find((w) => isNum(w.ecIn) && w.ecIn! > 0);
    const both = waterings.find((w) => isNum(w.ecIn) && w.ecIn! > 0 && isNum(w.ecRunoff) && w.ecRunoff! > 0);
    if (last && daysBetween(last.date, today) <= 30) {
      const ec = ecInMs(last.ecIn!);
      const status = checkReading(ec, target.ec);
      add({
        id: 'ec',
        label: 'Comida en el agua (EC)',
        value: dec(ec),
        status,
        gauge: { value: ec, min: target.ec.min, max: target.ec.max, from: 0, to: 3.5 },
        text:
          status === 'alto'
            ? `Es más fuerte que lo que pide esta etapa (hasta ${dec(target.ec.max)}).`
            : status === 'bajo'
              ? `Es poca para esta etapa: anda entre ${dec(target.ec.min)} y ${dec(target.ec.max)}.`
              : 'Justa para esta etapa.',
        supports: status === 'alto' ? TOO_MUCH : status === 'bajo' ? HUNGRY : [],
        against: status === 'alto' ? ['falta-nitrogeno', 'falta-azufre'] : status === 'bajo' ? TOO_MUCH : [],
      });
    }
    if (both && daysBetween(both.date, today) <= 30) {
      const ratio = ecInMs(both.ecRunoff!) / ecInMs(both.ecIn!);
      if (ratio > RUNOFF_EC_RATIO_ALERT) {
        add({
          id: 'drenaje',
          label: 'Lo que sale por abajo',
          value: `EC ${dec(ecInMs(both.ecRunoff!))}`,
          status: 'alto',
          text: `Sale mucho más cargada que lo que entra (${dec(ecInMs(both.ecIn!))}): se están juntando sales.`,
          supports: ['exceso-fertilizante', 'bloqueo-ph', 'falta-potasio'],
        });
      } else {
        add({ id: 'drenaje', label: 'Lo que sale por abajo', value: `EC ${dec(ecInMs(both.ecRunoff!))}`, status: 'bien', text: 'Parecida a la que entra: no se juntan sales.', against: ['exceso-fertilizante'] });
      }
    }
  }

  /** Qué se le estuvo dando: los productos de los últimos riegos y lo que se contestó. */
  function food() {
    const recent = waterings.filter((w) => daysBetween(w.date, today) <= FEED_DAYS);
    const fed = recent.filter((w) => w.productsUsed?.length || (method !== 'living_soil' && isNum(w.ecIn) && ecInMs(w.ecIn!) >= 1));
    const names = [...new Set(recent.flatMap((w) => (w.productsUsed || []).map((p) => p.name.trim())).filter(Boolean))];
    const all = norm(names.join(' '));
    const said = answers.feeding || [];
    const grow = /grow|crec|veg/.test(all) || said.includes('crecimiento');
    const bloom = /bloom|flor|\bpk\b|engord|boost|big ?bud/.test(all) || said.includes('floracion');
    const calmag = /cal.?mag|calcio|magnesi|epsom/.test(all) || said.includes('calmag');
    const label = 'Lo que le diste';
    if (names.length || said.some((f) => f !== 'nada')) {
      const list = names.length ? names.slice(0, 2).join(' y ') : said.map((f) => FEED_LABEL[f]).join(' y ');
      if (grow && !bloom && flowerWeek) {
        add({ id: 'comida', label, value: list, status: 'ojo', text: 'Parece de crecimiento, y ya está en flora: trae mucho nitrógeno y poco potasio.', supports: ['exceso-nitrogeno', 'falta-potasio', 'falta-fosforo'] });
      } else {
        const every = recent.length >= 4 && fed.length === recent.length;
        add({
          id: 'comida',
          label,
          value: list,
          status: every ? 'ojo' : 'bien',
          text: every ? 'En todos los riegos del último mes: conviene intercalar uno de agua sola.' : fed.length ? `En ${plural(fed.length, 'riego', 'riegos')} de los últimos ${recent.length}.` : 'Lo tengo en cuenta para el diagnóstico.',
          supports: every && method !== 'hidro' ? ['exceso-fertilizante'] : [],
          against: calmag ? ['falta-calcio', 'falta-magnesio'] : [],
        });
      }
    } else if ((said.includes('nada') || recent.length >= 3) && fed.length === 0 && method !== 'living_soil' && !seedling) {
      add({ id: 'comida', label, value: 'solo agua', status: 'ojo', text: 'Hace un mes que no come: la tierra se gasta y empieza a faltarle.', supports: HUNGRY, against: TOO_MUCH });
    } else if (method === 'living_soil') {
      add({ id: 'comida', label, value: 'solo agua', status: 'bien', text: 'En tierra viva es lo que va: la comida sale de la tierra.', against: TOO_MUCH });
    } else if (!seedling && !fed.length) {
      add({ id: 'comida', label, value: 'sin anotar', status: 'falta', text: 'Saber qué fertilizante usás ayuda a separar lo que falta de lo que sobra.' });
    }
  }

  function waterKind() {
    const kind = answers.water;
    if (!kind) return;
    const fedCalMag = signals.some((s) => s.id === 'comida' && s.against.includes('falta-calcio'));
    if ((kind === 'filtrada' || kind === 'lluvia') && !fedCalMag && method !== 'living_soil') {
      add({ id: 'agua', label: 'El agua', value: kind === 'lluvia' ? 'de lluvia' : 'filtrada', status: 'ojo', text: 'No trae calcio ni magnesio: hay que agregárselos.', supports: ['falta-calcio', 'falta-magnesio', 'falta-azufre', 'falta-boro'] });
    } else if (kind === 'canilla' || kind === 'pozo') {
      add({ id: 'agua', label: 'El agua', value: kind === 'pozo' ? 'de pozo' : 'de la canilla', status: 'bien', text: 'Suele ser dura: trae calcio, y con el tiempo sube el pH.', supports: kind === 'pozo' ? ['falta-hierro', 'bloqueo-ph', 'exceso-boro'] : ['falta-hierro', 'bloqueo-ph'], against: ['falta-calcio'] });
    }
  }

  function climate() {
    const recent = records.envRecords.filter((e) => e.cultivationId === crop.id && daysBetween(e.date, today) <= CLIMATE_DAYS && e.date <= today);
    const temps = recent.map((e) => e.temperatureC).filter(isNum);
    const hums = recent.map((e) => e.humidityPct).filter(isNum);
    if (!temps.length) {
      add({ id: 'temperatura', label: 'Clima', value: 'sin anotar', status: 'falta', text: 'Con la temperatura y la humedad puedo descartar calor, frío y hongos.' });
      return;
    }
    const hi = Math.max(...temps);
    const lo = Math.min(...temps);
    const gauge = (value: number) => ({ value, min: 18, max: 28, from: 5, to: 42, unit: '°C' });
    if (hi > TEMP_HIGH_ALERT_C) add({ id: 'temperatura', label: 'Temperatura', value: `${round(hi)} °C`, status: 'alto', gauge: gauge(hi), text: 'Fue la máxima de esta semana. Arriba de 30 °C pierde más agua que la que toma.', supports: ['calor', 'aranuela', 'falta-riego'], against: ['frio'] });
    else if (lo < TEMP_LOW_ALERT_C) add({ id: 'temperatura', label: 'Temperatura', value: `${round(lo)} °C`, status: 'bajo', gauge: gauge(lo), text: 'Fue la mínima de esta semana. Con frío la raíz toma poco, sobre todo fósforo.', supports: lo < 15 ? ['frio', 'falta-fosforo', 'exceso-riego'] : ['frio'], against: ['calor'] });
    else add({ id: 'temperatura', label: 'Temperatura', value: `${round(lo)} a ${round(hi)} °C`, status: 'bien', gauge: gauge((hi + lo) / 2), text: 'Estuvo cómoda toda la semana.', against: ['calor', 'frio'] });
    if (!hums.length) return;
    const top = Math.max(...hums);
    const low = Math.min(...hums);
    const wet = flowerWeek !== null && top > FLOWER_HUMIDITY_HIGH_PCT;
    const dry = low < HUMIDITY_CRITICAL_LOW_PCT || (flowerWeek === null && low < VEG_HUMIDITY_LOW_PCT);
    const hg = (value: number) => ({ value, min: flowerWeek ? 40 : 50, max: flowerWeek ? 55 : 70, from: 10, to: 100, unit: '%' });
    if (wet) add({ id: 'humedad', label: 'Humedad', value: `${round(top)} %`, status: 'alto', gauge: hg(top), text: 'Alta para flora: es la que buscan los hongos.', supports: ['botrytis', 'oidio', 'mancha-foliar'] });
    else if (dry) add({ id: 'humedad', label: 'Humedad', value: `${round(low)} %`, status: 'bajo', gauge: hg(low), text: 'Aire seco: transpira de más y a la arañuela le encanta.', supports: ['calor', 'aranuela', 'falta-calcio'] });
    else add({ id: 'humedad', label: 'Humedad', value: low === top ? `${round(top)} %` : `${round(low)} a ${round(top)} %`, status: 'bien', gauge: hg((top + low) / 2), text: 'Buena para esta etapa.' });
  }

  function light() {
    const cm = crop.lighting?.distanceCm;
    const ppfd = records.envRecords.filter((e) => e.cultivationId === crop.id && isNum(e.ppfd) && e.ppfd! > 0 && daysBetween(e.date, today) <= FEED_DAYS).sort((a, b) => b.date.localeCompare(a.date))[0]?.ppfd;
    if (crop.type === 'Outdoor') return;
    if (isNum(ppfd) && ppfd > 1000) add({ id: 'luz', label: 'Luz', value: `${Math.round(ppfd)} PPFD`, status: 'alto', text: 'Es muchísima: puede decolorar las puntas.', supports: ['luz-quema', 'calor'], against: ['falta-luz'] });
    else if (isNum(ppfd) && ppfd < (seedling ? 100 : 250)) add({ id: 'luz', label: 'Luz', value: `${Math.round(ppfd)} PPFD`, status: 'bajo', text: 'Es poca: se va a estirar buscándola.', supports: ['falta-luz'], against: ['luz-quema'] });
    else if (isNum(cm) && cm > 0 && cm < 30) add({ id: 'luz', label: 'Lámpara', value: `a ${Math.round(cm)} cm`, status: 'alto', text: 'Está muy cerca de las puntas: conviene dejar 30 cm o más.', supports: ['luz-quema', 'calor'], against: ['falta-luz'] });
    else if (isNum(cm) && cm > 0) add({ id: 'luz', label: 'Lámpara', value: `a ${Math.round(cm)} cm`, status: cm > 80 && !flowerWeek ? 'ojo' : 'bien', text: cm > 80 && !flowerWeek ? 'Está lejos: si se estira, acercala de a poco.' : 'A buena distancia.', supports: cm > 80 && !flowerWeek ? ['falta-luz'] : [], against: cm > 80 ? ['luz-quema'] : [] });
  }

  function changes() {
    const did = (answers.changes || []).filter((c) => c !== 'ninguno');
    if (!did.length) return;
    const supports = did.flatMap((c) => CHANGE_SUPPORTS[c]);
    add({ id: 'cambio', label: 'Cambio reciente', value: did.map((c) => CHANGE_LABEL[c]).join(' y '), status: 'ojo', text: 'Lo que empezó justo después de un cambio suele venir de ahí.', supports: [...new Set(supports)] });
  }
}

/** Lo que se sabe de una planta que no está en sus cultivos: solo lo que contestó. */
const strangerSignals = (answers: PlantAnswers, now: Date) =>
  plantSignals({ id: '', userId: '', name: '', geneticsName: '', startDate: getLocalTodayDateOnly(now), type: 'Indoor', plantCount: 1, currentStage: 'Vegetativo' } as Cultivation, { waterings: [], envRecords: [] }, answers, now);

/** Qué conviene anotar y para qué sirve cada cosa: lo que se muestra cuando no hay ningún dato. */
export const worthNoting = () => strangerSignals({}, new Date()).signals.filter((s) => s.status === 'falta');

/** Si no eligió un cultivo, solo cuenta lo que contestó (sin etapa ni registros). */
export function looseSignals(answers: PlantAnswers, now: Date = new Date()): PlantSignals {
  const told: Partial<Record<SignalId, boolean>> = { maceta: !!answers.soil, ph: isNum(answers.ph), agua: !!answers.water, comida: !!answers.feeding?.length, cambio: true };
  const all = strangerSignals(answers, now);
  return { ...all, stageText: '', signals: all.signals.filter((s) => told[s.id]) };
}

export const FEED_LABEL: Record<FeedKind, string> = {
  nada: 'solo agua',
  crecimiento: 'de crecimiento',
  floracion: 'de floración',
  organico: 'orgánico',
  calmag: 'CalMag',
};

export const CHANGE_LABEL: Record<Change, string> = {
  trasplante: 'trasplante',
  fertilizante: 'fertilizante nuevo',
  luz: 'cambio de luz',
  poda: 'poda',
  rociado: 'rociado',
  clima: 'calor o frío',
  ninguno: 'nada',
};

const CHANGE_SUPPORTS: Record<Change, string[]> = {
  trasplante: ['trasplante', 'exceso-riego'],
  fertilizante: ['exceso-fertilizante', 'exceso-nitrogeno', 'exceso-amonio'],
  luz: ['luz-quema', 'calor'],
  poda: ['golpe'],
  rociado: ['rociado'],
  clima: ['calor', 'frio'],
  ninguno: [],
};

export const WHERE_LABEL: Record<Where, string> = {
  arriba: 'arriba, en las hojas nuevas',
  medio: 'en el medio',
  abajo: 'abajo, en las hojas viejas',
  toda: 'en toda la planta',
  cogollo: 'en los cogollos',
  tallo: 'en el tallo',
  raiz: 'en la tierra o la raíz',
};
export const SINCE_LABEL: Record<Since, string> = { hoy: 'hoy', dias: 'hace unos días', semana: 'hace una semana', mas: 'hace más de una semana' };
export const SOIL_LABEL: Record<SoilFeel, string> = { seca: 'seca', humeda: 'húmeda', empapada: 'empapada' };
export const WATER_LABEL: Record<WaterKind, string> = { canilla: 'de la canilla', filtrada: 'filtrada', lluvia: 'de lluvia', pozo: 'de pozo' };

/** Para el pedido a la IA: lo que contó la persona, un renglón por cosa. */
export function answersForPrompt(a: PlantAnswers): string {
  return [
    a.where?.length && `- Lo ve ${a.where.map((w) => WHERE_LABEL[w]).join('; ')}`,
    a.since && `- Empezó ${SINCE_LABEL[a.since]}`,
    a.changes?.length && (a.changes.includes('ninguno') ? '- No cambió nada hace poco' : `- Cambió hace poco: ${a.changes.map((c) => CHANGE_LABEL[c]).join(', ')}`),
    a.soil && `- La tierra está ${SOIL_LABEL[a.soil]}`,
    a.water && `- Riega con agua ${WATER_LABEL[a.water]}`,
    a.feeding?.length && (a.feeding.includes('nada') ? '- No le pone fertilizante' : `- Fertilizante: ${a.feeding.map((k) => FEED_LABEL[k]).join(', ')}`),
    isNum(a.ph) && `- El pH del agua con que riega es ${dec(a.ph)}`,
  ].filter(Boolean).join('\n');
}

/** Para el pedido a la IA: un renglón por dato, sin los que faltan. */
export function signalsForPrompt(s: PlantSignals): string {
  const known = s.signals.filter((x) => x.status !== 'falta').map((x) => `- ${x.label}: ${x.value}${x.status === 'bien' ? ' (bien)' : x.status === 'ojo' ? '' : ` (${x.status})`}. ${x.text}`);
  const missing = s.signals.filter((x) => x.status === 'falta').map((x) => x.label);
  return [
    s.stageText && `- Se cultiva en: ${GROW_METHOD_LABEL[s.method]}`,
    s.stageText && `- Etapa: ${s.stageText}`,
    ...known.filter((l) => !l.startsWith('- Etapa')),
    missing.length ? `- Sin anotar: ${missing.join(', ')}` : '',
  ].filter(Boolean).join('\n');
}

const VERDICT = { si: 'dijo que acertaste', 'mas-o-menos': 'dijo que acertaste a medias', no: 'dijo que NO era eso' };
/** Qué contestó después: si acertó, o cuál de las posibilidades era. */
const verdict = ({ feedback, was }: SavedDiagnosis) => {
  const found = was && plantProblem(was)?.name;
  return feedback ? ` (${found ? `después dijo que era: ${found}` : VERDICT[feedback]})` : '';
};

/** Lo que Cultiveta IA ya le dijo de esta planta: si el problema sigue, o si no era eso, cambia lo que hay que buscar. */
export function pastForPrompt(history: AIPhotoAnalysis[], cropId: string): string {
  const today = getLocalTodayDateOnly();
  return history
    .filter((a) => a.diagnosis && cropId && a.cultivationId === cropId && a.possibleCauses[0])
    .map((a) => ({ a, days: Math.max(0, daysBetween(a.date, today)) }))
    .filter(({ days }) => days <= 45)
    .sort((x, y) => y.a.createdAt.localeCompare(x.a.createdAt))
    .slice(0, 3)
    .map(({ a, days }) => `- ${days ? `Hace ${days} ${days === 1 ? 'día' : 'días'}` : 'Hoy mismo'} le dijiste: «${savedInBrief(a)}»${verdict(a.diagnosis!)}.`)
    .join('\n');
}
