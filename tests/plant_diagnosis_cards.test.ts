/**
 * tests/plant_diagnosis_cards.test.ts
 *
 * SUITE: QUÉ LE PASA A TU PLANTA, las pantallas (de la foto a las tarjetas)
 *
 *  1. Las tarjetas de un problema, en orden, y las que solo salen si hacen falta.
 *  2. Sana, normal, foto mala y sin planta tienen cada una su versión.
 *  3. Elegir otra posibilidad cambia las tarjetas que siguen.
 *  4. Los pasos se suman a «Para hoy», y el aviso de volver a mirar aparece recién ese día.
 *  5. Toda foto de referencia que se muestra lleva autor, licencia y enlace; sin foto va el dibujo.
 *  6. De la foto al resultado: preguntas, lo que viaja a la IA y cancelar.
 *  7. Si falla, lo dice con palabras y no pierde las fotos.
 *  8. Salir de la cámara sin sacar nada no cierra la ventana.
 *  9. La tarjeta de Cultiveta IA muestra los últimos y los vuelve a abrir.
 * 10. En el chat: el diagnóstico queda como mensaje y viaja con la próxima pregunta; la cámara lleva lo que ya se escribió.
 * 11. Sin elegir un cultivo ni contestar nada, ninguna tarjeta queda solo con el título.
 */
import './helpers/setupDom';
import './helpers/ignoreCss';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { PLANT_PROBLEMS, plantProblem } from '../src/data/plantProblems';
import { aiService } from '../src/services/aiService';
import { diagnosisService, type DiagnosisPhoto } from '../src/services/diagnosisService';
import { taskService } from '../src/services/taskService';
import type { AIPhotoAnalysis, Cultivation, Watering } from '../src/types';
import { diagnosisForChat, type DiagnosisAnswer, type SavedDiagnosis } from '../src/utils/plantDiagnosis';
import { looseSignals, plantSignals } from '../src/utils/plantSignals';
import { addDays, getLocalTodayDateOnly } from '../src/utils/growthStageUtils';

