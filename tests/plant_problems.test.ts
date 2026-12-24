/**
 * tests/plant_problems.test.ts
 *
 * La base de problemas de la planta (src/data/plantProblems) y sus fotos (src/data/plantProblemPhotos.ts):
 * que nada apunte a algo que no existe, que cada problema tenga qué hacer en cada forma de cultivar,
 * y que los textos entren en las tarjetas del diagnóstico.
 */
import fs from 'node:fs';
import path from 'node:path';
import { GROUP_LABEL, PLANT_PROBLEMS, PROBLEM_SOURCES, howToTellApart, plantProblem, stepsFor } from '../src/data/plantProblems';
import { PHOTO_CREDITS, PROBLEM_PHOTOS } from '../src/data/plantProblemPhotos';
import type { GrowMethod } from '../src/types';

const ROOT = path.resolve(process.cwd());
let passed = 0;
let failed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed++;
    console.log(`  ✓ [PASÓ] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  ✗ [FALLÓ] ${name}: ${err?.message || err}`);
  }
}
/** Junta todo lo que está mal en vez de cortar en lo primero. */
function none(problems: string[]) {
  if (problems.length) throw new Error(`\n     - ${problems.join('\n     - ')}`);
}

const METHODS: GrowMethod[] = ['tierra', 'living_soil', 'sustrato', 'hidro'];

/** Lo que entra en cada tarjeta, en letras. */
const MAX = {
  name: 28,
  short: 18,
  summary: 150,
  startsText: 60,
  sign: 75,
  progress: 125,
  cause: 80,
  how: 112,
  confirm: 130,
  stepTitle: 40,
  stepDetail: 150,
  avoid: 85,
  expect: 110,
};

console.log('🔬 La base de problemas de la planta');

check('1. no hay ids repetidos y cada uno se encuentra', () => {
  const ids = PLANT_PROBLEMS.map((p) => p.id);
  none(ids.filter((id, i) => ids.indexOf(id) !== i).map((id) => `repetido: ${id}`));
  none(ids.filter((id) => plantProblem(id)?.id !== id));
  if (ids.length < 50) throw new Error(`hay ${ids.length} problemas`);
});

check('2. los parecidos, las fuentes y los grupos existen', () => {
  const bad: string[] = [];
  for (const p of PLANT_PROBLEMS) {
    if (!GROUP_LABEL[p.group]) bad.push(`${p.id}: grupo ${p.group}`);
    if (p.sources.length === 0) bad.push(`${p.id}: sin fuente`);
    for (const s of p.sources) if (!PROBLEM_SOURCES[s]) bad.push(`${p.id}: fuente ${s}`);
    if (p.lookAlikes.length < 2) bad.push(`${p.id}: un solo parecido`);
    for (const l of p.lookAlikes) {
      if (!plantProblem(l.id)) bad.push(`${p.id}: parecido ${l.id}`);
      if (l.id === p.id) bad.push(`${p.id}: se parece a sí mismo`);
    }
  }
  none(bad);
});

check('3. todos tienen qué hacer en tierra, tierra viva, sustrato e hidro', () => {
  const bad: string[] = [];
  for (const p of PLANT_PROBLEMS) {
    for (const m of METHODS) {
      const steps = stepsFor(p, m);
      if (steps.length < 2) bad.push(`${p.id} en ${m}: ${steps.length} pasos`);
      if (steps.length > 5) bad.push(`${p.id} en ${m}: ${steps.length} pasos, demasiados`);
      if (new Set(steps.map((s) => s.title)).size !== steps.length) bad.push(`${p.id} en ${m}: paso repetido`);
    }
  }
  none(bad);
});

check('4. los textos entran en las tarjetas', () => {
  const bad: string[] = [];
  const fits = (id: string, what: keyof typeof MAX, text: string) => {
    if (!text.trim()) bad.push(`${id}.${what} vacío`);
    if (text.length > MAX[what]) bad.push(`${id}.${what} (${text.length} de ${MAX[what]}): ${text}`);
  };
  for (const p of PLANT_PROBLEMS) {
    fits(p.id, 'name', p.name);
    fits(p.id, 'short', p.short);
    fits(p.id, 'summary', p.summary);
    fits(p.id, 'startsText', p.startsText);
    fits(p.id, 'progress', p.progress);
    fits(p.id, 'expect', p.expect);
    p.signs.forEach((t) => fits(p.id, 'sign', t));
    p.causes.forEach((t) => fits(p.id, 'cause', t));
    p.lookAlikes.forEach((l) => fits(p.id, 'how', l.how));
    p.confirm.forEach((t) => fits(p.id, 'confirm', t));
    p.steps.forEach((s) => {
      fits(p.id, 'stepTitle', s.title);
      fits(p.id, 'stepDetail', s.detail);
    });
    p.avoid.forEach((t) => fits(p.id, 'avoid', t));
    if (p.signs.length < 2 || p.signs.length > 4) bad.push(`${p.id}: ${p.signs.length} señas`);
    if (p.causes.length > 4) bad.push(`${p.id}: ${p.causes.length} causas`);
    if (p.avoid.length > 3) bad.push(`${p.id}: ${p.avoid.length} cosas para no hacer`);
    if (p.recheckDays < 1 || p.recheckDays > 14) bad.push(`${p.id}: volver a mirar en ${p.recheckDays} días`);
  }
  none(bad);
});

