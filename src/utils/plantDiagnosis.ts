/**
 * El diagnóstico de una planta: lo que la IA vio en las fotos, cruzado con los registros del cultivo (plantSignals) y con
 * la base de problemas (src/data/plantProblems).
 *
 * La IA cuenta qué ve y qué puede ser. Si se puede afirmar o no lo decide la app (certaintyOf), y las soluciones, los
 * parecidos y los plazos salen siempre de la base.
 */
import { plantProblem, stepsFor, type PlantProblem, type ProblemStep } from '../data/plantProblems';
import type { AIPhotoAnalysis } from '../types';
import type { PlantAnswers, PlantSignal, PlantSignals } from './plantSignals';

/** alta: se ve la prueba en la foto; media: no se ve, pero algún dato del cultivo lo apoya; baja: es una posibilidad más. */
export type Certainty = 'alta' | 'media' | 'baja';
export type PhotoQuality = 'buena' | 'regular' | 'mala';
/** Qué parte de la planta es la foto. */
export type PhotoView = 'hoja' | 'planta' | 'enves' | 'nudo' | 'nudo2' | 'otra';
/** Qué hay en la foto cuando no es una planta de cannabis (cosechado: un cogollo que ya se cortó). */
export type NotAPlant = 'otra-planta' | 'cosechado' | 'comida' | 'animal' | 'persona' | 'armado' | 'objeto' | 'nada';

/** Algo que se ve en una foto, con el recuadro donde está (0 a 1, desde arriba a la izquierda). */
export interface SeenMark {
  text: string;
  /** Qué foto (0 es la primera). */
  photo: number;
  box?: { x: number; y: number; w: number; h: number };
}

export interface PossibleProblem {
  id: string;
  /** Lo que dice la IA: no es lo que se muestra (certaintyOf). */
  certainty: Certainty;
  /** Por qué: lo que se ve y los datos que lo apoyan. */
  why: string;
  /** Lo que se ve en la foto y lo asegura. */
  proof?: string;
  /** Lo que no termina de cerrar. */
  doubt?: string;
}

/** La respuesta del servidor, ya revisada (src/server/diagnosis/diagnosisService.ts). */
export interface DiagnosisAnswer {
  isPlant: boolean;
  /** Si no es una planta de cannabis, qué es: «un gato negro». */
  instead?: { kind: NotAPlant; name: string };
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
  proof?: string;
  doubt?: string;
  /** Datos del cultivo que lo apoyan o que no cierran. */
  supports: PlantSignal[];
  against: PlantSignal[];
  steps: ProblemStep[];
}

/** varios: puede ser más de una cosa y no se puede asegurar cuál. normal: se ve claro, y no hay nada que curar. */
export type DiagnosisKind = 'problema' | 'varios' | 'sana' | 'normal' | 'sin-planta' | 'foto-mala';

export interface Diagnosis {
  kind: DiagnosisKind;
  options: DiagnosisOption[];
  answer: DiagnosisAnswer;
  signals: PlantSignals;
}

export const CERTAINTY_LABEL: Record<Certainty, string> = { alta: 'Se ve claro', media: 'Cierra con tus datos', baja: 'Puede ser' };

/**
 * Si se puede afirmar. Que la IA esté segura no alcanza: en el examen del 2026-12-24 decía «muy probable» ante una hoja amarilla
 * y acertaba una de cada seis. Para afirmar hace falta una buena foto, que la base diga qué hay que ver (las carencias no lo
 * tienen: se parecen demasiado entre ellas) y que la IA cuente dónde lo ve, sin nada que no cierre. Lo demás «puede ser», y va
 * antes si algún dato del cultivo lo apoya y ninguno lo contradice. «Sana» también: la IA la dice casi siempre con un «pero».
 */
export function certaintyOf(problem: PlantProblem, said: PossibleProblem, supports: number, against: number, quality: PhotoQuality = 'buena'): Certainty {
  if (quality === 'buena' && problem.proof && said.proof && said.certainty === 'alta' && !said.doubt) return 'alta';
  return supports > 0 && against === 0 ? 'media' : 'baja';
}

const ORDER: Record<Certainty, number> = { alta: 3, media: 2, baja: 1 };
/** Lo que los datos contradicen va último; con lo mismo a favor queda el orden de la IA. */
const weight = (o: DiagnosisOption) => (o.certainty === 'baja' && o.against.length > o.supports.length ? 0 : ORDER[o.certainty]);

