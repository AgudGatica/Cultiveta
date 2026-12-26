import {
  Cultivation,
  CultivationGrowthStage,
  CultivationStageName,
  CultivationType,
  Genetics,
  PhotoperiodType,
  StageDateKnowledge,
} from '../types';
import { cycleFromLighting, withLightHours, type LightCycle } from './lightCycle';
import { darkHoursFor, isFlowerCycle } from './photoperiods';

export interface StagePreset {
  id: string;
  name: string;
  description: string;
  stages: Array<{
    name: CultivationStageName;
    expectedDurationDays: number;
    photoperiodHoursLight?: number;
    targetTempMinC?: number;
    targetTempMaxC?: number;
    targetHumidityMinPct?: number;
    targetHumidityMaxPct?: number;
    notes?: string;
  }>;
}

export const STAGE_PRESETS: StagePreset[] = [
  {
    id: 'indoor_photoperiodic',
    name: 'Indoor Fotoperiódica (4 sem vege + 8-9 sem flora)',
    description: 'Esquema clásico para semillas fotoperiódicas en carpa indoor.',
    stages: [
      {
        name: 'Germinación',
        expectedDurationDays: 7,
        photoperiodHoursLight: 18,
        targetTempMinC: 22,
        targetTempMaxC: 26,
        targetHumidityMinPct: 70,
        targetHumidityMaxPct: 85,
        notes: 'Humedad constante, oscuridad inicial o luz muy tenue.',
      },
      {
        name: 'Plántula',
        expectedDurationDays: 14,
        photoperiodHoursLight: 18,
        targetTempMinC: 22,
        targetTempMaxC: 26,
        targetHumidityMinPct: 65,
        targetHumidityMaxPct: 75,
        notes: 'Desarrollo de primeros pares de hojas y enraizamiento.',
      },
      {
        name: 'Vegetativo',
        expectedDurationDays: 28,
        photoperiodHoursLight: 18,
        targetTempMinC: 22,
        targetTempMaxC: 28,
        targetHumidityMinPct: 55,
        targetHumidityMaxPct: 70,
        notes: 'Fase de crecimiento foliar, podas (apical, FIM) y entrenamiento LST.',
      },
      {
        name: 'Floración',
        expectedDurationDays: 56, // 8 semanas desde el 12/12, preflora y maduración incluidas
        photoperiodHoursLight: 12,
        targetTempMinC: 20,
        targetTempMaxC: 26,
        targetHumidityMinPct: 40,
        targetHumidityMaxPct: 55,
        notes: 'Empieza el día del cambio a 12/12. Semanas 1–3: preflora (estiramiento y primeros pelos); después, engorde de cogollos; los últimos ~10 días, maduración y lavado de raíces.',
      },
      {
        name: 'Cosecha',
        expectedDurationDays: 2,
        photoperiodHoursLight: 0,
        targetTempMinC: 18,
        targetTempMaxC: 22,
        targetHumidityMinPct: 45,
        targetHumidityMaxPct: 55,
        notes: 'Corte de plantas, manicurado en fresco o en seco.',
      },
      {
        name: 'Secado',
        expectedDurationDays: 14,
        photoperiodHoursLight: 0,
        targetTempMinC: 18,
        targetTempMaxC: 21,
        targetHumidityMinPct: 55,
        targetHumidityMaxPct: 62,
        notes: 'Espacio oscuro y ventilado sin aire directo.',
      },
      {
        name: 'Curado',
        expectedDurationDays: 30,
        photoperiodHoursLight: 0,
        targetTempMinC: 17,
        targetTempMaxC: 20,
        targetHumidityMinPct: 58,
        targetHumidityMaxPct: 62,
        notes: 'Frascos herméticos de vidrio con apertura diaria.',
      },
    ],
  },
  {
    id: 'autoflowering',
    name: 'Automática Rápida (10-11 semanas ciclo total)',
    description: 'Fotoperiodo continuo de 20/4 sin cambio de horario.',
    stages: [
      {
        name: 'Germinación',
        expectedDurationDays: 5,
        photoperiodHoursLight: 20,
        targetTempMinC: 22,
        targetTempMaxC: 26,
        targetHumidityMinPct: 70,
        targetHumidityMaxPct: 80,
        notes: 'Sembrar idealmente en maceta definitiva para evitar estrés.',
      },
      {
        name: 'Plántula',
        expectedDurationDays: 10,
        photoperiodHoursLight: 20,
        targetTempMinC: 22,
        targetTempMaxC: 26,
        targetHumidityMinPct: 65,
        targetHumidityMaxPct: 75,
        notes: 'Riegos ligeros y bioestimulante radicular.',
      },
      {
        name: 'Vegetativo',
        expectedDurationDays: 21,
        photoperiodHoursLight: 20,
        targetTempMinC: 22,
        targetTempMaxC: 27,
        targetHumidityMinPct: 55,
        targetHumidityMaxPct: 65,
        notes: 'Crecimiento explosivo antes de la floración automática.',
      },
      {
        name: 'Floración',
        expectedDurationDays: 49, // con la maduración incluida
        photoperiodHoursLight: 20,
        targetTempMinC: 20,
        targetTempMaxC: 26,
        targetHumidityMinPct: 40,
        targetHumidityMaxPct: 50,
        notes: 'Engorde bajo luz potente continua; la última semana, lavado de sustrato y maduración de tricomas.',
      },
      {
        name: 'Cosecha',
        expectedDurationDays: 2,
        photoperiodHoursLight: 0,
        targetTempMinC: 18,
        targetTempMaxC: 22,
        notes: 'Corte de plantas, manicurado en fresco o en seco.',
      },
      {
        name: 'Secado',
        expectedDurationDays: 12,
        photoperiodHoursLight: 0,
        targetTempMinC: 18,
        targetTempMaxC: 21,
        targetHumidityMinPct: 55,
        targetHumidityMaxPct: 62,
        notes: 'Secado controlado a oscuras.',
      },
      {
        name: 'Curado',
        expectedDurationDays: 21,
        photoperiodHoursLight: 0,
        targetTempMinC: 18,
        targetTempMaxC: 20,
        targetHumidityMinPct: 58,
        targetHumidityMaxPct: 62,
        notes: 'Curado en frasco para maximizar terpenos.',
      },
    ],
  },
  {
    id: 'sativa_long',
    name: 'Sativa de Floración Larga (12+ sem flora)',
    description: 'Para genéticas tropicales con floración prolongada.',
    stages: [
      {
        name: 'Germinación',
        expectedDurationDays: 7,
        photoperiodHoursLight: 18,
        targetTempMinC: 23,
        targetTempMaxC: 27,
        notes: 'Humedad cálida constante.',
      },
      {
        name: 'Plántula',
        expectedDurationDays: 14,
        photoperiodHoursLight: 18,
        targetTempMinC: 23,
        targetTempMaxC: 27,
        notes: 'Enraizamiento y adaptación.',
      },
      {
        name: 'Vegetativo',
        expectedDurationDays: 21,
        photoperiodHoursLight: 18,
        targetTempMinC: 22,
        targetTempMaxC: 28,
        notes: 'Vegetativo breve para controlar altura.',
      },
      {
        name: 'Floración',
        expectedDurationDays: 84, // 12 semanas desde el 12/12, preflora y maduración incluidas
        photoperiodHoursLight: 12,
        targetTempMinC: 20,
        targetTempMaxC: 26,
        notes: 'Empieza el día del cambio a 12/12: estiramiento pronunciado (x3 o x4) las primeras semanas, floración extensa y lavado progresivo al final.',
      },
      {
        name: 'Cosecha',
        expectedDurationDays: 2,
        photoperiodHoursLight: 0,
        notes: 'Corte por ramas o planta completa.',
      },
      {
        name: 'Secado',
        expectedDurationDays: 14,
        photoperiodHoursLight: 0,
        notes: 'Secado lento.',
      },
      {
        name: 'Curado',
        expectedDurationDays: 45,
        photoperiodHoursLight: 0,
        notes: 'Curado prolongado recomendado para sativas.',
      },
    ],
  },
  {
    id: 'outdoor_season',
    name: 'Exterior / Outdoor de Temporada',
    description: 'Cultivo natural en exterior con vegetativo en primavera/verano.',
    stages: [
      {
        name: 'Germinación',
        expectedDurationDays: 7,
        notes: 'Inicio protegido en interior o mini-invernadero.',
      },
      {
        name: 'Plántula',
        expectedDurationDays: 21,
        notes: 'Primeras hojas y trasplante a maceta intermedia.',
      },
      {
        name: 'Vegetativo',
        expectedDurationDays: 60,
        notes: 'Crecimiento vigoroso a pleno sol de primavera-verano.',
      },
      {
        name: 'Floración',
        expectedDurationDays: 70, // con la preflora de fin de verano y la maduración incluidas
        notes: 'Empieza con los primeros pelos al acortarse los días. Floración de otoño: proteger de lluvias intensas y, al final, revisar botritis y orugas.',
      },
      {
        name: 'Cosecha',
        expectedDurationDays: 3,
        notes: 'Corte por ramas o planta completa.',
      },
      {
        name: 'Secado',
        expectedDurationDays: 15,
        notes: 'Secado en habitación oscura y ventilada.',
      },
      {
        name: 'Curado',
        expectedDurationDays: 30,
        notes: 'Curado en recipientes sellados.',
      },
    ],
  },
];

