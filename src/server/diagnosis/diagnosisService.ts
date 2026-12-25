/**
 * El diagnóstico por foto en el servidor: qué se le pide a la IA y cómo se revisa lo que contesta.
 *
 * Van las fotos de la persona, las láminas de referencia (public/diagnostico, cada cuadro con el id del problema), la tabla
 * de problemas y lo que dicen los registros del cultivo. La IA solo elige entre los problemas de la base y explica por qué:
 * las soluciones las pone la app. «¿Es macho o hembra?» tiene su propio pedido, más corto (sexService.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { DIAGNOSABLE, howToTellApart, PLANT_PROBLEMS, plantProblem, type PlantZone } from '../../data/plantProblems';
import type { DiagnosisAnswer, NotAPlant, PhotoQuality, PhotoView, PossibleProblem, SeenMark } from '../../utils/plantDiagnosis';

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

/**
 * Lo mismo en otro orden, siempre igual para la misma foto. Con la tabla fija, «falta de nitrógeno» era siempre la primera
 * y la IA la elegía de más.
 */
function shuffled<T>(items: readonly T[], seed: number): T[] {
  let s = seed >>> 0;
  const next = () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0);
  return items.map((item) => [next(), item] as const).sort((a, b) => a[0] - b[0]).map(([, item]) => item);
}

/** La base en un renglón por problema: id | nombre | dónde empieza | señas | para afirmarlo | cómo se distingue. */
export function problemTable(seed = 0): string {
  return shuffled(DIAGNOSABLE, seed).map((p) => {
    const rare = p.frequency === 'rara' ? ' (raro)' : '';
    const apart = p.lookAlikes.slice(0, 3).map((l) => `${l.id}: ${l.how}`).join(' ');
    return `${p.id} | ${p.name}${rare} | ${p.starts.map((z) => ZONE[z]).join(', ')} | ${p.signs.join('; ')} | ${p.proof || 'con una foto no se puede'} | ${apart}`;
  }).join('\n');
}

/** La misma seña y los motivos que la explican: para que la IA no se quede con el primero que se le ocurre. */
export const SAME_SIGN: Array<[sign: string, ids: string[]]> = [
  ['Hojas viejas amarillas enteras, con las venas también amarillas', ['falta-nitrogeno', 'envejecimiento', 'exceso-riego', 'raiz-podrida']],
  ['Hojas viejas amarillas con las venas verdes', ['falta-magnesio', 'bloqueo-ph', 'falta-manganeso']],
  ['Hojas nuevas amarillas o pálidas', ['falta-hierro', 'falta-azufre', 'falta-manganeso', 'bloqueo-ph', 'luz-quema']],
  ['Borde amarillo o quemado', ['falta-potasio', 'exceso-fertilizante', 'calor', 'falta-riego']],
  ['Solo la punta quemada', ['exceso-fertilizante', 'falta-potasio', 'exceso-boro', 'luz-quema']],
  ['Manchas marrones sueltas', ['falta-calcio', 'mancha-foliar', 'falta-fosforo', 'rociado', 'exceso-manganeso']],
  ['Puntitos claros o hoja gastada', ['aranuela', 'trips', 'acaro-bronceado', 'falta-calcio']],
  ['Hojas caídas', ['falta-riego', 'exceso-riego', 'raiz-podrida', 'calor', 'trasplante']],
  ['Una plantita recién nacida caída', ['mal-de-plantula', 'falta-riego', 'falta-luz']],
  ['Hojas nuevas torcidas, arrugadas o con manchones claros', ['virus', 'acaro-blanco', 'falta-boro', 'falta-zinc', 'calor']],
  ['Color violeta', ['violeta-natural', 'frio', 'falta-fosforo']],
  ['Blanco sobre la hoja', ['oidio', 'rociado', 'trips', 'sana']],
  ['Partes marrones en el cogollo', ['cosecha', 'botrytis', 'luz-quema']],
  ['Gotitas muy hinchadas en el cogollo', ['semillas', 'cosecha', 'hermafrodita']],
];