export function buildDiagnosis(answer: DiagnosisAnswer, signals: PlantSignals): Diagnosis {
  const possible = answer.possible.filter((p) => plantProblem(p.id));
  let options = possible
    .map((p): DiagnosisOption => {
      // «sana» junto con otras posibilidades no es que se vea sana: es que capaz no es nada
      const problem = plantProblem(p.id === 'sana' && possible.length > 1 ? 'nada-malo' : p.id)!;
      const supports = signals.signals.filter((s) => s.supports.includes(p.id));
      const against = signals.signals.filter((s) => s.against.includes(p.id));
      const certainty = certaintyOf(problem, p, supports.length, against.length, answer.quality);
      return {
        problem,
        certainty,
        why: p.why,
        proof: p.proof,
        doubt: p.doubt,
        supports,
        against,
        steps: certainty !== 'alta' && problem.ifUnsure ? problem.ifUnsure : stepsFor(problem, signals.method),
      };
    })
    .sort((a, b) => weight(b) - weight(a));
  if (options[0]?.certainty === 'alta') options = options.filter((o) => o.problem.id !== 'nada-malo');

  const first = options[0];
  const kind: DiagnosisKind = !answer.isPlant
    ? 'sin-planta'
    : !first
      ? 'foto-mala'
      : first.problem.id === 'sana'
        ? 'sana'
        : first.certainty !== 'alta'
          ? 'varios'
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
  /** Se le sacó la foto para saber si es macho o hembra. */
  about?: 'sexo';
  answer: DiagnosisAnswer;
  signals: PlantSignals;
  answers: PlantAnswers;
  /** El nombre del cultivo, si eligió uno. */
  cropName?: string;
  /** Las fotos: las de la galería con su dirección, las nuevas en miniatura (pocas KB cada una). */
  photos: ShownPhoto[];
  /** Qué contestó cuando se le preguntó si acertó. */
  feedback?: 'si' | 'mas-o-menos' | 'no';
  /** Cuál de las posibilidades era al final, si después lo supo y lo contó. */
  was?: string;
}

/** «falta de magnesio, exceso de riego u oídio». */
const either = (names: string[]) =>
  names
    .map((name) => name.charAt(0).toLowerCase() + name.slice(1))
    .reduce((text, name, i) => (!i ? name : i < names.length - 1 ? `${text}, ${name}` : `${text} ${/^h?o/.test(name) ? 'u' : 'o'} ${name}`), '');

/** No se ve nada raro, pero la foto o la luz no alcanzan para decir que está sana. */
export const looksFine = (d: Diagnosis) => d.kind === 'sana' && d.options[0].certainty !== 'alta';
/** Por qué no alcanza: cómo sacarla mejor o, si salió bien, lo que no se llega a ver. */
export const whyNotSure = (d: Diagnosis) => d.answer.photoTip || d.options[0].doubt || 'Sacale otra a la planta entera, de día o con luz blanca.';

/** El diagnóstico en una línea: «Oídio» si se ve claro; si no, «Puede ser falta de magnesio o falta de potasio». */
export function inBrief(d: Diagnosis): string {
  if (looksFine(d)) return 'Nada raro a la vista';
  return d.kind === 'varios' ? `Puede ser ${either(d.options.map((o) => o.problem.name))}` : d.options[0]?.problem.name || '';
}

/** Lo mismo, de uno guardado. */
export const savedInBrief = (a: AIPhotoAnalysis) => (a.diagnosis ? inBrief(buildDiagnosis(a.diagnosis.answer, a.diagnosis.signals)) : a.possibleCauses[0] || '');

/** Lo que se dijo, en párrafos: para el chat (con negritas y los pasos en corto) y para el diario. */
export function explained(d: Diagnosis, style: 'chat' | 'diario', focus = d.options[0]): string[] {
  const { kind, options, answer } = d;
  const chat = style === 'chat';
  const reasons = (list: DiagnosisOption[]) =>
    list.map((o) => `- ${chat ? `**${o.problem.name}**` : o.problem.name}${o.certainty === 'media' ? ' (cierra con tus datos)' : ''}: ${o.why}`).join('\n');
  if (looksFine(d)) return [answer.summary, `No le veo nada raro, pero con esta foto no lo puedo asegurar. ${whyNotSure(d)}`];
  if (!focus || kind === 'sana') return [answer.summary];
  if (kind === 'varios') return [answer.summary, `Con la foto sola no se puede asegurar. Puede ser:\n${reasons(options)}`, `Para salir de la duda:\n${focus.problem.confirm.map((c) => `- ${c}`).join('\n')}`];
  const others = options.slice(1);
  return [
    answer.summary,
    `${chat ? `**${options[0].problem.name}**` : options[0].problem.name}, se ve claro: ${options[0].proof || options[0].why}`,
    ...(others.length ? [`Además puede ser:\n${reasons(others)}`] : []),
    `Qué hacer:\n${options[0].steps.map((s, i) => `${i + 1}. ${s.title}${chat ? '' : `. ${s.detail}`}`).join('\n')}`,
  ];
}

/** El diagnóstico contado en un mensaje, para seguir la charla en el chat. */
export function diagnosisForChat(saved: SavedDiagnosis): string {
  const d = buildDiagnosis(saved.answer, saved.signals);
  const plant = saved.cropName ? `tu **${saved.cropName}**` : 'tu planta';
  if (!d.options.length) return `Miré la foto de ${plant}, pero no llegué a ver bien qué le pasa. Contame vos: ¿qué le notás?`;
  const [first, ...rest] = explained(d, 'chat');
  const sure = d.kind === 'sana' && !looksFine(d);
  return [sure ? `Miré ${plant} y la veo **sana**. ${first}` : `Miré la foto de ${plant}. ${first}`, ...rest, sure ? '¿Qué querés saber?' : '¿Qué te quedó dando vueltas?'].join('\n\n');
}
