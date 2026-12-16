/**
 * Datos de presentación de las tarjetas de cultivo del Inicio y del historial de Cultivos,
 * y reglas de navegación entre esas pantallas y el detalle. Módulo puro (sin React ni Firebase).
 */
import type { Cultivation, CultivationTask, Genetics, Harvest, PhotoRecord } from '../types';
import { buildCultivationStageSchedule, daysBetween, getLocalTodayDateOnly } from './growthStageUtils';

/** Etapas de después del corte: ya no se riega ni hay tareas de cultivo. */
const POST_HARVEST_STAGES = ['cosecha', 'cosechado', 'secado', 'curado', 'finalizado'];

/**
 * Cultivo que ya no genera tareas ni avisos: terminado (isCropFinished), en una etapa de después del corte
 * (cosecha, secado, curado), con su cosecha anotada en el cultivo o con un registro de cosecha.
 * Es más amplia que isCropFinished a propósito: un cultivo secándose sigue en el Inicio, pero no pide riegos
 * ni tricomas.
 */
export function isCropDone(crop: Cultivation, harvests: ReadonlyArray<Pick<Harvest, 'cultivationId'>> = []): boolean {
  if (isCropFinished(crop)) return true;
  if (POST_HARVEST_STAGES.includes((crop.currentStage || '').trim().toLowerCase())) return true;
  if (crop.harvestId) return true;
  return harvests.some((h) => h.cultivationId === crop.id);
}

/** Cultivo terminado (cosechado o finalizado). Antes vivía en CultivationsFilterBar. */
export function isCropFinished(crop: Cultivation): boolean {
  return Boolean(
    crop.isFinished === true ||
      crop.status?.toLowerCase() === 'cosechado' ||
      crop.status?.toLowerCase() === 'finalizado' ||
      crop.currentStage?.toLowerCase() === 'cosechado'
  );
}

/**
 * "Semana X · Día Y" desde el inicio del ciclo. Si el inicio no se conoce (cycleStartKnown false),
 * "Día N de <etapa>" con los días en la etapa actual, como el resto de la app.
 */
export function getCropDayLabel(crop: Cultivation, geneticsList: Genetics[] = [], today: string = getLocalTodayDateOnly()): string {
  const schedule = buildCultivationStageSchedule(crop, geneticsList);
  if (schedule.isCycleStartKnown) {
    const day =
      typeof schedule.totalElapsedDays === 'number' && schedule.totalElapsedDays > 0
        ? schedule.totalElapsedDays
        : Math.max(1, daysBetween(crop.startDate, today) + 1);
    const week = Math.floor((day - 1) / 7) + 1;
    return `Semana ${week} · Día ${day}`;
  }
  const stageName = crop.currentStage || schedule.activeStage?.name || 'la etapa';
  return `Día ${schedule.activeStageElapsedDays || 1} de ${stageName}`;
}

/** Genética para mostrar: el nombre, "N genéticas" si hay varias, o null si no hay dato. */
export function getGeneticsLabel(crop: Pick<Cultivation, 'geneticsName' | 'geneticsList'>): string | null {
  const list = crop.geneticsList || [];
  if (list.length > 1) return `${list.length} genéticas`;
  return crop.geneticsName || list[0]?.name || null;
}

/** Pantalla a la que vuelve el detalle: Inicio si el cultivo está activo, Cultivos si terminó. */
export function getDetailBackTarget(crop: Cultivation | null | undefined): 'dashboard' | 'cultivations' {
  return crop && isCropFinished(crop) ? 'cultivations' : 'dashboard';
}

/** Ítem de navegación resaltado: el detalle se marca como Inicio o Cultivos según el cultivo. */
export function getNavHighlight(view: string, selectedCrop: Cultivation | null | undefined): string {
  if (view === 'cultivation_detail') return getDetailBackTarget(selectedCrop);
  if (view === 'indoor_detail' || view === 'genetic_detail') return 'dashboard';
  if (view === 'compare_crops') return 'cultivations';
  if (view === 'growlog' || view === 'grower' || view === 'community_admin') return 'community';
  return view;
}

