/**
 * tests/plant_diagnosis.test.ts
 *
 * El diagnóstico por foto sin la IA: qué dicen los registros (plantSignals), qué se le manda y cómo se revisa lo que
 * contesta (src/server/diagnosis) y cómo se arma el resultado (plantDiagnosis).
 */
import { diagnosisParts, diagnosisPrompt, parseDiagnosis, problemTable, referenceSheets } from '../src/server/diagnosis/diagnosisService';
import { PLANT_PROBLEMS, plantProblem } from '../src/data/plantProblems';
import { buildDiagnosis, diagnosisForChat, diagnosisHeadline, refineCertainty, type DiagnosisAnswer, type SavedDiagnosis } from '../src/utils/plantDiagnosis';
import { answersForPrompt, looseSignals, pastForPrompt, plantSignals, signalsForPrompt, type PlantAnswers, type PlantSignals } from '../src/utils/plantSignals';
import { addDays, getLocalTodayDateOnly } from '../src/utils/growthStageUtils';
import type { AIPhotoAnalysis, Cultivation, EnvironmentRecord, Watering } from '../src/types';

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
const equal = (a: unknown, b: unknown, what = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} esperaba ${JSON.stringify(b)} y dio ${JSON.stringify(a)}`);
};
const ok = (cond: unknown, what: string) => {
  if (!cond) throw new Error(what);
};
const throws = (fn: () => unknown, what: string) => {
  try {
    fn();
  } catch {
    return;
  }
  throw new Error(`${what}: no dio error`);
};

/* ---------- un cultivo de prueba ---------- */
const TODAY = getLocalTodayDateOnly();
const day = (n: number) => addDays(TODAY, -n);
const crop = (extra: Partial<Cultivation> = {}): Cultivation => ({
  id: 'c1', userId: 'u1', name: 'Prueba', startDate: day(45), type: 'Indoor', plantCount: 1, currentStage: 'Vegetativo', stageStartDate: day(30),
  substrate: { type: 'Tierra', potVolumeLiters: 11, potType: 'Geotextil' }, status: 'ESTABLE', createdAt: '', updatedAt: '', ...extra,
});
const flower = (weeks: number, extra: Partial<Cultivation> = {}) => {
  const start = day((weeks - 1) * 7 + 2);
  return crop({ startDate: day((weeks - 1) * 7 + 50), currentStage: 'Floración', stageStartDate: start, floweringStartDate: start, ...extra });
};
let n = 0;
const water = (daysAgo: number, extra: Partial<Watering> = {}): Watering => ({ id: `w${n++}`, userId: 'u1', cultivationId: 'c1', date: day(daysAgo), time: '10:00', volumeLiters: 2, createdAt: '', ...extra });
const env = (daysAgo: number, temperatureC: number, humidityPct: number, extra: Partial<EnvironmentRecord> = {}): EnvironmentRecord => ({ id: `e${n++}`, userId: 'u1', cultivationId: 'c1', date: day(daysAgo), temperatureC, humidityPct, createdAt: '', ...extra });
const read = (c: Cultivation, waterings: Watering[] = [], envRecords: EnvironmentRecord[] = [], answers: PlantAnswers = {}) => plantSignals(c, { waterings, envRecords }, answers);
const get = (s: PlantSignals, id: string) => s.signals.find((x) => x.id === id);

console.log('📒 Lo que dicen los registros');

check('1. pH bajo en tierra: apunta a calcio y magnesio y descarta hierro', () => {
  const s = get(read(crop(), [water(1, { phIn: 5.3 })]), 'ph')!;
  equal([s.value, s.status], ['5,3', 'bajo']);
  ok(s.supports.includes('falta-calcio') && s.supports.includes('exceso-manganeso') && s.against.includes('falta-hierro'), 'no apunta bien');
  equal(s.gauge && [s.gauge.min, s.gauge.max], [6.2, 6.8]);
});

check('2. el mismo pH está bien en hidroponía o en coco si entra en su rango', () => {
  equal(get(read(crop({ growMethod: 'sustrato' }), [water(1, { phIn: 5.9 })]), 'ph')!.status, 'bien');
  equal(get(read(crop({ growMethod: 'hidro' }), [water(1, { phIn: 5.8 })]), 'ph')!.status, 'bien');
  equal(get(read(crop(), [water(1, { phIn: 5.9 })]), 'ph')!.status, 'bajo');
});

check('3. pH alto apunta al hierro; lo que contestó la persona vale más que lo anotado', () => {
  const s = get(read(crop(), [water(1, { phIn: 6.5 })], [], { ph: 7.6 }), 'ph')!;
  equal([s.value, s.status], ['7,6', 'alto']);
  ok(s.supports.includes('falta-hierro'), 'no apunta al hierro');
});

check('4. si el agua entra bien pero sale corrida, cuenta el drenaje', () => {
  const s = get(read(crop(), [water(1, { phIn: 6.5, phRunoff: 5.1 })]), 'ph')!;
  equal([s.label, s.value, s.status], ['pH del drenaje', '5,1', 'bajo']);
});

check('5. sin pH anotado lo pide, salvo en tierra viva', () => {
  equal(get(read(crop(), [water(1)]), 'ph')!.status, 'falta');
  equal(get(read(crop({ growMethod: 'living_soil' }), [water(1)]), 'ph'), undefined);
  equal(get(read(crop(), [water(45, { phIn: 6.5 })]), 'ph')!.status, 'falta', 'un pH de hace mes y medio');
});

check('6. la EC se entiende en mS/cm y en µS/cm, y el drenaje cargado avisa', () => {
  const s = read(flower(4), [water(1, { ecIn: 2600, ecRunoff: 4200 })]);
  equal([get(s, 'ec')!.value, get(s, 'ec')!.status], ['2,6', 'alto']);
  ok(get(s, 'drenaje')!.supports.includes('exceso-fertilizante'), 'no avisa las sales');
  equal(get(read(flower(4), [water(1, { ecIn: 0.5 })]), 'ec')!.status, 'bajo');
});

check('7. regada hace mucho: apunta a sed y descarta el exceso; con la tierra empapada, al revés', () => {
  const dry = [water(9), water(12), water(15), water(18)];
  const s = get(read(crop(), dry), 'riego')!;
  equal([s.value, s.status], ['hace 9 días', 'alto']);
  ok(s.supports.includes('falta-riego') && s.against.includes('exceso-riego'), 'no apunta bien');
  const wet = read(crop(), dry, [], { soil: 'empapada' });
  ok(!get(wet, 'riego')!.supports.includes('falta-riego'), 'insiste con la sed aunque esté empapada');
  ok(get(wet, 'maceta')!.supports.includes('exceso-riego'), 'no apunta al exceso');
});

check('8. regar con la maceta todavía pesada, o casi todos los días, es agua de más', () => {
  const heavy = read(crop(), [water(1, { potLiftBeforeWatering: 'heavy' }), water(3, { potLiftBeforeWatering: 'heavy' }), water(6)]);
  ok(get(heavy, 'riego')!.supports.includes('exceso-riego'), 'maceta pesada');
  const often = read(crop(), [water(0), water(1), water(2), water(3)]);
  ok(get(often, 'riego')!.supports.includes('exceso-riego'), 'todos los días');
  const coco = read(crop({ growMethod: 'sustrato' }), [water(0), water(1), water(2), water(3)]);
  equal(get(coco, 'riego')!.status, 'bien', 'en coco se riega todos los días');
});

check('9. un mes de solo agua en tierra es hambre; en tierra viva es lo que va', () => {
  const plain = [water(2), water(5), water(8), water(11)];
  ok(get(read(crop(), plain), 'comida')!.supports.includes('falta-nitrogeno'), 'no apunta al hambre');
  const living = get(read(crop({ growMethod: 'living_soil' }), plain), 'comida')!;
  equal([living.status, living.supports], ['bien', []]);
});

check('10. fertilizante de crecimiento en flora avisa; con CalMag, el calcio y el magnesio no cierran', () => {
  const product = (name: string) => ({ productsUsed: [{ name, dosageMlPerL: 2 }] as Watering['productsUsed'] });
  ok(get(read(flower(3), [water(1, product('Top Crop Veg'))]), 'comida')!.supports.includes('exceso-nitrogeno'), 'no avisa');
  const s = get(read(flower(3), [water(1, product('CalMag')), water(4, product('Top Bloom'))]), 'comida')!;
  ok(s.against.includes('falta-magnesio') && s.against.includes('falta-calcio'), 'no descarta');
});

check('11. agua filtrada sin CalMag apunta a calcio y magnesio; la de canilla, al pH que sube', () => {
  ok(get(read(crop(), [], [], { water: 'filtrada' }), 'agua')!.supports.includes('falta-calcio'), 'filtrada');
  equal(get(read(crop(), [], [], { water: 'filtrada', feeding: ['calmag'] }), 'agua'), undefined);
  ok(get(read(crop(), [], [], { water: 'canilla' }), 'agua')!.supports.includes('falta-hierro'), 'canilla');
});

check('12. el clima de la última semana: calor, frío, humedad según la etapa', () => {
  ok(get(read(crop(), [], [env(1, 34, 50), env(20, 10, 50)]), 'temperatura')!.supports.includes('calor'), 'calor');
  ok(get(read(crop(), [], [env(1, 12, 55)]), 'temperatura')!.supports.includes('falta-fosforo'), 'frío');
  ok(get(read(flower(5), [], [env(1, 24, 75)]), 'humedad')!.supports.includes('botrytis'), 'humedad en flora');
  equal(get(read(crop(), [], [env(1, 24, 65)]), 'humedad')!.status, 'bien', 'la misma en vegetativo');
  equal(get(read(crop(), [], []), 'temperatura')!.status, 'falta');
});

check('13. la semana de flora: en la 7 las hojas viejas amarillas son normales, en la 3 no', () => {
  const late = read(flower(7));
  equal([late.flowerWeek, late.stageText], [7, 'Floración, semana 7']);
  ok(get(late, 'etapa')!.supports.includes('envejecimiento'), 'semana 7');
  ok(get(read(flower(3)), 'etapa')!.against.includes('envejecimiento'), 'semana 3');
});

check('14. hidroponía: mira el agua del tanque y el cambio de solución, no los riegos', () => {
  const s = read(crop({ growMethod: 'hidro' }), [water(1, { kind: 'tanque', waterTempC: 26, volumeLiters: 0 }), water(20, { kind: 'tanque', solutionChange: true, volumeLiters: 20 })]);
  equal([get(s, 'riego')!.label, get(s, 'riego')!.status], ['Agua del tanque', 'alto']);
  ok(get(s, 'riego')!.supports.includes('raiz-podrida'), 'agua tibia');
  equal(get(s, 'maceta')!.status, 'alto');
});

check('15. un cambio reciente apunta a lo suyo, y nada apunta a un problema que no existe', () => {
  ok(get(read(crop(), [], [], { changes: ['trasplante'] }), 'cambio')!.supports.includes('trasplante'), 'trasplante');
  equal(get(read(crop(), [], [], { changes: ['ninguno'] }), 'cambio'), undefined);
  const all = [
    read(crop(), [water(9, { phIn: 5, ecIn: 3 })], [env(1, 35, 20)], { water: 'pozo', soil: 'seca', changes: ['trasplante', 'fertilizante', 'luz', 'poda', 'rociado', 'clima'] }),
    read(crop({ currentStage: 'Plántula', stageStartDate: day(5) }), [water(1, { volumeLiters: 5, phIn: 7.9 })], [env(1, 10, 90)], { soil: 'empapada', water: 'lluvia' }),
    read(flower(8), [water(1, { ecIn: 0.2, phIn: 7.9 })], [env(1, 24, 80)]),
    read(crop({ growMethod: 'hidro' }), [water(1, { waterTempC: 10 }), water(30, { solutionChange: true })]),
  ];
  const bad = all.flatMap((s) => s.signals.flatMap((x) => [...x.supports, ...x.against])).filter((id) => !plantProblem(id));
  equal([...new Set(bad)], []);
});

check('16. para la IA va un renglón por dato, y lo que falta en uno solo', () => {
  const text = signalsForPrompt(read(crop(), [water(1, { phIn: 5.3 })]));
  ok(/pH del agua: 5,3 \(bajo\)/.test(text) && /Se cultiva en: tierra/.test(text), text);
  ok(/Sin anotar: .*Clima/.test(text), 'no dice lo que falta');
});

console.log('🤖 El pedido y la respuesta de la IA');

const image = { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } };
const request = { photos: [{ view: 'hoja' as const, image }, { view: 'planta' as const, image }], records: '- pH del agua: 5,3 (bajo).', told: '- Lo ve en: abajo', question: '¿La sigo regando?' };

check('17. primero van sus fotos, después las 6 láminas y al final el texto con la tabla completa', () => {
  const parts = diagnosisParts(request, referenceSheets());
  equal(parts.length, 2 * 2 + 1 + 6 + 1);
  ok('text' in parts[0] && /FOTO 1 DE SU PLANTA \(una hoja de cerca\)/.test(parts[0].text), 'la primera');
  const last = parts[parts.length - 1] as { text: string };
  ok(last.text.includes('5,3') && last.text.includes('¿La sigo regando?') && last.text.includes('abajo'), 'falta el contexto');
  for (const p of PLANT_PROBLEMS) ok(last.text.includes(`\n${p.id} | `), `falta ${p.id}`);
  ok(problemTable().length < 24_000, `la tabla creció a ${problemTable().length} letras`);
});

check('18. sin láminas no las nombra, y sin pregunta no pide respuesta', () => {
  const text = diagnosisPrompt({ records: '', told: '', question: '' }, 1, false);
  ok(!/lámina/i.test(text) && /"respuesta": null/.test(text) && /No hay datos anotados/.test(text), 'quedó algo de más');
});

const answer = (extra: object = {}) => JSON.stringify({
  esPlanta: true, calidad: 'buena', consejoFoto: null, resumen: 'Hojas de abajo amarillas con las venas verdes.',
  veo: [{ que: 'Amarillo entre las venas', foto: 1, caja: [200, 300, 600, 700] }],
  posibles: [{ id: 'falta-magnesio', certeza: 'alta', porque: 'Venas verdes en hojas viejas.', noCierra: null }],
  enTuCaso: 'Con el pH en 5,3 se traba.', respuesta: null, falta: [], ...extra,
});

check('19. lee la respuesta: el recuadro pasa a 0–1 y lo vacío no queda', () => {
  const d = parseDiagnosis(answer(), 1);
  equal(d.seen, [{ text: 'Amarillo entre las venas', photo: 0, box: { x: 0.3, y: 0.2, w: 0.4, h: 0.4 } }]);
  equal(d.possible, [{ id: 'falta-magnesio', certainty: 'alta', why: 'Venas verdes en hojas viejas.' }]);
  ok(!('photoTip' in d) && !('reply' in d), 'quedaron campos vacíos');
});

check('20. perdona ids mal escritos, descarta los inventados y los repetidos', () => {
  const d = parseDiagnosis(answer({ posibles: [{ id: 'Falta de Hierro' }, { id: 'falta_magnesio' }, { id: 'falta-magnesio' }, { id: 'cosa-rara' }, { id: 'ARANUELA' }, { id: 'trips' }] }), 1);
  equal(d.possible.map((p) => p.id), ['falta-hierro', 'falta-magnesio', 'aranuela']);
  equal(d.possible[0].certainty, 'media');
});

check('21. un recuadro que ocupa toda la foto, al revés o con letras no se dibuja', () => {
  const boxes = [[0, 0, 1000, 1000], [600, 700, 200, 300], ['a', 1, 2, 3], [1, 2, 3], null];
  const d = parseDiagnosis(answer({ veo: boxes.map((caja) => ({ que: 'algo', foto: 9, caja })) }), 2);
  equal(d.seen.map((s) => [s.photo, s.box ?? null]), [[1, null], [1, null], [1, null], [1, null]]);
});

check('22. los textos largos se cortan en una palabra entera', () => {
  const d = parseDiagnosis(answer({ resumen: 'palabra '.repeat(60), enTuCaso: 'otra '.repeat(90) }), 1);
  ok(d.summary.length <= 170 && d.summary.endsWith('palabra…'), d.summary);
  ok(d.yourCase!.length <= 220, 'el caso');
});

check('23. sana primero: no muestra además un problema muy probable; y sana no va de segunda', () => {
  equal(parseDiagnosis(answer({ posibles: [{ id: 'sana', certeza: 'alta' }, { id: 'falta-magnesio', certeza: 'alta' }, { id: 'trips', certeza: 'baja' }] }), 1).possible.map((p) => p.id), ['sana', 'trips']);
  equal(parseDiagnosis(answer({ posibles: [{ id: 'trips', certeza: 'media' }, { id: 'sana', certeza: 'baja' }] }), 1).possible.map((p) => p.id), ['trips']);
});

check('24. sin problemas elegidos, sin JSON o sin nada visto da error; una foto mala o sin planta, no', () => {
  throws(() => parseDiagnosis(answer({ posibles: [] }), 1), 'sin problemas');
  throws(() => parseDiagnosis('cualquier cosa', 1), 'sin JSON');
  throws(() => parseDiagnosis(answer({ resumen: '', veo: [] }), 1), 'sin nada visto');
  equal(parseDiagnosis(answer({ posibles: [], calidad: 'mala' }), 1).possible, []);
  equal(parseDiagnosis(answer({ posibles: [], esPlanta: false, resumen: 'Un gato.' }), 1).isPlant, false);
});

console.log('🩺 El resultado');

const base = (possible: DiagnosisAnswer['possible'], extra: Partial<DiagnosisAnswer> = {}): DiagnosisAnswer => ({ isPlant: true, quality: 'buena', summary: 'Algo', seen: [], possible, missing: [], ...extra });

check('25. un dato que contradice baja la certeza y puede cambiar el orden', () => {
  const s = read(crop(), [water(9), water(12), water(15), water(18)], [], { soil: 'seca' });
  const d = buildDiagnosis(base([{ id: 'exceso-riego', certainty: 'media', why: '' }, { id: 'falta-riego', certainty: 'media', why: '' }]), s);
  equal(d.options.map((o) => [o.problem.id, o.certainty]), [['falta-riego', 'media'], ['exceso-riego', 'baja']]);
  ok(d.options[1].against.some((x) => x.id === 'riego') && d.options[0].supports.length >= 2, 'no muestra por qué');
});

check('26. los registros no desmienten un bicho o un hongo que se ve', () => {
  equal(refineCertainty(plantProblem('aranuela')!, 'alta', 0, 3), 'alta');
  equal(refineCertainty(plantProblem('falta-hierro')!, 'alta', 0, 1), 'media');
  equal(refineCertainty(plantProblem('falta-hierro')!, 'baja', 2, 0), 'media');
  equal(refineCertainty(plantProblem('falta-hierro')!, 'baja', 0, 2), 'baja');
});

check('27. cada caso tiene su clase y su título', () => {
  const s = read(crop());
  const kind = (possible: DiagnosisAnswer['possible'], extra: Partial<DiagnosisAnswer> = {}) => {
    const d = buildDiagnosis(base(possible, extra), s);
    return [d.kind, diagnosisHeadline(d)];
  };
  equal(kind([{ id: 'falta-magnesio', certainty: 'alta', why: '' }]), ['problema', 'Muy probable: Falta de magnesio']);
  equal(kind([{ id: 'sana', certainty: 'alta', why: '' }]), ['sana', 'Está sana']);
  equal(kind([{ id: 'violeta-natural', certainty: 'media', why: '' }]), ['normal', 'Violeta de su genética']);
  equal(kind([], { quality: 'mala' }), ['foto-mala', 'La foto no alcanzó']);
  equal(kind([], { isPlant: false }), ['sin-planta', 'No se ve una planta']);
});

check('28. los pasos son los de su forma de cultivar', () => {
  const steps = (m: Cultivation['growMethod']) => buildDiagnosis(base([{ id: 'falta-magnesio', certainty: 'alta', why: '' }]), read(crop({ growMethod: m }))).options[0].steps.map((x) => x.title).join(' | ');
  ok(/pH del tanque/.test(steps('hidro')) && !/pH del tanque/.test(steps('tierra')) && !/pH/.test(steps('living_soil')), 'no cambia con el método');
});

check('29. sin elegir un cultivo se usa solo lo que contó', () => {
  const s = looseSignals({ ph: 5.2, soil: 'empapada', feeding: ['floracion'] });
  ok(s.signals.some((x) => x.id === 'ph') && s.stageText === '', JSON.stringify(s));
  ok(!/semana|Etapa/.test(signalsForPrompt(s)), signalsForPrompt(s));
  equal(looseSignals({}).signals.filter((x) => x.status !== 'falta'), []);
});

check('30. lo que contó viaja en palabras', () => {
  const told = answersForPrompt({ where: ['abajo'], since: 'dias', soil: 'empapada', water: 'canilla', changes: ['trasplante'] });
  ok(/abajo/.test(told) && /unos días/.test(told) && /canilla/.test(told) && /trasplant/i.test(told), told);
  equal(answersForPrompt({}), '');
});

check('31. sabe lo que ya le dijo de esa planta, y si no era eso', () => {
  const today = getLocalTodayDateOnly();
  const past = (cropId: string, cause: string, days: number, feedback?: 'si' | 'no') =>
    ({ id: cause, cultivationId: cropId, date: addDays(today, -days), createdAt: addDays(today, -days), possibleCauses: cause ? [cause] : [], diagnosis: { feedback } }) as unknown as AIPhotoAnalysis;
  const text = pastForPrompt([past('c1', 'Trips', 12, 'no'), past('c1', 'Falta de magnesio', 1, 'si'), past('c2', 'Oídio', 1), past('c1', 'Calor', 60), past('c1', '', 2)], 'c1');
  equal(text.split('\n'), ['- Hace 1 día le dijiste que tenía: Falta de magnesio (dijo que acertaste).', '- Hace 12 días le dijiste que tenía: Trips (dijo que NO era eso).']);
  equal(pastForPrompt([past('', 'Trips', 1)], ''), '');
});

check('32. contado en un mensaje para seguir en el chat', () => {
  const saved = (possible: DiagnosisAnswer['possible'], extra: Partial<DiagnosisAnswer> = {}): SavedDiagnosis => ({ version: 1, answer: base(possible, extra), signals: read(crop()), answers: {}, cropName: 'Haze', photos: [] });
  const text = diagnosisForChat(saved([{ id: 'falta-magnesio', certainty: 'alta', why: 'Se ve entre las venas.' }, { id: 'falta-hierro', certainty: 'baja', why: '' }]));
  ok(text.includes('**Haze**') && text.includes('**Falta de magnesio** (muy probable): Se ve entre las venas.') && text.includes('También podría ser falta de hierro') && text.includes('1. '), text);
  ok(diagnosisForChat(saved([{ id: 'sana', certainty: 'alta', why: '' }])).includes('**sana**'), 'sana');
  ok(diagnosisForChat(saved([], { quality: 'mala' })).includes('no llegué a ver'), 'foto mala');
});

console.log(`\nResultado: ${passed} bien, ${failed} mal`);
if (failed) process.exit(1);
