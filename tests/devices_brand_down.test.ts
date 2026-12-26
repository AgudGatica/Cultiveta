/**
 * tests/devices_brand_down.test.ts
 *
 * SUITE: UNA MARCA DE EQUIPOS QUE DEJA DE RESPONDER (el caso típico: vence la prueba gratis de IoT Core de Tuya).
 *
 * Servidor (con las nubes de prueba):
 * 1. Los errores de Tuya, en castellano y según su tabla oficial de códigos.
 * 2. Con la prueba vencida, el horario nuevo queda guardado y se dice qué pasó y que no le llegó (pending); al
 *    volver, se carga solo.
 * 3. A la media hora sin poder leer, lo que se sabe del equipo es viejo (stale) y va el motivo; se pide una
 *    sola vez por equipo. Si otra revisión tiene el turno, no se da por caída una marca que no falló.
 * 4. La lista de equipos se contesta igual, con el error de la marca y la última vez que se la pudo leer.
 * 5. Un solo aviso al celular, que dice que Smart Life dejó de responder. Desconectar anda igual.
 * Pantallas (contra el mismo servidor de prueba):
 * 6. Hace cuánto, qué día y qué sigue haciendo solo cada equipo.
 * 7. Equipos: no se queda en «Leyendo…» ni dice que no hay nada conectado; dice desde cuándo, por qué, cómo se
 *    renueva y qué sigue haciendo cada enchufe. «Volver a probar» avisa cómo quedó.
 * 8. Equipos: sin conexión con el servidor se puede volver a probar; una marca caída no tapa a la otra, y sin
 *    prueba vencida no van los pasos para renovarla. Buscar y desconectar dicen que no responde.
 * 9. Tarjeta de luz: SIN RESPUESTA, desde cuándo, qué sigue haciendo el enchufe y qué falta cargarle.
 * 10. Ambiente: el sensor que no responde no pasa por una medición de ahora y se puede anotar a mano.
 * 11. Cultivo: bomba, clima, sonda y ambiente dicen que no responden.
 * 12. Inicio: avisa si no responde una marca entera (no si es un equipo solo), dice qué luz sigue con el horario
 *     de antes y lleva a Equipos. La tarjeta del ambiente no dice prendida ni apagada si no se sabe.
 * 13. Pasar a una etapa sin luz: avisa que el enchufe sigue como estaba.
 */

import './helpers/setupDom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeviceService, MemoryDeviceStore } from '../src/server/devices/deviceService';
import { tuyaFriendlyError } from '../src/server/devices/tuyaClient';
import { zonedToMs } from '../src/server/devices/tz';
import { MemoryPushStore, PushService, type PushSender, type StoredSubscription } from '../src/server/push/pushService';
import { devicesService, downBrands } from '../src/services/devicesService';
import { indoorService } from '../src/services/indoorService';
import { TUYA_EXPIRED, isTuyaExpired, whileDown } from '../src/utils/deviceProblems';
import { agoText, dayTimeText } from '../src/utils/timeText';
import { DevicesView } from '../src/components/devices/DevicesView';
import { DevicesDownBanner } from '../src/components/devices/DevicesDownBanner';
import { LightCycleCard } from '../src/components/cultivations/LightCycleCard';
import { CropDevicesCard } from '../src/components/cultivations/CropDevicesCard';
import { CultivationDetailView } from '../src/components/cultivations/CultivationDetailView';
import { LightOffNote } from '../src/components/cultivations/timeline/LightOffNote';
import { AmbientCard } from '../src/components/indoors/AmbientCard';
import { AmbientDetailView } from '../src/components/indoors/AmbientDetailView';
import type { Cultivation, Indoor } from '../src/types';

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
function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

const TZ = 'America/Argentina/Buenos_Aires';
const ar = (date: string, clock: string) => zonedToMs(date, clock, TZ);
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
/** Lo que contesta Tuya con la prueba de IoT Core vencida. */
const EXPIRED = { code: 28841002, msg: 'No permissions. Your subscription to cloud development plan has expired.' };
const light18 = { lightHours: 18, darkHours: 6, anchorMs: ar('20261024', '18:00'), timeZone: TZ };
const off = { lightHours: 0, darkHours: 24, anchorMs: ar('20261024', '00:00'), timeZone: TZ };

function setup(start: number) {
  const now = { t: start };
  const problems: string[] = [];
  const svc = new DeviceService({ store: new MemoryDeviceStore(), now: () => now.t, onProblem: (_uid, text) => void problems.push(text) });
  return { now, svc, problems, mock: () => svc.mockOf('u1')! as any };
}
/** Programaciones activas de Cultiveta en el toma 1, como "18:00+ 12:00-". */
const loadedIn = (mock: any) =>
  (mock.timers.mockstrip01 || [])
    .filter((c: any) => c.category.category === 'category_switch_1')
    .flatMap((c: any) => c.groups)
    .flatMap((g: any) => g.timers.filter((t: any) => t.status === 1).map((t: any) => `${t.time}${t.functions[0].value ? '+' : '-'}`))
    .sort()
    .join(' ');

