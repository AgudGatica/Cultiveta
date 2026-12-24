/**
 * «¿Es macho o hembra?»: un pedido aparte y más corto que el del diagnóstico. Van las fotos de los nudos, la lámina de las
 * flores y nada más. Quien pregunta suele estar empezando, y si le decimos que es macho la va a cortar.
 */
import { howToTellApart } from '../../data/plantProblems';
import type { DiagnosisAnswer } from '../../utils/plantDiagnosis';
import { clean, photoParts, PLAIN_WORDS, readPhoto, readSex, SEX_FIELD, SEX_GUIDE, WHAT_IS_IT, type DiagnosisRequest, type ImagePart, type RequestPart } from './diagnosisService';

export function sexPrompt(photos: number, withSheet: boolean): string {
  return `
Sos Cultiveta IA. Alguien que recién empieza te muestra su planta de cannabis para saber si es macho o hembra.
Arriba ${photos === 1 ? 'está su foto' : `están sus ${photos} fotos`}.${withSheet ? ' Después va una lámina de referencia: cada cuadro tiene escrito abajo qué es. La lámina NO es de su planta.' : ''}

NO ADIVINES: si le decís que es macho la va a cortar, y si era hembra la pierde. Si no se ve claro, decí que no se ve claro.

CÓMO MIRAR:
1. Buscá los nudos (donde la rama sale del tallo) y las puntas: ahí salen las flores.
2. Anotá las bolitas y los pelitos que se ven de verdad en SU foto. Si algo está borroso o puede ser otra cosa, no lo cuentes.
3. Recién ahí decí qué es. ${SEX_GUIDE}

${PLAIN_WORDS}

Respondé solo con este JSON, completándolo en este orden:
{
  ${WHAT_IS_IT},
  "nudos": "nitidos" si se ve al menos un nudo de cerca y enfocado, "dudosos" si están borrosos o lejos, "no" si no se ve ninguno,
  ${SEX_FIELD},
  "porque": "por qué te inclinás por eso, hasta 120 letras, o null",
  "duda": "si no es seguro, qué no se llega a ver o qué no encaja, hasta 80 letras; si no, null",
  "resumen": "qué se ve en los nudos de su planta, una oración de hasta 150 letras",
  "veo": [ { "que": "una seña que se ve, hasta 60 letras", "foto": número de su foto (1 es la primera), "caja": [arriba, izquierda, abajo, derecha] de 0 a 1000 alrededor de esa seña } ] (de 1 a 4; "caja" lo más ajustada que puedas),
  "falta": [ "qué foto ayudaría a saberlo, hasta 80 letras" ] (hasta 2; vacío si es seguro)
}
`;
}

export const sexParts = (photos: DiagnosisRequest['photos'], sheet: ImagePart[]): RequestPart[] => [...photoParts(photos, sheet), { text: sexPrompt(photos.length, sheet.length > 0) }];

const CLOSER = 'Acercate a un nudo de la parte de arriba, donde la rama sale del tallo, y tocá la pantalla para que enfoque.';

/** La respuesta revisada: lo que es si se ve claro, las dos posibilidades si no, y si todavía no hay flores, que falta. */
export function parseSex(text: string, photos: number): DiagnosisAnswer {
  const { a, answer } = readPhoto(text, photos);
  if (!answer.isPlant) return answer;
  const blurry: DiagnosisAnswer = { ...answer, quality: 'mala', photoTip: CLOSER };
  if (answer.quality === 'mala') return blurry;

  const sex = readSex(a.sexo, answer.quality);
  if (!sex) {
    if (a.nudos !== 'nitidos' || answer.quality !== 'buena') return blurry;
    return { ...answer, possible: [{ id: 'sexo-no-se-ve', certainty: 'alta', why: clean(a.porque, 135), proof: 'Los nudos se ven bien, y no hay ni bolitas ni pelitos.' }] };
  }
  const why = clean(a.porque, 135) || sex.why;
  if (sex.proof) return { ...answer, possible: [{ id: sex.id, certainty: 'alta', why, proof: sex.proof }] };
  const other = sex.id === 'hembra' ? 'macho' : 'hembra';
  const doubt = clean(a.duda, 95) || (answer.quality === 'buena' ? '' : 'La foto no salió del todo nítida.');
  return {
    ...answer,
    possible: [
      { id: sex.id, certainty: 'baja', why, ...(doubt ? { doubt } : {}) },
      { id: other, certainty: 'baja', why: howToTellApart(other, sex.id) || '' },
    ],
  };
}