check('5. en criollo: vos, sin tuteo, sin palabras de otro lado ni de manual', () => {
  const bad: string[] = [];
  const foreign = /(?<!\p{L})(tú|debes|puedes|tienes|quieres|haz|pon|riega|revisa|aplica|asegúrate|usted|follaje|grifo|encharcad\p{L}*|maría|marihuana|yerba|env[eé]s|c[aá]li(?:z|ces)|cloros\p{L}+|necr[oó]\p{L}+|tricomas?|pistilos?|turgente)(?!\p{L})/iu;
  for (const p of PLANT_PROBLEMS) {
    for (const text of texts(p)) if (foreign.test(text)) bad.push(`${p.id}: «${text}»`);
  }
  none(bad);
});

check('6. nunca manda a rociar cogollos ni a consumir lo que tiene moho', () => {
  const bad: string[] = [];
  for (const p of PLANT_PROBLEMS) {
    for (const s of p.steps) {
      if (/roci|aceite|jab[oó]n/i.test(`${s.title} ${s.detail}`) && /cogollo/i.test(s.detail) && !/nunca|no se puede|solo/i.test(s.detail)) bad.push(`${p.id}: ${s.title}`);
    }
  }
  none(bad);
  for (const id of ['botrytis', 'oidio']) {
    if (!plantProblem(id)!.avoid.some((a) => /fumar|consumir/i.test(a))) throw new Error(`${id} no avisa que no se consume`);
  }
  for (const id of ['aranuela', 'acaro-bronceado', 'acaro-blanco', 'pulgones', 'mosca-blanca', 'trips', 'cochinillas']) {
    if (!plantProblem(id)!.avoid.some((a) => /cogollos/.test(a))) throw new Error(`${id} no avisa que no se rocían los cogollos`);
  }
});

check('7. cómo distinguir dos problemas anda en los dos sentidos', () => {
  const a = howToTellApart('falta-magnesio', 'falta-hierro');
  const b = howToTellApart('violeta-natural', 'falta-fosforo');
  if (!a || !b || howToTellApart('macho', 'aranuela')) throw new Error('no encuentra la diferencia');
  const onlyOneSide = PLANT_PROBLEMS.flatMap((p) => p.lookAlikes.filter((l) => !plantProblem(l.id)!.lookAlikes.some((x) => x.id === p.id)).map((l) => [l.id, p.id]));
  none(onlyOneSide.filter(([x, y]) => !howToTellApart(x, y)).map((x) => x.join(' y ')));
});

console.log('📷 Las fotos de referencia');

check('8. cada foto es de un problema que existe, tiene archivo y crédito', () => {
  const bad: string[] = [];
  const ids = PROBLEM_PHOTOS.map((f) => f.id);
  ids.filter((id, i) => ids.indexOf(id) !== i).forEach((id) => bad.push(`foto repetida: ${id}`));
  for (const f of PROBLEM_PHOTOS) {
    if (!plantProblem(f.problem)) bad.push(`${f.id}: problema ${f.problem}`);
    if (!fs.existsSync(path.join(ROOT, 'src/assets/diagnostico', `${f.id}.webp`))) bad.push(`${f.id}: sin archivo`);
    const credit = PHOTO_CREDITS[f.credit];
    if (!credit?.author || !credit?.license || !credit?.url) bad.push(`${f.id}: sin crédito completo`);
  }
  none(bad);
});

check('9. solo licencias libres que permiten usarlas en una app paga', () => {
  const bad = Object.entries(PHOTO_CREDITS)
    .filter(([, c]) => /\bNC\b|\bND\b|no comercial/i.test(c.license) || !/CC BY|CC0|dominio público|public domain/i.test(c.license))
    .map(([id, c]) => `${id}: ${c.license}`);
  none(bad);
});

check('10. las láminas para la IA están, con sus créditos', () => {
  const dir = path.join(ROOT, 'public/diagnostico');
  const sheets = fs.readdirSync(dir).filter((f) => /^lamina-\d\.jpg$/.test(f));
  if (sheets.length !== 7) throw new Error(`hay ${sheets.length} láminas`);
  const kb = sheets.reduce((sum, f) => sum + fs.statSync(path.join(dir, f)).size, 0) / 1024;
  if (kb > 3000) throw new Error(`las láminas pesan ${Math.round(kb)} KB`);
  if (!fs.existsSync(path.join(dir, 'creditos.txt'))) throw new Error('faltan los créditos');
});

function texts(p: (typeof PLANT_PROBLEMS)[number]): string[] {
  return [
    p.name, p.short, p.summary, p.startsText, p.progress, p.expect,
    ...p.signs, ...p.causes, ...p.confirm, ...p.avoid,
    ...p.lookAlikes.map((l) => l.how), ...p.steps.flatMap((s) => [s.title, s.detail]),
  ];
}

const withoutPhoto = PLANT_PROBLEMS.filter((p) => !PROBLEM_PHOTOS.some((f) => f.problem === p.id)).map((p) => p.id);
console.log(`\n${PLANT_PROBLEMS.length} problemas, ${PROBLEM_PHOTOS.length} fotos. Con dibujo en lugar de foto: ${withoutPhoto.join(', ')}`);
console.log(`Resultado: ${passed} bien, ${failed} mal`);
if (failed) process.exit(1);
