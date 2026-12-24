/**
 * pH y EC como los muestra el medidor. La EC se lee de dos maneras que son lo mismo: 1,4 (mS/cm) o 1400 (µS/cm). Se puede
 * escribir de cualquiera de las dos; en los registros va siempre en mS/cm.
 */
import type { Watering } from '../types';
import { dec } from './formatNumber';

/** Desde acá es µS/cm. Más abajo (14, 21) casi siempre es una coma que faltó: no se convierte, así se ve que está mal. */
const MICRO_FROM = 100;
/** 1400 → 1,4. */
export const ecInMs = (v: number): number => (v >= MICRO_FROM ? v / 1000 : v);

/** Un riego con la EC en mS/cm: hasta el 2026-12-24 podía quedar guardado 1400. */
export function withEcInMs<T extends Partial<Pick<Watering, 'ecIn' | 'ecRunoff'>>>(w: T): T {
  const { ecIn, ecRunoff } = w;
  if (Math.max(ecIn ?? 0, ecRunoff ?? 0) < MICRO_FROM) return w;
  return { ...w, ecIn: ecIn && ecInMs(ecIn), ecRunoff: ecRunoff && ecInMs(ecRunoff) };
}

const EC_MAX = 6;
/** Lo que drena puede salir mucho más cargado que lo que entra. */
export const EC_RUNOFF_MAX = 12;

/** Por qué eso no puede ser una EC (null: está bien). */
export const ecProblem = (v: number | '', max = EC_MAX): string | null => (v !== '' && ecInMs(v) > max ? `¿${dec(v)}? La EC se anota 1,4 o 1400.` : null);

export const phProblem = (v: number | ''): string | null => (v !== '' && (v < 3 || v > 9) ? `¿${dec(v)}? El pH va de 3 a 9, por ejemplo 6,2.` : null);
