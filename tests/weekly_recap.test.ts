/**
 * tests/weekly_recap.test.ts
 *
 * SUITE: "TU SEMANA" (el resumen semanal de Cultiveta IA), la parte del servidor
 *
 *  1. La semana va de domingo a sábado y la app la cambia los domingos justo antes de las 16:20 de Argentina.
 *  2. Quién hizo algo: riego, foto, medición, nota o cosecha. Lo que se anota solo no cuenta.
 *  3. Las fotos de la semana, sin repetir la que se marcó en varios cultivos.
 *  4. Qué fotos se comparan: misma toma, la misma genética y unos días de diferencia.
 *  5. El aviso: habla de las 4:20, dice que el resumen está listo y qué trae.
 *  6. Lo que responde la IA: recortado para la tarjeta; si vino incompleto, no se guarda.
 *  7. Domingo: se prepara desde las 5:00 (solo quien tiene fotos para comparar) y se avisa 16:20, una sola vez.
 *  8. Si la IA falla: se reintenta 3 veces y no frena el aviso.
 *  9. Al abrirla: lo guardado no gasta IA; lo que falta se pide en el momento y descuenta una sola consulta.
 * 10. Seguridad: documentos de otra cuenta ignorados.
 */

import type { Cultivation, PhotoRecord } from '../src/types';
import { closedWeek, hadActivity, pickPhotoPairs, visibleWeek, weekPhotos, weekWaterings, type PhotoComment, type PhotoPair, type WeekRecords } from '../src/utils/weeklyRecap';
import { MemoryRecapStore, WeeklyRecapService, pairPrompt, parseComment, recapMessage } from '../src/server/recap/weeklyRecapService';
import { MemoryPushStore, PushService, type PushSender } from '../src/server/push/pushService';
import { zonedToMs } from '../src/server/devices/tz';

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

const TZ = 'America/Argentina/Buenos_Aires';
/** at('2026-12-20', '16:20'): ese momento en Argentina. */
const at = (date: string, clock: string) => zonedToMs(date.replace(/-/g, ''), clock, TZ);
// El domingo 20 de diciembre de 2026 se cierra la semana del domingo 13 al sábado 19
const SUNDAY = '2026-12-20';
const WEEK = { from: '2026-12-13', to: '2026-12-19' };

const crop = (id: string, extra: Partial<Cultivation> = {}): Cultivation =>
  ({ id, userId: 'u1', name: `Cultivo ${id}`, geneticsName: `Genética ${id}`, type: 'Indoor', currentStage: 'Floración', startDate: '2026-10-01', stageStartDate: '2026-12-01', plantCount: 1, ...extra }) as Cultivation;
const photo = (id: string, cultivationId: string, date: string, extra: Partial<PhotoRecord> = {}): PhotoRecord =>
  ({ id, userId: 'u1', cultivationId, date, url: `https://fotos/${id}`, category: 'planta completa', stage: 'Floración', dayOfCultivation: 1, fileSize: 1000 + Number(id.replace(/\D/g, '')), createdAt: `${date}T12:00:00.000Z`, ...extra }) as PhotoRecord;
const nothing = (): WeekRecords => ({ waterings: [], photos: [], envRecords: [], diaryEntries: [], harvests: [] });

const COMMENT = (plant: string, extra: Partial<PhotoComment> = {}): PhotoComment => ({ plant, title: 'Engordó un montón', detail: 'Los cogollos están más compactos.', alert: false, action: null, ...extra });