// ==========================================
// PURE DATE-ONLY ARITHMETIC (NO TIMEZONE JUMPS)
// ==========================================

export function parseDateOnly(dateStr?: string | null): { year: number; month: number; day: number } | null {
  if (!dateStr) return null;
  const clean = dateStr.split('T')[0].trim();
  const parts = clean.split('-');
  if (parts.length !== 3) return null;
  const y = parseInt(parts[0], 10);
  const m = parseInt(parts[1], 10);
  const d = parseInt(parts[2], 10);
  if (isNaN(y) || isNaN(m) || isNaN(d) || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return { year: y, month: m, day: d };
}

/**
 * Convierte "YYYY-MM-DD" (o un ISO con hora) en la medianoche LOCAL de ese día.
 * `new Date('YYYY-MM-DD')` lo interpreta en UTC y en Argentina (UTC-3) queda el día anterior.
 */
export function parseLocalDate(dateStr?: string | null): Date | null {
  const p = parseDateOnly(dateStr);
  if (!p) return null;
  return new Date(p.year, p.month - 1, p.day);
}

export function formatDateOnly(year: number, month: number, day: number): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * Returns YYYY-MM-DD according to the user's local calendar day.
 * Avoids any UTC offset shifts caused by toISOString().split('T')[0].
 */
export function getLocalTodayDateOnly(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return formatDateOnly(y, m, day);
}

// Stage classification helpers to prevent "Prefloración" matching "Floración"
export function isFloweringStage(name?: string): boolean {
  if (!name) return false;
  const clean = name.toLowerCase().trim();
  if (clean.includes('preflor') || clean.includes('pre-flor') || clean.includes('pre flower')) {
    return false;
  }
  return clean.includes('flor');
}

export function isPreFloweringStage(name?: string): boolean {
  if (!name) return false;
  const clean = name.toLowerCase().trim();
  return clean.includes('preflor') || clean.includes('pre-flor') || clean.includes('pre flower');
}

export function isFlowerRelatedStage(name?: string): boolean {
  if (!name) return false;
  const clean = name.toLowerCase().trim();
  return isFloweringStage(clean) || isPreFloweringStage(clean) || clean.includes('madur') || clean.includes('lavad');
}

// ==========================================
// FLORACIÓN = DESDE EL 12/12 HASTA EL CORTE
// ==========================================
// Los días de flora que da cada banco se cuentan desde el cambio a 12/12 hasta el corte: la preflora
// (estiramiento y primeros pelos) y la maduración (lavado de raíces) son partes de la floración, no
// etapas aparte. Las etapas son Germinación, Plántula, Vegetativo, Floración, Cosecha, Secado y Curado.

/** Etapas que ya no existen: se juntan con la floración. */
export const isMergedIntoFlowering = (name?: string): boolean => isPreFloweringStage(name) || /madur|lavad/i.test(name || '');

/** Días de la floración que son preflora (estiramiento y primeros pelos). */
export const PREFLORA_DAYS = 21;
/** Últimos días de la floración: maduración y lavado de raíces. */
export const MATURATION_DAYS = 10;

export type FloraPhase = 'preflora' | 'engorde' | 'maduracion';
export const FLORA_PHASE_LABEL: Record<FloraPhase, string> = {
  preflora: 'Preflora (estiramiento)',
  engorde: 'Engorde de cogollos',
  maduracion: 'Maduración y lavado',
};
/** Para chips y títulos cortos: "Floración · día 5 · preflora". */
export const FLORA_PHASE_SHORT: Record<FloraPhase, string> = { preflora: 'preflora', engorde: 'engorde', maduracion: 'maduración' };

/** En qué parte de la floración está, según el día (1 = el día del 12/12) y los días totales de la genética. */
export function floraPhaseOf(day: number, totalDays: number): FloraPhase {
  if (day <= Math.min(PREFLORA_DAYS, Math.round(totalDays * 0.4))) return 'preflora';
  if (day > totalDays - MATURATION_DAYS) return 'maduracion';
  return 'engorde';
}

/**
 * Un historial de etapas viejo (con Prefloración o Maduración) en el formato nuevo: la floración empieza
 * cuando empezaba la preflora (el día del 12/12) y termina cuando terminaba la maduración (el corte).
 * Si no tiene Cosecha, se agrega después de la floración. No cambia lo guardado: se usa al leer.
 */
export function normalizeStagesTimeline(stages: CultivationGrowthStage[]): CultivationGrowthStage[] {
  if (!stages || !stages.length) return stages;
  const hasHarvest = stages.some((s) => /cosech|corte/i.test(s.name));
  if (!stages.some((s) => isMergedIntoFlowering(s.name)) && hasHarvest) return stages;
  const pre = stages.find((s) => isPreFloweringStage(s.name));
  const mad = stages.find((s) => /madur|lavad/i.test(s.name));
  const out: CultivationGrowthStage[] = [];
  for (const s of stages) {
    if (isMergedIntoFlowering(s.name)) {
      // sin una Floración propia, la primera de estas pasa a serlo
      if (!stages.some((x) => isFloweringStage(x.name)) && !out.some((x) => isFloweringStage(x.name))) {
        out.push({ ...s, id: s.id || 'stage_floracion', name: 'Floración' });
      }
      continue;
    }
    out.push({ ...s });
  }
  const florIdx = out.findIndex((s) => isFloweringStage(s.name));
  if (florIdx !== -1) {
    const flor = out[florIdx];
    if (pre?.actualStartDate) {
      flor.actualStartDate = pre.actualStartDate;
      flor.startDate = pre.actualStartDate;
    } else if (pre?.startDate && !flor.actualStartDate && pre.startDate < (flor.startDate || '9999')) {
      flor.startDate = pre.startDate;
    }
    if (mad) {
      // la maduración era el final de la floración: si arrancó, la floración sigue hasta que termine
      if (mad.actualStartDate || mad.actualEndDate) {
        flor.actualEndDate = mad.actualEndDate;
        flor.endDate = mad.actualEndDate || mad.endDate || flor.endDate;
        flor.isCompleted = Boolean(mad.isCompleted);
      } else if (mad.endDate) {
        flor.endDate = mad.endDate;
      }
    }
    if (flor.actualStartDate && flor.actualEndDate) flor.actualDurationDays = Math.max(1, daysBetween(flor.actualStartDate, flor.actualEndDate));
    else flor.actualDurationDays = undefined;
    if (!hasHarvest) {
      out.splice(florIdx + 1, 0, {
        id: 'stage_cosecha',
        name: 'Cosecha',
        startDate: flor.endDate || flor.startDate,
        endDate: flor.endDate ? addDays(flor.endDate, 2) : undefined,
        expectedDurationDays: 2,
        photoperiodHoursLight: 0,
        notes: 'Corte de plantas, manicurado en fresco o en seco.',
        isCompleted: false,
      });
    }
  }
  return out;
}

/**
 * Un cultivo guardado con las etapas viejas, en el formato nuevo: "Prefloración" o "Maduración" pasan a
 * "Floración", y la floración empieza el día del 12/12 (el inicio de la preflora, si se anotó). Se usa al
 * leer los cultivos; lo guardado se actualiza la próxima vez que se edita el cultivo.
 */
export function normalizeCultivationStages<T extends Cultivation>(c: T): T {
  if (!c) return c;
  const stage = c.currentStage || '';
  const legacyStage = isMergedIntoFlowering(stage);
  const legacyTimeline = Boolean(c.stagesTimeline?.some((s) => isMergedIntoFlowering(s.name)));
  if (!legacyStage && !legacyTimeline) return c;
  const pre = c.stagesTimeline?.find((s) => isPreFloweringStage(s.name));
  // el día del 12/12: cuando empezó la preflora (si se anotó) o, si no, cuando empezó la floración
  const flip =
    (isPreFloweringStage(stage) ? c.stageStartDate : undefined) ||
    pre?.actualStartDate ||
    c.floweringStartDate ||
    (legacyStage ? c.stageStartDate : undefined);
  const out: T = { ...c, stagesTimeline: c.stagesTimeline ? normalizeStagesTimeline(c.stagesTimeline) : c.stagesTimeline };
  if (legacyStage) out.currentStage = 'Floración';
  const nowFloweringOrLater = legacyStage || isFloweringStage(stage) || Boolean(c.floweringStartDate);
  if (flip && nowFloweringOrLater) out.floweringStartDate = flip;
  if (out.currentStage === 'Floración' && flip) out.stageStartDate = flip;
  return out;
}

export const sameStage = (a?: string | null, b?: string | null): boolean => (a || '').toLowerCase().trim() === (b || '').toLowerCase().trim();

/**
 * La luz que se deja como está al pasar a floración: si ya corre un ciclo de floración (12/12, 13/11, 13/13 o 14/14) sirve
 * igual, y en un ambiente la usan también las otras plantas. Si no, null.
 */
export function flowerLightToKeep(stageName: string | undefined, lighting: Cultivation['lighting'] | null | undefined): LightCycle | null {
  if (lighting?.photoperiodHoursLight == null || !isFlowerRelatedStage(stageName)) return null;
  const cycle = cycleFromLighting(lighting);
  return isFlowerCycle(cycle.lightHours, cycle.darkHours) ? cycle : null;
}

/** Las horas anotadas en una etapa (null: ninguna, como en exterior). */
export const ownStageHours = (stage?: CultivationGrowthStage | null): LightCycle | null => (stage?.photoperiodHoursLight === undefined ? null : cycleFromLighting(stage));

/**
 * Las horas de luz de una etapa. La actual lleva las de la luz, que pueden no ser las que se anotaron al armar las etapas
 * (un 13/13 elegido en la tarjeta de la luz). Las que van a oscuras (cosecha, secado, curado) siguen en 0.
 */
export function stageHoursNow(stage: CultivationGrowthStage, crop: Pick<Cultivation, 'type' | 'currentStage' | 'lighting'>): LightCycle | null {
  const own = ownStageHours(stage);
  if (!own?.lightHours || crop.type === 'Outdoor' || !crop.lighting?.photoperiodHoursLight || !sameStage(stage.name, crop.currentStage)) return own;
  return cycleFromLighting(crop.lighting);
}

/** Las horas de luz que se proponen al pasar a una etapa. */
export function stageLightHours(stageName: string, stages: CultivationGrowthStage[], lighting: Cultivation['lighting'] | null | undefined): LightCycle {
  const own = ownStageHours(stages.find((s) => sameStage(s.name, stageName)));
  const flowering = isFloweringStage(stageName) || isPreFloweringStage(stageName);
  const keep = flowering || own?.lightHours !== 0 ? flowerLightToKeep(stageName, lighting) : null;
  if (keep) return keep;
  if (flowering) return own && isFlowerCycle(own.lightHours, own.darkHours) ? own : { lightHours: 12, darkHours: 12 };
  if (own) return own;
  if (/veg|plánt|germin/i.test(stageName)) return { lightHours: 18, darkHours: 6 };
  return cycleFromLighting(lighting);
}

export interface StageTransitionResult {
  updatedStages: CultivationGrowthStage[];
  updates: Partial<Cultivation>;
}

/**
 * Computes deterministic stage transition updates:
 * - Closes previous active stage with actualEndDate = effectiveDate
 * - Opens target stage with actualStartDate = effectiveDate
 * - Updates cultivation.stageStartDate = effectiveDate
 * - Sets floweringStartDate ONLY when entering Floración (never Prefloración)
 */
export function computeStageTransition(
  rawCultivation: Cultivation,
  stages: CultivationGrowthStage[],
  selectedStageName: string,
  effectiveDate: string,
  options?: {
    updatePhotoperiod?: boolean;
    customLightHours?: number;
    /** Horas de oscuridad; si faltan, las que completan 24 h. */
    customDarkHours?: number;
  }
): StageTransitionResult {
  const cultivation = normalizeCultivationStages(rawCultivation);
  const currIdx = stages.findIndex(
    (s) => s.name.toLowerCase().trim() === (cultivation.currentStage || '').toLowerCase().trim()
  );
  const targetIdx = stages.findIndex(
    (s) => s.name.toLowerCase().trim() === selectedStageName.toLowerCase().trim()
  );

  const isRegressing = currIdx !== -1 && targetIdx !== -1 && targetIdx < currIdx;
  const isEnteringFlowering =
    isFloweringStage(selectedStageName) &&
    !isFloweringStage(cultivation.currentStage);

  const updatedStages = stages.map((st, idx) => {
    const isTarget = idx === targetIdx;
    const isPastTarget = targetIdx !== -1 && idx < targetIdx;
    const isFutureOfTarget = targetIdx !== -1 && idx > targetIdx;
    const isPreviousActive = idx === currIdx;

    let actualStart = st.actualStartDate;
    let actualEnd = st.actualEndDate;
    let notes = st.notes;

    if (isRegressing) {
      if (isTarget) {
        actualStart = effectiveDate;
        actualEnd = undefined;
      } else if (isFutureOfTarget) {
        if (st.actualStartDate && !notes?.includes('[Historial previo]')) {
          const histNote = `[Historial previo: ${st.actualStartDate}${st.actualEndDate ? ` al ${st.actualEndDate}` : ''}]`;
          notes = notes ? `${notes} ${histNote}` : histNote;
        }
        actualStart = undefined;
        actualEnd = undefined;
      }
    } else {
      if (isTarget) {
        actualStart = effectiveDate;
        actualEnd = undefined;
      }

      if (isPastTarget && isPreviousActive) {
        actualEnd = effectiveDate;
      } else if (isPastTarget && idx === targetIdx - 1 && !actualEnd) {
        actualEnd = effectiveDate;
      }
    }

    return {
      ...st,
      isCompleted: isPastTarget,
      actualStartDate: actualStart,
      actualEndDate: actualEnd,
      notes,
      ...(isTarget && options?.updatePhotoperiod && options?.customLightHours !== undefined
        ? { photoperiodHoursLight: options.customLightHours, photoperiodHoursDark: darkHoursFor(options.customLightHours, options.customDarkHours) }
        : {}),
    };
  });

  const updates: Partial<Cultivation> = {
    currentStage: selectedStageName,
    stageStartDate: effectiveDate,
    stagesTimeline: updatedStages,
  };

  if (isEnteringFlowering) {
    updates.floweringStartDate = effectiveDate;
  } else if (isRegressing) {
    const florStageIndex = stages.findIndex((s) => isFloweringStage(s.name));
    if (florStageIndex !== -1 && targetIdx < florStageIndex) {
      updates.floweringStartDate = '';
    }
  }

  if (options?.updatePhotoperiod && cultivation.type !== 'Outdoor' && options.customLightHours !== undefined) {
    updates.lighting = withLightHours(cultivation.lighting || { type: 'LED Quantum Board', usedWatts: 240 }, options.customLightHours, options.customDarkHours);
  }

  return { updatedStages, updates };
}

// Helper to add days to a date string YYYY-MM-DD safely without timezone shifts
export function addDays(dateStr: string, days: number): string {
  const parsed = parseDateOnly(dateStr);
  if (!parsed) return dateStr;
  const utcDate = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day + days));
  return formatDateOnly(utcDate.getUTCFullYear(), utcDate.getUTCMonth() + 1, utcDate.getUTCDate());
}

