/**
 * tests/iphone_parity.test.ts
 *
 * SUITE: QUE CULTIVETA ANDE IGUAL EN IPHONE QUE EN ANDROID
 *
 * 1. Reconoce iPhone, iPad (que se presenta como Mac) y Android.
 * 2. Avisos: en iPhone cada aviso se muestra aunque la app esté a la vista (si no, iOS da de baja los avisos);
 *    en Android con la app a la vista se sigue mostrando solo adentro.
 * 3. Activar avisos: el permiso se pide antes de cualquier espera a la red (el iPhone no muestra la pregunta si no).
 * 4. Avisos dados de baja por el sistema: se vuelven a anotar solos, una vez por día y solo si estaban activados.
 * 5. Inicio de sesión con Google en la app del iPhone: el servidor reenvía /__/auth a firebaseapp.com, solo esas
 *    rutas y solo a ese dominio, y deja pasar todo lo demás.
 * 6. Guardar archivos: en iPhone abre el menú de compartir (Guardar en Archivos); en Android se descarga.
 * 7. "Hay una versión nueva": reconoce el archivo principal de la versión que corre y de la publicada.
 */

import './helpers/setupDom';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { isIOS } from '../src/utils/platform';
import { pushNotifications } from '../src/services/pushNotifications';
import { firebaseAuthHost, firebaseAuthProxy, firebaseAuthTarget } from '../src/server/firebaseAuthProxy';
import { saveFile } from '../src/utils/saveFile';
import { publishedBuildScript, runningBuildScript } from '../src/components/common/AppUpdateBanner';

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

const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const ANDROID_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36';
const IPAD_UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';

const nav = navigator as any;
function setUA(ua: string, touch = 5) {
  Object.defineProperty(nav, 'userAgent', { value: ua, configurable: true });
  Object.defineProperty(nav, 'maxTouchPoints', { value: touch, configurable: true });
}

/** Carga el service worker con un `self` de prueba. */
function loadServiceWorker(opts: { endpoint?: string; ua?: string }) {
  const handlers: Record<string, (e: any) => void> = {};
  const shown: any[] = [];
  const posted: any[] = [];
  const self: any = {
    addEventListener: (type: string, fn: any) => (handlers[type] = fn),
    registration: {
      showNotification: async (title: string, options: any) => void shown.push({ title, options }),
      pushManager: { getSubscription: async () => (opts.endpoint ? { endpoint: opts.endpoint } : null) },
    },
    clients: {
      matchAll: async () => [{ visibilityState: 'visible', focus: async () => {}, postMessage: (m: any) => posted.push(m) }],
      openWindow: async () => {},
      claim: async () => {},
    },
    location: { origin: 'https://cultiveta.ai.studio' },
    navigator: { userAgent: opts.ua || '' },
    skipWaiting: () => {},
  };
  vm.runInNewContext(fs.readFileSync(path.resolve('public/sw.js'), 'utf8'), { self, caches: {}, fetch: async () => ({}), URL, console });
  const push = async (data: any) => {
    const wait: Promise<any>[] = [];
    handlers.push({ data: { json: () => data }, waitUntil: (p: Promise<any>) => wait.push(p) });
    await Promise.all(wait);
  };
  return { shown, posted, push };
}

