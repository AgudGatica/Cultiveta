/**
 * El diagnóstico por foto en el servidor: qué se le pide a la IA y cómo se revisa lo que contesta.
 *
 * Van las fotos de la persona, las láminas de referencia (public/diagnostico, cada cuadro con el id del problema), la tabla
 * de problemas y lo que dicen los registros del cultivo. La IA solo elige entre los problemas de la base y explica por qué:
 * las soluciones las pone la app.
 */
import fs from 'node:fs';
import path from 'node:path';
import { PLANT_PROBLEMS, plantProblem, type PlantZone } from '../../data/plantProblems';
import type { Certainty, DiagnosisAnswer, PhotoQuality, PhotoView, PossibleProblem, SeenMark } from '../../utils/plantDiagnosis';

export interface ImagePart {
  inlineData: { mimeType: string; data: string };
}

export interface DiagnosisRequest {
  photos: Array<{ view: PhotoView; image: ImagePart }>;
  /** Un renglón por dato del cultivo (signalsForPrompt). */
  records: string;
  /** Lo que contó la persona, un renglón por cosa. */
  told: string;
  question: string;
}

export const MAX_PHOTOS = 3;
const MAX_CONTEXT = 4000;
const MAX_QUESTION = 300;

// ------------------------------------------------------------ las láminas

let sheets: ImagePart[] | null = null;

/** Las láminas de referencia. Si no están (una publicación a la que le falta la carpeta), se sigue sin ellas. */
export function referenceSheets(dirs = [path.join(process.cwd(), 'dist/diagnostico'), path.join(process.cwd(), 'public/diagnostico')]): ImagePart[] {
  if (sheets) return sheets;
  const dir = dirs.find((d) => fs.existsSync(path.join(d, 'lamina-1.jpg')));
  if (!dir) {
    console.warn('[Diagnóstico] No están las láminas de referencia: se analiza sin ellas.');
    return [];
  }
  sheets = fs
    .readdirSync(dir)
    .filter((f) => /^lamina-\d+\.jpg$/.test(f))
    .sort()
    .map((f) => ({ inlineData: { mimeType: 'image/jpeg', data: fs.readFileSync(path.join(dir, f)).toString('base64') } }));
  return sheets;
}

// ------------------------------------------------------------ el pedido

const ZONE: Record<PlantZone, string> = {
  arriba: 'arriba (hojas nuevas)',
  medio: 'medio',
  abajo: 'abajo (hojas viejas)',
  toda: 'toda la planta',
  cogollo: 'cogollos',
  tallo: 'tallo y nudos',
  raiz: 'tierra y raíz',
};

/** La base en un renglón por problema: id | nombre | dónde empieza | señas | cómo se distingue. */
export function problemTable(): string {
  return PLANT_PROBLEMS.map((p) => {
    const rare = p.frequency === 'rara' ? ' (raro)' : '';
    const apart = p.lookAlikes.slice(0, 3).map((l) => `${l.id}: ${l.how}`).join(' ');
    return `${p.id} | ${p.name}${rare} | ${p.starts.map((z) => ZONE[z]).join(', ')} | ${p.signs.join('; ')} | ${apart}`;
  }).join('\n');
}

const VIEW: Record<PhotoView, string> = {
  hoja: 'una hoja de cerca',
  planta: 'la planta entera',
  enves: 'la parte de abajo de una hoja',
  otra: 'sin aclarar qué parte es',
};