// Helper to get days between two dates YYYY-MM-DD safely
export function daysBetween(dateStrA: string, dateStrB: string): number {
  const pA = parseDateOnly(dateStrA);
  const pB = parseDateOnly(dateStrB);
  if (!pA || !pB) return 0;
  const utcA = Date.UTC(pA.year, pA.month - 1, pA.day);
  const utcB = Date.UTC(pB.year, pB.month - 1, pB.day);
  return Math.round((utcB - utcA) / (1000 * 60 * 60 * 24));
}

export function formatFriendlyDate(
  dateStr?: string,
  options?: { includeYear?: boolean; isProjected?: boolean; isUnknown?: boolean }
): string {
  if (!dateStr || options?.isUnknown || dateStr === 'Sin fecha registrada') return 'Sin fecha registrada';
  const parsed = parseDateOnly(dateStr);
  if (!parsed) return dateStr;
  const monthNames = [
    'ene', 'feb', 'mar', 'abr', 'may', 'jun',
    'jul', 'ago', 'sep', 'oct', 'nov', 'dic',
  ];
  const monthName = monthNames[parsed.month - 1] || '';
  const yearSuffix = options?.includeYear !== false ? ` ${parsed.year}` : '';
  const formatted = `${parsed.day} ${monthName}${yearSuffix}`;
  if (options?.isProjected) {
    return `~${formatted}`;
  }
  return formatted;
}