const VIEW: Record<PhotoView, string> = {
  hoja: 'una hoja de cerca',
  planta: 'la planta entera',
  enves: 'la parte de abajo de una hoja',
  nudo: 'un nudo de cerca',
  nudo2: 'otro nudo de cerca',
  otra: 'sin aclarar qué parte es',
};

/** Lo que preguntan los dos pedidos (este y el de macho o hembra) antes de mirar la planta. */
export const WHAT_IS_IT = `"queEs": "qué se ve, en pocas palabras y con su artículo: «una hoja de cannabis», «un gato negro», «unas llaves»; si es una persona, solo «una persona»",
  "tipo": "planta" (cannabis: entera, un brote recién nacido, una hoja suelta, la raíz, seca, o un bicho arriba), "cosechado" (un cogollo ya cortado, seco o en un frasco; si se le ve moho o semillas, "planta"), "maceta" (tierra o maceta, sin planta a la vista), "otra-planta" (solo si es seguro que no es cannabis; ante la duda, "planta"), "comida", "animal", "persona", "armado" (un porro, flores picadas, una pipa), "objeto" o "nada" (todo negro, vacío o un borrón),
  "calidad": "buena", "regular" o "mala" (mala: tan borrosa, oscura o lejos que no se puede decir nada),
  "consejoFoto": "cómo sacar una foto que se entienda mejor, hasta 90 letras, o null si fue buena"`;

/** Cómo contar las flores: `readSex` compara lo que anota con lo que concluye. */
export const SEX_FIELD = `"sexo": {
    "bolitas": "las flores macho que se ven: bolitas lisas con cabito, florcitas de cinco pétalos o bananas amarillas; cuántas y dónde, hasta 90 letras; o null",
    "pelitos": "los pelitos blancos, crema o marrones que salen de las flores: cuántos y dónde, hasta 90 letras; o null",
    "es": "macho", "hembra", "hermafrodita" o "no se ve",
    "seguro": true solo si las flores se ven nítidas y no pueden ser otra cosa; si no, false
  }`;

export const SEX_GUIDE = `Macho: bolitas lisas con cabito que cuelgan en racimo, o ya abiertas en florcitas de cinco pétalos, y ningún pelito. Hembra: uno o dos pelitos blancos o crema que salen de una gotita verde, o muchos en los cogollos (después se ponen marrones). Hermafrodita: las dos cosas en la misma planta, o bananas amarillas entre los pelitos. No son flores: las puntitas verdes finas a los costados del nudo, los brotes de hojas nuevas (borrosos parecen pelitos), las semillas y las cáscaras secas. Una gotita verde sin pelitos no alcanza para decir que es macho: la hembra puede tardar unos días en sacarlos. Las hojas, la altura y la forma no dicen nada.`;

/** Quien pregunta puede estar empezando: las palabras de manual se cambian por las de todos los días. */
export const PLAIN_WORDS = `Escribí en español rioplatense (vos), simple y directo, como a alguien que recién empieza. Sin emojis. Nada de palabras de manual: no digas clorosis, necrosis, foliar, basal, apical, pistilos, cálices, tricomas, follaje, envés ni turgente; decí amarillo, seco, de la hoja, de abajo, de la punta, pelitos, gotitas, resina, las hojas, la parte de abajo de la hoja, firme.`;

