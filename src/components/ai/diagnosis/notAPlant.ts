/** Qué se le dice a quien saca una foto de algo que no es una planta de cannabis. */
import type { DiagnosisAnswer } from '../../../utils/plantDiagnosis';

type Instead = NonNullable<DiagnosisAnswer['instead']>;
interface Joke {
  title: [string, string];
  text: string;
}

const AGAIN = 'Probá de nuevo, pero apuntale a la planta.';

/** «Veo…» va con cualquier cosa, sea una, varias o sin artículo. */
const JOKES: Record<Instead['kind'], (sees: string) => string[]> = {
  comida: (sees) => [`${sees} ¿Te agarró el bajón? Comé tranqui y después mostrame la planta.`, `${sees} No le falta nitrógeno: le falta sal. ${AGAIN}`],
  animal: (sees) => [`${sees} Una belleza, pero no da cogollos. ${AGAIN}`, `${sees} No le falta nitrógeno: le faltan mimos. ${AGAIN}`],
  // si tiene moho no se fuma, y con una foto no se puede descartar
  cosechado: (sees) => [`${sees} No le falta nitrógeno: le falta un frasco. ¿Dudás si tiene moho? Abrilo y mirale el centro, que con una foto no alcanza.`],
  armado: (sees) => [`${sees} Eso ya no tiene cura: está listo para fumar. Mostrame la que sigue viva.`],
  objeto: (sees) => [`${sees} ¿Qué fumaste? Convidá. ${AGAIN}`, `${sees} No le falta riego: me parece que ya pegó. ${AGAIN}`, `${sees} Por más que lo riegues, no va a florecer. ${AGAIN}`],
  nada: () => ['¿Se te fue el dedo o ya pegó? No llego a ver nada. Probá de nuevo, con luz y apuntándole a la planta.'],
  // de la gente, ningún chiste
  persona: () => ['Acá veo una persona, y yo solo sé de plantas. Mostrame las hojas, de cerca.'],
  'otra-planta': (sees) => [`${sees} Linda planta, pero yo solo sé de cannabis. Mostrame la tuya.`],
};

/** El chiste es siempre el mismo para la misma foto. */
export function notAPlant({ kind, name }: Instead = { kind: 'objeto', name: '' }): Joke {
  const options = JOKES[kind](name ? `Veo ${name.charAt(0).toLowerCase()}${name.slice(1)}.` : '');
  return {
    title: kind === 'otra-planta' ? ['Esa no es', 'cannabis'] : kind === 'cosechado' ? ['Ya está', 'cosechado'] : kind === 'persona' || kind === 'nada' ? ['No veo', 'una planta'] : ['Eso no es', 'una planta'],
    text: options[name.length % options.length].trim(),
  };
}