export interface StageScheduleItem {
  id: string;
  name: string;
  expectedDurationDays: number;
  actualDurationDays?: number;
  startDate?: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD
  status: 'completed' | 'active' | 'upcoming';
  dateKnowledge: StageDateKnowledge;
  isProjected: boolean;
  isActual: boolean;
  isUnknown?: boolean;
  startIsReal?: boolean;
  endIsReal?: boolean;
  actualStartDate?: string;
  actualEndDate?: string;
  photoperiodHoursLight?: number;
  targetTempMinC?: number;
  targetTempMaxC?: number;
  targetHumidityMinPct?: number;
  targetHumidityMaxPct?: number;
  notes?: string;
  deltaDays?: number;
}

export interface CultivationScheduleSummary {
  stages: StageScheduleItem[];
  activeStageIndex: number;
  activeStage: StageScheduleItem;
  cropStartDate: string;
  isCycleStartKnown: boolean;
  activeStageElapsedDays: number;
  baselineHarvestDate: string;
  estimatedHarvestDate: string;
  daysUntilHarvest: number;
  weeksUntilHarvest: number;
  totalCycleDays: number | null;
  totalElapsedDays: number | null;
  overallProgressPct: number | null;
  roadmapProgressPct: number;
  adjustmentDeltaDays: number;
  hasStageAdjustments: boolean;
  adjustmentReason: string;
  floweringDaysGenetics: number;
  floweringWeeksGenetics: number;
  floweringStage?: StageScheduleItem;
  harvestStage?: StageScheduleItem;
}

/**
 * Single source of truth for cultivation stage dates and calendar schedule.
 * Reconciles theoretical presets with actual user recorded milestones
 * (floweringStartDate, stageStartDate, actualStartDate/actualEndDate) and propagates
 * forward real dates. NEVER projects backwards or invents past stage dates.
 */