/** Dos personas con plantas: ana sacó fotos, beto solo regó, caro no hizo nada y a dani se le regó solo. */
function setup(o: { now?: number; comment?: (pair: PhotoPair) => PhotoComment } = {}) {
  const clock = { t: o.now ?? at(SUNDAY, '05:00') };
  const people: Record<string, { crops: Cultivation[]; photos: PhotoRecord[]; records: Partial<WeekRecords> }> = {
    ana: { crops: [crop('c1')], photos: [photo('p1', 'c1', '2026-12-08'), photo('p2', 'c1', '2026-12-17')], records: { waterings: [{ date: '2026-12-14', observations: '' }, { date: '2026-12-18', observations: '' }] } },
    beto: { crops: [crop('c2')], photos: [], records: { waterings: [{ date: '2026-12-15', observations: '' }] } },
    caro: { crops: [crop('c3')], photos: [photo('p3', 'c3', '2026-11-20')], records: {} },
    dani: { crops: [crop('c4')], photos: [], records: { waterings: [{ date: '2026-12-15', observations: 'Riego automático con bomba (40 s) · Carpa' }], envRecords: [{ date: '2026-12-15', isAutoLogged: true }] } },
    // fotos nuevas, pero ninguna anterior: no hay nada para comparar
    eva: { crops: [crop('c5')], photos: [photo('p5', 'c5', '2026-12-16')], records: {} },
  };
  const asked: string[] = [];
  const sent: Array<{ uid: string; msg: any; opts: any }> = [];
  const pushStore = new MemoryPushStore();
  const sender: PushSender = { send: async (sub, payload, opts) => void sent.push({ uid: sub.endpoint.split('/').pop()!, msg: JSON.parse(payload), opts }) };
  const push = new PushService({ store: pushStore, sender, publicKey: 'BKey', timeZone: TZ, now: () => clock.t });
  const store = new MemoryRecapStore();
  const svc = new WeeklyRecapService({
    store,
    now: () => clock.t,
    loadWeek: async (week) => {
      const out = new Map<string, WeekRecords>();
      for (const [uid, p] of Object.entries(people)) {
        const photos = p.photos.filter((x) => x.date >= week.from && x.date <= week.to);
        if (photos.length || Object.keys(p.records).length) out.set(uid, { ...nothing(), ...p.records, photos });
      }
      return out;
    },
    loadPhotos: async (uid) => ({ cultivations: people[uid]?.crops || [], photos: people[uid]?.photos || [] }),
    comment: async (uid, pair, canUseAi) => {
      if (!(await canUseAi())) throw new Error('Sin consultas');
      asked.push(`${uid}:${pair.id}`);
      return o.comment ? o.comment(pair) : COMMENT(pair.plant);
    },
    notify: (week, message) => push.weeklyRecap(week, message),
  });
  const subscribe = (uid: string) => push.subscribe(uid, { endpoint: `https://fcm.googleapis.com/fcm/send/${uid}`, keys: { p256dh: 'BPk_a', auth: 'au_t' } }, 'Android');
  return { clock, people, asked, sent, push, store, svc, subscribe };
}

