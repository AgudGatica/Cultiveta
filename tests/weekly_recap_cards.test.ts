/**
 * tests/weekly_recap_cards.test.ts
 *
 * SUITE: "TU SEMANA" (el resumen semanal de Cultiveta IA), las tarjetas
 *
 *  1. Riegos: por día, con sus litros, comparados con la semana anterior; el tanque va aparte.
 *  2. Clima: lo ideal según la etapa; el día que más se fue, por calor o por frío.
 *  3. Clima al aire libre: lo seguro en vez de lo ideal, y no se pide bajar la temperatura del patio.
 *  4. Para la que viene: primero lo que la IA vio en las fotos y preocupa; como mucho 3.
 *  5. El próximo riego, solo en cultivos que se siguen anotando; y la cosecha que falta.
 *  6. El afiche: la planta que mejor viene y los números más importantes.
 *  7. Los datos de ejemplo no cuentan, y sin nada anotado no hay resumen.
 *  8. La dirección /ia/semana, que es a donde lleva el aviso.
 *  9. «Sumar a "Para hoy"»: aparece ahí a la vista, no se repite y a la semana se va solo.
 * 10. Compartir el afiche abre el menú de compartir también en Android.
 * 11. Las tarjetas en pantalla: comentario de la IA, si no responde, y cerrar.
 * 12. La entrada dice cuándo sale el resumen y cuándo se ve lo de esta semana.
 * 13. Las pantallas de Cultiveta IA solo se mueven para arriba y para abajo.
 */

import './helpers/setupDom';
import './helpers/ignoreCss';
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { Cultivation, EnvironmentRecord, Harvest, Indoor, PhotoRecord, Watering } from '../src/types';
import { parseAppRoute } from '../src/appRoutes';
import { TodayTasksCard } from '../src/components/dashboard/TodayTasksCard';
import { aiService } from '../src/services/aiService';
import { taskService } from '../src/services/taskService';
import { addDays, getLocalTodayDateOnly } from '../src/utils/growthStageUtils';
import { saveFile } from '../src/utils/saveFile';
import { visibleWeek, type PhotoComment } from '../src/utils/weeklyRecap';
import { buildWeekRecap, posterPhotos, recapTodos, type RecapInput } from '../src/utils/weeklyRecapCards';

let passed = 0;
let failed = 0;