export function diagnosisPrompt(r: Omit<DiagnosisRequest, 'photos'>, photos: number, withSheets: boolean): string {
  return `
Sos Cultiveta IA. Quien cuida esta planta de cannabis te la muestra para saber qué le pasa${r.question ? ' y te hace una pregunta' : ''}.
Arriba ${photos === 1 ? 'está su foto' : `están sus ${photos} fotos`}.${withSheets ? ' Después van láminas de referencia: cada cuadro muestra un problema y tiene escrito abajo su id. Las láminas NO son de su planta.' : ''}

CÓMO MIRAR, en este orden:
1. Describí para vos lo que se ve en SU planta antes de pensar en un problema: de qué color está, si el amarillo es parejo, entre las venas, en el borde o en la punta; si hay manchas y qué forma tienen; si las hojas están caídas, dobladas para arriba o para abajo; si hay bichos, telita, polvo o caminitos.
2. Fijate si son hojas viejas (de abajo) o nuevas (de la punta). Es lo que más separa una carencia de otra: nitrógeno, fósforo, potasio y magnesio empiezan en las viejas; hierro, azufre, calcio, manganeso, boro, zinc y cobre, en las nuevas. Si la foto no lo muestra, usá lo que contó la persona.
3. Compará con ${withSheets ? 'los cuadros de las láminas y con ' : ''}la tabla.
4. Cruzalo con los registros. Un dato que contradice pesa: si regó hace muchos días y la tierra está seca, no es exceso de riego; si el pH está en su lugar, un bloqueo es menos probable. Pero lo que se ve claro en la foto manda: un bicho o un hongo no lo desmiente ningún registro. Si ya le dijiste algo y te contestó que no era eso, buscá otra explicación.
5. Elegí hasta 3 problemas de la tabla, del más al menos probable. Antes de decidir el primero, buscá en la foto lo que lo distingue del segundo. Puede haber dos a la vez.

CUIDADO CON:
- Decir que algo anda mal cuando no: hojas viejas amarillas al final de la flora, colores violetas de la genética, pelos marrones en el cogollo y resina son normales. Si está bien, contestá "sana".
- La luz: con luz violeta o amarilla los colores engañan. Si es así, bajá la certeza y decilo en "consejoFoto".
- Los problemas raros: elegilos solo si lo común no explica lo que se ve.

LO QUE DICEN SUS REGISTROS:
${r.records || '- No hay datos anotados.'}

LO QUE CONTÓ:
${r.told || '- Nada más.'}
${r.question ? `Su pregunta: «${r.question}»` : ''}

TABLA DE PROBLEMAS (id | nombre | dónde empieza | señas | cómo distinguirlo):
${problemTable()}

Escribí en español rioplatense (vos), simple y directo, como a alguien que recién empieza. Sin emojis ni palabras técnicas. Las soluciones y las dosis las pone la app: no las escribas, salvo lo justo para contestar su pregunta.

Respondé solo con este JSON:
{
  "esPlanta": false solo si no se ve ninguna planta, hoja, flor, raíz o bicho de cultivo; si no, true,
  "calidad": "buena", "regular" o "mala" (mala: borrosa, oscura o tan lejos que no se puede decir nada),
  "consejoFoto": "cómo sacar una foto que se entienda mejor, hasta 90 caracteres, o null si fue buena",
  "resumen": "qué se ve en su planta, una oración de hasta 150 caracteres",
  "veo": [ { "que": "una seña que se ve, hasta 60 caracteres", "foto": número de su foto (1 es la primera), "caja": [arriba, izquierda, abajo, derecha] de 0 a 1000 alrededor de esa seña } ] (de 1 a 4, las que decidieron el diagnóstico; "caja" lo más ajustada que puedas),
  "posibles": [ { "id": "id de la tabla", "certeza": "alta" si se ve claro y ningún otro lo explica, "media" si es lo más lógico pero puede ser otro, "baja" si las señales son flojas, "porque": "qué de la foto y de sus datos lo apoya, hasta 120 caracteres", "noCierra": "lo que no termina de encajar, hasta 80 caracteres, o null" } ],
  "enTuCaso": "uniendo la foto con sus registros, por qué le pasó a ESTA planta, hasta 200 caracteres; null si no hay datos para decirlo",
  "respuesta": ${r.question ? '"la respuesta a su pregunta, hasta 280 caracteres"' : 'null'},
  "falta": [ "un dato o una foto que ayudaría a estar más seguros, hasta 80 caracteres" ] (hasta 2; vacío si no hace falta)
}
`;
}

/** Las partes del pedido: primero las fotos de la persona, después las láminas y al final el texto. */
export function diagnosisParts(r: DiagnosisRequest, references: ImagePart[]): Array<ImagePart | { text: string }> {
  const text = { records: r.records.slice(0, MAX_CONTEXT), told: r.told.slice(0, MAX_CONTEXT), question: r.question.slice(0, MAX_QUESTION) };
  return [
    ...r.photos.flatMap((p, i) => [{ text: `FOTO ${i + 1} DE SU PLANTA (${VIEW[p.view] || VIEW.otra}):` }, p.image]),
    ...(references.length ? [{ text: 'LÁMINAS DE REFERENCIA (no son su planta):' }, ...references] : []),
    { text: diagnosisPrompt(text, r.photos.length, references.length > 0) },
  ];
}

