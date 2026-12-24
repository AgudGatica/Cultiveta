import { DEFICIENCIES } from './deficiencies';
import { DISEASES } from './diseases';
import { ENVIRONMENT } from './environment';
import { EXCESSES } from './excesses';
import { NORMAL } from './normal';
import { PESTS } from './pests';
import type { GrowMethod } from '../../types';
import type { PlantProblem, ProblemGroup, ProblemStep } from './types';

export * from './types';
export { PROBLEM_SOURCES } from './sources';

export const PLANT_PROBLEMS: PlantProblem[] = [...DEFICIENCIES, ...EXCESSES, ...ENVIRONMENT, ...PESTS, ...DISEASES, ...NORMAL];

const byId = new Map(PLANT_PROBLEMS.map((p) => [p.id, p]));

export const plantProblem = (id: string): PlantProblem | undefined => byId.get(id);

export const GROUP_LABEL: Record<ProblemGroup, string> = {
  carencia: 'Le falta algo',
  exceso: 'Le sobra algo',
  riego: 'Es el agua',
  ambiente: 'Es el ambiente',
  bicho: 'Hay bichos',
  enfermedad: 'Está enferma',
  normal: 'Todo en orden',
  flor: 'Es la flor',
};

/** Los pasos que sirven para cómo se cultiva esta planta. */
export function stepsFor(problem: PlantProblem, method: GrowMethod): ProblemStep[] {
  return problem.steps.filter((s) => !s.only || s.only.includes(method));
}

/** En qué fijarse para distinguir un problema del otro (se busca en los dos sentidos). */
export function howToTellApart(a: string, b: string): string | undefined {
  return byId.get(a)?.lookAlikes.find((l) => l.id === b)?.how || byId.get(b)?.lookAlikes.find((l) => l.id === a)?.how;
}