export function buildCultivationStageSchedule(
  rawCultivation: Cultivation,
  geneticsList: Genetics[] = []
): CultivationScheduleSummary {
  // un cultivo guardado con Prefloración o Maduración se lee con las etapas nuevas
  const cultivation = normalizeCultivationStages(rawCultivation);
  const todayStr = getLocalTodayDateOnly();
  const cropStartDate = cultivation.startDate || todayStr;

  // 1. Determine genetics flowering days
  const matchedGenetics =
    geneticsList.find(
      (g) =>
        g.id === cultivation.geneticsId ||
        (g.name &&
          cultivation.geneticsName &&
          g.name.toLowerCase().trim() === cultivation.geneticsName.toLowerCase().trim())
    ) || null;

  let floweringDaysGenetics = 56; // 8 weeks standard
  if (matchedGenetics?.declaredFloweringDays && matchedGenetics.declaredFloweringDays > 0) {
    floweringDaysGenetics = matchedGenetics.declaredFloweringDays;
  } else if (matchedGenetics?.declaredFloweringWeeks && matchedGenetics.declaredFloweringWeeks > 0) {
    floweringDaysGenetics = matchedGenetics.declaredFloweringWeeks * 7;
  } else if (cultivation.declaredFloweringWeeks && cultivation.declaredFloweringWeeks > 0) {
    floweringDaysGenetics = cultivation.declaredFloweringWeeks * 7;
  } else if (cultivation.stagesTimeline && cultivation.stagesTimeline.length > 0) {
    const florSt = cultivation.stagesTimeline.find((s) => isFloweringStage(s.name));
    if (florSt?.expectedDurationDays && florSt.expectedDurationDays > 0) {
      floweringDaysGenetics = florSt.expectedDurationDays;
    }
  }
  const floweringWeeksGenetics = Math.round((floweringDaysGenetics / 7) * 10) / 10;

  // 2. Base stages sequence
  const baseStages = getStagesForCultivation(cultivation);

  // 3. Normalized active stage
  const normalizedCurrent = (cultivation.currentStage || '').toLowerCase().trim();
  let activeStageIndex = baseStages.findIndex(
    (s) => s.name.toLowerCase().trim() === normalizedCurrent
  );
  if (activeStageIndex === -1) {
    if (cultivation.floweringStartDate) {
      const fIdx = baseStages.findIndex((s) => isFloweringStage(s.name));
      activeStageIndex = fIdx !== -1 ? fIdx : 0;
    } else {
      activeStageIndex = 0;
    }
  }

  const isFirstStage = activeStageIndex === 0;

  // Check if historical dates prior to active stage are known
  let historyKnownBeforeActive = isFirstStage;
  if (!isFirstStage) {
    if (cultivation.timelineHistoryMode === 'unknown_before_current_stage' || cultivation.timelineHistoryMode === 'partially_known') {
      historyKnownBeforeActive = false;
    } else if (cultivation.timelineHistoryMode === 'known_from_start') {
      historyKnownBeforeActive = true;
    } else if (cultivation.cycleStartKnown === true) {
      historyKnownBeforeActive = true;
    } else {
      // Conservative inference for legacy records:
      // If no stage prior to activeStage has actualStartDate:
      // and cultivation.startDate is identical to stageStartDate or floweringStartDate:
      // Tracking began at currentStage! Earlier stages are unknown!
      const hasPriorActualDate = baseStages.slice(0, activeStageIndex).some((s) => Boolean(s.actualStartDate));
      const startMatchesCurrentStage = Boolean(
        cultivation.startDate &&
        (cultivation.startDate === cultivation.stageStartDate ||
         (cultivation.floweringStartDate && cultivation.startDate === cultivation.floweringStartDate))
      );
      if (!hasPriorActualDate && startMatchesCurrentStage) {
        historyKnownBeforeActive = false;
      } else if (!hasPriorActualDate && cultivation.cycleStartKnown === false) {
        historyKnownBeforeActive = false;
      } else if (hasPriorActualDate) {
        historyKnownBeforeActive = true;
      } else {
        historyKnownBeforeActive = false;
      }
    }
  }

  // 4. Real dates priority
  const florIdx = baseStages.findIndex((s) => isFloweringStage(s.name));
  const isFlorActiveOrPassed = florIdx !== -1 && activeStageIndex >= florIdx;

  const realFloraStartDate = isFlorActiveOrPassed
    ? (cultivation.floweringStartDate ||
       (isFloweringStage(baseStages[activeStageIndex]?.name)
         ? cultivation.stageStartDate || null
         : null))
    : null;

  // 5. Active anchor date
  const isFlorActive = isFloweringStage(baseStages[activeStageIndex]?.name);
  const activeAnchor = (isFlorActive && realFloraStartDate)
    ? realFloraStartDate
    : (cultivation.stageStartDate ||
       baseStages[activeStageIndex]?.actualStartDate ||
       (isFirstStage ? cultivation.startDate : undefined) ||
       todayStr);

  // 6. Build reconciled schedule items
  const scheduleItems: StageScheduleItem[] = [];
  let runnerDate = activeAnchor;

  // First pass: stages prior to active stage
  for (let i = 0; i < activeStageIndex; i++) {
    const st = baseStages[i];
    const isFlor = isFloweringStage(st.name);
    const duration = (isFlor ? floweringDaysGenetics : st.expectedDurationDays) || 7;

    if (st.actualStartDate) {
      const sStart = st.actualStartDate;
      const sEnd = st.actualEndDate || addDays(sStart, duration);
      const startReal = true;
      const endReal = Boolean(st.actualEndDate);

      scheduleItems.push({
        id: st.id || `stage_${i}_${st.name.toLowerCase()}`,
        name: st.name,
        expectedDurationDays: duration,
        actualDurationDays: startReal && endReal ? Math.max(1, daysBetween(sStart, sEnd)) : undefined,
        startDate: sStart,
        endDate: sEnd,
        status: 'completed',
        dateKnowledge: startReal && endReal ? 'actual' : 'projected',
        isProjected: !(startReal && endReal),
        isActual: startReal && endReal,
        isUnknown: false,
        startIsReal: startReal,
        endIsReal: endReal,
        actualStartDate: sStart,
        actualEndDate: st.actualEndDate,
        photoperiodHoursLight: st.photoperiodHoursLight,
        targetTempMinC: st.targetTempMinC,
        targetTempMaxC: st.targetTempMaxC,
        targetHumidityMinPct: st.targetHumidityMinPct,
        targetHumidityMaxPct: st.targetHumidityMaxPct,
        notes: st.notes,
      });
    } else if (historyKnownBeforeActive && i === 0 && cultivation.startDate) {
      const sStart = cultivation.startDate;
      const sEnd = st.actualEndDate || addDays(sStart, duration);
      scheduleItems.push({
        id: st.id || `stage_${i}_${st.name.toLowerCase()}`,
        name: st.name,
        expectedDurationDays: duration,
        actualDurationDays: undefined,
        startDate: sStart,
        endDate: sEnd,
        status: 'completed',
        dateKnowledge: 'projected',
        isProjected: true,
        isActual: false,
        isUnknown: false,
        startIsReal: true,
        endIsReal: Boolean(st.actualEndDate),
        actualStartDate: sStart,
        actualEndDate: st.actualEndDate,
        photoperiodHoursLight: st.photoperiodHoursLight,
        targetTempMinC: st.targetTempMinC,
        targetTempMaxC: st.targetTempMaxC,
        targetHumidityMinPct: st.targetHumidityMinPct,
        targetHumidityMaxPct: st.targetHumidityMaxPct,
        notes: st.notes,
      });
    } else {
      // UNKNOWN: No explicit record, never fabricate past dates
      scheduleItems.push({
        id: st.id || `stage_${i}_${st.name.toLowerCase()}`,
        name: st.name,
        expectedDurationDays: duration,
        actualDurationDays: undefined,
        startDate: undefined,
        endDate: undefined,
        status: 'completed',
        dateKnowledge: 'unknown',
        isProjected: false,
        isActual: false,
        isUnknown: true,
        startIsReal: false,
        endIsReal: false,
        actualStartDate: undefined,
        actualEndDate: undefined,
        photoperiodHoursLight: st.photoperiodHoursLight,
        targetTempMinC: st.targetTempMinC,
        targetTempMaxC: st.targetTempMaxC,
        targetHumidityMinPct: st.targetHumidityMinPct,
        targetHumidityMaxPct: st.targetHumidityMaxPct,
        notes: st.notes,
      });
    }
  }

  // Second pass: active stage
  const activeSt = baseStages[activeStageIndex];
  if (activeSt) {
    const isFlor = isFloweringStage(activeSt.name);
    const duration = (isFlor ? floweringDaysGenetics : activeSt.expectedDurationDays) || 7;
    const stageStart = activeAnchor;
    const stageEnd = activeSt.actualEndDate || addDays(stageStart, duration);
    const startReal = Boolean(
      cultivation.stageStartDate ||
      activeSt.actualStartDate ||
      (isFlor && cultivation.floweringStartDate) ||
      (isFirstStage && cultivation.startDate)
    );

    scheduleItems.push({
      id: activeSt.id || `stage_${activeStageIndex}_${activeSt.name.toLowerCase()}`,
      name: activeSt.name,
      expectedDurationDays: duration,
      actualDurationDays: undefined,
      startDate: stageStart,
      endDate: stageEnd,
      status: 'active',
      dateKnowledge: 'actual',
      isProjected: true,
      isActual: startReal,
      isUnknown: false,
      startIsReal: startReal,
      endIsReal: Boolean(activeSt.actualEndDate),
      actualStartDate: startReal ? stageStart : activeSt.actualStartDate,
      actualEndDate: activeSt.actualEndDate,
      photoperiodHoursLight: activeSt.photoperiodHoursLight,
      targetTempMinC: activeSt.targetTempMinC,
      targetTempMaxC: activeSt.targetTempMaxC,
      targetHumidityMinPct: activeSt.targetHumidityMinPct,
      targetHumidityMaxPct: activeSt.targetHumidityMaxPct,
      notes: activeSt.notes,
    });

    runnerDate = stageEnd;
  }

  // Third pass: upcoming stages projected forward from runnerDate
  for (let i = activeStageIndex + 1; i < baseStages.length; i++) {
    const st = baseStages[i];
    const isFlor = isFloweringStage(st.name);
    const duration = (isFlor ? floweringDaysGenetics : st.expectedDurationDays) || 7;
    const stageStart = runnerDate;
    const stageEnd = addDays(stageStart, duration);
    runnerDate = stageEnd;

    scheduleItems.push({
      id: st.id || `stage_${i}_${st.name.toLowerCase()}`,
      name: st.name,
      expectedDurationDays: duration,
      actualDurationDays: undefined,
      startDate: stageStart,
      endDate: stageEnd,
      status: 'upcoming',
      dateKnowledge: 'projected',
      isProjected: true,
      isActual: false,
      isUnknown: false,
      startIsReal: false,
      endIsReal: false,
      actualStartDate: undefined,
      actualEndDate: undefined,
      photoperiodHoursLight: st.photoperiodHoursLight,
      targetTempMinC: st.targetTempMinC,
      targetTempMaxC: st.targetTempMaxC,
      targetHumidityMinPct: st.targetHumidityMinPct,
      targetHumidityMaxPct: st.targetHumidityMaxPct,
      notes: st.notes,
    });
  }

  // 7. Harvest calculations
  let harvestStageIndex = baseStages.findIndex(
    (s) => s.name.toLowerCase().includes('cosech') || s.name.toLowerCase().includes('corte')
  );
  if (harvestStageIndex === -1) {
    harvestStageIndex = baseStages.findIndex(
      (s) => s.name === 'Secado' || s.name === 'Finalizado'
    );
  }
  if (harvestStageIndex === -1) harvestStageIndex = baseStages.length - 1;

  const harvestStage = scheduleItems[harvestStageIndex] || scheduleItems[scheduleItems.length - 1];
  const estimatedHarvestDate = harvestStage?.startDate || harvestStage?.endDate || addDays(todayStr, 30);

  // Compute baseline harvest date for comparison
  let baselineTotalDays = 0;
  for (let i = 0; i <= harvestStageIndex; i++) {
    const isFlor = isFloweringStage(baseStages[i].name);
    baselineTotalDays += isFlor ? floweringDaysGenetics : (baseStages[i].expectedDurationDays || 7);
  }
  const baselineHarvestDate = addDays(cropStartDate, baselineTotalDays);

  const adjustmentDeltaDays = daysBetween(baselineHarvestDate, estimatedHarvestDate);
  const hasStageAdjustments = adjustmentDeltaDays !== 0;

  let adjustmentReason = 'El cronograma se encuentra alineado con la proyección inicial.';
  if (adjustmentDeltaDays > 0) {
    adjustmentReason = `Se extendió ${adjustmentDeltaDays === 1 ? '1 día' : `${adjustmentDeltaDays} días`} porque etapas previas duraron más de lo previsto.`;
  } else if (adjustmentDeltaDays < 0) {
    adjustmentReason = `Se adelantó ${adjustmentDeltaDays === -1 ? '1 día' : `${Math.abs(adjustmentDeltaDays)} días`} respecto a la estimación inicial.`;
  }

  const daysUntilHarvest = Math.max(0, daysBetween(todayStr, estimatedHarvestDate));
  const weeksUntilHarvest = Math.ceil(daysUntilHarvest / 7);

  // Cycle start knowledge & total elapsed calculation
  const isCycleStartKnown =
    isFirstStage ||
    (cultivation.cycleStartKnown === true && Boolean(scheduleItems[0]?.actualStartDate || scheduleItems[0]?.startDate)) ||
    (scheduleItems[0]?.dateKnowledge === 'actual' && Boolean(scheduleItems[0]?.startDate)) ||
    (Boolean(scheduleItems[0]?.actualStartDate) && cultivation.cycleStartKnown !== false);

  let totalElapsedDays: number | null = null;
  let totalCycleDays: number | null = null;
  let overallProgressPct: number | null = null;

  if (isCycleStartKnown && (scheduleItems[0]?.actualStartDate || scheduleItems[0]?.startDate)) {
    const cycleStart = scheduleItems[0].actualStartDate || scheduleItems[0].startDate!;
    // Conteo inclusivo (el día de inicio es "Día 1"), igual que cultivationService.calculateDays
    totalElapsedDays = Math.max(1, daysBetween(cycleStart, todayStr) + 1);
    totalCycleDays = Math.max(1, daysBetween(cycleStart, estimatedHarvestDate));
    overallProgressPct = Math.min(100, Math.round((totalElapsedDays / totalCycleDays) * 100));
  }

  const activeStageItem = scheduleItems[activeStageIndex] || scheduleItems[0];
  const activeStageStart = activeStageItem?.startDate || todayStr;
  const activeStageElapsedDays = Math.max(1, daysBetween(activeStageStart, todayStr) + 1);

  // 7. Roadmap progress calculation (centralized for dashboard slider and timeline views)
  let harvestIdx = scheduleItems.findIndex(
    (s) => s.name === 'Cosecha' || s.name === 'Secado' || s.name === 'Finalizado' || s.name.toLowerCase().includes('cosech')
  );
  if (harvestIdx === -1) harvestIdx = scheduleItems.length - 1;
  const lifecycleStages = scheduleItems.slice(0, harvestIdx + 1);

  const totalLifecycleExpectedDays = lifecycleStages.reduce(
    (acc, s) => acc + (s.expectedDurationDays || 7),
    0
  ) || 1;

  let priorExpectedDays = 0;
  for (let i = 0; i < activeStageIndex && i < lifecycleStages.length; i++) {
    priorExpectedDays += lifecycleStages[i].expectedDurationDays || 7;
  }
  const activeExpectedDays = activeStageItem?.expectedDurationDays || 7;
  const activeElapsed = Math.min(activeExpectedDays, Math.max(1, activeStageElapsedDays));

  let roadmapProgressPct: number;
  if (overallProgressPct !== null) {
    roadmapProgressPct = Math.min(100, Math.max(0, overallProgressPct));
  } else {
    roadmapProgressPct = Math.min(
      100,
      Math.max(1, Math.round(((priorExpectedDays + activeElapsed) / totalLifecycleExpectedDays) * 100))
    );
  }

  const floweringStage = scheduleItems.find((s) => isFloweringStage(s.name));

  return {
    stages: scheduleItems,
    activeStageIndex,
    activeStage: activeStageItem,
    cropStartDate,
    isCycleStartKnown,
    activeStageElapsedDays,
    baselineHarvestDate,
    estimatedHarvestDate,
    daysUntilHarvest,
    weeksUntilHarvest,
    totalCycleDays,
    totalElapsedDays,
    overallProgressPct,
    roadmapProgressPct,
    adjustmentDeltaDays,
    hasStageAdjustments,
    adjustmentReason,
    floweringDaysGenetics,
    floweringWeeksGenetics,
    floweringStage,
    harvestStage,
  };
}

