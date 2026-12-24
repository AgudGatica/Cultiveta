/**
 * El diagnóstico de una planta: lo que la IA vio en las fotos, cruzado con los registros del cultivo (plantSignals) y con
 * la base de problemas (src/data/plantProblems).
 *
 * La IA elige qué puede ser y con cuánta certeza; las soluciones, los parecidos y los plazos salen siempre de la base.
 */
import { plantProblem, stepsFor, type PlantProblem, type ProblemStep } from '../data/plantProblems';
import type { PlantAnswers, PlantSignal, PlantSignals } from './plantSignals';

export type Certainty = 'alta' | 'media' | 'baja';
export type PhotoQuality = 'buena' | 'regular' | 'mala';
/** Qué parte de la planta es la foto. */
export type PhotoView = 'hoja' | 'planta' | 'enves' | 'otra';

/** Algo que se ve en una foto, con el recuadro donde está (0 a 1, desde arriba a la izquierda). */
export interface SeenMark {
  text: string;
  /** Qué foto (0 es la primera). */
  photo: number;
  box?: { x: number; y: number; w: number; h: number };
}

export interface PossibleProblem {
  id: string;
  certainty: Certainty;
  /** Por qué: lo que se ve y los datos que lo apoyan. */
  why: string;
  /** Lo que no termina de cerrar. */
  doubt?: string;
}

/** La respuesta del servidor, ya revisada (src/server/diagnosis/diagnosisService.ts). */
export interface DiagnosisAnswer {
  isPlant: boolean;
  quality: PhotoQuality;
  /** Qué hacer para que la próxima foto se entienda (si no fue buena). */
  photoTip?: string;
  /** Qué se ve, en una oración. */
  summary: string;
  seen: SeenMark[];
  possible: PossibleProblem[];
  /** Uniendo la foto con los datos: qué le está pasando a esta planta en particular. */
  yourCase?: string;
  /** La respuesta a la duda que escribió. */
  reply?: string;
  /** Qué dato o foto ayudaría a estar más seguros. */
  missing: string[];
}

/** Uno de los problemas posibles, listo para mostrar. */
export interface DiagnosisOption {
  problem: PlantProblem;
  certainty: Certainty;
  why: string;
  doubt?: string;
  /** Datos del cultivo que lo apoyan o que no cierran. */
  supports: PlantSignal[];
  against: PlantSignal[];
  steps: ProblemStep[];
}

export type DiagnosisKind = 'problema' | 'sana' | 'normal' | 'sin-planta' | 'foto-mala';

export interface Diagnosis {
  kind: DiagnosisKind;
  options: DiagnosisOption[];
  answer: DiagnosisAnswer;
  signals: PlantSignals;
}

export const CERTAINTY_LABEL: Record<Certainty, string> = { alta: 'Muy probable', media: 'Probable', baja: 'Puede ser' };
const LEVELS: Certainty[] = ['baja', 'media', 'alta'];

/** Lo que se ve en la foto (bichos, hongos, flores) no lo cambia un registro; lo demás sí. */
const RECORDS_MATTER = new Set(['carencia', 'exceso', 'riego', 'ambiente']);

/**
 * Corrige la certeza con los datos: si un registro lo contradice baja un escalón, y si dos o más lo apoyan sin que ninguno
 * lo contradiga, un «puede ser» sube a «probable». La IA ya recibió los datos: esto cubre lo que haya pasado por alto.
 */
export function refineCertainty(problem: PlantProblem, certainty: Certainty, supports: number, against: number): Certainty {
  if (!RECORDS_MATTER.has(problem.group)) return certainty;
  const level = LEVELS.indexOf(certainty);
  if (against > supports) return LEVELS[Math.max(0, level - 1)];
  if (supports >= 2 && against === 0 && level === 0) return 'media';
  return certainty;
}

export function buildDiagnosis(answer: DiagnosisAnswer, signals: PlantSignals): Diagnosis {
  const options = answer.possible
    .map((p): DiagnosisOption | null => {
      const problem = plantProblem(p.id);
      if (!problem) return null;
      const supports = signals.signals.filter((s) => s.supports.includes(p.id));
      const against = signals.signals.filter((s) => s.against.includes(p.id));
      return {
        problem,
        certainty: refineCertainty(problem, p.certainty, supports.length, against.length),
        why: p.why,
        doubt: p.doubt,
        supports,
        against,
        steps: stepsFor(problem, signals.method),
      };
    })
    .filter((o): o is DiagnosisOption => o !== null)
    // con la misma certeza queda el orden de la IA
    .sort((a, b) => LEVELS.indexOf(b.certainty) - LEVELS.indexOf(a.certainty));

  const first = options[0];
  const kind: DiagnosisKind = !answer.isPlant
    ? 'sin-planta'
    : !first
      ? 'foto-mala'
      : first.problem.id === 'sana'
        ? 'sana'
        : first.problem.urgency === 0
          ? 'normal'
          : 'problema';
  return { kind, options, answer, signals };
}

export const URGENCY_LABEL = ['Nada que hacer', 'Tranqui', 'Esta semana', 'Hoy mismo'] as const;

/** Una foto del diagnóstico, para mostrarla: su dirección (o la miniatura misma), su tamaño y qué parte de la planta es. */
export interface ShownPhoto {
  src: string;
  width: number;
  height: number;
  view: PhotoView;
}

/** Todo lo que se guarda para poder volver a abrir un diagnóstico igual que la primera vez. */
export interface SavedDiagnosis {
  version: 1;
  answer: DiagnosisAnswer;
  signals: PlantSignals;
  answers: PlantAnswers;
  /** El nombre del cultivo, si eligió uno. */
  cropName?: string;
  /** Las fotos: las de la galería con su dirección, las nuevas en miniatura (pocas KB cada una). */
  photos: ShownPhoto[];
  /** Qué contestó cuando se le preguntó si acertó. */
  feedback?: 'si' | 'mas-o-menos' | 'no';
}

/** El texto corto de un diagnóstico, para la lista y la línea de tiempo: «Muy probable: Falta de magnesio». */
export function diagnosisHeadline(d: Diagnosis): string {
  if (d.kind === 'sin-planta') return 'No se ve una planta';
  if (d.kind === 'foto-mala') return 'La foto no alcanzó';
  const o = d.options[0];
  return d.kind === 'problema' ? `${CERTAINTY_LABEL[o.certainty]}: ${o.problem.name}` : o.problem.name;
}

/** El diagnóstico contado en un mensaje, para seguir la charla en el chat. */
export function diagnosisForChat(saved: SavedDiagnosis): string {
  const { options, kind } = buildDiagnosis(saved.answer, saved.signals);
  const plant = saved.cropName ? `tu **${saved.cropName}**` : 'tu planta';
  if (!options.length) return `Miré la foto de ${plant}, pero no llegué a ver bien qué le pasa. Contame vos: ¿qué le notás?`;
  if (kind === 'sana') return `Miré ${plant} y la veo **sana**. ${saved.answer.summary}\n\n¿Qué querés saber?`;
  const [first, ...others] = options;
  return [
    `Miré la foto de ${plant}. ${saved.answer.summary}`,
    `**${first.problem.name}** (${CERTAINTY_LABEL[first.certainty].toLowerCase()}): ${first.why}`,
    others.length ? `También podría ser ${others.map((o) => o.problem.name.toLowerCase()).join(' o ')}.` : '',
    `Qué hacer:\n${first.steps.map((step, i) => `${i + 1}. ${step.title}`).join('\n')}`,
    '¿Qué te quedó dando vueltas?',
  ].filter(Boolean).join('\n\n');
}