let passed = 0;
let failed = 0;
async function check(name: string, fn: () => Promise<void>) {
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

const today = getLocalTodayDateOnly();
const crop = { id: 'c1', userId: 'u1', name: 'Haze', geneticsName: 'Haze', type: 'Indoor', currentStage: 'Floración', startDate: addDays(today, -70), stageStartDate: addDays(today, -28), floweringStartDate: addDays(today, -28), plantCount: 1, substrate: { type: 'Tierra', potVolumeLiters: 11 } } as Cultivation;
const waterings = [2, 5, 8].map((d) => ({ id: `w${d}`, userId: 'u1', cultivationId: 'c1', date: addDays(today, -d), time: '10:00', volumeLiters: 2, phIn: 5.6 }) as Watering);
const signals = plantSignals(crop, { waterings, envRecords: [] });
const answer = (possible: DiagnosisAnswer['possible'], extra: Partial<DiagnosisAnswer> = {}): DiagnosisAnswer => ({ isPlant: true, quality: 'buena', summary: 'Hojas amarillas entre las venas.', seen: [{ text: 'Amarillo entre las venas', photo: 0, box: { x: 0.2, y: 0.2, w: 0.3, h: 0.3 } }], possible, missing: [], ...extra });
const photo = { src: 'https://ejemplo.test/foto.jpg', width: 600, height: 800, view: 'hoja' as const };
const saved = (a: DiagnosisAnswer, question?: string): SavedDiagnosis => ({ version: 1, answer: a, signals, answers: question ? { question } : {}, cropName: 'Haze', photos: [photo] });
const two = answer([{ id: 'falta-magnesio', certainty: 'alta', why: 'Está entre las venas.' }, { id: 'falta-hierro', certainty: 'baja', why: 'También deja las venas verdes.' }]);

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function run() {
  console.log('🩺 QUÉ LE PASA A TU PLANTA: LAS PANTALLAS');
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
  const { DiagnosisFlow } = await import('../src/components/ai/diagnosis/DiagnosisFlow');
  const { DiagnosisEntry } = await import('../src/components/ai/diagnosis/DiagnosisEntry');
  const { photosOf } = await import('../src/components/ai/diagnosis/referencePhotos');

  const mount = async (node: React.ReactNode) => {
    const container = document.body.appendChild(document.createElement('div'));
    const root = createRoot(container);
    await act(async () => root.render(node));
    return {
      container,
      text: () => container.textContent || '',
      ids: () => [...container.querySelectorAll('.sem-tarjeta')].map((c) => c.getAttribute('data-id')),
      card: async (id: string) => {
        const i = [...container.querySelectorAll('.sem-tarjeta')].findIndex((c) => c.getAttribute('data-id') === id);
        assert(i >= 0, `no está la tarjeta ${id}`);
        await act(async () => see(i));
        return container.querySelectorAll('.sem-tarjeta')[i] as HTMLElement;
      },
      click: async (match: RegExp) => {
        const b = [...container.querySelectorAll('button')].find((x) => match.test(x.textContent || x.getAttribute('aria-label') || ''));
        assert(b, `no está el botón ${match}`);
        await act(async () => b!.click());
      },
      end: async () => { await act(async () => root.unmount()); container.remove(); },
    };
  };
  const log: string[] = [];
  const flow = (props: Partial<React.ComponentProps<typeof DiagnosisFlow>>) =>
    React.createElement(DiagnosisFlow, { start: {}, userId: 'u1', cultivations: [crop], waterings, envRecords: [], geneticsList: [], history: [], onClose: () => log.push('cerrar'), onAsk: (text) => log.push(text), ...props });
  const reopen = (d: SavedDiagnosis) => flow({ start: { saved: { id: 'd1', userId: 'u1', cultivationId: 'c1', diagnosis: d } as AIPhotoAnalysis } });

  await check('1. Las tarjetas de un problema, en orden', async () => {
    const asked = await mount(reopen(saved({ ...two, reply: 'Sí, pero corregí el pH.' }, '¿Sigo fertilizando?')));
    equal(asked.ids(), ['portada', 'respuesta', 'vi', 'opciones', 'comparo', 'datos', 'seguro', 'hacer', 'sigue', 'cierre']);
    assert(/Puede ser/i.test(asked.text()) && /Falta/.test(asked.text()) && !/Se ve claro|Muy probable/.test(asked.text()), 'la tapa no afirma lo que no es seguro');
    assert(/5,6/.test((await asked.card('datos')).textContent!), 'el pH que anotó');
    assert((await asked.card('vi')).querySelectorAll('.dia-circulo').length === 1, 'lo que vio va marcado en la foto');
    await asked.end();
    const one = await mount(reopen(saved(answer([{ id: 'falta-magnesio', certainty: 'alta', why: '' }]))));
    equal(one.ids(), ['portada', 'vi', 'comparo', 'datos', 'seguro', 'hacer', 'sigue', 'cierre'], 'sin pregunta ni segunda posibilidad');
    await one.end();
    const sure = await mount(reopen(saved(answer([{ id: 'macho', certainty: 'alta', why: '', proof: 'Racimos de bolitas lisas.' }]))));
    assert(/Se ve claro/.test(sure.text()) && /Racimos de bolitas lisas/.test(sure.text()), 'lo seguro dice cuál es la prueba');
    await sure.end();
  });

  await check('2. Sana, normal, foto mala y sin planta', async () => {
    const see1 = async (a: DiagnosisAnswer) => { const m = await mount(reopen(saved(a))); const r = [m.ids().join(' '), m.container.querySelector('.sem-tarjeta')!.textContent || '']; await m.end(); return r; };
    const [healthy, cover] = await see1(answer([{ id: 'sana', certainty: 'alta', why: '', proof: 'Verde pareja y sin manchas.' }]));
    equal(healthy, 'portada vi datos hacer cierre');
    assert(/sana/i.test(cover), cover);
    assert(/Todavía/i.test((await see1(answer([{ id: 'sexo-no-se-ve', certainty: 'alta', why: '', proof: 'Los nudos, sin flores.' }])))[1]), 'normal');
    const [bad, tip] = await see1(answer([], { quality: 'mala', photoTip: 'Acercate más.' }));
    assert(bad === 'portada' && /Acercate más/.test(tip) && /otra foto/.test(tip), tip);
    const [alone, joke] = await see1(answer([], { isPlant: false, instead: { kind: 'animal', name: 'un gato' } }));
    assert(alone === 'portada' && /no es/i.test(joke) && /Veo un gato/.test(joke), joke);
    assert(/planta/i.test((await see1(answer([], { isPlant: false })))[1]), 'los guardados de antes, sin decir qué era');
  });

  await check('3. Elegir otra posibilidad cambia las tarjetas que siguen', async () => {
    const m = await mount(reopen(saved(two)));
    assert(/magnesio/i.test((await m.card('hacer')).textContent!), 'arranca con la primera');
    await m.card('opciones');
    await m.click(/Falta de hierro/);
    assert(!/Epsom/.test((await m.card('hacer')).textContent!), 'siguen los pasos del magnesio');
    assert((await m.card('comparo')).textContent!.includes('Falta hierro'), 'compara con el hierro');
    await m.end();
  });

  await check('4. Los pasos van a «Para hoy» y el aviso de volver a mirar, a su día', async () => {
    localStorage.clear();
    const m = await mount(reopen(saved(two)));
    await m.card('hacer');
    await m.click(/Recordame salir de la duda/);
    const items = taskService.getReminders('u1');
    const steps = plantProblem('falta-magnesio')!;
    const again = items.find((t) => /Mirá cómo sigue Haze/.test(t.title))!;
    equal(again.dueDate, addDays(today, steps.recheckDays), 'el día de volver a mirar');
    assert(items.length === 2 && items.some((t) => /Salir de la duda/.test(t.title)) && /Ya está en/.test(m.text()), 'sin estar seguro va salir de la duda, no el remedio');
    const shown = taskService.getTasksForDashboard([crop], waterings, [], 'u1').map((t) => t.title);
    for (const { title } of items.filter((t) => t !== again)) assert(shown.includes(title), `no se ve en «Para hoy»: ${title}`);
    assert(!shown.some((t) => /Mirá cómo sigue/.test(t)), 'el de volver a mirar apareció antes de tiempo');
    await m.end();
    const loose = await mount(flow({ cultivations: [], start: { saved: { id: 'd2', userId: 'u1', cultivationId: '', diagnosis: saved(two) } as AIPhotoAnalysis } }));
    assert(!/Para hoy|Recordame/.test((await loose.card('hacer')).textContent!), 'sin cultivo no hay dónde anotarlo');
    await loose.end();
    localStorage.clear();
    const sure = await mount(reopen(saved(answer([{ id: 'macho', certainty: 'alta', why: '', proof: 'Racimos de bolitas.' }]))));
    await sure.card('hacer');
    await sure.click(/Para hoy/);
    const todo = taskService.getReminders('u1').map((t) => t.title).join(' | ');
    for (const s of plantProblem('macho')!.steps.slice(0, 1)) assert(todo.includes(s.title), `lo seguro suma sus pasos: ${todo}`);
    await sure.end();
  });

  await check('5. Cada foto de referencia lleva su crédito; sin foto va el dibujo', async () => {
    for (const p of PLANT_PROBLEMS) for (const ref of photosOf(p.id)) assert(ref.src.endsWith('.webp') && ref.by?.author && ref.by.license && /^https:/.test(ref.by.url), `${p.id}: ${ref.id}`);
    const m = await mount(reopen(saved(two)));
    const card = await m.card('comparo');
    const by = photosOf('falta-magnesio')[0].by;
    assert(card.textContent!.includes(by.author) && card.textContent!.includes(by.license) && card.querySelector(`a[href="${by.url}"]`), 'el crédito a la vista');
    await m.end();
    const drawn = await mount(reopen(saved(answer([{ id: 'exceso-riego', certainty: 'media', why: '' }]))));
    assert((await drawn.card('comparo')).querySelector('.dia-dibujo svg') && /\(dibujo\)/.test((await drawn.card('comparo')).textContent!), 'sin foto, el dibujo y que se diga');
    await drawn.end();
  });

  // la foto se achica en el navegador: acá alcanza con que llegue
  const real = { ...diagnosisService };
  URL.revokeObjectURL = () => {};
  diagnosisService.photoFromFile = async (file, view): Promise<DiagnosisPhoto> => ({ file, view, src: `blob:${view}`, width: 600, height: 800 });
  diagnosisService.pack = async (_p, s, a, r, cropName) => ({ version: 1, answer: r, signals: s, answers: a, cropName, photos: [photo] });
  const stored: SavedDiagnosis[] = [];
  diagnosisService.save = (_u, cultivationId, diagnosis) => (stored.push(diagnosis), { id: 'nuevo', cultivationId, diagnosis } as AIPhotoAnalysis);
  const choose = async (m: Awaited<ReturnType<typeof mount>>) => {
    const input = m.container.querySelector('#dia-galeria') as HTMLInputElement;
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'hoja.jpg', { type: 'image/jpeg' })], configurable: true });
    await act(async () => { input.dispatchEvent(new window.Event('change', { bubbles: true })); await wait(20); });
  };

  await check('6. De la foto al resultado, y cancelar la espera', async () => {
    localStorage.clear();
    const calls: any[] = [];
    let aborted = false;
    diagnosisService.ask = (photos, s, a, past, signal) => {
      calls.push({ photos, s, a, past });
      signal?.addEventListener('abort', () => (aborted = true));
      return Promise.resolve(two);
    };
    const history = [{ id: 'x', cultivationId: 'c1', date: addDays(today, -4), createdAt: addDays(today, -4), possibleCauses: ['Trips'], diagnosis: { ...saved(answer([{ id: 'trips', certainty: 'baja', why: '' }])), feedback: 'no' } } as unknown as AIPhotoAnalysis];
    const m = await mount(flow({ history, start: { question: '¿Sigo fertilizando?' } }));
    assert(!m.container.querySelector('.dia-pie > .sem-boton-amarillo'), 'sin foto no se puede seguir');
    await choose(m);
    await m.click(/^Seguir$/);
    assert(/Ya sé de Haze/.test(m.text()) && !/¿Qué pH/.test(m.text()), 'no pregunta el pH que ya está anotado');
    assert((m.container.querySelector('.dia-duda textarea') as HTMLTextAreaElement).value === '¿Sigo fertilizando?', 'la duda del chat');
    await act(async () => ([...m.container.querySelectorAll('.dia-ficha')].find((l) => /De la canilla/.test(l.textContent!))!.querySelector('input') as HTMLInputElement).click());
    await m.click(/Ver qué tiene/);
    assert(m.container.querySelector('.dia-mirando'), 'la espera');
    await m.click(/Cancelar/);
    assert(aborted && m.container.querySelector('.dia-datos-paso'), 'cancelar corta el pedido y vuelve');
    await m.click(/Ver qué tiene/);
    await act(async () => { await wait(4400); });
    equal(m.ids()[0], 'portada', 'las tarjetas');
    equal(stored.length, 1, 'se guarda uno solo');
    equal([calls.length, calls[1].photos.length, calls[1].a.water, calls[1].a.question], [2, 1, 'canilla', '¿Sigo fertilizando?']);
    assert(/trips.*\(dijo que NO era eso\)/i.test(calls[1].past), 'lo que ya le había dicho');
    await m.card('cierre');
    await m.click(/Seguir en el chat/);
    assert(/Falta de magnesio/.test(log.pop() || ''), 'el chat sigue con el diagnóstico');
    await m.end();
    const next = await mount(flow({}));
    await choose(next);
    await next.click(/^Seguir$/);
    assert(([...next.container.querySelectorAll('.dia-ficha')].find((l) => /De la canilla/.test(l.textContent!))!.querySelector('input') as HTMLInputElement).checked, 'se acuerda del agua que usa');
    await next.end();
  });

  await check('7. Si falla, lo dice con palabras y no pierde las fotos', async () => {
    diagnosisService.ask = () => Promise.reject(new Error('Llegaste al límite de consultas de hoy.'));
    const m = await mount(flow({}));
    await choose(m);
    await m.click(/^Seguir$/);
    await m.click(/Ver qué tiene/);
    await act(async () => { await wait(50); });
    assert(/límite de consultas/.test(m.text()), m.text().slice(0, 200));
    await m.click(/Cambiar las fotos/);
    equal(m.container.querySelectorAll('.dia-hueco[data-foto]').length, 1);
    await m.end();
    const realFetch = globalThis.fetch;
    globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'));
    const cut = await real.ask([{ view: 'hoja', src: 'https://ejemplo.test/a.jpg', width: 1, height: 1 }], signals, {}, '').catch((e: Error) => e.message);
    globalThis.fetch = realFetch;
    assert(/Se cortó la conexión/.test(String(cut)), `si se corta la conexión dice: ${cut}`);
  });

  await check('8. Salir de la cámara sin sacar nada no cierra; la X, sí', async () => {
    log.length = 0;
    const m = await mount(flow({}));
    await act(async () => { m.container.querySelector('#dia-camara')!.dispatchEvent(new window.Event('cancel', { bubbles: true })); });
    equal(log, []);
    await m.click(/^Cerrar$/);
    equal(log, ['cerrar']);
    await m.end();
  });
  Object.assign(diagnosisService, real);

  await check('9. La tarjeta de Cultiveta IA muestra los últimos y los vuelve a abrir', async () => {
    const past = (id: string, problem: string, days: number) => ({ id, userId: 'u1', cultivationId: 'c1', date: addDays(today, -days), createdAt: addDays(today, -days), possibleCauses: [], diagnosis: saved(answer([{ id: problem, certainty: 'alta', why: '' }])) }) as unknown as AIPhotoAnalysis;
    const opened: string[] = [];
    // los de antes de esta versión no tienen tarjetas: no se pueden abrir
    const old = { id: 'viejo', date: today, createdAt: today } as AIPhotoAnalysis;
    const m = await mount(React.createElement(DiagnosisEntry, { history: [past('a', 'trips', 9), old, past('b', 'oidio', 2)], onStart: (about) => opened.push(about || 'nuevo'), onOpen: (d) => opened.push(d.id) }));
    equal([...m.container.querySelectorAll('.dia-ultimos b')].map((b) => b.textContent), ['¿Oídio?', '¿Trips?']);
    await m.click(/Oídio/);
    await m.click(/Sacale una foto/);
    await m.click(/macho o hembra/);
    equal(opened, ['b', 'nuevo', 'sexo']);
    await m.end();
    const first = await mount(React.createElement(DiagnosisEntry, { history: [], onStart: () => {}, onOpen: () => {} }));
    assert(!/últimos/.test(first.text()), 'sin diagnósticos no hay lista');
    await first.end();
  });

  await check('10. En el chat: el diagnóstico viaja con la próxima pregunta y la cámara lleva lo escrito', async () => {
    const { AIAssistantView } = await import('../src/components/ai/AIAssistantView');
    (window as any).HTMLElement.prototype.scrollIntoView = () => {};
    const sent: any[] = [];
    const opened: any[] = [];
    const realAsk = aiService.askAssistant;
    aiService.askAssistant = async (p) => (sent.push(p), 'Dale con el Epsom.');
    const view = (topic?: { id: string; cropId: string; text: string }) =>
      React.createElement(AIAssistantView, { cultivations: [crop], activeCultivation: null, recentWaterings: waterings, recentEnvRecords: [], indoors: [], userId: 'u1', isRecapOpen: false, onOpenRecap: () => {}, onCloseRecap: () => {}, diagnoses: [], onDiagnose: (s) => opened.push(s), topic });
    const m = await mount(view({ id: 't1', cropId: 'c1', text: diagnosisForChat(saved(two)) }));
    assert(/Miré la foto de tu Haze/.test(m.text()), 'el diagnóstico no quedó en la charla');
    const input = m.container.querySelector('#ai-chat-input') as HTMLInputElement;
    const type = (text: string) => act(async () => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')!.set!.call(input, text);
      input.dispatchEvent(new window.Event('input', { bubbles: true }));
    });
    await type('¿Cada cuánto lo repito?');
    await act(async () => { input.form!.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true })); await wait(20); });
    equal(sent.length, 1);
    assert(sent[0].cultivation.id === 'c1' && sent[0].chatHistory.some((h: any) => h.role === 'assistant' && h.content.includes('Falta de magnesio')), 'la IA no recibe lo que dijo el diagnóstico');
    await type('¿Esto es normal?');
    await act(async () => (m.container.querySelector('#ai-chat-photo-btn') as HTMLElement).click());
    equal(opened, [{ cropId: 'c1', question: '¿Esto es normal?' }]);
    aiService.askAssistant = realAsk;
    await m.end();
  });

  await check('11. Sin elegir un cultivo ni contestar nada, ninguna tarjeta queda solo con el título', async () => {
    const oneLeaf = answer([{ id: 'sana', certainty: 'baja', why: '', doubt: 'Es una hoja sola.' }]);
    const male = answer([{ id: 'macho', certainty: 'alta', why: '', proof: 'Racimos de bolitas lisas.' }]);
    for (const a of [two, oneLeaf, male]) {
      const alone: SavedDiagnosis = { ...saved(a), signals: looseSignals({}), cropName: undefined };
      const m = await mount(flow({ cultivations: [], start: { saved: { id: 'd3', userId: 'u1', cultivationId: '', diagnosis: alone } as AIPhotoAnalysis } }));
      for (const id of m.ids()) {
        const card = (await m.card(id!)).cloneNode(true) as HTMLElement;
        card.querySelector('.dia-tarjeta-titulo')?.remove();
        assert(card.textContent!.trim().length > 25, `con ${a.possible[0].id}, la tarjeta «${id}» quedó vacía`);
      }
      assert(/solo la foto/.test((await m.card('datos')).textContent!), 'no dice que miró solo la foto');
      await m.end();
    }
  });

  console.log(`\nResultado "Qué le pasa a tu planta": ${passed} pasadas, ${failed} fallidas`);
  process.exit(failed ? 1 : 0);
}

run();