export function getStageIcon(stageName: string): string {
  const lower = stageName.toLowerCase();
  if (lower.includes('germin')) return '🌱';
  if (lower.includes('plánt') || lower.includes('plant')) return '🌿';
  if (lower.includes('vege') || lower.includes('crecim')) return '🌳';
  if (lower.includes('preflor') || lower.includes('transic')) return '✨';
  if (lower.includes('flor')) return '🌸';
  if (lower.includes('madur') || lower.includes('lavad')) return '🍯';
  if (lower.includes('cosech') || lower.includes('corte')) return '✂️';
  if (lower.includes('secad')) return '💨';
  if (lower.includes('curad')) return '🏺';
  if (lower.includes('final')) return '🏁';
  return '🍃';
}

export function getStageColorClasses(stageName: string, isActive: boolean, isCompleted: boolean) {
  if (isActive) {
    return {
      bg: 'bg-emerald-500',
      badge: 'bg-emerald-100 text-emerald-900 border-emerald-300 font-bold',
      border: 'border-emerald-500 ring-2 ring-emerald-500/30',
      text: 'text-emerald-900',
    };
  }
  if (isCompleted) {
    return {
      bg: 'bg-stone-800',
      badge: 'bg-stone-100 text-stone-700 border-stone-300',
      border: 'border-stone-300',
      text: 'text-stone-700',
    };
  }
  return {
    bg: 'bg-stone-200',
    badge: 'bg-stone-50 text-stone-500 border-stone-200',
    border: 'border-stone-200',
    text: 'text-stone-500',
  };
}

