/**
 * tests/plant_diagnosis.test.ts
 *
 * El diagnóstico por foto sin la IA: qué dicen los registros (plantSignals), qué se le manda y cómo se revisa lo que
 * contesta (src/server/diagnosis) y cómo se arma el resultado (plantDiagnosis).
 */
import { diagnosisParts, diagnosisPrompt, parseDiagnosis, problemTable, readSex, referenceSheets } from '../src/server/diagnosis/diagnosisService';
import { DIAGNOSABLE, plantProblem } from '../src/data/plantProblems';
import { notAPlant } from '../src/components/ai/diagnosis/notAPlant';
import { buildDiagnosis, certaintyOf, diagnosisForChat, inBrief, type DiagnosisAnswer, type PossibleProblem, type SavedDiagnosis } from '../src/utils/plantDiagnosis';
import { answersForPrompt, looseSignals, pastForPrompt, plantSignals, signalsForPrompt, worthNoting, type PlantAnswers, type PlantSignals } from '../src/utils/plantSignals';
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

check('17. primero van sus fotos, después las 7 láminas y al final el texto con la tabla completa', () => {
  const parts = diagnosisParts(request, referenceSheets());
  equal(parts.length, 2 * 2 + 1 + 7 + 1);
  ok('text' in parts[0] && /FOTO 1 DE SU PLANTA \(una hoja de cerca\)/.test(parts[0].text), 'la primera');
  const last = parts[parts.length - 1] as { text: string };
  ok(last.text.includes('5,3') && last.text.includes('¿La sigo regando?') && last.text.includes('abajo'), 'falta el contexto');
  for (const p of DIAGNOSABLE) ok(last.text.includes(`\n${p.id} | `), `falta ${p.id}`);
  ok(problemTable().length < 32_000, `la tabla creció a ${problemTable().length} letras`);
  const rows = (seed: number) => problemTable(seed).split('\n');
  ok(rows(1).join() !== rows(2).join(), 'siempre en el mismo orden: la IA se inclina por los primeros');
  equal(rows(1).sort(), rows(2).sort(), 'al mezclar se pierde alguno');
});

check('18. sin láminas no las nombra, y sin pregunta no pide respuesta', () => {
  const text = diagnosisPrompt({ records: '', told: '', question: '' }, 1, false);
  ok(!/lámina/i.test(text) && /"respuesta": null/.test(text) && /No hay datos anotados/.test(text), 'quedó algo de más');
});

const answer = (extra: object = {}) => JSON.stringify({
  queEs: 'una planta de cannabis', tipo: 'planta', calidad: 'buena', consejoFoto: null, resumen: 'Hojas de abajo amarillas con las venas verdes.',
  veo: [{ que: 'Amarillo entre las venas', foto: 1, caja: [200, 300, 600, 700] }],
  posibles: [{ id: 'falta-magnesio', seguro: false, prueba: null, porque: 'Venas verdes en hojas viejas.', noCierra: null }],
  enTuCaso: 'Con el pH en 5,3 se traba.', respuesta: null, falta: [], ...extra,
});

check('19. lee la respuesta: el recuadro pasa a 0–1 y lo vacío no queda', () => {
  const d = parseDiagnosis(answer(), 1);
  equal(d.seen, [{ text: 'Amarillo entre las venas', photo: 0, box: { x: 0.3, y: 0.2, w: 0.4, h: 0.4 } }]);
  equal(d.possible, [{ id: 'falta-magnesio', certainty: 'baja', why: 'Venas verdes en hojas viejas.' }]);
  ok(!('photoTip' in d) && !('reply' in d), 'quedaron campos vacíos');
});

