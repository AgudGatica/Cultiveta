/**
 * tests/iphone_devices_inactivity.test.ts
 *
 * SUITE: EQUIPOS EN IPHONE Y AVISO DE "HACE DÍAS QUE NO ENTRÁS"
 *
 * 1. El "state" de eWeLink lleva la cuenta adentro y se lee de vuelta; uno roto o ajeno no da cuenta.
 * 2. iPhone con la app instalada: la vuelta de eWeLink llega a una ventana sin sesión y se termina igual
 *    (completeEwelink, sin sesión), conectando la cuenta correcta.
 * 3. Sin sesión no se puede conectar otra cuenta: un state inventado o de otra cuenta se rechaza, y se usa una vez.
 * 4. Pantalla de vuelta (sin sesión): conecta y pide volver a la app; si falla, explica qué hacer.
 * 5. "Abrió la app": se anota solo si tiene celular para avisarle y como mucho una vez por hora.
 * 6. Aviso a los 5 días sin entrar, solo con equipos conectados; uno por tramo (5, 10…), no en horas de silencio,
 *    y nada si apagó los avisos de equipos.
 * 7. Volver a entrar reinicia la cuenta.
 */

import './helpers/setupDom';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { DeviceService, MemoryDeviceStore, ewelinkStateFor, userIdFromEwelinkState } from '../src/server/devices/deviceService';
import { createMockEwelink, MOCK_EWELINK_APP } from '../src/server/devices/ewelinkMock';
import { zonedToMs } from '../src/server/devices/tz';
import { INACTIVE_REMINDER_DAYS, MemoryPushStore, PushService, type PushSender, type StoredSubscription } from '../src/server/push/pushService';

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
async function rejects(fn: () => Promise<unknown>): Promise<string> {
  try {
    await fn();
  } catch (e: any) {
    return e?.message || String(e);
  }
  return '';
}

const TZ = 'America/Argentina/Buenos_Aires';
const ar = (date: string, clock: string) => zonedToMs(date, clock, TZ);
const DAY = 864e5;

class FakeSender implements PushSender {
  sent: any[] = [];
  async send(_sub: StoredSubscription, payload: string) {
    this.sent.push(JSON.parse(payload));
  }
}
const SUB = { endpoint: 'https://web.push.apple.com/abc1', keys: { p256dh: 'BPk1aaaa_bbb-ccc', auth: 'au1th_x-y' } };