/**
 * Returns the growth stages for a cultivation.
 * If user has customized stagesTimeline, returns it with dates recalculated if needed.
 * Otherwise, generates a default sequence matching the crop's photoperiod and genetics.
 */
export function getStagesForCultivation(cultivation: Cultivation): CultivationGrowthStage[] {
  let stages: CultivationGrowthStage[] = [];

  if (cultivation.stagesTimeline && cultivation.stagesTimeline.length > 0) {
    stages = normalizeStagesTimeline(cultivation.stagesTimeline);
  } else {
    // Choose preset based on photoperiod
    let preset: StagePreset;
    if (cultivation.photoperiodType === 'Automática') {
      preset = STAGE_PRESETS[1]; // autoflowering
    } else if (cultivation.declaredFloweringWeeks && cultivation.declaredFloweringWeeks >= 11) {
      preset = STAGE_PRESETS[2]; // sativa long
    } else if (cultivation.type === 'Outdoor') {
      preset = STAGE_PRESETS[3]; // outdoor
    } else {
      preset = STAGE_PRESETS[0]; // standard photoperiodic
    }

    // Adjust flowering duration if declaredFloweringWeeks is specified
    let currentDate = cultivation.startDate || getLocalTodayDateOnly();

    preset.stages.forEach((item, idx) => {
      let duration = item.expectedDurationDays;
      // If it's flowering and the crop has custom declared weeks:
      if (item.name === 'Floración' && cultivation.declaredFloweringWeeks) {
        duration = Math.max(28, cultivation.declaredFloweringWeeks * 7);
      }

      const startDate = currentDate;
      const endDate = addDays(startDate, duration);
      currentDate = endDate;

      stages.push({
        id: `stage_${idx}_${item.name.toLowerCase()}`,
        name: item.name,
        startDate,
        endDate,
        expectedDurationDays: duration,
        photoperiodHoursLight: item.photoperiodHoursLight,
        targetTempMinC: item.targetTempMinC,
        targetTempMaxC: item.targetTempMaxC,
        targetHumidityMinPct: item.targetHumidityMinPct,
        targetHumidityMaxPct: item.targetHumidityMaxPct,
        notes: item.notes,
        isCompleted: false,
      });
    });
  }

  // Ensure isCompleted dynamically reflects current stage position
  const normalizedCurrent = (isMergedIntoFlowering(cultivation.currentStage) ? 'Floración' : cultivation.currentStage || '').toLowerCase().trim();
  const currentStageIdx = stages.findIndex(
    (s) => s.name.toLowerCase().trim() === normalizedCurrent
  );

  if (currentStageIdx !== -1) {
    return stages.map((st, idx) => ({
      ...st,
      isCompleted: idx < currentStageIdx,
    }));
  }

  return stages;
}

export function getNextStage(
  cultivation: Cultivation,
  stages: CultivationGrowthStage[]
): CultivationGrowthStage | null {
  if (!stages || stages.length === 0) return null;
  const normalizedCurrent = (isMergedIntoFlowering(cultivation.currentStage) ? 'Floración' : cultivation.currentStage || '').toLowerCase().trim();
  const currentIdx = stages.findIndex(
    (s) => s.name.toLowerCase().trim() === normalizedCurrent
  );

  if (currentIdx !== -1 && currentIdx < stages.length - 1) {
    return stages[currentIdx + 1];
  }
  return null;
}

export interface TimelineMetrics {
  totalElapsedDays: number | null;
  totalCycleDays: number | null;
  overallProgressPct: number | null;
  activeStage: CultivationGrowthStage;
  activeStageIndex: number;
  daysInActiveStage: number;
  activeStageProgressPct: number;
  projectedHarvestDate: string;
  estimatedHarvestDate: string;
  daysUntilHarvest: number;
  isHarvestCompleted: boolean;
}