async function run() {
  console.log('\n SUITE: CULTIVETA IGUAL EN IPHONE Y ANDROID\n');

  await check('1. Reconoce iPhone, iPad y Android', () => {
    assert(isIOS({ userAgent: IPHONE_UA, maxTouchPoints: 5 }), 'iPhone');
    assert(isIOS({ userAgent: IPAD_UA, maxTouchPoints: 5 }), 'iPad (se presenta como Mac, con pantalla táctil)');
    assert(!isIOS({ userAgent: IPAD_UA, maxTouchPoints: 0 }), 'una Mac de verdad no es iPhone');
    assert(!isIOS({ userAgent: ANDROID_UA, maxTouchPoints: 5 }), 'Android');
  });

  await check('2. iPhone: el aviso se muestra aunque la app esté a la vista (sin sonido); Android: solo adentro', async () => {
    const msg = { title: 'Hoy en Cultiveta', body: 'Regá Gelato', url: '/cultivos/c1', tag: 'resumen' };

    const iphone = loadServiceWorker({ endpoint: 'https://web.push.apple.com/QK3abc', ua: IPHONE_UA });
    await iphone.push(msg);
    assert(iphone.posted.at(-1)?.type === 'PUSH_IN_APP', 'la app lo muestra adentro');
    assert(iphone.shown.length === 1 && iphone.shown[0].options.silent === true && iphone.shown[0].options.data.url === '/cultivos/c1', `iPhone: queda en la bandeja, callado ${JSON.stringify(iphone.shown)}`);

    // aunque no se pueda leer la suscripción, el navegador de iPhone alcanza para saberlo
    const iphoneNoSub = loadServiceWorker({ ua: IPHONE_UA });
    await iphoneNoSub.push(msg);
    assert(iphoneNoSub.shown.length === 1, 'iPhone sin suscripción legible: igual se muestra');

    const android = loadServiceWorker({ endpoint: 'https://fcm.googleapis.com/fcm/send/abc', ua: ANDROID_UA });
    await android.push(msg);
    assert(android.posted.at(-1)?.type === 'PUSH_IN_APP' && android.shown.length === 0, 'Android: solo adentro, como antes');
  });

  // ---------- avisos: permiso y renovación ----------
  const order: string[] = [];
  const subscribed: any[] = [];
  let currentSub: any = null;
  const realStatus = pushNotifications.status;
  /** Cuántas veces se anotó el celular en el servidor (función: así TypeScript no la da por fija). */
  const sentTimes = (): number => subscribed.length;
  const setPushBrowser = (permission: NotificationPermission, requestResult: NotificationPermission = 'granted') => {
    setUA(IPHONE_UA);
    Object.defineProperty(nav, 'standalone', { value: true, configurable: true });
    (window as any).matchMedia = () => ({ matches: true });
    (window as any).PushManager = function () {};
    (window as any).Notification = (globalThis as any).Notification = {
      permission,
      requestPermission: async () => (order.push('permiso'), requestResult),
    };
    const reg = {
      pushManager: {
        getSubscription: async () => currentSub,
        subscribe: async () => {
          order.push('suscribir');
          currentSub = { endpoint: 'https://web.push.apple.com/nuevo', toJSON: () => ({ endpoint: 'https://web.push.apple.com/nuevo', keys: { p256dh: 'a', auth: 'b' } }) };
          return currentSub;
        },
      },
    };
    Object.defineProperty(nav, 'serviceWorker', { value: { register: async () => reg, ready: Promise.resolve(reg) }, configurable: true });
    pushNotifications.status = async () => {
      order.push('estado');
      return { configured: true, subscribed: false, devices: [], settings: { resumen: true, summaryHour: 9, semana: true, clima: true, equipos: true, comunidad: true }, publicKey: 'BKey' };
    };
    (globalThis as any).fetch = async (url: string, init: any) => {
      if (String(url).includes('/api/push/subscribe')) subscribed.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ configured: true, subscribed: true, devices: ['iPhone'], settings: {} }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    };
  };

  await check('3. Activar avisos: primero el permiso (pegado al toque), después la red', async () => {
    localStorage.clear();
    order.length = 0;
    currentSub = null;
    setPushBrowser('default');
    await pushNotifications.enable();
    assert(order[0] === 'permiso', `el permiso va primero: ${order.join(' → ')}`);
    assert(order.includes('suscribir') && localStorage.getItem('cultiveta_push_enabled') === '1', 'queda anotado');

    order.length = 0;
    setPushBrowser('default', 'denied');
    let message = '';
    await pushNotifications.enable().catch((e) => (message = e.message));
    assert(order.join() === 'permiso' && /Ajustes del iPhone/.test(message), `sin permiso no va a la red y explica dónde se habilita en iPhone: ${message}`);
  });

  await check('4. Si iOS dio de baja los avisos, se vuelven a anotar solos (una vez por día y solo si estaban activados)', async () => {
    localStorage.clear();
    subscribed.length = 0;
    order.length = 0;
    currentSub = null;
    setPushBrowser('granted');
    await pushNotifications.keepAlive();
    assert(sentTimes() === 0 && !order.includes('suscribir'), 'nunca los activó en este celular: no se anota');

    localStorage.setItem('cultiveta_push_enabled', '1');
    await pushNotifications.keepAlive();
    assert(order.includes('suscribir') && sentTimes() === 1, `estaban activados y se perdieron: se anota de nuevo (${order.join()})`);

    await pushNotifications.keepAlive();
    assert(sentTimes() === 1, 'como mucho una vez por día');

    // quien los activó antes de esta versión (sin la marca) pero tiene suscripción: se renueva igual
    localStorage.clear();
    await pushNotifications.keepAlive();
    assert(sentTimes() === 2 && localStorage.getItem('cultiveta_push_enabled') === '1', 'suscripción existente: se renueva y queda la marca');

    // apagarlos desde Ajustes quita la marca: no se vuelven a anotar solos
    currentSub = null;
    await pushNotifications.disable();
    localStorage.removeItem('cultiveta_push_refreshed_at');
    await pushNotifications.keepAlive();
    assert(sentTimes() === 2, 'apagados a propósito: no se reactivan');
    pushNotifications.status = realStatus;
  });

  await check('5. Inicio de sesión con Google en iPhone: el servidor reenvía /__/auth a firebaseapp.com y nada más', async () => {
    assert(firebaseAuthHost('gen-lang-client-0531791519.firebaseapp.com') === 'gen-lang-client-0531791519.firebaseapp.com', 'dominio de Firebase');
    assert(firebaseAuthHost('evil.com') === null && firebaseAuthHost('a.firebaseapp.com.evil.com') === null && firebaseAuthHost('') === null, 'otros dominios no');
    const D = 'proj.firebaseapp.com';
    assert(firebaseAuthTarget(D, '/__/auth/handler?apiKey=x') === 'https://proj.firebaseapp.com/__/auth/handler?apiKey=x', 'handler');
    assert(firebaseAuthTarget(D, '/__/auth/iframe.js') === 'https://proj.firebaseapp.com/__/auth/iframe.js', 'iframe');
    assert(firebaseAuthTarget(D, '/__/firebase/init.json') === 'https://proj.firebaseapp.com/__/firebase/init.json', 'init.json');
    assert(firebaseAuthTarget(D, '/api/push/status') === null && firebaseAuthTarget(D, '/__/authx') === null && firebaseAuthTarget(D, '/__/auth/../api') === null, 'otras rutas no');
    assert(firebaseAuthTarget('evil.com', '/__/auth/handler') === null, 'sin dominio válido no reenvía');

    const calls: any[] = [];
    const fakeFetch = (async (url: string, init: any) => {
      calls.push({ url, init });
      return new Response('<html>handler</html>', { status: 200, headers: { 'content-type': 'text/html', 'content-encoding': 'gzip', 'cache-control': 'no-cache' } });
    }) as typeof fetch;
    const mw = firebaseAuthProxy(() => D, fakeFetch);
    const res: any = {
      code: 0,
      headers: {} as Record<string, string>,
      body: '',
      headersSent: false,
      status(c: number) { this.code = c; return this; },
      setHeader(k: string, v: string) { this.headers[k.toLowerCase()] = v; },
      end(b?: Buffer) { this.body = b ? b.toString() : ''; this.headersSent = true; return this; },
      send(b: string) { this.body = b; return this; },
    };
    let nextCalled = false;
    await mw({ method: 'GET', originalUrl: '/__/auth/handler?x=1', headers: { accept: 'text/html', authorization: 'Bearer secreto' } } as any, res, () => (nextCalled = true));
    assert(!nextCalled && calls[0].url === 'https://proj.firebaseapp.com/__/auth/handler?x=1', 'reenvía');
    assert(!('authorization' in calls[0].init.headers), 'no manda la sesión de Cultiveta a Firebase');
    assert(res.code === 200 && res.body === '<html>handler</html>' && res.headers['content-type'] === 'text/html' && !res.headers['content-encoding'], 'devuelve la página tal cual (ya descomprimida)');

    nextCalled = false;
    await mw({ method: 'GET', originalUrl: '/cultivos/c1', headers: {} } as any, res, () => (nextCalled = true));
    assert(nextCalled && calls.length === 1, 'el resto de la app no pasa por acá');
  });

  await check('6. Guardar archivos: iPhone abre "Guardar en Archivos"; Android descarga', async () => {
    const shared: any[] = [];
    const clicks: string[] = [];
    (globalThis as any).File = (window as any).File;
    (URL as any).createObjectURL = () => 'blob:x';
    (URL as any).revokeObjectURL = () => {};
    (window as any).HTMLAnchorElement.prototype.click = function () {
      clicks.push(this.download);
    };
    let shareBehavior: 'ok' | 'abort' | 'notallowed' = 'ok';
    nav.canShare = () => true;
    nav.share = async (data: any) => {
      if (shareBehavior === 'abort') throw Object.assign(new Error('x'), { name: 'AbortError' });
      if (shareBehavior === 'notallowed') throw Object.assign(new Error('x'), { name: 'NotAllowedError' });
      shared.push(data.files[0].name);
    };
    const blob = new Blob(['{}'], { type: 'application/json' });

    assert((await saveFile(blob, 'datos.json', { ios: true })) === 'saved' && shared[0] === 'datos.json' && clicks.length === 0, 'iPhone: menú de compartir');
    shareBehavior = 'abort';
    assert((await saveFile(blob, 'datos.json', { ios: true })) === 'cancelled' && clicks.length === 0, 'cerró el menú: no se descarga igual');
    shareBehavior = 'notallowed';
    assert((await saveFile(blob, 'datos.json', { ios: true })) === 'needs_tap', 'pasó tiempo desde el toque: pide otro toque');
    assert((await saveFile(blob, 'foto.jpg', { ios: true, downloadIfNeedsTap: true })) === 'saved' && clicks[0] === 'foto.jpg', 'o se descarga, si se pidió');
    shareBehavior = 'ok';
    assert((await saveFile(blob, 'tabla.csv', { ios: false })) === 'saved' && clicks[1] === 'tabla.csv' && shared.length === 1, 'Android: descarga común');
  });

  await check('7. "Hay una versión nueva": compara el archivo principal que corre con el publicado', () => {
    const html = '<!doctype html><html><head><script type="module" crossorigin src="/assets/index-6VZmBWY2.js"></script></head></html>';
    assert(publishedBuildScript(html) === '/assets/index-6VZmBWY2.js', 'el publicado');
    assert(publishedBuildScript('<html>sin script</html>') === null, 'página rara: no se avisa');
    document.head.innerHTML = '<script type="module" crossorigin src="/assets/index-b7D2Bm_T.js"></script>';
    assert(runningBuildScript() === '/assets/index-b7D2Bm_T.js', 'el que corre');
    assert(runningBuildScript() !== publishedBuildScript(html), 'distintos: hay versión nueva');
  });

  console.log(`\n RESULTADO IPHONE Y ANDROID: ${passed} pasadas, ${failed} fallidas de ${passed + failed}\n`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((err) => {
  console.error('Error fatal en iphone_parity:', err);
  process.exit(1);
});