export function diagnosisPrompt(r: Omit<DiagnosisRequest, 'photos'>, photos: number, withSheets: boolean, seed = 0): string {
  return `
Sos Cultiveta IA. Quien cuida esta planta de cannabis te la muestra para saber qué le pasa${r.question ? ' y te hace una pregunta' : ''}.
Arriba ${photos === 1 ? 'está su foto' : `están sus ${photos} fotos`}.${withSheets ? ' Después van láminas de referencia: cada cuadro muestra un problema y tiene escrito abajo su id. Las láminas NO son de su planta.' : ''}

LO MÁS IMPORTANTE: NO ADIVINES. Una hoja amarilla, manchada o caída casi siempre puede ser por varios motivos, y la foto sola no alcanza para elegir uno. Si decís que es una cosa y era otra, le va a poner a la planta algo que no necesita. Por eso:
- Algo es "seguro" solo si en SU foto se ve lo que pide la columna «para afirmarlo» de la tabla. Donde dice «con una foto no se puede», nunca es seguro, aunque parezca evidente.
- Si no es seguro, poné 2 o 3 motivos distintos que expliquen lo mismo que se ve, sin preferir el más común, y decí qué falta mirar para saber cuál es. Vale también cuando hay algo seguro y además otra cosa: un macho con hojas amarillas lleva "macho" y dos motivos para el amarillo.
- Tampoco inventes un problema: si no se ve nada raro, contestá "sana", sola. Si hay algo que puede no ser nada (una tela que capaz es de una araña común, una hojita vieja), poné "sana" como un motivo más.

CÓMO MIRAR, en este orden:
1. Qué es lo de la foto. Si no es cannabis, o es un cogollo ya cortado, completá "queEs", "tipo" y "calidad", y dejá lo demás vacío.
2. "mirada": anotá lo que se ve antes de pensar en un problema. Si algo no se llega a ver, poné "no se ve": no lo completes con lo que suele pasar.
3. "sexo": mirá los nudos y las puntas. ${SEX_GUIDE}
4. Buscá todo lo que explica lo que anotaste, comparando con ${withSheets ? 'los cuadros de las láminas y con ' : ''}las dos tablas, y descartá lo que no cierra. Las hojas que cambiaron separan mucho: nitrógeno, fósforo, potasio y magnesio se notan primero en las viejas; hierro, azufre, calcio, manganeso, boro, zinc y cobre, en las nuevas. Las venas también: verdes no es nitrógeno; si no se llegan a ver, no lo sabés. Los raros, solo si lo común no lo explica.
5. Cruzalo con los registros. Un dato que contradice pesa: si regó hace muchos días y la tierra está seca, no es exceso de riego; si el pH está en su lugar, un bloqueo es menos probable. Pero a un bicho o un hongo que se ve no lo desmiente ningún registro. Si ya le dijiste algo y te contestó que no era eso, buscá otra explicación.

ES NORMAL, no lo cuentes como problema: hojas viejas amarillas al final de la flora, violeta de la genética, pelos marrones en el cogollo, el brillo de la resina.
Un cogollo ya cortado, seco o en un frasco no es "cosecha" ni "sana": si se le ve moho o semillas, decilo; si no, "tipo" es "cosechado".
OJO CON LA LUZ: violeta o amarilla, los colores engañan. Decilo en "consejoFoto" y no saques conclusiones del color.

LO QUE DICEN SUS REGISTROS:
${r.records || '- No hay datos anotados.'}

LO QUE CONTÓ:
${r.told || '- Nada más.'}
${r.question ? `Su pregunta: «${r.question}»` : ''}

LA MISMA SEÑA, VARIOS MOTIVOS:
${SAME_SIGN.map(([sign, ids]) => `- ${sign}: ${shuffled(ids, seed).join(', ')}.`).join('\n')}

TABLA DE PROBLEMAS, sin ningún orden (id | nombre | dónde empieza | señas | para afirmarlo | cómo distinguirlo):
${problemTable(seed)}

${PLAIN_WORDS} Las soluciones y las dosis las pone la app: no las escribas, salvo lo justo para contestar su pregunta.

Respondé solo con este JSON, completándolo en este orden:
{
  ${WHAT_IS_IT},
  "mirada": {
    "luz": "blanca", "violeta", "amarilla" u "oscura",
    "hojas": "cuáles cambiaron: viejas (abajo), nuevas (punta), todas, ninguna o no se ve",
    "color": "qué color y en qué parte: toda la hoja, entre las venas, el borde, la punta, manchas o puntos; o normal",
    "venas": "verdes, amarillas o no se ven, en la parte que cambió",
    "forma": "abiertas, caídas, con el borde para arriba, con las puntas para abajo, arrugadas o torcidas",
    "encima": "bichos, telita, polvo, pelusa, caminitos, mordidas o nada"
  },
  ${SEX_FIELD},
  "resumen": "qué se ve en su planta, sin decir de qué es, una oración de hasta 150 letras",
  "veo": [ { "que": "una seña que se ve, hasta 60 letras", "foto": número de su foto (1 es la primera), "caja": [arriba, izquierda, abajo, derecha] de 0 a 1000 alrededor de esa seña } ] (de 1 a 4, las que más importan; "caja" lo más ajustada que puedas),
  "posibles": [ { "id": "id de la tabla", "seguro": true solo si se ve lo que pide «para afirmarlo»; si no, false, "prueba": "si es seguro, qué se ve y dónde, hasta 100 letras; si no, null", "porque": "qué de la foto y de sus datos lo apoya, hasta 120 letras", "noCierra": "lo que no encaja o no se llega a ver, hasta 80 letras, o null" } ] (primero el que mejor explica lo que se ve; para lo que no es seguro, 2 o 3),
  "enTuCaso": "qué dicen sus registros de esto y a cuál de los motivos apuntan, hasta 200 letras; null si no dicen nada",
  "respuesta": ${r.question ? '"la respuesta a su pregunta, hasta 280 letras; si no es seguro qué tiene, decilo también acá"' : 'null'},
  "falta": [ "la foto o el dato que diría cuál de los motivos es, hasta 80 letras" ] (hasta 2; vacío si es seguro)
}
`;
}