async function run() {
  console.log('\n🧪 "Tu semana": el resumen semanal\n');

  await check('1. La semana: de domingo a sábado, y cambia los domingos justo antes de las 16:20', () => {
    equal(closedWeek(at(SUNDAY, '00:00')), WEEK, 'recién empezado el domingo');
    equal(closedWeek(at('2026-12-26', '23:59')), WEEK, 'el sábado siguiente');
    equal(closedWeek(at('2026-12-27', '00:00')).from, '2026-12-20', 'el otro domingo');
    equal(visibleWeek(at(SUNDAY, '16:14')).from, '2026-12-06', 'antes, la anterior');
    equal(visibleWeek(at(SUNDAY, '16:16')), WEEK, 'un celular con el reloj 4 minutos atrasado cuando llega el aviso');
    equal(visibleWeek(at(SUNDAY, '16:20')), WEEK, '16:20 en punto');
    equal(visibleWeek(at('2026-12-22', '09:00')), WEEK, 'el martes');
    // 21:30 del sábado en Argentina ya es domingo en Londres: manda la hora de Argentina
    equal(closedWeek(Date.parse('2026-12-20T00:30:00Z')).to, '2026-12-12', 'sábado a la noche');
    // fin de año: la semana cruza de un año al otro
    equal(closedWeek(at('2027-01-03', '10:00')), { from: '2026-12-27', to: '2027-01-02' }, 'fin de año');
  });

  await check('2. Quién hizo algo esa semana', () => {
    const did = (r: Partial<WeekRecords>) => hadActivity({ ...nothing(), ...r }, WEEK);
    assert(!did({}), 'nada');
    assert(did({ waterings: [{ date: '2026-12-13', observations: '' }] }), 'un riego el domingo');
    assert(did({ waterings: [{ date: '2026-12-19', kind: 'tanque' }] }), 'un control del tanque el sábado');
    assert(did({ photos: [{ id: 'p', date: '2026-12-16' }] }), 'una foto');
    assert(did({ envRecords: [{ date: '2026-12-16' }] }), 'una medición a mano');
    assert(did({ diaryEntries: [{ date: '2026-12-16' }] }), 'una nota');
    assert(did({ harvests: [{ harvestDate: '2026-12-16' }] }), 'una cosecha');
    assert(!did({ waterings: [{ date: '2026-12-12', observations: '' }, { date: '2026-12-20', observations: '' }] }), 'antes o después de la semana');
    assert(!did({ waterings: [{ date: '2026-12-16', observations: 'Riego automático con bomba (30 s)' }] }), 'la bomba sola');
    assert(!did({ envRecords: [{ date: '2026-12-16', isAutoLogged: true }] }), 'el clima de internet');
  });

  await check('3. Las fotos y los riegos de la semana', () => {
    const same = { fileSize: 5555 };
    const list = weekPhotos([photo('p9', 'c1', '2026-12-18'), photo('p1', 'c1', '2026-12-14', same), photo('p2', 'c2', '2026-12-14', same), photo('p3', 'c1', '2026-12-10')], WEEK);
    equal(list.map((p) => p.id), ['p1', 'p9'], 'la misma foto en dos cultivos cuenta una vez, ordenadas');
    const waterings = [{ date: '2026-12-14' }, { date: '2026-12-15', kind: 'tanque' as const }, { date: '2026-12-01' }];
    equal([weekWaterings(waterings, WEEK).length, weekWaterings(waterings, WEEK, true).length], [1, 1], 'riegos y tanque aparte');
  });

  await check('4. Qué fotos se comparan', () => {
    const pairs = (crops: Cultivation[], photos: PhotoRecord[]) => pickPhotoPairs(crops, photos, WEEK);
    equal(pairs([crop('c1')], [photo('p1', 'c1', '2026-12-17')]), [], 'sin una anterior no hay nada para comparar');
    equal(pairs([crop('c1')], [photo('p1', 'c1', '2026-12-01'), photo('p2', 'c1', '2026-12-08')]), [], 'sin una de esta semana tampoco');

    const one = pairs([crop('c1')], [
      photo('p1', 'c1', '2026-11-01'),
      photo('p2', 'c1', '2026-12-10'),
      photo('p3', 'c1', '2026-12-16'),
      photo('p4', 'c1', '2026-12-10', { category: 'flor' }),
      photo('p5', 'c1', '2026-12-17'),
    ]);
    equal(one.map((p) => [p.id, p.plant, p.days]), [['p2_p5', 'Genética c1', 7]], 'planta con planta, unos días antes');

    const flower = pairs([crop('c1')], [photo('p1', 'c1', '2026-12-11'), photo('p2', 'c1', '2026-11-25', { category: 'flor' }), photo('p3', 'c1', '2026-12-18', { category: 'flor' })]);
    equal(flower[0].id, 'p2_p3', 'flor con flor aunque sea más vieja');

    // un cultivo con dos genéticas: cada una con su foto
    const two = crop('c1', { geneticsList: [{ name: 'Choco OG' }, { name: 'Skunk' }] as any });
    const byGenetic = pairs([two], [
      photo('p1', 'c1', '2026-12-09', { geneticIndexes: [0] }),
      photo('p2', 'c1', '2026-12-16', { geneticIndexes: [0] }),
      photo('p3', 'c1', '2026-12-09', { geneticIndexes: [1] }),
      photo('p4', 'c1', '2026-12-16', { geneticIndexes: [1] }),
    ]);
    equal(byGenetic.map((p) => [p.plant, p.id]).sort(), [['Choco OG', 'p1_p2'], ['Skunk', 'p3_p4']], 'una por genética');
    const group = pairs([two], [photo('p1', 'c1', '2026-12-09'), photo('p2', 'c1', '2026-12-16')]);
    equal(group.map((p) => p.plant), ['Cultivo c1'], 'si salen las dos, lleva el nombre del cultivo y va una sola vez');

    // la misma foto de toda la carpa, marcada en dos cultivos
    const before = { fileSize: 700 };
    const after = { fileSize: 800 };
    const tent = pairs([crop('c1'), crop('c2')], [photo('p1', 'c1', '2026-12-09', before), photo('p2', 'c2', '2026-12-09', before), photo('p3', 'c1', '2026-12-16', after), photo('p4', 'c2', '2026-12-16', after)]);
    equal(tent.map((p) => p.plant), ['Tus plantas'], 'una sola comparación para toda la carpa');

    const many = Array.from({ length: 9 }, (_, i) => crop(`c${i}`));
    const shots = many.flatMap((c, i) => [photo(`p${i * 2}`, c.id, '2026-12-09'), photo(`p${i * 2 + 1}`, c.id, '2026-12-16'), photo(`p${i + 50}`, c.id, '2026-12-16')]);
    equal(pairs(many, shots).length, 6, 'como mucho 6');
    // la app y el servidor reciben las listas en otro orden: tienen que elegir lo mismo
    equal(pairs([...many].reverse(), [...shots].reverse()).map((p) => p.id), pairs(many, shots).map((p) => p.id), 'el mismo par en cualquier orden');
    equal(pairs([crop('c2'), crop('c1')], [photo('p4', 'c2', '2026-12-16', after), photo('p3', 'c1', '2026-12-16', after), photo('p2', 'c2', '2026-12-09', before), photo('p1', 'c1', '2026-12-09', before)])[0].id, tent[0].id, 'también con la foto de toda la carpa');
    assert(pairPrompt(one[0]).includes('Genética c1') && pairPrompt(one[0]).includes('Pasaron 7 días'), 'la IA sabe qué mira y cuánto pasó');
  });

  await check('5. El aviso: las 4:20, que está listo y qué trae', () => {
    const records = { ...nothing(), waterings: [{ date: '2026-12-14', observations: '' }, { date: '2026-12-16', observations: '' }], photos: [{ id: 'p1', date: '2026-12-16' }] };
    const msg = recapMessage(records, [COMMENT('Choco OG')], WEEK)!;
    assert(msg.title.includes('4:20') && msg.body === 'Tu resumen semanal está listo: 2 riegos, 1 foto y cómo cambió Choco OG.', JSON.stringify(msg));
    assert(msg.url === '/ia/semana' && msg.tag === 'semana', 'abre las tarjetas');
    equal([msg.late?.after, msg.late?.title.includes('4:20')], [at(SUNDAY, '16:35'), true], 'si llega tarde, otro título');
    const alert = recapMessage(records, [COMMENT('Choco OG'), COMMENT('Skunk', { alert: true })], WEEK)!;
    assert(alert.body.endsWith('y cómo cambiaron tus plantas. Ojo con Skunk: hay algo para mirar.'), alert.body);
    assert(recapMessage({ ...nothing(), diaryEntries: [{ date: '2026-12-16' }] }, [], WEEK)!.body === 'Tu resumen semanal está listo.', 'solo una nota');
    assert(recapMessage(nothing(), [], WEEK) === null && recapMessage(undefined, [], WEEK) === null, 'sin actividad no hay aviso');
    const titles = new Set(Array.from({ length: 5 }, (_, i) => new Date(Date.UTC(2026, 11, 13 + i * 7)).toISOString().slice(0, 10)).map((from) => recapMessage({ ...nothing(), diaryEntries: [{ date: from }] }, [], { from, to: from })!.title));
    assert(titles.size === 5 && [...titles].every((t) => t.includes('4:20') && t.length <= 45), `uno distinto cada semana: ${[...titles]}`);
  });

  await check('6. Lo que responde la IA', () => {
    const ok = parseComment(JSON.stringify({ titulo: ' Pegó el\n estirón ', detalle: 'Creció bastante.', ojo: false, accion: null }), 'Skunk');
    equal(ok, { plant: 'Skunk', title: 'Pegó el estirón', detail: 'Creció bastante.', alert: false, action: null });
    const long = parseComment(JSON.stringify([{ titulo: 'palabra '.repeat(20), detalle: 'palabra '.repeat(60), ojo: true, accion: 'Revisar '.repeat(20) }]), 'Skunk');
    assert(long.title.length <= 40 && long.detail.length <= 170 && long.action!.length <= 60 && long.title.endsWith('palabra…') && long.alert, JSON.stringify(long));
    for (const bad of ['', 'no es json', '{}', '{"titulo":"Hola"}']) {
      let threw = false;
      try {
        parseComment(bad, 'Skunk');
      } catch {
        threw = true;
      }
      assert(threw, `tiene que fallar: ${bad}`);
    }
    assert(parseComment('{"titulo":"a","detalle":"b","ojo":"no"}', 'x').alert === false, 'ojo solo si es true');
  });

  await check('7. El domingo: se prepara desde las 5:00 y avisa a las 16:20, una sola vez', async () => {
    const t = setup({ now: at('2026-12-19', '16:20') });
    for (const uid of ['ana', 'beto', 'caro', 'dani', 'eva']) await t.subscribe(uid);
    equal(await t.svc.tick(), {}, 'el sábado no hace nada');
    t.clock.t = at(SUNDAY, '04:55');
    equal(await t.svc.tick(), {}, 'antes de las 5:00 tampoco');
    t.clock.t = at(SUNDAY, '05:00');
    await t.svc.tick();
    equal(t.asked, ['ana:p1_p2'], 'la IA mira solo las fotos que tienen con qué compararse');
    equal((await t.store.getRecap('ana', WEEK.from))?.comments.p1_p2.title, 'Engordó un montón', 'queda guardado');
    t.clock.t = at(SUNDAY, '16:15');
    await t.svc.tick();
    equal([t.asked.length, t.sent.length], [1, 0], 'no repite la IA ni avisa antes de hora');

    t.clock.t = at(SUNDAY, '16:20');
    equal((await t.svc.tick()).sent, 3, 'a los tres que hicieron algo');
    equal(t.sent.map((s) => s.uid).sort(), ['ana', 'beto', 'eva'], 'ni a quien no hizo nada ni al del riego automático');
    const ana = t.sent.find((s) => s.uid === 'ana')!;
    equal(ana.msg.body, 'Tu resumen semanal está listo: 2 riegos, 1 foto y cómo cambió Genética c1.');
    equal([ana.opts.topic, ana.opts.urgency, ana.opts.ttlSeconds], ['semana', 'high', 86400], 'llega aunque el celular duerma, y lo espera un día');
    t.clock.t = at(SUNDAY, '16:25');
    await t.svc.tick();
    equal(t.sent.length, 3, 'una sola vez');

    // con el aviso apagado no llega; si el control no corrió 16:20, sale en las 2 horas siguientes y después ya no
    const off = setup({ now: at(SUNDAY, '18:15') });
    await off.subscribe('ana');
    await off.subscribe('beto');
    equal((await off.push.saveSettings('beto', { semana: false })).semana, false, 'se puede apagar');
    equal((await off.svc.tick()).sent, 1, 'atrasado, solo a quien lo tiene prendido');
    const late = setup({ now: at(SUNDAY, '18:20') });
    await late.subscribe('ana');
    await late.svc.tick();
    equal([late.sent.length, late.asked.length], [0, 1], 'pasadas 2 horas no avisa, pero igual lo prepara');
  });

  await check('8. Si la IA falla: reintenta y no frena el aviso', async () => {
    const warn = console.warn;
    console.warn = () => {};
    try {
      let tries = 0;
      const t = setup({ comment: () => { tries++; throw new Error('503'); } });
      await t.subscribe('ana');
      for (let i = 0; i < 6; i++) {
        t.clock.t = at(SUNDAY, `05:${String(i * 5).padStart(2, '0')}`);
        await t.svc.tick();
      }
      equal(tries, 3, 'como mucho 3 intentos');
      equal(t.store.runs.get(WEEK.from)!.pending, [], 'no queda nadie esperando');
      t.clock.t = at(SUNDAY, '16:20');
      await t.svc.tick();
      equal(t.sent[0]?.msg.body, 'Tu resumen semanal está listo: 2 riegos y 1 foto.', 'avisa igual, sin prometer la comparación');
    } finally {
      console.warn = warn;
    }
  });

  await check('9. Al abrirla: lo guardado no gasta IA y lo que falta se pide una sola vez', async () => {
    const t = setup({ now: at(SUNDAY, '05:00') });
    await t.svc.tick();
    let quota = 0;
    const use = async () => (quota++, true);
    t.clock.t = at(SUNDAY, '17:00');
    const ready = await t.svc.comments('ana', ['p1_p2'], use);
    equal([ready.week, ready.comments.p1_p2.title, quota, t.asked.length], [WEEK.from, 'Engordó un montón', 0, 1], 'ya estaba: ni IA ni consulta del día');
    equal([(await t.svc.comments('beto', [], use)).comments, quota], [{}, 0], 'sin fotos para comparar no se usa la IA');

    // dos plantas nuevas sin preparar, y dos toques seguidos
    t.people.ana.crops.push(crop('c6'), crop('c7'));
    t.people.ana.photos.push(photo('p10', 'c6', '2026-12-09'), photo('p11', 'c6', '2026-12-18'), photo('p12', 'c7', '2026-12-09'), photo('p13', 'c7', '2026-12-18'));
    const wanted = ['p1_p2', 'p10_p11', 'p12_p13'];
    const [a, b] = await Promise.all([t.svc.comments('ana', wanted, use), t.svc.comments('ana', wanted, use)]);
    equal([Object.keys(a.comments).sort(), Object.keys(b.comments).length], [[...wanted].sort(), 3], 'llegan los que faltaban');
    equal([t.asked.length, quota], [3, 1], 'solo los nuevos, y una consulta del día por los dos');

    // sin consultas disponibles: devuelve lo que hay
    const warn = console.warn;
    console.warn = () => {};
    const no = setup({ now: at(SUNDAY, '17:00') });
    equal((await no.svc.comments('ana', ['p1_p2'], async () => false)).comments, {}, 'sin cupo no hay comentario');
    console.warn = warn;
    equal(no.asked, [], 'y no se usa la IA');
  });

  await check('10. Seguridad: documentos de otra cuenta ignorados', async () => {
    const t = setup({ now: at(SUNDAY, '05:00') });
    t.store.recaps.set(`ana_${WEEK.from}`, { userId: 'otra', week: WEEK.from, comments: { p1_p2: COMMENT('Trucho') }, updatedAt: '' });
    await t.svc.tick();
    equal((await t.store.getRecap('ana', WEEK.from))?.comments.p1_p2.plant, 'Genética c1', 'se pisa con el de verdad');
  });

  console.log(`\nResultado "Tu semana": ${passed} pasadas, ${failed} fallidas\n`);
  if (failed) process.exit(1);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