/** Las pantallas hablan con ese servidor de prueba (wait: lo que tarda en contestar la lista de equipos). */
function serve(svc: DeviceService, broken?: () => boolean, wait?: Promise<void>) {
  const real = globalThis.fetch;
  (globalThis as any).fetch = async (url: string, init: any = {}) => {
    const path = String(url).replace(/^https?:\/\/[^/]+/, '');
    const method = init.method || 'GET';
    const answer = async () => {
      if (broken?.()) throw new Error('No hay conexión con el servidor de Cultiveta.');
      if (path === '/api/devices/status') return svc.status('u1');
      if (path === '/api/devices/overview') return svc.overview('u1');
      if (path === '/api/devices') {
        await wait;
        return svc.devicesWithErrors('u1');
      }
      if (path === '/api/devices/tuya' && method === 'DELETE') return svc.disconnectTuya('u1');
      return {};
    };
    try {
      const body = (await answer()) ?? {};
      return { ok: true, status: 200, json: async () => JSON.parse(JSON.stringify(body)) };
    } catch (e: any) {
      return { ok: false, status: 502, json: async () => ({ error: e.message }) };
    }
  };
  return () => {
    (globalThis as any).fetch = real;
    devicesService.reset();
  };
}

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
async function mount(element: React.ReactElement) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => root.render(element));
  return { container, unmount: async () => { await act(async () => root.unmount()); container.remove(); } };
}
const flush = async () => {
  for (let i = 0; i < 6; i++) await act(async () => new Promise((r) => setTimeout(r, 0)));
};
const text = (root: ParentNode, sel: string) => (root.querySelector(sel)?.textContent || '').trim();
const click = async (el: Element | null | undefined) => {
  assert(el, 'no está el botón');
  await act(async () => (el as HTMLElement).click());
  await flush();
};

class FakeSender implements PushSender {
  sent: any[] = [];
  async send(_sub: StoredSubscription, payload: string) {
    this.sent.push(JSON.parse(payload));
  }
}

const binding = (extra: any) => ({ id: 'b1', deviceId: 'd1', deviceName: 'Zapatilla', code: 'switch_1', label: 'Toma 1', cultivationId: 'in1', cultivationName: 'Carpa 120', role: 'light', vendor: 'tuya', online: true, on: true, sensors: null, readAt: null, loaded: null, ...extra }) as any;
const crop = (id: string, extra: Partial<Cultivation> = {}): Cultivation =>
  ({
    id, userId: 'u1', name: id, startDate: '2026-08-01', type: 'Indoor', plantCount: 1, currentStage: 'Floración', stageStartDate: '2026-09-01',
    substrate: { type: 'Turba', potVolumeLiters: 11, potType: 'Geotextil' }, lighting: { type: 'LED', photoperiodHoursLight: 12, photoperiodHoursDark: 12, lightsOnTime: '08:00' },
    status: 'ESTABLE', createdAt: '2026-08-01T00:00:00Z', updatedAt: '2026-08-01T00:00:00Z', ...extra,
  }) as Cultivation;
const carpa: Indoor = {
  id: 'in1', userId: 'u1', name: 'Carpa 120', environment: 'indoor', kind: 'carpa',
  lighting: { type: 'LED', usedWatts: 480, photoperiodHoursLight: 12, photoperiodHoursDark: 12, lightsOnTime: '08:00' }, createdAt: '2026-08-01T00:00:00Z', updatedAt: '2026-08-01T00:00:00Z',
};

