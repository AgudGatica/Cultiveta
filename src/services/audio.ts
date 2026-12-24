/**
 * Los sonidos de Cultiveta: la música y los efectos de las tarjetas, el agua del riego y el aviso de las alertas.
 *
 * - Un solo "parlante" (AudioContext) para toda la app: el iPhone tiene un límite de parlantes abiertos.
 * - Ningún celular deja sonar nada hasta que la persona toca la pantalla; se destraba con el primer toque.
 *   Deslizar no cuenta, y el iPhone recién lo cuenta cuando se levanta el dedo.
 * - Los archivos se hacen con arte/sonidos (no hay nada bajado de internet) y se bajan recién cuando hacen falta.
 */
import map from '../assets/sonidos/sonidos.json';

type Pack = keyof typeof map;
export type SoundName = keyof typeof map.riego.sonidos | keyof typeof map.tarjetas.sonidos;
/** Cómo suena la música: como desde otra pieza, tranquila o de frente. */
export type MusicMood = 'lejos' | 'calma' | 'cerca';

const FILES: Record<Pack | 'musica', string> = {
  riego: new URL('../assets/sonidos/riego.mp3', import.meta.url).href,
  tarjetas: new URL('../assets/sonidos/tarjetas.mp3', import.meta.url).href,
  musica: new URL('../assets/sonidos/musica.mp3', import.meta.url).href,
};
/** La música (arte/sonidos/musica.mjs): 16 compases a 90 por minuto, con un poco de más de cada lado para que el loop no se note. */
const LOOP_START = 0.25;
const LOOP_SECONDS = 128 / 3;
const MOODS: Record<MusicMood, { cutoff: number; volume: number }> = {
  lejos: { cutoff: 650, volume: 0.6 },
  calma: { cutoff: 1500, volume: 0.52 },
  cerca: { cutoff: 18000, volume: 0.6 },
};
const EFFECTS_VOLUME = 0.9;
/** Si un sonido tarda más que esto en estar listo, ya no va con lo que se ve: no suena. */
const TOO_LATE = 0.5;
const PREFERENCE_KEY = 'cultiveta_sonidos';

/* ---------- el parlante ---------- */

const hasWindow = typeof window !== 'undefined';
const AudioCtx = hasWindow ? window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext : undefined;
let speaker: AudioContext | null = null;
let output: AudioNode | null = null;

export function getSpeaker(): AudioContext | null {
  if (speaker || !AudioCtx) return speaker;
  try {
    speaker = new AudioCtx();
  } catch {
    return null;
  }
  speaker.addEventListener?.('statechange', changed);
  return speaker;
}