async function run() {
  console.log('\n🧪 Equipos en iPhone y aviso de inactividad\n');

  await check('1. El state de eWeLink lleva la cuenta y se lee de vuelta', () => {
    const rnd = 'a'.repeat(32);
    const st = ewelinkStateFor('zMGFmbf2AZbp6JupYZfqz55vZ7Y2', rnd);
    assert(userIdFromEwelinkState(st) === 'zMGFmbf2AZbp6JupYZfqz55vZ7Y2', `uid: ${userIdFromEwelinkState(st)}`);
    assert(userIdFromEwelinkState('otro') === null, 'roto');
    assert(userIdFromEwelinkState(`${rnd}.${Buffer.from('../x', 'utf8').toString('base64url')}`) === null, 'uid con caracteres raros');
    assert(userIdFromEwelinkState(`zzzz.${Buffer.from('u1').toString('base64url')}`) === null, 'aleatorio inválido');
  });

  const now = { t: ar('20261208', '10:00') };
  const cloud = createMockEwelink({ now: () => now.t });
  const svc = new DeviceService({ store: new MemoryDeviceStore(), now: () => now.t, fetchImpl: cloud.fetchImpl, ewelinkApp: MOCK_EWELINK_APP });

  await check('2. Vuelta de eWeLink en una ventana sin sesión: se conecta la cuenta correcta', async () => {
    const { url } = await svc.ewelinkLogin('iphone-user');
    const state = new URL(url).searchParams.get('state')!;
    assert(userIdFromEwelinkState(state) === 'iphone-user', `state: ${state}`);
    const r = await svc.completeEwelink({ code: 'codigo-de-prueba', region: 'us', state });
    assert(r.devices === 4, `equipos: ${r.devices}`);
    assert((await svc.status('iphone-user')).ewelink.connected, 'conectado');
    assert(await svc.hasConnection('iphone-user'), 'hasConnection');
    assert(!(await svc.hasConnection('nadie')), 'otra cuenta sin equipos');
  });

  await check('3. Sin sesión no se puede conectar otra cuenta', async () => {
    const { url } = await svc.ewelinkLogin('victima');
    const real = new URL(url).searchParams.get('state')!;
    const forged = ewelinkStateFor('victima', 'b'.repeat(32));
    assert(/venció o no es de esta cuenta/.test(await rejects(() => svc.completeEwelink({ code: 'codigo-de-prueba', region: 'us', state: forged }))), 'state inventado');
    assert(/venció|no es válido/.test(await rejects(() => svc.completeEwelink({ code: 'codigo-de-prueba', region: 'us', state: 'cualquiera' }))), 'state roto');
    assert(!(await svc.status('victima')).ewelink.connected, 'no se conectó');
    await svc.completeEwelink({ code: 'codigo-de-prueba', region: 'us', state: real });
    assert(/venció/.test(await rejects(() => svc.completeEwelink({ code: 'codigo-de-prueba', region: 'us', state: real }))), 'se usa una sola vez');
  });

  await check('4. Pantalla de vuelta sin sesión: conecta y pide volver a la app', async () => {
    window.history.replaceState(null, '', '/equipos?code=abc123&region=us&state=s1');
    // el módulo lee la vuelta al cargarse
    const mod = await import('../src/services/devicesService');
    assert(mod.hasEwelinkReturn(), 'tiene que ver la vuelta pendiente');
    assert(window.location.search === '', 'la dirección se limpia');
    const calls: any[] = [];
    const realFetch = globalThis.fetch;
    (globalThis as any).fetch = async (url: string, init: any) => {
      calls.push({ url, body: JSON.parse(init.body), auth: init.headers?.Authorization });
      return new Response(JSON.stringify({ devices: 2, warning: null }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
    const { EwelinkReturnScreen } = await import('../src/components/devices/EwelinkReturnScreen');
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    let done = 0;
    (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
    await act(async () => root.render(React.createElement(EwelinkReturnScreen, { onDone: () => done++ })));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    const el = container.querySelector('#ewelink-return')!;
    assert(el.getAttribute('data-status') === 'ok' && /2 equipos/.test(el.textContent || '') && /volver a la app/.test(el.textContent || ''), el.textContent || '');
    assert(calls.length === 1 && calls[0].url === '/api/devices/ewelink/complete' && calls[0].body.state === 's1' && !calls[0].auth, JSON.stringify(calls));
    assert(!mod.hasEwelinkReturn(), 'la vuelta se usa una vez');
    await act(async () => root.unmount());

    (globalThis as any).fetch = async () => new Response(JSON.stringify({ error: 'El inicio de sesión de eWeLink venció' }), { status: 400 });
    const c2 = document.createElement('div');
    const r2 = createRoot(c2);
    window.history.replaceState(null, '', '/equipos?code=abc&state=s2');
    // sin vuelta pendiente (el módulo ya se cargó): pide terminar
    await act(async () => r2.render(React.createElement(EwelinkReturnScreen, { onDone: () => done++ })));
    assert(done === 1, 'sin vuelta pendiente, sigue de largo');
    await act(async () => r2.unmount());
    (globalThis as any).fetch = realFetch;
  });

  const sentCount = (e: { sender: FakeSender }): number => e.sender.sent.length;
  const make = (start: number) => {
    const clock = { t: start };
    const sender = new FakeSender();
    const store = new MemoryPushStore();
    const push = new PushService({ store, sender, publicKey: 'BPublicKey', timeZone: TZ, now: () => clock.t });
    return { clock, sender, store, push };
  };

  await check('5. "Abrió la app" se anota solo con celular y como mucho una vez por hora', async () => {
    const env = make(ar('20261208', '10:00'));
    assert(!(await env.push.seen('u1')).saved, 'sin celular no se anota');
    await env.push.subscribe('u1', SUB);
    assert((await env.push.seen('u1')).saved, 'con celular se anota');
    env.clock.t += 30 * 60e3;
    assert(!(await env.push.seen('u1')).saved, 'a la media hora no se vuelve a escribir');
    env.clock.t += 31 * 60e3;
    assert((await env.push.seen('u1')).saved, 'pasada la hora, sí');
  });

  await check(`6. Aviso a los ${INACTIVE_REMINDER_DAYS} días sin entrar, solo con equipos, uno por tramo`, async () => {
    const env = make(ar('20261201', '10:00'));
    await env.push.subscribe('u1', SUB);
    await env.push.subscribe('u2', { ...SUB, endpoint: 'https://web.push.apple.com/abc2' });
    await env.push.seen('u1');
    await env.push.seen('u2');
    const withDevices = async (uid: string) => uid === 'u1';

    env.clock.t += 4 * DAY;
    await env.push.inactivityReminders(withDevices);
    assert(sentCount(env) === 0, 'a los 4 días, nada');

    env.clock.t += 1 * DAY;
    await env.push.inactivityReminders(withDevices);
    assert(sentCount(env) === 1, `a los 5 días, uno: ${JSON.stringify(env.sender.sent)}`);
    const msg = env.sender.sent[0];
    assert(/Hace 5 días que no entrás/.test(msg.title) && /enchufe/.test(msg.body) && msg.url === '/equipos', JSON.stringify(msg));

    env.clock.t += 3 * 3600e3;
    await env.push.inactivityReminders(withDevices);
    assert(sentCount(env) === 1, 'no se repite en el mismo tramo');

    env.clock.t = ar('20261211', '02:00');
    await env.push.inactivityReminders(withDevices);
    assert(sentCount(env) === 1, 'a la madrugada (silencio) no suena');
    env.clock.t = ar('20261211', '10:00');
    await env.push.inactivityReminders(withDevices);
    assert(sentCount(env) === 2 && /Hace 10 días/.test(env.sender.sent[1].title), 'a los 10 días, otro');

    const off = make(ar('20261201', '10:00'));
    await off.push.subscribe('u1', SUB);
    await off.push.seen('u1');
    await off.push.saveSettings('u1', { equipos: false });
    off.clock.t += 6 * DAY;
    await off.push.inactivityReminders(async () => true);
    assert(sentCount(off) === 0, 'con los avisos de equipos apagados, nada');
  });

  await check('7. Volver a entrar reinicia la cuenta', async () => {
    const env = make(ar('20261201', '10:00'));
    await env.push.subscribe('u1', SUB);
    await env.push.seen('u1');
    env.clock.t += 5 * DAY;
    await env.push.inactivityReminders(async () => true);
    assert(sentCount(env) === 1, 'primer aviso');
    await env.push.seen('u1');
    env.clock.t += 4 * DAY;
    await env.push.inactivityReminders(async () => true);
    assert(sentCount(env) === 1, 'después de entrar, la cuenta arranca de cero');
    env.clock.t += 1 * DAY;
    await env.push.inactivityReminders(async () => true);
    assert(sentCount(env) === 2, 'a los 5 días de la última vez, otro');
  });

  console.log(`\n RESULTADO IPHONE E INACTIVIDAD: ${passed} pasadas, ${failed} fallidas de ${passed + failed}\n`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Error fatal en iphone_devices_inactivity:', err);
  process.exit(1);
});