/** "Para hoy": tareas sin hacer de hoy o atrasadas, en el orden que ya da taskService. */
export function selectTodayTasks(tasks: CultivationTask[]): CultivationTask[] {
  return tasks.filter((t) => !t.isCompleted && (t.urgency === 'today' || t.urgency === 'overdue'));
}

export interface FinishedCropSummary {
  crop: Cultivation;
  harvest: Harvest | null;
  startDate: string | null;
  endDate: string | null;
  totalDays: number | null;
  /** Peso seco en gramos (cosecha registrada o peso final del cultivo). */
  dryWeightGrams: number | null;
  rating: number | null;
}

/** Resumen de un cultivo terminado con los datos de su cosecha, si existe. */
export function summarizeFinishedCrop(crop: Cultivation, harvests: Harvest[]): FinishedCropSummary {
  const harvest =
    harvests.find((h) => h.cultivationId === crop.id) ||
    (crop.harvestId ? harvests.find((h) => h.id === crop.harvestId) : undefined) ||
    null;
  const startDate = harvest?.startDate || crop.startDate || null;
  const endDate = harvest?.harvestDate || crop.harvestDate || crop.endDate || null;
  let totalDays: number | null = harvest?.totalDays && harvest.totalDays > 0 ? harvest.totalDays : null;
  if (totalDays === null && startDate && endDate) {
    const diff = daysBetween(startDate, endDate);
    totalDays = diff > 0 ? diff : null;
  }
  const weight = harvest?.finalDryWeightGrams || crop.finalWeight || null;
  return {
    crop,
    harvest,
    startDate,
    endDate,
    totalDays,
    dryWeightGrams: typeof weight === 'number' && weight > 0 ? weight : null,
    rating: harvest?.rating1To5 || null,
  };
}

/** Cultivos terminados, del más reciente al más viejo según su fecha de fin. */
export function listFinishedCrops(cultivations: Cultivation[], harvests: Harvest[]): FinishedCropSummary[] {
  return cultivations
    .filter(isCropFinished)
    .map((c) => summarizeFinishedCrop(c, harvests))
    .sort((a, b) => (b.endDate || b.startDate || '').localeCompare(a.endDate || a.startDate || ''));
}

/** Última foto ya subida del cultivo (las que siguen en la cola local no tienen URL pública). */
export function latestUploadedPhotoUrl(photos: PhotoRecord[], cropId: string): string | null {
  const latest = photos
    .filter((p) => p.cultivationId === cropId && !p.isPendingSync && /^https?:\/\//.test(p.thumbnailUrl || p.url || ''))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
  return latest ? latest.thumbnailUrl || latest.url : null;
}

/**
 * Portadas fijas de las tarjetas de cultivo y de ambiente. Proporción 2:1 (1600 × 800 px).
 * Interior: una en vegetativo y otra en flora, según la etapa. Exterior e invernadero: la de exterior (luz natural).
 */
export const CROP_COVER_IMAGES = {
  'indoor-vege': '/portadas/indoor-vege.webp',
  'indoor-flora': '/portadas/indoor-flora.webp',
  exterior: '/portadas/exterior.webp',
} as const;

export type CropCoverKind = keyof typeof CROP_COVER_IMAGES;

/** Etapas que se ven como flora: desde la prefloración en adelante (también lo cosechado). */
const FLORA_STAGES = new Set(['prefloración', 'floración', 'maduración', ...POST_HARVEST_STAGES]);

export function isFloraStage(stage: string | undefined): boolean {
  return FLORA_STAGES.has((stage || '').trim().toLowerCase());
}

export function getCropCoverKind(crop: Pick<Cultivation, 'type'> & Partial<Pick<Cultivation, 'currentStage'>>): CropCoverKind {
  if (crop.type === 'Outdoor' || crop.type === 'Invernadero') return 'exterior';
  return isFloraStage(crop.currentStage) ? 'indoor-flora' : 'indoor-vege';
}

export function getCropCoverImage(crop: Pick<Cultivation, 'type'> & Partial<Pick<Cultivation, 'currentStage'>>): string {
  return CROP_COVER_IMAGES[getCropCoverKind(crop)];
}