// ------------------------------------------------------------ la respuesta

const flat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
const byName = new Map(PLANT_PROBLEMS.map((p) => [flat(p.name), p.id]));

/** El id de la base aunque la IA lo haya escrito con mayúsculas, espacios o por su nombre. */
function knownId(value: unknown): string | null {
  const id = flat(String(value ?? ''));
  return plantProblem(id) ? id : byName.get(id) || null;
}

/** Texto en una línea y recortado en una palabra entera. */
function clean(value: unknown, max: number): string {
  const text = value === null || value === undefined ? '' : String(value).replace(/\s+/g, ' ').trim();
  if (/^(null|ninguno|ninguna|n\/a)\.?$/i.test(text)) return '';
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > max / 2 ? space : cut.length).replace(/[,;:.\s]+$/, '')}…`;
}

const list = (value: unknown): any[] => (Array.isArray(value) ? value : []);

/** [arriba, izquierda, abajo, derecha] de 0 a 1000 → recuadro de 0 a 1. Uno que ocupa toda la foto no señala nada. */
function readBox(value: unknown): SeenMark['box'] {
  const n = list(value).map(Number);
  if (n.length !== 4 || n.some((v) => !Number.isFinite(v))) return undefined;
  const [top, left, bottom, right] = n.map((v) => Math.min(1, Math.max(0, v / 1000)));
  const w = right - left;
  const h = bottom - top;
  if (w < 0.02 || h < 0.02 || w * h > 0.85) return undefined;
  const round = (v: number) => Math.round(v * 1000) / 1000;
  return { x: round(left), y: round(top), w: round(w), h: round(h) };
}

/** La respuesta de la IA revisada y recortada para que entre en las tarjetas. Tira un error si vino sin nada útil. */
export function parseDiagnosis(text: string, photos: number): DiagnosisAnswer {
  const parsed = JSON.parse(text);
  const a = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!a || typeof a !== 'object') throw new Error('La IA no devolvió un diagnóstico.');

  const isPlant = a.esPlanta !== false;
  const quality: PhotoQuality = ['buena', 'regular', 'mala'].includes(a.calidad) ? a.calidad : 'regular';
  const seen: SeenMark[] = list(a.veo)
    .map((v) => ({ text: clean(v?.que, 70), photo: Math.min(photos, Math.max(1, Math.round(Number(v?.foto)) || 1)) - 1, box: readBox(v?.caja) }))
    .filter((v) => v.text)
    .slice(0, 4)
    .map(({ box, ...v }) => (box ? { ...v, box } : v));

  const possible: PossibleProblem[] = [];
  for (const p of list(a.posibles)) {
    const id = knownId(p?.id);
    if (!id || possible.some((x) => x.id === id)) continue;
    const certainty: Certainty = ['alta', 'media', 'baja'].includes(p?.certeza) ? p.certeza : 'media';
    const doubt = clean(p?.noCierra, 95);
    possible.push({ id, certainty, why: clean(p?.porque, 135), ...(doubt ? { doubt } : {}) });
  }
  const summary = clean(a.resumen, 170);
  if (isPlant && quality !== 'mala' && !possible.length) throw new Error('La IA no eligió ningún problema de la base.');
  if (isPlant && !summary && !seen.length) throw new Error('La IA no contó qué se ve.');

  const photoTip = clean(a.consejoFoto, 110);
  const yourCase = clean(a.enTuCaso, 220);
  const reply = clean(a.respuesta, 320);
  return {
    isPlant,
    quality,
    ...(photoTip ? { photoTip } : {}),
    summary,
    seen,
    // si está sana no tiene sentido mostrar además un problema «muy probable»
    possible: (possible[0]?.id === 'sana' ? possible.filter((p) => p.id === 'sana' || p.certainty !== 'alta') : possible.filter((p) => p.id !== 'sana')).slice(0, 3),
    ...(yourCase ? { yourCase } : {}),
    ...(reply ? { reply } : {}),
    missing: list(a.falta).map((f) => clean(f, 90)).filter(Boolean).slice(0, 2),
  };
}
