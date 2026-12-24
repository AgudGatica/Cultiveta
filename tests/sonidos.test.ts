/**
 * tests/sonidos.test.ts
 *
 * Los sonidos de la app (src/services/audio.ts) y qué suena con cada animación de los mazos (deck/cues.ts).
 * jsdom no tiene parlante: acá hay uno de mentira que anota todo lo que se le pide.
 */
import './helpers/setupDom';
import './helpers/ignoreCss';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.cwd());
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
const equal = (a: unknown, b: unknown, what = '') => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${what} esperaba ${JSON.stringify(b)} y dio ${JSON.stringify(a)}`);
};
const tick = () => new Promise((r) => setTimeout(r, 5));

/* ---------- un parlante de mentira ---------- */
interface Played { at: number; from: number; length?: number; loop: boolean; stopped?: number }
const played: Played[] = [];
const param = () => ({ value: 0, setTargetAtTime() {}, cancelScheduledValues() {} });
const node = (extra = {}) => ({ connect: (next: unknown) => next, ...extra });
class FakeSpeaker {
  static last: FakeSpeaker;
  static count = 0;
  /** El celular deja sonar solo si el pedido sale de un toque. */
  static touched = false;
  state = 'suspended';
  currentTime = 10;
  destination = {};
  listeners: (() => void)[] = [];
  constructor() {
    FakeSpeaker.last = this;
    FakeSpeaker.count++;
  }
  addEventListener(_: string, f: () => void) { this.listeners.push(f); }
  set(state: string) { this.state = state; this.listeners.forEach((f) => f()); }
  async resume() {
    if (!FakeSpeaker.touched) throw new Error('hace falta un toque');
    this.set('running');
  }
  createBuffer = () => ({ silent: true });
  createGain = () => node({ gain: param() });
  createStereoPanner = () => node({ pan: param() });
  createBiquadFilter = () => node({ frequency: param() });
  createDynamicsCompressor = () => node({ threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() });
  createBufferSource = () => {
    const source: any = node({ loop: false, playbackRate: param() });
    let mine: Played | null = null;
    source.start = (at = 0, from = 0, length?: number) => { if (!source.buffer?.silent) played.push((mine = { at, from, length, loop: source.loop })); };
    source.stop = (at: number) => { if (mine) mine.stopped = at; };
    return source;
  };
  async decodeAudioData() {
    // el pulso que traen los archivos, corrido 22 ms (como hacen algunos celulares)
    const samples = new Float32Array(48000);
    samples[Math.round(0.072 * 48000)] = 0.9;
    return { sampleRate: 48000, duration: 1, getChannelData: () => samples };
  }
}
(window as any).AudioContext = FakeSpeaker;
const asked: string[] = [];
let online = true;
globalThis.fetch = (async (url: string) => {
  asked.push(String(url).split('/').pop()!);
  if (!online) throw new Error('sin señal');
  return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
}) as any;
let hidden = false;
Object.defineProperty(document, 'hidden', { get: () => hidden });
const hide = (value: boolean) => { hidden = value; document.dispatchEvent(new window.Event('visibilitychange')); };
const session = { type: 'auto' };
(navigator as any).audioSession = session;

async function run() {
  console.log('\n================================================================');
  console.log('   PRUEBAS: MÚSICA Y EFECTOS');
  console.log('================================================================\n');

  const audio = await import('../src/services/audio');
  const map = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/assets/sonidos/sonidos.json'), 'utf8'));

  await check('1. Al abrir la app no se crea ningún parlante ni se baja nada', () => {
    equal([FakeSpeaker.count, asked.length, audio.isSoundOn()], [0, 0, true]);
  });

  await check('2. Sin un toque no suena nada, y se avisa que falta', async () => {
    audio.setMusic('lejos');
    audio.playSound('luz');
    await tick();
    equal([played.length, audio.isSoundBlocked()], [0, true]);
  });

  await check('3. Con el primer toque arranca la música, y lo que se pidió antes no suena todo junto', async () => {
    let told = 0;
    const off = audio.subscribeSound(() => told++);
    FakeSpeaker.touched = true;
    window.dispatchEvent(new window.Event('touchend'));
    await tick();
    equal([FakeSpeaker.count, audio.isSoundBlocked()], [1, false]);
    equal(played.map((p) => [p.loop, p.from]), [[true, 0.25]], 'solo la música, desde donde empieza el loop');
    equal(told > 0, true, 'la pantalla se entera');
    equal(session.type, 'playback', 'en el iPhone la música suena aunque esté en silencio');
    off();
  });

  await check('4. Un efecto suena donde corresponde, corregido por lo que se corrió el archivo', async () => {
    audio.playSound('sello', { delay: 0.12 });
    await tick();
    const p = played[1];
    const [start, length] = map.tarjetas.sonidos.sello;
    equal([p.at, Number((p.from - start).toFixed(3)), p.length], [10.12, 0.022, length]);
  });

  await check('5. La música se corta con la app en segundo plano y vuelve sola', async () => {
    hide(true);
    equal(played[0].stopped !== undefined, true, 'se corta');
    await tick();
    equal(played.filter((p) => p.loop).length, 1, 'y no arranca atrás');
    hide(false);
    await tick();
    equal(played.filter((p) => p.loop && p.stopped === undefined).length, 1, 'vuelve');
  });

  await check('6. Cambiar de ánimo no la arranca de nuevo; cerrar la saca', async () => {
    const before = played.length;
    audio.setMusic('cerca');
    await tick();
    equal(played.length, before);
    audio.setMusic(null);
    equal([played.filter((p) => p.loop && p.stopped === undefined).length, session.type], [0, 'auto']);
  });

  await check('7. Apagar los sonidos: no suena nada y queda guardado en este celular', async () => {
    const before = played.length;
    audio.setMusic('cerca');
    await tick();
    audio.setSoundOn(false);
    equal([played[before].stopped !== undefined, localStorage.getItem('cultiveta_sonidos')], [true, 'no']);
    audio.playSound('agua');
    await tick();
    equal([played.length, audio.isSoundBlocked()], [before + 1, false]);
    audio.setSoundOn(true);
    await tick();
    equal([played.length, localStorage.getItem('cultiveta_sonidos')], [before + 2, 'si'], 'al prenderlos vuelve la música');
    audio.setMusic(null);
  });

  await check('8. Si un archivo no bajó, se intenta de nuevo la próxima vez', async () => {
    const before = played.length;
    online = false;
    audio.playSound('agua');
    await tick();
    equal([played.length, asked.filter((x) => x === 'riego.mp3').length], [before, 1]);
    online = true;
    audio.playSound('agua');
    await tick();
    equal([played.length, asked.filter((x) => x === 'riego.mp3').length], [before + 1, 2]);
  });

  await check('9. Si llega un poco tarde entra por donde ya iría; si llega muy tarde, no suena', async () => {
    const [start, length] = map.riego.sonidos.agua;
    const ctx = FakeSpeaker.last;
    const before = played.length;
    audio.playSound('agua');
    ctx.currentTime += 0.2;
    await tick();
    equal([Number((played[before].from - start).toFixed(2)), Number(played[before].length!.toFixed(2))], [0.22, Number((length - 0.2).toFixed(2))]);
    audio.playSound('agua');
    ctx.currentTime += 0.8;
    await tick();
    equal(played.length, before + 1);
  });

  await check('10. El pulso del principio dice cuánto se corrió cada archivo', () => {
    const samples = new Float32Array(9600);
    equal(audio.findShift(samples, 48000, 0.05), 0, 'sin pulso no se toca nada');
    samples[Math.round(0.0711 * 48000)] = -0.8;
    equal(Number(audio.findShift(samples, 48000, 0.05).toFixed(3)), 0.021);
  });

  await check('11. Cada sonido de los mazos sale de una animación que existe', async () => {
    const { CUES } = await import('../src/components/ai/deck/cues');
    const css = ['deck/deck.css', 'weekly/semana.css', 'diagnosis/diagnostico.css'].map((f) => fs.readFileSync(path.join(ROOT, 'src/components/ai', f), 'utf8')).join('\n');
    for (const name of Object.keys(CUES)) {
      if (!css.includes(`@keyframes ${name} `)) throw new Error(`no existe la animación ${name}`);
      // con demora cero empezaría estando en pausa, y su sonido saldría antes de llegar a la tarjeta
      const uses = [...css.matchAll(/animation: ([^;]+);/g)].flatMap((m) => m[1].split(/,(?![^(]*\))/)).filter((u) => u.trim().startsWith(`${name} `));
      equal(uses.length > 0 && uses.every((u) => u.includes('var(--d') || (u.match(/[\d.]+s\b/g) || []).length > 1), true, `${name} espera su turno:`);
    }
  });

  await check('12. Los pedazos del mapa de sonidos no se pisan', () => {
    for (const [pack, { sonidos }] of Object.entries<any>(map)) {
      const parts = Object.entries<number[]>(sonidos).sort((a, b) => a[1][0] - b[1][0]);
      parts.forEach(([name, [start, length]], i) => {
        const next = parts[i + 1];
        if (next && start + length > next[1][0] - 0.05) throw new Error(`${pack}: ${name} se mete en ${next[0]}`);
      });
    }
  });

  console.log(`\nResultado "Música y efectos": ${passed} pasadas, ${failed} fallidas`);
  process.exit(failed ? 1 : 0);
}

run().catch((err) => {
  console.error('❌ [FALLÓ] error inesperado en la suite:', err);
  process.exit(1);
});