check('20. perdona ids mal escritos, descarta los inventados y los repetidos', () => {
  const d = parseDiagnosis(answer({ posibles: [{ id: 'Falta de Hierro' }, { id: 'falta_magnesio' }, { id: 'falta-magnesio' }, { id: 'cosa-rara' }, { id: 'ARANUELA' }, { id: 'trips' }] }), 1);
  equal(d.possible.map((p) => p.id), ['falta-hierro', 'falta-magnesio', 'aranuela']);
  equal(d.possible[0].certainty, 'baja', 'sin decir que es seguro, no lo es');
  // los rótulos de la lámina de flores también valen como nombre
  const label = (id: string) => parseDiagnosis(answer({ posibles: [{ id }] }), 1).possible.map((p) => p.id);
  equal([label('semillas (es hembra)'), label('Semillas en el cogollo')], [['semillas'], ['semillas']]);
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

check('23. con luz de color la foto no es buena, y dice cómo sacarla', () => {
  const violet = parseDiagnosis(answer({ mirada: { luz: 'violeta' } }), 1);
  equal([violet.quality, violet.missing.length], ['regular', 1]);
  ok(/luz blanca/.test(violet.photoTip!), violet.photoTip!);
  const own = parseDiagnosis(answer({ calidad: 'regular', consejoFoto: 'Acercate más.', falta: ['Otra hoja.'] }), 1);
  equal([own.photoTip, own.missing], ['Acercate más.', ['Otra hoja.']], 'manda lo que dijo la IA');
  equal(parseDiagnosis(answer({ mirada: { luz: 'blanca' } }), 1).quality, 'buena');
});

check('24. sin problemas elegidos, sin JSON o sin nada visto da error; una foto mala o sin planta, no', () => {
  throws(() => parseDiagnosis(answer({ posibles: [] }), 1), 'sin problemas');
  throws(() => parseDiagnosis('cualquier cosa', 1), 'sin JSON');
  throws(() => parseDiagnosis(answer({ resumen: '', veo: [] }), 1), 'sin nada visto');
  equal(parseDiagnosis(answer({ posibles: [], calidad: 'mala' }), 1).possible, []);
  equal(parseDiagnosis(answer({ posibles: [], tipo: 'maceta' }), 1).quality, 'mala', 'una maceta sola');
  const cat = parseDiagnosis(answer({ posibles: [], tipo: 'animal', queEs: 'un gato negro' }), 1);
  equal([cat.isPlant, cat.instead, cat.possible], [false, { kind: 'animal', name: 'Un gato negro' }, []]);
});

console.log('🩺 El resultado');

const base = (possible: DiagnosisAnswer['possible'], extra: Partial<DiagnosisAnswer> = {}): DiagnosisAnswer => ({ isPlant: true, quality: 'buena', summary: 'Algo', seen: [], possible, missing: [], ...extra });

check('25. un dato que contradice baja la certeza y puede cambiar el orden', () => {
  const s = read(crop(), [water(9), water(12), water(15), water(18)], [], { soil: 'seca' });
  const d = buildDiagnosis(base([{ id: 'exceso-riego', certainty: 'media', why: '' }, { id: 'falta-riego', certainty: 'media', why: '' }]), s);
  equal(d.options.map((o) => [o.problem.id, o.certainty]), [['falta-riego', 'media'], ['exceso-riego', 'baja']]);
  ok(d.options[1].against.some((x) => x.id === 'riego') && d.options[0].supports.length >= 2, 'no muestra por qué');
});

check('26. afirma solo si es algo que se ve en una foto y la IA cuenta dónde; una carencia, nunca', () => {
  const says = (id: string, said: Partial<PossibleProblem>, supports = 0, against = 0) => certaintyOf(plantProblem(id)!, { id, certainty: 'baja', why: '', ...said }, supports, against);
  const sure = { certainty: 'alta' as const, proof: 'Telarañas finas entre las hojas.' };
  equal(says('aranuela', sure, 0, 3), 'alta', 'los registros no desmienten un bicho que se ve');
  equal(says('aranuela', { certainty: 'alta' }), 'baja', 'sin contar dónde lo ve');
  equal(says('aranuela', { ...sure, doubt: 'No se ven bichos.' }), 'baja', 'con algo que no cierra');
  equal([says('falta-magnesio', sure), says('falta-magnesio', sure, 2), says('falta-magnesio', sure, 2, 1)], ['baja', 'media', 'baja']);
  equal([says('sana', { certainty: 'alta', proof: 'Se ve entera, verde y sin manchas.' }), says('sana', { certainty: 'alta' }), says('sana', { doubt: 'Es una hoja suelta.' })], ['alta', 'baja', 'baja'], '«sana» cumple la misma regla');
  const blurry = (id: string, supports = 0) => certaintyOf(plantProblem(id)!, { id, why: '', ...sure }, supports, 0, 'regular');
  equal([blurry('aranuela'), blurry('aranuela', 1), blurry('sana')], ['baja', 'media', 'baja'], 'con una foto regular');
});

check('27. cada caso tiene su clase, y si no es seguro nombra todas las posibilidades', () => {
  const s = read(crop());
  const kind = (possible: DiagnosisAnswer['possible'], extra: Partial<DiagnosisAnswer> = {}) => {
    const d = buildDiagnosis(base(possible, extra), s);
    return [d.kind, inBrief(d)];
  };
  const maybe = (id: string): PossibleProblem => ({ id, certainty: 'baja', why: '' });
  const clear = (id: string): PossibleProblem => ({ id, certainty: 'alta', why: '', proof: 'Se ve en la foto.' });
  equal(kind([clear('falta-magnesio'), maybe('falta-hierro')]), ['varios', 'Puede ser falta de magnesio o falta de hierro']);
  equal(kind([clear('macho')]), ['problema', 'Macho']);
  equal(kind([maybe('macho'), maybe('hembra')]), ['varios', 'Puede ser macho o hembra']);
  equal(kind([clear('sexo-no-se-ve')]), ['normal', 'Todavía no se ve']);
  equal(kind([clear('sana')]), ['sana', 'Se ve sana']);
  equal(kind([maybe('sana')]), ['sana', 'Nada raro a la vista'], 'una hoja suelta en una foto buena');
  equal(kind([clear('sana')], { quality: 'regular' }), ['sana', 'Nada raro a la vista']);
  equal(kind([maybe('aranuela'), maybe('sana')]), ['varios', 'Puede ser arañuela roja o nada malo']);
  equal(kind([maybe('sana'), maybe('botrytis')]), ['varios', 'Puede ser nada malo o moho en el cogollo']);
  equal(buildDiagnosis(base([maybe('sana'), clear('minador')]), s).options.map((o) => o.problem.id), ['minador'], 'si algo se ve claro, ya no es «nada malo»');
  equal(kind([clear('semillas')]), ['problema', 'Semillas en el cogollo']);
  equal(kind([], { quality: 'mala' }), ['foto-mala', '']);
  equal(kind([], { isPlant: false }), ['sin-planta', '']);
  ok(/No la cortes/.test(buildDiagnosis(base([maybe('macho')]), s).options[0].steps[0].title), 'manda a sacar una planta sin estar seguro');
});

check('28. los pasos son los de su forma de cultivar', () => {
  const steps = (m: Cultivation['growMethod']) => buildDiagnosis(base([{ id: 'falta-magnesio', certainty: 'alta', why: '' }]), read(crop({ growMethod: m }))).options[0].steps.map((x) => x.title).join(' | ');
  ok(/pH del tanque/.test(steps('hidro')) && !/pH del tanque/.test(steps('tierra')) && !/pH/.test(steps('living_soil')), 'no cambia con el método');
});

check('29. sin elegir un cultivo se usa solo lo que contó', () => {
  const s = looseSignals({ ph: 5.2, soil: 'empapada', feeding: ['floracion'] });
  ok(s.signals.some((x) => x.id === 'ph') && s.stageText === '', JSON.stringify(s));
  ok(!/semana|Etapa/.test(signalsForPrompt(s)), signalsForPrompt(s));
  equal(looseSignals({}).signals, [], 'sin contestar nada no se inventa ninguno');
  equal(worthNoting().map((x) => x.id), ['riego', 'ph', 'comida', 'temperatura'], 'qué conviene anotar');
});

check('30. lo que contó viaja en palabras', () => {
  const told = answersForPrompt({ where: ['abajo'], since: 'dias', soil: 'empapada', water: 'canilla', changes: ['trasplante'] });
  ok(/abajo/.test(told) && /unos días/.test(told) && /canilla/.test(told) && /trasplant/i.test(told), told);
  equal(answersForPrompt({}), '');
});

check('31. sabe lo que ya le dijo de esa planta, y si no era eso', () => {
  const today = getLocalTodayDateOnly();
  const past = (cropId: string, id: string, days: number, extra: Partial<SavedDiagnosis> = {}) =>
    ({ id, cultivationId: cropId, date: addDays(today, -days), createdAt: addDays(today, -days), possibleCauses: [id], diagnosis: { version: 1, answers: {}, photos: [], signals: read(crop()), answer: base([{ id, certainty: 'baja', why: '' }]), ...extra } }) as unknown as AIPhotoAnalysis;
  const lines = pastForPrompt([past('c1', 'trips', 12, { feedback: 'no' }), past('c1', 'falta-magnesio', 1, { feedback: 'si' }), past('c2', 'oidio', 1), past('c1', 'calor', 60)], 'c1').split('\n');
  equal(lines.length, 2, lines.join(' / '));
  ok(/Hace 1 día .*«Puede ser falta de magnesio» \(dijo que acertaste\)/.test(lines[0]) && /Hace 12 días .*trips.* \(dijo que NO era eso\)/i.test(lines[1]), lines.join(' / '));
  equal(pastForPrompt([past('', 'trips', 1)], ''), '');
});

check('32. contado en un mensaje para seguir en el chat', () => {
  const saved = (possible: DiagnosisAnswer['possible'], extra: Partial<DiagnosisAnswer> = {}): SavedDiagnosis => ({ version: 1, answer: base(possible, extra), signals: read(crop()), answers: {}, cropName: 'Haze', photos: [] });
  const text = diagnosisForChat(saved([{ id: 'falta-magnesio', certainty: 'alta', why: 'Se ve entre las venas.' }, { id: 'falta-hierro', certainty: 'baja', why: 'También las deja verdes.' }]));
  ok(text.includes('**Haze**') && /- \*\*Falta de magnesio\*\*.*: Se ve entre las venas\./.test(text) && /- \*\*Falta de hierro\*\*/.test(text) && text.includes('Para salir de la duda') && !/se ve claro|muy probable/i.test(text), text);
  ok(diagnosisForChat(saved([{ id: 'macho', certainty: 'alta', why: '', proof: 'Racimos de bolitas.' }])).includes('se ve claro: Racimos de bolitas.'), 'lo seguro');
  ok(diagnosisForChat(saved([{ id: 'sana', certainty: 'alta', why: '', proof: 'Verde pareja.' }])).includes('**sana**'), 'sana');
  const leaf = diagnosisForChat(saved([{ id: 'sana', certainty: 'baja', why: '', doubt: 'No se ve el resto de la planta.' }]));
  ok(!leaf.includes('**sana**') && leaf.includes('no lo puedo asegurar. No se ve el resto de la planta.'), leaf);
  const dim = diagnosisForChat(saved([{ id: 'sana', certainty: 'baja', why: '' }], { quality: 'regular', photoTip: 'Sacala de día.' }));
  ok(!dim.includes('**sana**') && /nada raro/.test(dim) && dim.includes('Sacala de día.'), dim);
  ok(diagnosisForChat(saved([], { quality: 'mala' })).includes('no llegué a ver'), 'foto mala');
});

check('33. si no es una planta de cannabis, cada cosa tiene su respuesta', () => {
  for (const kind of ['otra-planta', 'cosechado', 'comida', 'animal', 'persona', 'armado', 'objeto', 'nada'] as const) {
    const { instead } = parseDiagnosis(answer({ posibles: [], tipo: kind, queEs: 'algo' }), 1);
    const { title, text } = notAPlant(instead);
    ok(instead?.kind === kind && title && text.length > 20 && text.length < 190, `${kind}: ${title} / ${text}`);
  }
});

check('34. macho o hembra: seguro solo si las flores que cuenta coinciden con lo que concluye', () => {
  const sex = (es: string, bolitas: string, pelitos: string, seguro = true) => readSex({ es, bolitas, pelitos, seguro });
  ok(sex('macho', 'racimo de bolitas lisas', 'no')!.proof && sex('hembra', 'no', 'dos pelitos blancos')!.proof && sex('hermafrodita', 'bolitas', 'pelitos blancos')!.proof, 'lo que coincide');
  ok(!sex('macho', 'una bolita', 'pelitos blancos')!.proof && !sex('hembra', 'no', 'ninguno')!.proof && !sex('macho', 'una bolita', 'no', false)!.proof, 'lo que no');
  equal(readSex({ es: 'no se ve' }), null);
  ok(!readSex({ es: 'macho', bolitas: 'racimo de bolitas lisas', pelitos: null, seguro: true }, 'regular')!.proof, 'con una foto regular');
});

check('35. un macho claro va primero aunque pregunten por otra cosa; uno dudoso, al final', () => {
  const ids = (seguro: boolean) => parseDiagnosis(answer({ sexo: { bolitas: 'Racimos de bolitas lisas', pelitos: 'no', es: 'macho', seguro } }), 1).possible.map((p) => [p.id, p.certainty]);
  equal(ids(true), [['macho', 'alta'], ['falta-magnesio', 'baja']]);
  equal(ids(false), [['falta-magnesio', 'baja'], ['macho', 'baja']]);
  const alone = parseDiagnosis(answer({ posibles: [{ id: 'sana' }], sexo: { bolitas: 'Una bolita', es: 'macho', seguro: false } }), 1);
  equal(alone.possible.map((p) => p.id), ['macho', 'hembra'], 'si lo demás está bien, la duda es macho o hembra');
});

check('36. verle los pelitos no prueba que esté sana', () => {
  const [only] = parseDiagnosis(answer({ posibles: [{ id: 'hembra', seguro: true, prueba: 'Dos pelitos blancos en el nudo' }] }), 1).possible;
  equal([only.id, only.proof ?? null], ['sana', null]);
  equal(buildDiagnosis(base([only]), looseSignals({})).options[0].certainty, 'baja');
});

check('37. las palabras de manual que se le escapan se cambian por las de todos los días', () => {
  const said = (resumen: string) => parseDiagnosis(answer({ resumen }), 1).summary;
  equal(said('Es una hembra; tiene cálices hinchados en los nudos.'), 'Es una hembra; tiene capullitos hinchados en los nudos.');
  equal(said('Puntitos claros sobre los folíolos y en el envés foliar.'), 'Puntitos claros sobre los dedos de la hoja y en la parte de abajo de la hoja.');
  equal(said('Los folíolos de la hoja se secan; mirá debajo del envés.'), 'Los dedos de la hoja se secan; mirá debajo de la parte de abajo.');
  equal(said('Clorosis en las hojas basales y puntos necróticos.'), 'Palidez en las hojas de abajo y puntos secos.');
  equal(said('Pistilos blancos, tricomas lechosos y hojas turgentes.'), 'Pelitos blancos, puntitos de resina lechosos y hojas firmes.');
  equal(said('hojas verdes, abiertas y sin manchas.'), 'Hojas verdes, abiertas y sin manchas.', 'solo la mayúscula');
});

console.log(`\nResultado: ${passed} bien, ${failed} mal`);
if (failed) process.exit(1);