export type RequestPart = ImagePart | { text: string };

/** Las fotos de la persona y las láminas, cada una con su rótulo. */
export const photoParts = (photos: DiagnosisRequest['photos'], references: ImagePart[]): RequestPart[] => [
  ...photos.flatMap((p, i) => [{ text: `FOTO ${i + 1} DE SU PLANTA (${VIEW[p.view] || VIEW.otra}):` }, p.image]),
  ...(references.length ? [{ text: 'LÁMINAS DE REFERENCIA (no son su planta):' }, ...references] : []),
];

/** Las partes del pedido: primero las fotos de la persona, después las láminas y al final el texto. */
export function diagnosisParts(r: DiagnosisRequest, references: ImagePart[]): RequestPart[] {
  const text = { records: r.records.slice(0, MAX_CONTEXT), told: r.told.slice(0, MAX_CONTEXT), question: r.question.slice(0, MAX_QUESTION) };
  const seed = r.photos.reduce((n, p) => n + p.image.inlineData.data.length, 0);
  return [...photoParts(r.photos, shuffled(references, seed)), { text: diagnosisPrompt(text, r.photos.length, references.length > 0, seed) }];
}

// ------------------------------------------------------------ la respuesta

const flat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');
const byName = new Map(PLANT_PROBLEMS.map((p) => [flat(p.name), p.id]));