/** Un toque destraba el parlante. También lo despierta si una llamada o cambiar de app lo cortó. */
function unlock() {
  const ctx = getSpeaker();
  if (!ctx || ctx.state === 'running') return;
  ctx
    .resume()
    .then(() => {
      // un sonido mudo de un instante: así iOS lo da por habilitado
      const src = ctx.createBufferSource();
      src.buffer = ctx.createBuffer(1, 1, 22050);
      src.connect(ctx.destination);
      src.start(0);
      changed();
    })
    .catch(() => undefined);
}
if (hasWindow) for (const event of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(event, unlock, { capture: true, passive: true });

/** Todo sale por acá: si se juntan la música y varios efectos, no satura (medido: unos -14 LUFS, con el pico en -3 dB). */
function mixer(ctx: AudioContext): AudioNode {
  if (!output) {
    const limiter = ctx.createDynamicsCompressor();
    const volume = ctx.createGain();
    limiter.threshold.value = -9;
    limiter.knee.value = 3;
    limiter.ratio.value = 16;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.1;
    volume.gain.value = 0.85;
    limiter.connect(volume).connect(ctx.destination);
    output = limiter;
  }
  return output;
}

/* ---------- la preferencia (de este celular) y el estado ---------- */

const listeners = new Set<() => void>();
export function subscribeSound(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
function changed() {
  syncMusic();
  listeners.forEach((f) => f());
}

let on = true;
try {
  on = !hasWindow || localStorage.getItem(PREFERENCE_KEY) !== 'no';
} catch {
  // sin almacenamiento: con sonido
}
export const isSoundOn = () => on;
/** Se quiere escuchar, pero el celular todavía no deja: falta un toque. */
export const isSoundBlocked = () => on && !!AudioCtx && speaker?.state !== 'running';

export function setSoundOn(value: boolean) {
  on = value;
  try {
    localStorage.setItem(PREFERENCE_KEY, value ? 'si' : 'no');
  } catch {
    // queda para esta vez
  }
  if (value) unlock();
  changed();
}

/* ---------- los archivos ---------- */

interface LoadedSound {
  buffer: AudioBuffer;
  /** Cuánto se corrió todo: cada celular le agrega distinto silencio al principio del MP3. */
  shift: number;
}
const loaded = new Map<Pack | 'musica', Promise<LoadedSound>>();

/** Los archivos de efectos traen un pulso al principio: donde aparece, se sabe cuánto se corrieron. */
export function findShift(samples: Float32Array, sampleRate: number, mark: number): number {
  const end = Math.min(samples.length, Math.round(sampleRate * (mark + 0.15)));
  let peak = 0;
  for (let i = 1; i < end; i++) if (Math.abs(samples[i]) > Math.abs(samples[peak])) peak = i;
  return Math.abs(samples[peak]) > 0.25 ? peak / sampleRate - mark : 0;
}

function load(name: Pack | 'musica'): Promise<LoadedSound> {
  const running = loaded.get(name);
  if (running) return running;
  const job = (async () => {
    const ctx = getSpeaker();
    if (!ctx) throw new Error('Este navegador no reproduce sonidos');
    const res = await fetch(FILES[name]);
    if (!res.ok) throw new Error(`No se pudo bajar el sonido (${res.status})`);
    const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    return { buffer, shift: name === 'musica' ? 0 : findShift(buffer.getChannelData(0), buffer.sampleRate, map[name].marca) };
  })();
  loaded.set(name, job);
  job.catch(() => loaded.delete(name)); // se puede volver a intentar (por ejemplo, al recuperar la señal)
  return job;
}

/** Deja los sonidos listos antes de que hagan falta. */
export function preloadSounds(...names: (Pack | 'musica')[]) {
  if (on) names.forEach((name) => load(name).catch(() => undefined));
}

/* ---------- los efectos ---------- */

interface PlayOptions {
  /** En cuántos segundos. */
  delay?: number;
  volume?: number;
  /** De -1 (izquierda) a 1 (derecha). */
  pan?: number;
  /** Velocidad: 2 es una octava más agudo. */
  rate?: number;
}

export function playSound(name: SoundName, { delay = 0, volume = 1, pan = 0, rate = 1 }: PlayOptions = {}) {
  const ctx = speaker;
  // con el parlante trabado no se guarda para después: sonaría todo junto al destrabarse
  if (!on || !ctx || ctx.state !== 'running') return;
  const pack: Pack = name in map.riego.sonidos ? 'riego' : 'tarjetas';
  const [start, length] = (map[pack].sonidos as Record<string, number[]>)[name];
  const at = ctx.currentTime + delay;
  load(pack)
    .then(({ buffer, shift }) => {
      const late = Math.max(0, ctx.currentTime - at);
      if (!on || late > TOO_LATE) return;
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      src.buffer = buffer;
      src.playbackRate.value = rate;
      gain.gain.value = volume * EFFECTS_VOLUME;
      src.connect(gain);
      if (pan && ctx.createStereoPanner) {
        const panner = ctx.createStereoPanner();
        panner.pan.value = Math.max(-1, Math.min(1, pan));
        gain.connect(panner).connect(mixer(ctx));
      } else {
        gain.connect(mixer(ctx));
      }
      // si llegó tarde, entra por donde ya iría
      src.start(Math.max(ctx.currentTime, at), Math.max(0, start + shift + late * rate), length - late * rate);
    })
    .catch(() => undefined);
}

/* ---------- la música ---------- */

let wanted: MusicMood | null = null;
let music: { source: AudioBufferSourceNode; filter: BiquadFilterNode; gain: GainNode } | null = null;

/** El iPhone en silencio calla los efectos, pero no la música: es algo que la persona puso (como un video). */
function audioSession(type: 'playback' | 'auto') {
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
  if (session) session.type = type;
}

/** Pone la música, le cambia el ánimo o (con null) la saca. Si falta un toque, arranca sola cuando llega. */
export function setMusic(mood: MusicMood | null) {
  wanted = mood;
  syncMusic();
}

function syncMusic() {
  const ctx = speaker;
  if (!ctx) return;
  // en segundo plano se corta (en Android seguiría sonando con la pantalla apagada) y vuelve al volver
  if (!wanted || !on || document.hidden) {
    if (!music) return;
    const { source, gain } = music;
    music = null;
    gain.gain.cancelScheduledValues(ctx.currentTime);
    gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12);
    source.stop(ctx.currentTime + 0.7);
    audioSession('auto');
    return;
  }
  const { cutoff, volume } = MOODS[wanted];
  if (music) {
    music.filter.frequency.setTargetAtTime(cutoff, ctx.currentTime, 0.14);
    music.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.14);
    return;
  }
  if (ctx.state !== 'running') return;
  audioSession('playback');
  load('musica')
    .then(({ buffer }) => {
      if (music || !wanted || !on || document.hidden) return;
      const source = ctx.createBufferSource();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      source.buffer = buffer;
      source.loop = true;
      source.loopStart = LOOP_START;
      source.loopEnd = LOOP_START + LOOP_SECONDS;
      filter.type = 'lowpass';
      filter.frequency.value = MOODS[wanted].cutoff;
      gain.gain.value = 0;
      gain.gain.setTargetAtTime(MOODS[wanted].volume, ctx.currentTime, 0.1);
      source.connect(filter).connect(gain).connect(mixer(ctx));
      source.start(0, LOOP_START);
      music = { source, filter, gain };
    })
    .catch(() => undefined);
}

if (hasWindow) {
  document.addEventListener('visibilitychange', () => {
    if (wanted && !document.hidden) unlock(); // el iPhone puede haber cortado el parlante
    syncMusic();
  });
}