async function run() {
  console.log('\n================================================================');
  console.log('   UNA MARCA DE EQUIPOS QUE DEJA DE RESPONDER');
  console.log('================================================================\n');

  await check('1. Los errores de Tuya, en castellano y según su tabla de códigos', () => {
    assert(tuyaFriendlyError(28841002, EXPIRED.msg) === TUYA_EXPIRED && tuyaFriendlyError('28841102') === TUYA_EXPIRED, 'prueba vencida');
    for (const msg of ['IoT Core service subscription has expired.', 'Your subscription to cloud development plan has expired']) assert(tuyaFriendlyError(99999999, msg) === TUYA_EXPIRED, `por el texto, aunque el código sea otro: ${msg}`);
    assert(isTuyaExpired(`Smart Life: ${TUYA_EXPIRED}`) && isTuyaExpired(EXPIRED.msg) && !isTuyaExpired('token has expired') && !isTuyaExpired(null), 'cómo se reconoce');
    for (const [code, re] of [[28841004, /cupo gratis/], [28841104, /cupo gratis/], [28841105, /falta el permiso/], [28841101, /falta el servicio gratis/], [28841003, /pago pendiente/], [28841107, /error 28841107: raro/]] as const) {
      const m = tuyaFriendlyError(code, 'raro');
      assert(re.test(m) && !/venci/i.test(m), `${code}: ${m}`);
    }
    assert(!/iot\.tuya\.com.*venci|renov/i.test(tuyaFriendlyError(1004)), 'los demás, como siempre');
  });

  await check('2. Con la prueba vencida el horario nuevo queda guardado y al volver se carga solo', async () => {
    const { now, svc, mock } = setup(ar('20261024', '19:00'));
    await svc.connectTuya('u1', { mock: true });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: light18 });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_3', role: 'climate', cultivationId: 'c1', climateRole: 'exhaust', rule: { mode: 'follow_inverted' } });
    assert(loadedIn(mock()) === '12:00- 18:00+', `cargado: ${loadedIn(mock())}`);
    mock().state.down = EXPIRED;
    now.t += 5 * MIN;
    const pending = async () => (await svc.overview('u1')).bindings.map((x: any) => x.loaded?.pending).join(' ');
    assert((await pending()) === 'false false', `sin cambios no le falta nada: ${await pending()}`);
    assert((await svc.setSchedule('u1', 'c1', { ...light18, lightHours: 12, darkHours: 12 })).changed && (await pending()) === 'true true', `otro horario (y lo que sigue a la luz): ${await pending()}`);
    await svc.setSchedule('u1', 'c1', light18);
    assert((await pending()) === 'false false', `si se deja como estaba: ${await pending()}`);
    assert((await svc.setSchedule('u1', 'c1', off)).changed, 'se guarda igual');
    const b = (await svc.overview('u1')).bindings[0];
    assert(b.schedule?.lightHours === 0 && b.loaded?.error === TUYA_EXPIRED && b.loaded.daily?.on === '18:00' && b.loaded.daily.off === '12:00' && b.loaded.pending === true, JSON.stringify(b.loaded));
    assert(loadedIn(mock()) === '12:00- 18:00+', 'el enchufe sigue con lo de antes');
    for (let i = 0; i < 3; i++) {
      now.t += 5 * MIN;
      await svc.tick('u1');
    }
    mock().state.down = null;
    now.t += 5 * MIN;
    await svc.tick('u1');
    const back = (await svc.overview('u1')).bindings[0];
    assert(loadedIn(mock()) === '' && back.on === false && !back.loaded?.error, `${loadedIn(mock())} ${JSON.stringify(back.loaded)}`);
    // un toma que nunca llegó a tener horario también dice que falló
    mock().state.down = EXPIRED;
    const fresh = setup(ar('20261024', '19:00'));
    await fresh.svc.connectTuya('u1', { mock: true });
    await fresh.svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: null });
    fresh.mock().state.down = EXPIRED;
    await fresh.svc.setSchedule('u1', 'c1', light18);
    const never = (await fresh.svc.overview('u1')).bindings[0];
    assert(never.loaded?.mode === 'none' && never.loaded.error === TUYA_EXPIRED && never.loaded.pending === true, JSON.stringify(never.loaded));
  });

  await check('3. A la media hora sin poder leer es viejo, con el motivo y pidiendo una vez por equipo', async () => {
    const { now, svc, mock } = setup(ar('20261024', '19:00'));
    await svc.connectTuya('u1', { mock: true });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: light18 });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_2', role: 'light', cultivationId: 'c2', schedule: light18 });
    await svc.bind('u1', { deviceId: 'mockth01', code: 'sensor', role: 'sensor_th', cultivationId: 'c1' });
    const ok = (await svc.overview('u1')).bindings;
    assert(ok.every((b: any) => b.stale === false && b.readError === null), JSON.stringify(ok.map((b: any) => [b.stale, b.readError])));
    const readAt = ok[0].readAt;
    mock().state.down = EXPIRED;
    now.t += 10 * MIN;
    assert((await svc.overview('u1')).bindings.every((b: any) => !b.stale), 'a los 10 minutos todavía vale lo último');
    now.t += 21 * MIN;
    const calls = mock().state.calls.length;
    const old = (await svc.overview('u1')).bindings;
    assert(old.every((b: any) => b.stale === true && b.readError === TUYA_EXPIRED) && old[0].readAt === readAt, JSON.stringify(old.map((b: any) => [b.stale, b.readError])));
    assert(mock().state.calls.length - calls <= 4, `una vez por equipo, no por toma: ${mock().state.calls.length - calls}`);
    mock().state.down = null;
    now.t += 2 * MIN;
    assert((await svc.overview('u1')).bindings.every((b: any) => !b.stale && b.readError === null), 'al volver');
    // con el turno tomado no se prueba leer: vieja sin fallas no es "no responde"; si la última revisión falló, sí
    const store = (svc as any).store as MemoryDeviceStore;
    const busy = async () => {
      await store.acquire('u1', 'otra', now.t, 3 * MIN);
      const list = (await svc.overview('u1')).bindings.map((b: any) => b.stale);
      await store.release('u1', 'otra');
      return list.join(' ');
    };
    now.t += 60 * MIN;
    assert((await busy()) === 'false false false', `sin fallas: ${await busy()}`);
    mock().state.down = EXPIRED;
    await svc.tick('u1');
    assert((await busy()) === 'true true true', `si venía fallando: ${await busy()}`);
  });

  await check('4. La lista se contesta igual, con el error de la marca y la última lectura', async () => {
    const { now, svc, mock } = setup(ar('20261024', '19:00'));
    await svc.connectTuya('u1', { mock: true });
    const all = await svc.devicesWithErrors('u1');
    assert(all.devices.length > 0 && !Object.keys(all.errors).length && !Object.keys(all.lastReadAt).length, 'sin fallas');
    const read = now.t;
    mock().state.down = EXPIRED;
    now.t += 30 * DAY;
    const down = await svc.devicesWithErrors('u1');
    assert(down.devices.length === 0 && down.errors.tuya === `Smart Life: ${TUYA_EXPIRED}` && down.lastReadAt.tuya === read, JSON.stringify(down));
    // con otra marca conectada, esa se ve igual
    await svc.connectShelly('u1', { mock: true });
    const both = await svc.devicesWithErrors('u1');
    assert(both.devices.length > 0 && both.devices.every((d: any) => d.vendor === 'shelly') && both.errors.tuya && !both.errors.shelly, JSON.stringify(both.errors));
  });

  await check('5. Un solo aviso al celular y desconectar anda igual', async () => {
    const { now, svc, mock, problems } = setup(ar('20261024', '19:00'));
    await svc.connectTuya('u1', { mock: true });
    await svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'c1', schedule: light18 });
    mock().state.down = EXPIRED;
    for (let i = 0; i < 24; i++) {
      now.t += 5 * MIN;
      await svc.tick('u1');
    }
    assert(problems.length === 1 && problems[0] === TUYA_EXPIRED, JSON.stringify(problems));
    const sender = new FakeSender();
    const push = new PushService({ store: new MemoryPushStore(), sender, publicKey: 'BPublicKey', timeZone: TZ, now: () => now.t });
    await push.subscribe('u1', { endpoint: 'https://fcm.googleapis.com/fcm/send/abc1', keys: { p256dh: 'BPk1aaaa_bbb-ccc', auth: 'au1th_x-y' } } as any);
    await push.deviceProblem('u1', problems[0]);
    await push.deviceProblem('u1', 'El equipo no está conectado.');
    assert(sender.sent[0].title === 'Smart Life dejó de responder' && sender.sent[0].body === TUYA_EXPIRED && sender.sent[0].url === '/equipos' && sender.sent[1].title === 'Equipos: algo no funcionó', JSON.stringify(sender.sent));
    await svc.disconnectTuya('u1');
    const st = await svc.status('u1');
    assert(!st.tuya.connected && (await svc.overview('u1')).bindings.length === 0, 'desconectado');
  });

  await check('6. Hace cuánto, qué día y qué sigue haciendo solo cada equipo', () => {
    const now = new Date(2026, 11, 25, 18, 30).getTime();
    assert([0, 12 * MIN, 5 * HOUR, 47 * HOUR, 48 * HOUR, 30 * DAY].map((x) => agoText(now - x, now)).join('|') === 'recién|hace 12 min|hace 5 h|hace 47 h|hace 2 días|hace 30 días', 'hace cuánto');
    assert(dayTimeText(now - 5 * MIN, now) === 'hoy a las 18:25' && dayTimeText(new Date(2026, 11, 24, 9, 5).getTime(), now) === 'ayer a las 09:05' && dayTimeText(new Date(2026, 10, 25, 18, 25).getTime(), now) === 'el 25 de noviembre a las 18:25', dayTimeText(new Date(2026, 10, 25, 18, 25).getTime(), now));
    const does = (x: any) => whileDown(binding(x), now);
    assert(/prende a las 00:00 y apaga a las 12:00, todos los días/.test(does({ loaded: { mode: 'daily', until: null, daily: { on: '00:00', off: '12:00' }, error: null } })), 'diario');
    assert(/hasta el 28 de diciembre a las 18:30/.test(does({ loaded: { mode: 'once', until: now + 3 * DAY, daily: null, error: null } })), does({ loaded: { mode: 'once', until: now + 3 * DAY, daily: null, error: null } }));
    assert(/quedó como estaba/.test(does({ loaded: { mode: 'once', until: now - 3 * DAY, daily: null, error: null } })), 'lo cargado ya se terminó');
    assert(/ciclo que tiene guardado/.test(does({ vendor: 'ewelink', loaded: { mode: 'loop', until: null, daily: null, error: null } })), 'bucle');
    assert(/Shelly no guarda horarios/.test(does({ vendor: 'shelly', loaded: { mode: 'server', until: null, daily: null, error: null } })), 'Shelly');
    assert(/No tiene un horario cargado/.test(does({})), 'sin horario');
    assert(/No está regando sola/.test(does({ role: 'pump', auto: { mode: 'light' } })) && !/regando sola/.test(does({ role: 'pump', auto: { mode: 'off' } })), 'bomba');
    assert(/no puede leer/.test(does({ role: 'sensor_th' })), 'sensor');
  });

  // los relojes de las pantallas son los de verdad: el corte fue hace 30 días
  const cut = Date.now() - 30 * DAY;
  /** Conectado hasta hace 30 días y desde entonces sin respuesta, con la luz cambiada a 0 horas en el medio. */
  const outage = async (extra?: (e: ReturnType<typeof setup>) => Promise<void>) => {
    const e = setup(cut - HOUR);
    await e.svc.connectTuya('u1', { mock: true });
    await e.svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_1', role: 'light', cultivationId: 'in1', cultivationName: 'Carpa 120', targetKind: 'indoor', schedule: light18 });
    await extra?.(e);
    e.now.t = cut;
    await e.svc.devicesWithErrors('u1');
    e.mock().state.down = EXPIRED;
    e.now.t = Date.now();
    await e.svc.setSchedule('u1', 'in1', off);
    return e;
  };

  await check('7. Equipos: dice desde cuándo, por qué, cómo se renueva y qué sigue haciendo cada enchufe', async () => {
    const e = await outage();
    let answer = () => {};
    const stop = serve(e.svc, undefined, new Promise((r) => (answer = r)));
    try {
      const toasts: string[] = [];
      await devicesService.refreshOverview();
      const m = await mount(React.createElement(DevicesView, { showToast: (t: string) => void toasts.push(t) }));
      const c = m.container;
      assert(text(c, '#devices-summary') === 'Leyendo tus equipos…' && !c.querySelector('#devices-shop'), `mientras lee: ${text(c, '#devices-summary')}`);
      answer();
      await flush();
      const all = c.textContent || '';
      assert(!/Leyendo tus equipos/.test(all) && !/no conectaste ningún equipo/.test(all) && !/No aparece ningún equipo/.test(all) && !c.querySelector('#devices-shop'), 'no se queda leyendo ni dice que no hay nada');
      assert(/Smart Life está conectado, pero ahora no responde/.test(text(c, '#devices-summary')), text(c, '#devices-summary'));
      const box = c.querySelector('#device-down-tuya')!;
      assert(box && text(box, 'h2') === 'Smart Life no responde' && text(box, '.device-down-since').includes(`desde ${dayTimeText(cut, Date.now())} (hace 30 días)`), text(box, '.device-down-since'));
      assert(text(box, '.device-down-why') === TUYA_EXPIRED, text(box, '.device-down-why'));
      const links = [...box.querySelectorAll('.device-down-steps a')] as HTMLAnchorElement[];
      assert(/Extend Trial Period/.test(text(box, '.device-down-steps')) && links.length === 2 && links[0].href === 'https://iot.tuya.com/' && links[1].href.startsWith('https://support.tuya.com/') && links.every((a) => a.target === '_blank' && a.rel.includes('noopener')), 'pasos y enlaces');
      assert(/^Luz de Carpa 120/.test(text(box, '.device-down-item')) && /prende a las 18:00 y apaga a las 12:00/.test(text(box, '.device-down-item')), text(box, '.device-down-item'));
      assert(text(box, '.device-down-pending') === 'En Cultiveta la luz quedó siempre apagada, pero al enchufe no le llegó: apagalo desde la app Smart Life.', text(box, '.device-down-pending'));
      assert(/No responde/.test(text(c, '#device-connected-tuya')) && !/Conectado/.test(text(c, '#device-connected-tuya')) && /no responde/.test(text(c, '#device-brand-tuya')), 'la marca no figura en verde');
      // volver a probar: sigue igual, y después vuelve
      await click(c.querySelector('#tuya-retry'));
      assert(toasts.at(-1) === 'Smart Life sigue sin responder.' && c.querySelector('#device-down-tuya'), toasts.join(' | '));
      e.mock().state.down = null;
      e.now.t = Date.now() + 2 * MIN;
      await click(c.querySelector('#tuya-retry'));
      assert(toasts.at(-1) === 'Listo: Smart Life volvió a responder.' && !c.querySelector('#device-down-tuya') && c.querySelectorAll('.smart-device').length > 0, toasts.join(' | '));
      assert(/^Tenés \d+ equipos conectados/.test(text(c, '#devices-summary')) && /Conectado · zapatilla de prueba/.test(text(c, '#device-connected-tuya')), text(c, '#devices-summary'));
      assert(!downBrands(devicesService.getOverview()).length, 'y el resto de la app deja de avisarlo');
      await m.unmount();
    } finally {
      stop();
    }
  });

  await check('8. Equipos: sin servidor se vuelve a probar; una marca caída no tapa a la otra', async () => {
    const e = await outage();
    let broken = true;
    const stop = serve(e.svc, () => broken);
    const realConfirm = window.confirm;
    try {
      const toasts: string[] = [];
      const a = await mount(React.createElement(DevicesView, { showToast: (t: string) => void toasts.push(t) }));
      await flush();
      assert(text(a.container, '#devices-summary') === 'No se pudo ver cómo están tus equipos.' && !a.container.querySelector('#devices-shop') && /No hay conexión/.test(text(a.container, '#devices-connect')), text(a.container, '#devices-summary'));
      broken = false;
      await click(a.container.querySelector('#devices-retry'));
      assert(a.container.querySelector('#device-down-tuya') && !a.container.querySelector('#devices-retry'), 'al volver a probar se ve cómo están');
      // buscar equipos nuevos y desconectar dicen que no responde
      await click(a.container.querySelector('#tuya-add'));
      await click(a.container.querySelector('#tuya-search'));
      assert(/Smart Life no responde: todavía no se pueden buscar/.test(toasts.at(-1) || ''), toasts.join(' | '));
      const asked: string[] = [];
      window.confirm = (t?: string) => { asked.push(String(t)); return false; };
      await click(a.container.querySelector('#tuya-disconnect'));
      assert(/no puede apagar nada ni borrar el horario/.test(asked[0]) && /desde la app Smart Life/.test(asked[0]) && /¿Desconectar Smart Life igual\?$/.test(asked[0]), asked[0]);
      await a.unmount();
      // Shelly anda; Tuya falla por otra cosa: sin los pasos para renovar
      e.mock().state.down = { code: 28841004, msg: 'quota' };
      await e.svc.connectShelly('u1', { mock: true });
      const b = await mount(React.createElement(DevicesView, {}));
      await flush();
      assert(/^Tenés \d+ equipos? conectados?/.test(text(b.container, '#devices-summary')) && /Los de Smart Life no se ven: ahora no responde\.$/.test(text(b.container, '#devices-summary')), text(b.container, '#devices-summary'));
      const box = b.container.querySelector('#device-down-tuya')!;
      assert(/cupo gratis/.test(text(box, '.device-down-why')) && !box.querySelector('.device-down-steps') && !b.container.querySelector('#device-down-shelly'), text(box, '.device-down-why'));
      assert(b.container.querySelectorAll('.smart-device').length > 0 && /Conectado/.test(text(b.container, '#device-connected-shelly')), 'los de Shelly se ven');
      await b.unmount();
    } finally {
      window.confirm = realConfirm;
      stop();
    }
  });

  await check('9. Tarjeta de luz: SIN RESPUESTA, qué sigue haciendo el enchufe y qué falta cargarle', async () => {
    const now = new Date(2026, 11, 25, 18, 30).getTime();
    const readAt = new Date(2026, 10, 25, 18, 25).getTime();
    const loaded = { mode: 'daily', until: null, daily: { on: '00:00', off: '12:00' }, error: TUYA_EXPIRED, pending: true };
    const opened: number[] = [];
    const card = (lighting: any, device: any) => mount(React.createElement(LightCycleCard, { cultivation: { ...crop('c1'), lighting }, onSaveSchedule: () => {}, onConnectPlug: () => void opened.push(1), now, device: binding(device) }));
    const a = await card({ type: 'LED', photoperiodHoursLight: 0, photoperiodHoursDark: 24 }, { stale: true, readAt, loaded, on: true, schedule: off });
    const note = text(a.container, '#light-device-down');
    assert(text(a.container, '#light-state-pill') === 'SIN RESPUESTA' && !a.container.querySelector('#light-device-note'), text(a.container, '#light-state-pill'));
    assert(/Smart Life no responde desde el 25 de noviembre a las 18:25 \(hace 30 días\)/.test(note) && /prende a las 00:00 y apaga a las 12:00, todos los días/.test(note), note);
    assert(/^En Cultiveta la luz quedó siempre apagada, pero al enchufe no le llegó: apagalo desde la app Smart Life\. Cuando Smart Life vuelva a responder, Cultiveta se lo carga\.$/.test(text(a.container, '#light-pending')), text(a.container, '#light-pending'));
    assert(text(a.container, '#light-wanted') === 'Así la dejaste en Cultiveta:', 'el dibujo es lo pedido, no lo que hace el enchufe');
    assert((a.container.querySelector('#light-power') as HTMLButtonElement).disabled, 'a mano no se puede');
    await click(a.container.querySelector('#light-down-help'));
    assert(opened.length === 1, 'lleva a Equipos');
    await a.unmount();
    // el horario no cambió: sigue solo y no falta nada
    const day = { type: 'LED', photoperiodHoursLight: 12, photoperiodHoursDark: 12, lightsOnTime: '00:00' };
    const b = await card(day, { stale: true, readAt, loaded: { ...loaded, pending: false }, on: true });
    assert(/Sigue solo/.test(text(b.container, '#light-left-doing')) && !b.container.querySelector('#light-pending, #light-wanted'), text(b.container, '#light-device-down'));
    await b.unmount();
    const d = await card({ ...day, photoperiodHoursLight: 18, photoperiodHoursDark: 6 }, { stale: true, readAt, loaded, on: true, schedule: light18 });
    assert(/^Lo último que cambiaste en Cultiveta no le llegó: mientras tanto, manejalo desde la app Smart Life\./.test(text(d.container, '#light-pending')), text(d.container, '#light-pending'));
    await d.unmount();
    const c = await card(day, { stale: false, readAt: now, loaded: { ...loaded, error: null, pending: false }, on: false });
    assert(text(c.container, '#light-state-pill') === 'APAGADA' && !c.container.querySelector('#light-device-down') && c.container.querySelector('#light-device-note'), 'si responde, como siempre');
    await c.unmount();
  });

  const envRecord = (id: string, at: number, t: number, h: number) => ({ id, userId: 'u1', cultivationId: 'Critical', indoorId: 'in1', date: new Date(at).toISOString().slice(0, 10), time: '10:00', temperatureC: t, humidityPct: h, vpdKPa: 1.1, createdAt: new Date(at).toISOString() }) as any;

  await check('10. Ambiente: el sensor que no responde no pasa por una medición de ahora', async () => {
    const e = await outage(async (x) => {
      await x.svc.bind('u1', { deviceId: 'mockth01', code: 'sensor', role: 'sensor_th', cultivationId: 'in1', cultivationName: 'Carpa 120', targetKind: 'indoor' });
      await x.svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_3', role: 'climate', cultivationId: 'in1', cultivationName: 'Carpa 120', targetKind: 'indoor', climateRole: 'exhaust', rule: { mode: 'always' } });
    });
    const stop = serve(e.svc);
    const saved: any[] = [];
    try {
      await devicesService.refreshOverview();
      const open = (envRecords: any[]) =>
        mount(React.createElement(AmbientDetailView, { ambient: carpa, cultivations: [crop('Critical', { indoorId: 'in1' })], envRecords, userId: 'u1', onBack: () => {}, onOpenGenetic: () => {}, onEdit: () => {}, onDeleted: () => {}, onAddPlants: () => {}, onOpenDevices: (f: any) => void saved.push(f), showToast: () => {} }));
      const a = await open([]);
      const clima = a.container.querySelector('#ambient-climate')!;
      assert(text(clima, '#ambient-band') === 'ÚLTIMA LECTURA' && text(clima, '#ambient-sensor-down').includes(`no responde desde ${dayTimeText(cut, Date.now())}`), text(clima, '#ambient-sensor-down'));
      assert(/hace 30 días/.test(text(clima, '#ambient-reading-source')) && /último que midió el sensor/.test(clima.textContent || ''), text(clima, '#ambient-reading-source'));
      assert(!(clima.querySelector('#ambient-manual-open') as HTMLButtonElement)?.disabled && text(clima, '#ambient-connect-sensor') === 'Ver qué hacer', 'se puede anotar a mano');
      await click(clima.querySelector('#ambient-connect-sensor'));
      assert(saved.length === 1, 'y ver qué hacer');
      const dev = a.container.querySelector('#ambient-devices .ambient-device')!;
      assert(/SIN RESPUESTA/.test(dev.textContent || '') && /No responde desde/.test(text(dev, '.ambient-device-down')) && !/Ahora:/.test(dev.textContent || '') && (dev.querySelector('.manual-power') as HTMLButtonElement).disabled, dev.textContent || '');
      assert(text(a.container, '#light-state-pill') === 'SIN RESPUESTA', text(a.container, '#light-state-pill'));
      await a.unmount();
      // lo anotado a mano después del corte es más nuevo: vale eso
      const b = await open([envRecord('r1', Date.now() - 2 * HOUR, 25.5, 58)]);
      const src = text(b.container, '#ambient-reading-source');
      assert(/Anotado a mano hace 2 h/.test(src) && /25,5/.test(text(b.container, '#ambient-climate')) && b.container.querySelector('#ambient-sensor-down'), src);
      await b.unmount();
      // y al volver, mide el sensor
      e.mock().state.down = null;
      e.now.t = Date.now() + 2 * MIN;
      await devicesService.refreshOverview();
      const c = await open([envRecord('r1', Date.now() - 2 * HOUR, 25.5, 58)]);
      assert(/^Medido por/.test(text(c.container, '#ambient-reading-source')) && !c.container.querySelector('#ambient-sensor-down') && !c.container.querySelector('#ambient-manual-open'), text(c.container, '#ambient-reading-source'));
      await c.unmount();
    } finally {
      stop();
    }
  });

  await check('11. Cultivo: bomba, clima, sonda y ambiente dicen que no responden', async () => {
    const pumpCfg = { flowLph: 8, maxSeconds: 120, maxLiters: 2 };
    const e = await outage(async (x) => {
      await x.svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_2', role: 'pump', cultivationId: 'Critical', cultivationName: 'Critical', pump: pumpCfg, schedule: light18 });
      const pump = (await x.svc.overview('u1')).bindings.find((b: any) => b.role === 'pump');
      await x.svc.setAuto('u1', pump.id, { mode: 'scheduled', timeZone: TZ, scheduled: { when: 'fixed', trigger: 'after_on', offsetMin: 30, fixedTime: '09:00', shotS: 60, pulses: 1, pauseMin: 30 } });
      await x.svc.bind('u1', { deviceId: 'mockstrip01', code: 'switch_3', role: 'climate', cultivationId: 'Critical', cultivationName: 'Critical', climateRole: 'fan', rule: { mode: 'always' } });
      await x.svc.bind('u1', { deviceId: 'mockth01', code: 'sensor', role: 'sensor_th', cultivationId: 'Critical', cultivationName: 'Critical' });
      await x.svc.bind('u1', { deviceId: 'mocksoil01', code: 'sensor', role: 'sensor_soil', cultivationId: 'Critical', cultivationName: 'Critical' });
    });
    const stop = serve(e.svc);
    try {
      await devicesService.refreshOverview();
      const bs = devicesService.getOverview().bindings;
      const a = await mount(React.createElement(CropDevicesCard, { cultivation: crop('Critical'), userId: 'u1' }));
      assert(/no responde desde/.test(text(a.container, '#crop-pump-down')) && / No se puede regar desde acá\. /.test(text(a.container, '#crop-pump-down')) && !a.container.querySelector('#pump-water'), text(a.container, '#crop-pump-down'));
      assert(/Tampoco riega sola: regá a mano mientras tanto\.$/.test(text(a.container, '#crop-pump-down')) && /Riego automático/.test(text(a.container, '#crop-pump-auto')) && !/Ahora:/.test(text(a.container, '#crop-pump-auto')), text(a.container, '#crop-pump-down'));
      assert(/SIN RESPUESTA/.test(text(a.container, '.crop-climate-device')) && /No responde desde/.test(text(a.container, '.crop-climate-device')), text(a.container, '.crop-climate-device'));
      await a.unmount();
      const props = {
        userId: 'u1', waterings: [], photos: [], diaryEntries: [], onBack: () => {}, onEditCultivation: () => {}, onDeleteCultivation: () => {}, onOpenWateringModal: () => {},
        onOpenEnvModal: () => {}, onOpenPhotoModal: () => {}, onOpenDiaryModal: () => {}, onHarvestFinalized: () => {},
      };
      const b = await mount(React.createElement(CultivationDetailView as any, { ...props, envRecords: [], cultivation: crop('Critical') }));
      assert(/El sensor no responde \(hace 30 días\)\. Es lo último que midió\./.test(text(b.container, '#env-sensor-source')) && !/Ambiente ahora/.test(b.container.textContent || ''), text(b.container, '#env-sensor-source'));
      assert(/La sonda no responde\. Último dato: \d+(,\d+)?%, hace 30 días/.test(text(b.container, '#soil-sensor-reading')), text(b.container, '#soil-sensor-reading'));
      await b.unmount();
      const c = await mount(React.createElement(CultivationDetailView as any, { ...props, envRecords: [envRecord('r1', Date.now() - 2 * HOUR, 25.5, 58)], cultivation: crop('Critical') }));
      assert(/Es lo último que anotaste/.test(text(c.container, '#env-sensor-source')) && /25,5 °C \| 58 %/.test(c.container.textContent || ''), text(c.container, '#env-sensor-source'));
      await c.unmount();
    } finally {
      stop();
    }
  });

  await check('12. Inicio: avisa si no responde una marca entera y lleva a Equipos', async () => {
    const e = await outage();
    const stop = serve(e.svc);
    try {
      const opened: number[] = [];
      const m = await mount(React.createElement(DevicesDownBanner, { onOpenDevices: () => void opened.push(1) }));
      assert(!m.container.querySelector('#home-devices-down'), 'sin datos no dice nada');
      await act(async () => void (await devicesService.refreshOverview()));
      assert(/^Smart Life no responde \(hace 30 días\): Cultiveta no puede ver ni manejar esos equipos\./.test(text(m.container, '#home-devices-down')), text(m.container, '#home-devices-down'));
      assert(text(m.container, '.home-light-pending') === 'La luz de Carpa 120 sigue con el horario de antes.', text(m.container, '.home-light-pending'));
      await click(m.container.querySelector('#home-devices-down button'));
      assert(opened.length === 1, 'lleva a Equipos');
      // la tarjeta del ambiente: con otro horario en el enchufe no se sabe; con el mismo, sigue el reloj
      const pill = async (indoor: any) => {
        const p = await mount(React.createElement(AmbientCard, { ambient: indoor, crops: [], onOpen: () => {} }));
        const t = text(p.container, '.ambient-light-pill');
        await p.unmount();
        return t;
      };
      const dark = { ...carpa, lighting: { ...carpa.lighting, photoperiodHoursLight: 0, photoperiodHoursDark: 24 } };
      assert((await pill(dark)) === 'LUZ SIN RESPUESTA' && (await pill({ ...dark, id: 'in2' })) === 'LUZ APAGADA', `${await pill(dark)} / ${await pill({ ...dark, id: 'in2' })}`);
      await e.svc.setSchedule('u1', 'in1', light18);
      await act(async () => void (await devicesService.refreshOverview()));
      assert(m.container.querySelector('#home-devices-down') && !m.container.querySelector('.home-light-pending'), 'si el enchufe tiene ese horario, no falta nada');
      assert(/^LUZ (PRENDIDA|APAGADA)$/.test(await pill({ ...carpa, lighting: { ...carpa.lighting, photoperiodHoursLight: 18, photoperiodHoursDark: 6, lightsOnTime: '18:00' } })), 'y la tarjeta sigue el reloj');
      e.mock().state.down = null;
      e.now.t = Date.now() + 2 * MIN;
      await act(async () => void (await devicesService.refreshOverview()));
      assert(!m.container.querySelector('#home-devices-down'), 'cuando vuelve, se va solo');
      await m.unmount();
      // uno solo que no se puede leer no es la marca caída
      const one = { connected: true, mock: false, bindings: [binding({ stale: true, readAt: cut }), binding({ id: 'b2', deviceId: 'd2', stale: false })] } as any;
      assert(!downBrands(one).length && downBrands({ ...one, bindings: [one.bindings[0]] }).length === 1, 'solo si es la marca entera');
      assert(!downBrands({ ...one, bindings: [binding({})] }).length, 'un servidor que no manda "stale" no avisa nada');
    } finally {
      stop();
    }
  });

  await check('13. Pasar a una etapa sin luz: avisa que el enchufe sigue como estaba', async () => {
    const note = async (plug: any) => {
      const m = await mount(React.createElement(LightOffNote, { ambientName: 'Carpa 120', growing: [], applies: true, plug }));
      const t = text(m.container, '#stage-light-off-note');
      await m.unmount();
      return t;
    };
    assert(/queda siempre apagada\. Cultiveta deja el enchufe apagado\.$/.test(await note(binding({ stale: false }))), await note(binding({ stale: false })));
    assert(/Smart Life no responde y el enchufe sigue como estaba\. Apagalo desde la app Smart Life\.$/.test(await note(binding({ stale: true }))), await note(binding({ stale: true })));
    assert(/queda siempre apagada\.$/.test(await note(null)), await note(null));
  });

  indoorService.getIndoors(); // (sin ambientes guardados)
  console.log('\n================================================================');
  console.log(` RESULTADO MARCA SIN RESPUESTA: ${passed} pasadas, ${failed} fallidas de ${passed + failed}`);
  console.log('================================================================\n');
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Error fatal en devices_brand_down:', err);
  process.exit(1);
});