export function calculateTimelineMetrics(
  cultivation: Cultivation,
  stages: CultivationGrowthStage[],
  geneticsList: Genetics[] = []
): TimelineMetrics {
  const schedule = buildCultivationStageSchedule(cultivation, geneticsList);
  const todayStr = getLocalTodayDateOnly();

  const activeStage = stages[schedule.activeStageIndex] || stages[0] || {
    id: schedule.activeStage.id,
    name: schedule.activeStage.name,
    startDate: schedule.activeStage.startDate,
    endDate: schedule.activeStage.endDate,
    expectedDurationDays: schedule.activeStage.expectedDurationDays,
    isCompleted: false,
  };

  const stageStartDate =
    cultivation.stageStartDate ||
    (isFloweringStage(schedule.activeStage.name)
      ? cultivation.floweringStartDate || schedule.activeStage.startDate
      : schedule.activeStage.startDate);

  const daysInActiveStage = Math.max(1, daysBetween(stageStartDate, todayStr) + 1);
  const expectedStageDuration = schedule.activeStage.expectedDurationDays || 1;
  const activeStageProgressPct = Math.min(
    100,
    Math.round((daysInActiveStage / expectedStageDuration) * 100)
  );

  let harvestStageIndex = stages.findIndex(
    (s) => s.name.toLowerCase().includes('cosech') || s.name.toLowerCase().includes('corte')
  );
  if (harvestStageIndex === -1) {
    harvestStageIndex = stages.findIndex(
      (s) => s.name === 'Secado' || s.name === 'Finalizado'
    );
  }
  if (harvestStageIndex === -1) {
    harvestStageIndex = stages.length - 1;
  }

  const isHarvestCompleted = Boolean(
    cultivation.isFinished || schedule.activeStageIndex >= harvestStageIndex
  );

  return {
    totalElapsedDays: schedule.totalElapsedDays,
    totalCycleDays: schedule.totalCycleDays,
    overallProgressPct: schedule.overallProgressPct,
    activeStage,
    activeStageIndex: schedule.activeStageIndex,
    daysInActiveStage,
    activeStageProgressPct,
    projectedHarvestDate: schedule.estimatedHarvestDate,
    estimatedHarvestDate: schedule.estimatedHarvestDate,
    daysUntilHarvest: schedule.daysUntilHarvest,
    isHarvestCompleted,
  };
}

/**
 * Builds or updates stagesTimeline ensuring deterministic knowledge preservation
 * across each stage:
 * - prior stages with explicit priorDates: actualStartDate preserved, dateKnowledge='actual', actualEndDate inferred from next stage
 * - prior stages without real dates: dateKnowledge='unknown', actualStartDate=undefined, NO backward projection
 * - active stage: actualStartDate=stageStartDate (or floweringStartDate), dateKnowledge='actual'
 * - future stages: dateKnowledge='projected', projected forward from active stage end
 */
export function buildUpdatedStagesTimeline(params: {
  currentStage: CultivationStageName;
  stageStartDate: string;
  floweringStartDate?: string;
  priorDates?: {
    germinacion?: string;
    plantula?: string;
    vegetativo?: string;
  };
  photoperiodType?: PhotoperiodType;
  declaredFloweringWeeks?: number;
  type?: CultivationType;
  existingTimeline?: CultivationGrowthStage[];
}): CultivationGrowthStage[] {
  // 1. Determinar lista base de etapas
  let baseStages: CultivationGrowthStage[] = [];
  if (params.existingTimeline && params.existingTimeline.length > 0) {
    baseStages = normalizeStagesTimeline(params.existingTimeline).map((s) => ({ ...s }));
  } else {
    const dummyCrop: any = {
      photoperiodType: params.photoperiodType || 'Fotoperiódica',
      declaredFloweringWeeks: params.declaredFloweringWeeks || 8,
      type: params.type || 'Indoor',
      startDate: params.stageStartDate,
      currentStage: params.currentStage,
    };
    baseStages = getStagesForCultivation(dummyCrop);
  }

  // la preflora y la maduración ya no son etapas: son parte de la floración
  const normCurrent = (isMergedIntoFlowering(params.currentStage) ? 'Floración' : params.currentStage || '').toLowerCase().trim();
  const activeIdx = baseStages.findIndex(
    (s) => s.name.toLowerCase().trim() === normCurrent
  );
  const resolvedActiveIdx = activeIdx !== -1 ? activeIdx : 0;

  const explicitPriorDateForStage = (stageName: string): string | undefined => {
    const sName = stageName.toLowerCase().trim();
    if (sName.includes('germin')) {
      return params.priorDates?.germinacion?.trim() || undefined;
    }
    if (sName.includes('plánt') || sName.includes('plant')) {
      return params.priorDates?.plantula?.trim() || undefined;
    }
    if (sName.includes('veg')) {
      return params.priorDates?.vegetativo?.trim() || undefined;
    }
    return undefined;
  };

  const updatedStages: CultivationGrowthStage[] = [];
  const activeStageRealStart =
    (isFloweringStage(params.currentStage) && params.floweringStartDate) ||
    params.stageStartDate;

  // Paso 1: Asignar fechas reales a cada etapa
  for (let i = 0; i < baseStages.length; i++) {
    const st = { ...baseStages[i] };
    if (i < resolvedActiveIdx) {
      const explicit = explicitPriorDateForStage(st.name);
      if (explicit) {
        st.actualStartDate = explicit;
        st.startDate = explicit;
        st.dateKnowledge = 'actual';
        st.isCompleted = true;
      } else if (st.actualStartDate) {
        st.startDate = st.actualStartDate;
        st.dateKnowledge = 'actual';
        st.isCompleted = true;
      } else {
        st.actualStartDate = undefined;
        st.actualEndDate = undefined;
        st.startDate = undefined as any;
        st.endDate = undefined;
        st.dateKnowledge = 'unknown';
        st.isCompleted = true;
      }
    } else if (i === resolvedActiveIdx) {
      st.actualStartDate = activeStageRealStart;
      st.startDate = activeStageRealStart;
      st.actualEndDate = undefined;
      st.dateKnowledge = 'actual';
      st.isCompleted = false;
    } else {
      st.actualStartDate = undefined;
      st.actualEndDate = undefined;
      st.dateKnowledge = 'projected';
      st.isCompleted = false;
    }
    updatedStages.push(st);
  }

  // Paso 2: Inferir transiciones reales (actualEndDate) entre etapas conocidas consecutivas
  // REGLA: currentStage.actualEndDate = nextStage.actualStartDate SOLAMENTE cuando la etapa
  // INMEDIATAMENTE siguiente tiene actualStartDate real. No saltar etapas unknown.
  for (let i = 0; i < resolvedActiveIdx; i++) {
    const current = updatedStages[i];
    if (current.actualStartDate) {
      const immediateNext = updatedStages[i + 1];
      if (immediateNext && immediateNext.actualStartDate) {
        current.actualEndDate = immediateNext.actualStartDate;
        current.endDate = immediateNext.actualStartDate;
        current.dateKnowledge = 'actual';
      } else {
        current.actualEndDate = undefined;
        current.endDate = addDays(current.actualStartDate, current.expectedDurationDays || 7);
        current.dateKnowledge = 'projected';
      }
    }
  }

  // Paso 3: Proyectar hacia adelante etapas futuras desde el cierre de la etapa activa
  const activeSt = updatedStages[resolvedActiveIdx];
  const activeDuration =
    (isFloweringStage(activeSt.name) && params.declaredFloweringWeeks
      ? Math.max(28, params.declaredFloweringWeeks * 7)
      : activeSt.expectedDurationDays) || 7;
  activeSt.endDate = addDays(activeSt.startDate || params.stageStartDate, activeDuration);

  let runner = activeSt.endDate;
  for (let i = resolvedActiveIdx + 1; i < updatedStages.length; i++) {
    const fut = updatedStages[i];
    fut.startDate = runner;
    const dur = fut.expectedDurationDays || 7;
    fut.endDate = addDays(fut.startDate, dur);
    fut.dateKnowledge = 'projected';
    runner = fut.endDate;
  }

  return updatedStages;
}

