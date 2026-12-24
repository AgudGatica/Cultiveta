/**
 * La base de problemas de la planta: con esto la IA elige y la app explica. Los datos salen de arte/diagnostico/INVESTIGACION.md.
 * Los textos van en las tarjetas del diagnóstico: el largo máximo de cada uno lo controla tests/plant_problems.test.ts.
 */
import type { GrowMethod } from '../../types';

export type ProblemGroup = 'carencia' | 'exceso' | 'riego' | 'ambiente' | 'bicho' | 'enfermedad' | 'normal' | 'flor';

/** Partes de la planta donde aparece algo. */
export type PlantZone = 'arriba' | 'medio' | 'abajo' | 'toda' | 'cogollo' | 'tallo' | 'raiz';

/** Lo que dibuja LeafDrawing: el tono y la forma de la hoja, y qué lleva pintado encima. */
export interface LeafLook {
  tone?: 'sana' | 'palida' | 'oscura' | 'apagada' | 'limon';
  shape?: 'normal' | 'garra' | 'taco' | 'caida' | 'retorcida' | 'angosta';
  marks?: LeafMark[];
}

export type LeafMark =
  | 'amarilla'
  | 'entre-venas'
  | 'red'
  | 'base-palida'
  | 'borde-amarillo'
  | 'borde-seco'
  | 'punta-seca'
  | 'puntos'
  | 'manchas'
  | 'anillos'
  | 'picaduras'
  | 'telita'
  | 'polvo'
  | 'plateado'
  | 'caminitos'
  | 'mordidas'
  | 'medialunas'
  | 'violeta'
  | 'mitades'
  | 'blanqueada'
  | 'bichitos'
  | 'rotura';

export interface ProblemStep {
  title: string;
  detail: string;
  /** Solo para estas formas de cultivar (sin nada: para todas). */
  only?: GrowMethod[];
}

export interface PlantProblem {
  id: string;
  /** «Falta de magnesio». */
  name: string;
  /** Para el cartel grande: hasta 18 letras. */
  short: string;
  group: ProblemGroup;
  /** Qué es, en una o dos oraciones. */
  summary: string;
  starts: PlantZone[];
  startsText: string;
  /** Las señas, de la más clara a la menos. */
  signs: string[];
  /** Cómo sigue si no se hace nada. */
  progress: string;
  causes: string[];
  /** Con qué se confunde y en qué fijarse para distinguirlo. */
  lookAlikes: Array<{ id: string; how: string }>;
  /** Cómo salir de la duda. */
  confirm: string[];
  steps: ProblemStep[];
  avoid: string[];
  /** Qué se puede esperar después de hacer los pasos. */
  expect: string;
  /** En cuántos días volver a mirar. */
  recheckDays: number;
  /** 0: no hay que hacer nada; 1: tranqui; 2: esta semana; 3: hoy. */
  urgency: 0 | 1 | 2 | 3;
  /** Pasa de una planta a otra. */
  contagious?: boolean;
  frequency: 'comun' | 'a veces' | 'rara';
  leaf: LeafLook;
  /** Claves de PROBLEM_SOURCES. */
  sources: string[];
}