async function check(name: string, fn: () => void | Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ [PASÓ] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  ✗ [FALLÓ] ${name}: ${err?.message || err}`);
  }
}
function assert(cond: unknown, msg: string) {
  if (!cond) throw new Error(msg);
}
const equal = (a: unknown, b: unknown, msg = '') => assert(JSON.stringify(a) === JSON.stringify(b), `${msg} esperaba ${JSON.stringify(b)}, vino ${JSON.stringify(a)}`);

const WEEK = { from: '2026-12-13', to: '2026-12-19' };
/** Domingo 20 de diciembre de 2026, 16:30 en Argentina. */
const NOW = Date.parse('2026-12-20T19:30:00Z');
const day = (n: number) => `2026-12-${String(n).padStart(2, '0')}`;

let n = 0;
const crop = (id: string, extra: Partial<Cultivation> = {}) =>
  ({ id, userId: 'u1', name: id, geneticsName: id, type: 'Indoor', indoorId: 'carpa', currentStage: 'Floración', startDate: '2026-09-20', stageStartDate: '2026-11-15', floweringStartDate: '2026-11-15', declaredFloweringWeeks: 9, plantCount: 1, substrate: { type: 'Tierra', potVolumeLiters: 11, potType: 'Tela' }, createdAt: '', updatedAt: '', ...extra }) as Cultivation;
const water = (d: number, cultivationId: string, volumeLiters: number, extra: Partial<Watering> = {}) =>
  ({ id: `w${++n}`, userId: 'u1', cultivationId, date: day(d), time: '10:00', volumeLiters, createdAt: `${day(d)}T13:00:00Z`, ...extra }) as Watering;
const env = (d: number, cultivationId: string, temperatureC: number, humidityPct: number, extra: Partial<EnvironmentRecord> = {}) =>
  ({ id: `e${++n}`, userId: 'u1', cultivationId, date: day(d), time: '15:00', temperatureC, humidityPct, indoorId: 'carpa', createdAt: `${day(d)}T18:00:00Z`, ...extra }) as EnvironmentRecord;
const photo = (id: string, cultivationId: string, d: number, extra: Partial<PhotoRecord> = {}) =>
  ({ id, userId: 'u1', cultivationId, date: day(d), url: `https://fotos/${id}`, category: 'planta completa', stage: 'Floración', dayOfCultivation: d + 70, fileSize: ++n, createdAt: `${day(d)}T12:00:00Z`, ...extra }) as PhotoRecord;
const CARPA = { id: 'carpa', userId: 'u1', name: 'Carpa del living', kind: 'carpa', environment: 'indoor', createdAt: '', updatedAt: '' } as Indoor;
const input = (extra: Partial<RecapInput>): RecapInput => ({ cultivations: [crop('Gelato')], indoors: [CARPA], waterings: [], envRecords: [], photos: [], diaryEntries: [], harvests: [], ...extra });
const recap = (extra: Partial<RecapInput>) => buildWeekRecap(input(extra), WEEK, NOW);
const say = (plant: string, extra: Partial<PhotoComment> = {}): PhotoComment => ({ plant, title: 'Engordó un montón', detail: 'Se ve más compacta.', alert: false, action: null, ...extra });

const TRES = {
  cultivations: [crop('Gelato'), crop('Haze'), crop('Skunk')],
  photos: [photo('g1', 'Gelato', 8), photo('g2', 'Gelato', 15), photo('h1', 'Haze', 8), photo('h2', 'Haze', 15), photo('s1', 'Skunk', 8), photo('s2', 'Skunk', 15)],
};

async function run() {
  await check('1. Riegos: por día, con sus litros, comparados con la semana anterior; el tanque va aparte', () => {
    const waterings = [water(7, 'Gelato', 2), water(13, 'Gelato', 3.5), water(13, 'Haze', 3), water(19, 'Gelato', 4), water(20, 'Gelato', 9), water(16, 'Agua', 0, { kind: 'tanque' }), water(16, 'Agua', 1, { kind: 'tanque' })];
    const r = recap({ waterings });
    equal(r.waterings, { days: [{ date: day(13), count: 2, liters: 6.5 }, { date: day(19), count: 1, liters: 4 }], count: 3, liters: 10.5, previous: 1 });
    equal(r.tank, { days: [{ date: day(16), count: 2, liters: 1 }], count: 2, liters: 1, previous: null }, 'el tanque, sin semana anterior');
    equal(recap({ waterings: [water(1, 'Gelato', 2), water(14, 'Gelato', 1)] }).waterings?.previous, 0, 'la semana anterior sin riegos es 0, no "la primera"');
  });

  await check('2. Clima: lo ideal según la etapa; el día que más se fue, por calor o por frío', () => {
    // la misma medición queda anotada en cada cultivo de la carpa: se cuenta una vez
    const both = (d: number, t: number, rh: number) => [env(d, 'Gelato', t, rh), env(d, 'Haze', t, rh)];
    const cultivations = [crop('Gelato'), crop('Haze', { currentStage: 'Vegetativo' })];
    const hot = recap({ cultivations, envRecords: [...both(14, 26, 50), ...both(16, 31.4, 40), ...both(17, 28, 45), ...both(20, 40, 45)] }).climates;
    equal(hot.length, 1);
    equal([hot[0].place, hot[0].idealTemp, hot[0].readings, hot[0].avgTemp, hot[0].avgHumidity], ['Carpa del living', [20, 27], 3, 28.5, 45]);
    equal([hot[0].worst, hot[0].daysOff], [{ date: day(16), value: 31.4, hot: true }, 2]);
    equal(hot[0].days.map((d) => d.range), [null, [26, 26], null, [31.4, 31.4], [28, 28], null, null]);
    const cold = recap({ envRecords: [env(14, 'Gelato', 12, 50), env(16, 'Gelato', 29, 50)] }).climates[0];
    equal(cold.worst, { date: day(14), value: 12, hot: false }, 'los 8 grados de menos pesan más que los 2 de más');
    equal(recap({ envRecords: [env(14, 'Gelato', 24, 50)] }).climates[0].worst, null, 'todo en lo ideal');
  });

  await check('3. Clima al aire libre: lo seguro en vez de lo ideal, y no se pide bajar la temperatura del patio', () => {
    const outside = { cultivations: [crop('Gelato', { type: 'Outdoor', indoorId: 'patio' })], indoors: [{ ...CARPA, id: 'patio', name: 'Patio', kind: 'patio', environment: 'exterior' } as Indoor] };
    const mild = recap({ ...outside, envRecords: [env(14, 'Gelato', 14, 60, { indoorId: undefined, isAutoLogged: true }), env(14, 'Gelato', 33, 40, { indoorId: undefined, time: '17:00', createdAt: `${day(14)}T20:00:00Z` })] });
    equal([mild.climates[0].outdoors, mild.climates[0].worst, mild.climates[0].daysOff], [true, null, 0], 'una noche de 14 °C es normal');
    const wave = recap({ ...outside, envRecords: [env(14, 'Gelato', 38, 20, { indoorId: undefined })] });
    equal(wave.climates[0].worst?.value, 38);
    assert(!wave.todos.some((t) => t.id.startsWith('clima')), 'no se le pide bajar la temperatura al patio');
    assert(recap({ envRecords: [env(16, 'Gelato', 31.4, 40)] }).todos.some((t) => t.title === 'Bajar la temperatura en Carpa del living' && t.why === 'El miércoles llegó a 31,4 °C y lo ideal es hasta 27.'), 'en la carpa sí');
  });

  await check('4. Para la que viene: primero lo que la IA vio en las fotos y preocupa; como mucho 3', () => {
    const r = recap({ ...TRES, envRecords: [env(16, 'Gelato', 10, 40)] });
    equal(r.pairs.length, 3);
    equal(recapTodos(r, {}).map((t) => t.id), ['clima-carpa'], 'sin comentarios');
    const comments = { g1_g2: say('Gelato', { action: 'Poner un tutor' }), h1_h2: say('Haze'), s1_s2: say('Skunk', { title: 'Ojo con estas hojas', alert: true, action: 'Revisar las hojas de abajo' }) };
    const todos = recapTodos(r, comments);
    equal(todos.map((t) => t.title), ['Revisar las hojas de abajo', 'Poner un tutor', 'Subir la temperatura en Carpa del living']);
    equal([todos[0].why, todos[0].cultivationId], ['Skunk: Ojo con estas hojas', 'Skunk']);
    const many = Object.fromEntries(r.pairs.map((p) => [p.id, say(p.plant, { action: `Mirar ${p.plant}` })]));
    equal(recapTodos(r, many).length, 3, 'como mucho 3');
    assert(recap({ photos: [photo('sola', 'Gelato', 15)] }).todos.some((t) => t.title === 'Sacar otra foto desde el mismo lugar'), 'con una sola foto, pide otra');
    assert(recap({ waterings: [water(15, 'Gelato', 2)] }).todos.some((t) => t.title === 'Sacarles una foto a tus plantas'), 'sin fotos, pide una');
  });

  await check('5. El próximo riego, solo en cultivos que se siguen anotando; y la cosecha que falta', () => {
    const every = (...days: number[]) => days.map((d) => water(d, 'Gelato', 3));
    const r = recap({ waterings: every(10, 13, 16, 19) });
    const next = r.todos.find((t) => t.id === 'riego');
    assert(next && /^Regar Gelato (hoy|mañana|el martes|el miércoles)$/.test(next.title) && next.why === 'Por tu ritmo, le tocan unos 3 litros.' && next.automatic, `vino ${JSON.stringify(next)}`);
    assert(!recap({ waterings: [water(1, 'Gelato', 3), water(4, 'Gelato', 3)] }).todos.some((t) => t.id === 'riego'), 'hace 16 días que no se anota un riego');
    assert(!recap({ cultivations: [crop('Gelato', { growMethod: 'hidro' })], waterings: every(16, 19) }).todos.some((t) => t.id === 'riego'), 'en hidroponía no se riega');
    // 9 semanas de flora desde el 15/11: se corta el 17/1
    equal([r.nextHarvest?.name, (r.nextHarvest?.days || 0) > 20], ['Gelato', true]);
    equal(recap({ cultivations: [crop('Gelato', { currentStage: 'Vegetativo', floweringStartDate: undefined })] }).nextHarvest, null, 'en vegetativo todavía no');
  });

  await check('6. El afiche: la planta que mejor viene y los números más importantes', () => {
    const harvests = [{ id: 'h', cultivationId: 'Vieja', cultivationName: 'Vieja', geneticsName: 'Critical', harvestDate: day(18), finalDryWeightGrams: 84.25 } as Harvest];
    const waterings = [water(14, 'Gelato', 1), water(15, 'Gelato', 2.5)];
    const r = recap({ ...TRES, waterings, harvests });
    equal(r.numbers, [{ value: '84,3', label: 'gramos' }, { value: '2', label: 'riegos' }, { value: '3,5', label: 'litros' }, { value: '3', label: 'fotos' }]);
    equal(r.harvests, [{ id: 'h', name: 'Critical', grams: 84.3 }]);
    const first = r.pairs[0];
    const poster = posterPhotos(r, { [first.id]: say(first.plant, { alert: true }) });
    equal([poster.photos.map((p) => p.id).join('_'), poster.name], [r.pairs[1].id, r.pairs[1].plant], 'la que tiene un problema no va al afiche');
    equal(posterPhotos(r, Object.fromEntries(r.pairs.map((p) => [p.id, say(p.plant, { alert: true })]))).name, first.plant, 'si todas tienen algo, la primera');
    const alone = recap({ waterings: [water(14, 'Gelato', 1)], photos: [photo('sola', 'Gelato', 15)] });
    equal(alone.numbers.slice(0, 3), [{ value: '1', label: 'riego' }, { value: '1', label: 'litro' }, { value: '1', label: 'foto' }], 'en singular');
    equal(posterPhotos(alone, {}).name, 'Gelato');
    equal(recap({ waterings: Array.from({ length: 9 }, () => water(14, 'Gelato', 175.5)) }).numbers[1].value, '1.580', 'los números grandes van sin coma');
  });

  await check('7. Los datos de ejemplo no cuentan, y sin nada anotado no hay resumen', () => {
    const demo = recap({ waterings: [water(14, 'Gelato', 3, { isDemo: true })], photos: [photo('x', 'Gelato', 15, { isDemo: true })] });
    equal([demo.active, demo.waterings, demo.photos.length], [false, null, 0]);
    equal(recap({ envRecords: [env(14, 'Gelato', 24, 50, { isAutoLogged: true })] }).active, false, 'el clima que se anota solo no alcanza');
    equal(recap({ waterings: [water(12, 'Gelato', 3), water(20, 'Gelato', 3)] }).active, false, 'lo de otra semana tampoco');
    equal(recap({ cultivations: [], indoors: [] }).active, false, 'una cuenta nueva');
    equal(recap({ diaryEntries: [{ id: 'd', userId: 'u1', cultivationId: 'Gelato', date: day(14), content: 'x', createdAt: '', updatedAt: '' }] }).active, true, 'una nota sí');
  });

  await check('8. La dirección /ia/semana, que es a donde lleva el aviso', () => {
    equal(parseAppRoute('/ia/semana'), { view: 'ai_assistant', cultivationId: null, indoorId: null, recap: true });
    equal(parseAppRoute('/ia/semana/').recap, true);
    equal(parseAppRoute('/ia').recap, undefined);
  });

  await check('9. «Sumar a "Para hoy"»: aparece ahí a la vista, no se repite y a la semana se va solo', async () => {
    localStorage.clear();
    const item = { id: 'semana_2026-12-13_foto-x', cultivationId: 'Gelato', cultivationName: 'Gelato', title: 'Poner un tutor', description: 'Gelato: Pegó el estirón' };
    let events = 0;
    window.addEventListener('cultiveta_task_updated', () => events++);
    taskService.addReminders('u1', [item]);
    taskService.addReminders('u1', [item]);
    const today = () => taskService.getTasksForDashboard([crop('Gelato')], [], [], 'u1').filter((t) => t.title === 'Poner un tutor');
    equal([today().length, today()[0]?.isCompleted, events > 0], [1, false, true]);
    equal(taskService.getReminders('u2'), [], 'es de esa cuenta');
    // con muchos riegos atrasados igual queda a la vista, sin tocar «Ver más»
    taskService.fetchServerTasks = async () => [];
    const late = ['Gelato', 'A', 'B', 'C', 'D', 'E'].map((id) => crop(id, { indoorId: undefined }));
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    await act(async () => root.render(React.createElement(TodayTasksCard, { cultivations: late, waterings: late.map((c) => water(1, c.id, 2)), envRecords: [], userId: 'u1' })));
    const rows = [...container.querySelectorAll('li')].map((li) => li.textContent || '');
    assert(rows.length === 5 && rows[4].includes('Poner un tutor') && /Ver \d+ más/.test(container.textContent || ''), `en la tarjeta: ${rows.join(' | ')}`);
    await act(async () => root.unmount());
    container.remove();
    taskService.saveCompletedTask(item.id, 'u1');
    equal(today()[0]?.isCompleted, true, 'se puede tildar');
    const old = taskService.getReminders('u1').map((t) => ({ ...t, dueDate: addDays(getLocalTodayDateOnly(), -7) }));
    localStorage.setItem('cultiveta_reminders_u1', JSON.stringify(old));
    equal(today().length, 0, 'a los 7 días se va');
    localStorage.setItem('cultiveta_reminders_u1', 'roto');
    equal(taskService.getReminders('u1'), [], 'si lo guardado está roto, no rompe la pantalla');
  });

  await check('10. Compartir el afiche abre el menú de compartir también en Android', async () => {
    const nav = navigator as any;
    const shared: string[] = [];
    nav.share = async (d: { files: File[] }) => void shared.push(d.files[0].name);
    nav.canShare = () => true;
    if (typeof (globalThis as any).File !== 'function') (globalThis as any).File = (window as any).File;
    equal([await saveFile(new Blob(['x'], { type: 'image/jpeg' }), 'afiche.jpg', { share: true, ios: false }), shared], ['saved', ['afiche.jpg']]);
    delete nav.share;
    delete nav.canShare;
  });

  await check('11. Las tarjetas en pantalla: comentario de la IA, si no responde, y cerrar', async () => {
    // se carga recién acá: trae su hoja de estilo (ver helpers/ignoreCss)
    const { RecapDeck } = await import('../src/components/ai/weekly/RecapDeck');
    (window as any).HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    (window as any).HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new window.Event('close')); };
    // en jsdom no hay scroll: la tarjeta que se ve se elige a mano
    let see: (n: number) => void = () => {};
    (globalThis as any).IntersectionObserver = class {
      seen: Element[] = [];
      constructor(cb: any) { see = (i) => cb([{ isIntersecting: true, target: this.seen[i] }]); }
      observe(el: Element) { this.seen.push(el); }
      disconnect() {}
    };
    const real = aiService.getPhotoComments;
    const show = async (answer: () => Promise<Record<string, PhotoComment>>) => {
      const asked: string[][] = [];
      aiService.getPhotoComments = async (ids) => (asked.push(ids), answer());
      const container = document.body.appendChild(document.createElement('div'));
      const root = createRoot(container);
      let closed = 0;
      const data = recap({ ...TRES, waterings: [water(14, 'Gelato', 3)], envRecords: [env(14, 'Gelato', 24, 50)] });
      await act(async () => root.render(React.createElement(RecapDeck, { recap: data, userId: 'u1', onClose: () => closed++ })));
      const card = async (i: number) => (await act(async () => see(i)), container.querySelector('[data-activa]')?.textContent || '');
      return { container, card, asked, closed: () => closed, end: async () => { await act(async () => root.unmount()); container.remove(); } };
    };
    localStorage.clear();
    const good = await show(async () => ({ g1_g2: say('Gelato'), h1_h2: say('Haze'), s1_s2: say('Skunk', { title: 'Ojo con estas hojas', alert: true, action: 'Revisar las hojas' }) }));
    equal(good.asked.map((ids) => [...ids].sort()), [['g1_g2', 'h1_h2', 's1_s2']], 'pide los tres pares de una');
    // tapa, riegos, clima, fotos, tres comparaciones, la que viene y el afiche
    equal(good.container.querySelectorAll('.sem-tarjeta').length, 9);
    assert(/1\s*riego/i.test(await good.card(1)), 'los riegos');
    const compared = [await good.card(4), await good.card(5), await good.card(6)].join(' ');
    assert(compared.includes('Engordó un montón') && compared.includes('Ojo con estas hojas') && good.container.querySelector('[data-ojo]') !== undefined, `los comentarios: ${compared}`);
    assert((await good.card(7)).includes('Revisar las hojas'), 'la que viene');
    await act(async () => [...good.container.querySelectorAll('button')].find((b) => /Sumar a/.test(b.textContent || ''))!.click());
    equal(taskService.getReminders('u1').map((t) => t.title).includes('Revisar las hojas'), true, 'lo suma a Para hoy');
    assert(/Ya está en/.test(good.container.textContent || ''), 'y lo dice');
    await act(async () => (good.container.querySelector('.sem-cerrar') as HTMLElement).click());
    equal(good.closed(), 1, 'cerrar avisa una vez');
    await good.end();

    const bad = await show(async () => { throw new Error('sin conexión'); });
    assert((await bad.card(4)).includes('7 días de diferencia'), 'sin IA, las dos fotos se ven igual');
    await bad.end();
    aiService.getPhotoComments = real;
  });

  await check('12. La entrada dice cuándo sale y cuándo se ve lo de esta semana', async () => {
    const { RecapEntry } = await import('../src/components/ai/weekly/RecapEntry');
    const realNow = Date.now;
    const says = async (iso: string, waterings: Watering[] = []) => {
      Date.now = () => Date.parse(iso);
      const container = document.body.appendChild(document.createElement('div'));
      const root = createRoot(container);
      const data = buildWeekRecap(input({ waterings }), visibleWeek(Date.now()), Date.now());
      await act(async () => root.render(React.createElement(RecapEntry, { recap: data, onOpen: () => {} })));
      const text = (container.querySelector('.sem-sale')?.textContent || '').replace(/\u00a0/g, ' ');
      const ready = !!container.querySelector('button');
      await act(async () => root.unmount());
      container.remove();
      Date.now = realNow;
      return { text, ready };
    };
    equal(await says('2026-12-24T16:00:00-03:00', [water(14, 'Gelato', 3)]), { text: 'Sale cada domingo a las 4:20 p. m. Lo de esta semana lo ves el domingo 27.', ready: true }, 'el jueves, con resumen');
    equal(await says('2026-12-24T16:00:00-03:00'), { text: 'Sale cada domingo a las 4:20 p. m. Lo de esta semana lo ves el domingo 27.', ready: false }, 'el jueves, sin resumen');
    equal((await says('2026-12-27T10:00:00-03:00')).text, 'Sale cada domingo a las 4:20 p. m. El nuevo sale hoy.', 'el domingo a la mañana');
    equal((await says('2026-12-27T16:20:00-03:00')).text, 'Sale cada domingo a las 4:20 p. m. Lo de esta semana lo ves el 3 de enero.', 'el domingo, cuando ya salió');
    // 22:00 del sábado en Argentina, aunque en otro lado ya sea domingo
    equal((await says('2026-12-27T01:00:00Z')).text, 'Sale cada domingo a las 4:20 p. m. Lo de esta semana lo ves el domingo 27.', 'el sábado a la noche');
  });

  await check('13. Las pantallas de Cultiveta IA solo se mueven para arriba y para abajo', () => {
    const rule = (file: string, selector: string) => readFileSync(`src/components/ai/${file}`, 'utf8').match(new RegExp(`^${selector.replace(/[.()*+?^$|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`, 'm'))?.[1] || '';
    const upAndDown = (css: string) => /overflow-x: hidden;/.test(css) && /overflow-y: auto;/.test(css);
    assert(upAndDown(rule('diagnosis/diagnostico.css', '.dia-paso')), 'los pasos del diagnóstico');
    assert(upAndDown(rule('deck/deck.css', '.sem-mazo')), 'las tarjetas');
    // un texto escondido con el ancho de la pantalla la corría de costado en el iPhone
    assert(/width: 100%/.test(rule('diagnosis/diagnostico.css', '.dia-grupo > :is(legend:not(.sr-only), b)')), 'los títulos escondidos no ocupan el ancho');
  });

  console.log(`\nResultado "Tu semana, las tarjetas": ${passed} pasadas, ${failed} fallidas`);
  process.exit(failed ? 1 : 0);
}

run();