/** El id de la base aunque la IA lo haya escrito con mayúsculas, espacios o por su nombre. */
function knownId(value: unknown): string | null {
  const id = flat(String(value ?? '').replace(/\(.*/, '')).replace(/^hembra-.*/, 'hembra');
  return plantProblem(id) ? id : byName.get(id) || null;
}

/**
 * Las palabras de manual que a la IA se le escapan aunque se le pida que no (3 veces en 9 respuestas, el 2026-12-25), con otra
 * de todos los días. Van del mismo género, para que la oración siga cerrando.
 */
const EVERYDAY: Array<[word: RegExp, same: string]> = [
  [/\bdel env[ée]s\b/gi, 'de la parte de abajo'],
  [/\bal env[ée]s\b/gi, 'a la parte de abajo'],
  [/\bel env[ée]s\b/gi, 'la parte de abajo'],
  [/\benv[ée]s\b/gi, 'parte de abajo'],
  [/\bfol[íi]olo(s?)\b(?! de)/gi, 'dedo$1 de la hoja'],
  [/\bfol[íi]olo(s?)\b/gi, 'dedo$1'],
  [/\bfoliares\b/gi, 'de las hojas'],
  [/\bfoliar\b/gi, 'de la hoja'],
  [/\bbasal(es)?\b/gi, 'de abajo'],
  [/\bapical(es)?\b/gi, 'de la punta'],
  [/\bclorosis\b/gi, 'palidez'],
  [/\bclor[óo]tic([oa]s?)\b/gi, 'pálid$1'],
  [/\bnecrosis\b/gi, 'sequedad'],
  [/\bnecr[óo]tic([oa]s?)\b/gi, 'sec$1'],
  [/\bpistilo(s?)\b/gi, 'pelito$1'],
  [/\bc[áa]liz\b/gi, 'capullito'],
  [/\bc[áa]lices\b/gi, 'capullitos'],
  [/\btricoma(s?)\b/gi, 'puntito$1 de resina'],
  [/\bturgente(s?)\b/gi, 'firme$1'],
];
const everyday = (text: string) => EVERYDAY.reduce((t, [word, same]) => t.replace(word, same), text).replace(/^./, (first) => first.toUpperCase());

/** Texto en una línea, con mayúscula, sin palabras de manual y recortado en una palabra entera. «Ninguno», «nada» o «no se ve» es no haber dicho nada. */
export function clean(value: unknown, max: number): string {
  const text = value === null || value === undefined ? '' : everyday(String(value).replace(/\s+/g, ' ').trim());
  if (/^(null|ningun[oa]?|ningún|nada|no|no hay|no se ven?|n\/a)\.?$/i.test(text)) return '';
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

const NOT_A_PLANT: NotAPlant[] = ['otra-planta', 'cosechado', 'comida', 'animal', 'persona', 'armado', 'objeto', 'nada'];
const NEAR = 'Veo la maceta, pero no la planta. Mostrame las hojas, de cerca y con buena luz.';
const WHITE_LIGHT = 'Sacala de día o con luz blanca: con la de la lámpara los colores engañan.';

/** Lo que tienen los dos pedidos: qué es, si la foto sirve y qué se ve. */
export function readPhoto(text: string, photos: number) {
  const parsed = JSON.parse(text);
  const a = Array.isArray(parsed) ? parsed[0] : parsed;
  if (!a || typeof a !== 'object') throw new Error('La IA no devolvió un diagnóstico.');
  const kind = NOT_A_PLANT.find((k) => k === flat(String(a.tipo ?? '')));
  // con luz de color no se puede asegurar nada, aunque la foto haya salido nítida
  const tinted = ['violeta', 'amarilla', 'oscura'].includes(flat(String(a.mirada?.luz ?? '')));
  const said: PhotoQuality = ['buena', 'regular', 'mala'].includes(a.calidad) ? a.calidad : 'regular';
  const quality = said === 'buena' && tinted ? 'regular' : said;
  const photoTip = clean(a.consejoFoto, 110) || (tinted ? WHITE_LIGHT : '');
  const missing = list(a.falta).map((f) => clean(f, 90)).filter(Boolean).slice(0, 2);
  const seen: SeenMark[] = list(a.veo)
    .map((v) => ({ text: clean(v?.que, 70), photo: Math.min(photos, Math.max(1, Math.round(Number(v?.foto)) || 1)) - 1, box: readBox(v?.caja) }))
    .filter((v) => v.text)
    .slice(0, 4)
    .map(({ box, ...v }) => (box ? { ...v, box } : v));
  const answer: DiagnosisAnswer = {
    isPlant: !kind,
    ...(kind ? { instead: { kind, name: clean(a.queEs, 45).replace(/[.…]+$/, '') } } : {}),
    quality,
    ...(photoTip ? { photoTip } : {}),
    summary: clean(a.resumen, 170),
    seen,
    possible: [],
    missing: missing.length || quality === 'buena' || !photoTip ? missing : [photoTip],
  };
  return { a, answer, pot: flat(String(a.tipo ?? '')) === 'maceta' };
}

export interface SeenSex {
  id: 'macho' | 'hembra' | 'hermafrodita';
  /** Las flores que lo prueban, si se ven claras. */
  proof?: string;
  why: string;
}

/**
 * Si es macho o hembra. La IA anota las flores que ve y después concluye: si no coincide (un «macho» con pelitos blancos, una
 * «hembra» sin ninguno) o la foto no es buena, no es seguro.
 */
export function readSex(value: any, quality: PhotoQuality = 'buena'): SeenSex | null {
  const id = (['macho', 'hembra', 'hermafrodita'] as const).find((s) => s === flat(String(value?.es ?? '')));
  if (!id) return null;
  const flowers = (v: unknown) => (/^(no|sin|ning)/i.test(String(v ?? '').trim()) ? '' : clean(v, 100));
  const [balls, hairs] = [flowers(value.bolitas), flowers(value.pelitos)];
  const why = id === 'macho' ? balls : id === 'hembra' ? hairs : [balls, hairs].filter(Boolean).join('. ');
  const fits = id === 'macho' ? balls && !hairs : id === 'hembra' ? hairs && !balls : balls && hairs;
  return { id, why: clean(why, 135), ...(value.seguro === true && fits && quality === 'buena' ? { proof: clean(why, 135) } : {}) };
}

/** La respuesta de la IA revisada y recortada para que entre en las tarjetas. Tira un error si vino sin nada útil. */
export function parseDiagnosis(text: string, photos: number): DiagnosisAnswer {
  const { a, answer, pot } = readPhoto(text, photos);
  if (!answer.isPlant || answer.quality === 'mala') return answer;

  let possible: PossibleProblem[] = []; // «sana» puede ir entre otras: la app la muestra como «nada malo»
  for (const p of list(a.posibles)) {
    let id = knownId(p?.id);
    const flowers = id === 'hembra' || id === 'sexo-no-se-ve'; // no es algo que le pase, y verle los pelitos no prueba que esté sana
    if (flowers) id = 'sana';
    if (!id || possible.some((x) => x.id === id)) continue;
    const proof = flowers ? '' : clean(p?.prueba, 120);
    const doubt = clean(p?.noCierra, 95);
    possible.push({ id, certainty: p?.seguro === true ? 'alta' : 'baja', why: clean(p?.porque, 135), ...(proof ? { proof } : {}), ...(doubt ? { doubt } : {}) });
  }

  // macho o hermafrodita: manda lo que se ve en las flores. Si es seguro va primero, porque es lo que apura
  const sex = readSex(a.sexo, answer.quality);
  const said = possible.find((p) => p.id === 'macho' || p.id === 'hermafrodita');
  possible = possible.filter((p) => p !== said).slice(0, 3);
  const id = sex ? (sex.id === 'hembra' ? undefined : sex.id) : said?.id;
  if (id) {
    const one: PossibleProblem = { id, certainty: sex?.proof ? 'alta' : 'baja', why: said?.why || sex?.why || '', ...(sex?.proof ? { proof: sex.proof } : said?.doubt ? { doubt: said.doubt } : {}) };
    if (sex?.proof) possible = [one, ...possible].slice(0, 3);
    // si lo demás está bien, la duda es si es macho o hembra
    else if (possible.every((p) => p.id === 'sana')) possible = [one, { id: 'hembra', certainty: 'baja', why: howToTellApart('hembra', id) || '' }];
    else possible = [...possible.slice(0, 2), one];
  }

  if (!possible.length && pot) return { ...answer, quality: 'mala', photoTip: NEAR };
  if (!possible.length) throw new Error('La IA no eligió ningún problema de la base.');
  if (!answer.summary && !answer.seen.length) throw new Error('La IA no contó qué se ve.');
  const yourCase = clean(a.enTuCaso, 220);
  const reply = clean(a.respuesta, 320);
  return {
    ...answer,
    possible,
    ...(yourCase ? { yourCase } : {}),
    ...(reply ? { reply } : {}),
  };
}
