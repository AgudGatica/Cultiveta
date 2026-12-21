/**
 * Una foto, varias genéticas: al subir una foto se elige el ambiente y se marcan las genéticas que salen.
 * La foto queda en cada cultivo marcado, con las genéticas de ese cultivo que se ven (geneticIndexes).
 * Módulo puro (sin React ni Firebase).
 */
import type { Cultivation, Indoor, PhotoRecord } from '../types';

export interface PhotoScope {
  /** Id del ambiente, o "crop:<id>" para un cultivo que no está en ningún ambiente. */
  id: string;
  label: string;
  crops: Cultivation[];
}

export interface PhotoTagOption {
  /** "<cultivo>#<posición>" */
  key: string;
  cropId: string;
  index: number;
  name: string;
  cropName: string;
}

export const tagKey = (cropId: string, index: number) => `${cropId}#${index}`;

/** Dónde puede estar la foto: los ambientes que tienen cultivos activos, y los cultivos sueltos. */
export function photoScopes(crops: Cultivation[], indoors: Indoor[] = []): PhotoScope[] {
  const scopes: PhotoScope[] = [];
  for (const indoor of indoors) {
    const inside = crops.filter((c) => c.indoorId === indoor.id);
    if (inside.length) scopes.push({ id: indoor.id, label: indoor.name, crops: inside });
  }
  const known = new Set(indoors.map((i) => i.id));
  for (const crop of crops) {
    if (!crop.indoorId || !known.has(crop.indoorId)) scopes.push({ id: `crop:${crop.id}`, label: crop.name, crops: [crop] });
  }
  return scopes;
}

/** El lugar que corresponde a un cultivo (para abrir la ventana desde un cultivo o una genética). */
export function scopeForCrop(scopes: PhotoScope[], cropId?: string): PhotoScope | undefined {
  return cropId ? scopes.find((s) => s.crops.some((c) => c.id === cropId)) : undefined;
}

/** Las genéticas que se pueden marcar: una por cada genética de cada cultivo del lugar. */
export function tagOptions(crops: Cultivation[]): PhotoTagOption[] {
  const out: PhotoTagOption[] = [];
  for (const crop of crops) {
    const list = (crop.geneticsList || []).filter((g) => g.name?.trim());
    const names = list.length ? list.map((g) => g.name.trim()) : [crop.geneticsName?.trim() || crop.name];
    names.forEach((name, index) => out.push({ key: tagKey(crop.id, index), cropId: crop.id, index, name, cropName: crop.name }));
  }
  return out;
}

/**
 * Lo marcado, agrupado por cultivo: una foto por cultivo. Si se marcaron todas las genéticas de un cultivo
 * (o tiene una sola), la foto es de todo el cultivo y no lleva geneticIndexes.
 */
export function groupTags(selected: Iterable<string>, crops: Cultivation[]): Array<{ crop: Cultivation; geneticIndexes?: number[] }> {
  const chosen = new Set(selected);
  const out: Array<{ crop: Cultivation; geneticIndexes?: number[] }> = [];
  for (const crop of crops) {
    const all = tagOptions([crop]);
    const mine = all.filter((o) => chosen.has(o.key)).map((o) => o.index);
    if (!mine.length) continue;
    out.push(mine.length === all.length ? { crop } : { crop, geneticIndexes: mine });
  }
  return out;
}

/** ¿Esta foto muestra esa genética? Sin genéticas marcadas, la foto es de todo el cultivo. */
export function photoShowsGenetic(photo: Pick<PhotoRecord, 'cultivationId' | 'geneticIndexes'>, cropId: string, index: number): boolean {
  if (photo.cultivationId !== cropId) return false;
  return !photo.geneticIndexes?.length || photo.geneticIndexes.includes(index);
}
