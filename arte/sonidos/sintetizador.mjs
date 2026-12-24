// Piezas para hacer los sonidos de Cultiveta con código (nada grabado ni bajado de internet, así no hay licencias).
// Las usan musica.mjs y efectos.mjs. Como no se pueden escuchar mientras se hacen, medir() e imagen() los controlan.
import fs from 'node:fs';
import zlib from 'node:zlib';

export const SR = 48000;
export const TAU = Math.PI * 2;
export const hz = (nota) => 440 * 2 ** ((nota - 69) / 12);
export const env = (t, ataque, caida) => (t < ataque ? t / ataque : Math.exp(-(t - ataque) / caida));

/** Azar con semilla: el mismo script da siempre el mismo sonido. */
export function dado(semilla) {
  let s = semilla >>> 0;
  const azar = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  return { azar, ruido: () => azar() * 2 - 1, entre: (a, b) => a + (b - a) * azar() };
}

/** Una pista estéreo. Con `vuelta`, lo que pasa del final sigue en el principio (para que un loop no se corte). */
export class Pista {
  constructor(segundos, vuelta = false) {
    this.n = Math.round(segundos * SR);
    this.vuelta = vuelta;
    this.l = new Float32Array(this.n);
    this.r = new Float32Array(this.n);
  }
  /** Suma un sonido: f(t, i) devuelve la muestra; pan de -1 (izquierda) a 1 (derecha). */
  tocar(cuando, largo, vol, pan, f) {
    const i0 = Math.round(cuando * SR), n = Math.round(largo * SR);
    const a = ((pan + 1) * Math.PI) / 4, gl = Math.cos(a) * vol * Math.SQRT2, gr = Math.sin(a) * vol * Math.SQRT2;
    for (let i = 0; i < n; i++) {
      let k = i0 + i;
      if (this.vuelta) k = ((k % this.n) + this.n) % this.n;
      const s = f(i / SR, i) * Math.min(1, (n - i) / 200); // sin "clic" al cortar
      if (k < 0 || k >= this.n) continue;
      this.l[k] += s * gl;
      this.r[k] += s * gr;
    }
  }
}

/** Filtro de segundo orden (fórmulas de Robert Bristow-Johnson). */
export function filtro(tipo, f0, q = 0.707) {
  let b0, b1, b2, a1, a2, x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  const poner = (f, Q = q) => {
    const w = (TAU * Math.min(f, SR * 0.45)) / SR, c = Math.cos(w), al = Math.sin(w) / (2 * Q), a0 = 1 + al;
    if (tipo === 'bajo') { b0 = (1 - c) / 2 / a0; b1 = (1 - c) / a0; b2 = b0; }
    else if (tipo === 'alto') { b0 = (1 + c) / 2 / a0; b1 = -(1 + c) / a0; b2 = b0; }
    else { b0 = al / a0; b1 = 0; b2 = -b0; }
    a1 = (-2 * c) / a0; a2 = (1 - al) / a0;
  };
  poner(f0);
  const p = (x) => { const y = b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
  p.poner = poner;
  return p;
}

/** Sala chica (Schroeder): cuatro peines y dos pasatodo. En un loop se da una vuelta de más para que la cola ya esté al empezar. */
export function sala(entrada, tiempos, fb, brillo = 0.35, vuelta = false) {
  const n = entrada.length, vueltas = vuelta ? 2 : 1, out = new Float32Array(n);
  for (const ms of tiempos) {
    const d = Math.round((ms / 1000) * SR), b = new Float32Array(d);
    let lp = 0, k = 0;
    for (let v = 0; v < vueltas; v++) for (let i = 0; i < n; i++) {
      const y = b[k];
      lp += (y - lp) * brillo;
      b[k] = entrada[i] + lp * fb;
      if (v === vueltas - 1) out[i] += y * 0.25;
      k = (k + 1) % d;
    }
  }
  for (const ms of [5.1, 1.7]) {
    const d = Math.round((ms / 1000) * SR), b = new Float32Array(d), copia = out.slice();
    let k = 0;
    for (let v = 0; v < vueltas; v++) for (let i = 0; i < n; i++) {
      const y = b[k], x = copia[i] + y * 0.6;
      if (v === vueltas - 1) out[i] = y - x * 0.6;
      b[k] = x;
      k = (k + 1) % d;
    }
  }
  return out;
}

/** Satura suave y deja el pico en `pico` (0 a 1). Devuelve la ganancia usada. */
export function emparejar(p, pico = 0.89, empuje = 1.05) {
  let max = 0;
  for (let i = 0; i < p.n; i++) {
    p.l[i] = Math.tanh(p.l[i] * empuje);
    p.r[i] = Math.tanh(p.r[i] * empuje);
    max = Math.max(max, Math.abs(p.l[i]), Math.abs(p.r[i]));
  }
  const g = pico / (max || 1);
  for (let i = 0; i < p.n; i++) { p.l[i] *= g; p.r[i] *= g; }
  return g;
}

export function guardarWav(archivo, p) {
  const buf = Buffer.alloc(44 + p.n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + p.n * 4, 4); buf.write('WAVEfmt ', 8); buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
  buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(p.n * 4, 40);
  const s16 = (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < p.n; i++) { buf.writeInt16LE(s16(p.l[i]), 44 + i * 4); buf.writeInt16LE(s16(p.r[i]), 46 + i * 4); }
  fs.writeFileSync(archivo, buf);
}

/* ---------- control ---------- */
export const db = (x) => 20 * Math.log10(Math.max(x, 1e-9));

/** Volumen que se percibe (LUFS aproximado), pico y cuánto hay en cada zona, entre dos segundos. */
export function medir(p, desde = 0, hasta = p.n / SR) {
  const a = Math.round(desde * SR), b = Math.min(p.n, Math.round(hasta * SR));
  const k1 = [filtro('alto', 60, 0.5), filtro('alto', 60, 0.5)], sh = [filtro('alto', 1700), filtro('alto', 1700)];
  const largo = Math.min(Math.round(0.4 * SR), b - a), bloques = [];
  let suma = 0, n = 0, pico = 0;
  for (let i = a; i < b; i++) {
    pico = Math.max(pico, Math.abs(p.l[i]), Math.abs(p.r[i]));
    const x0 = k1[0](p.l[i]), y0 = k1[1](p.r[i]), x = x0 + sh[0](x0) * 0.58, y = y0 + sh[1](y0) * 0.58;
    suma += x * x + y * y;
    if (++n === largo) { bloques.push(suma / n); suma = 0; n = 0; }
  }
  const l = (e) => -0.691 + 10 * Math.log10(Math.max(e, 1e-12)), prom = (v) => v.reduce((s, e) => s + e, 0) / Math.max(1, v.length);
  const vivos = bloques.filter((e) => l(e) > -70), fuertes = vivos.filter((e) => l(e) > l(prom(vivos)) - 10);
  const zonas = {};
  for (const [nombre, lo, hi] of [['30-150', 30, 150], ['150-600', 150, 600], ['600-3k', 600, 3000], ['3k-12k', 3000, 12000]]) {
    const fa = filtro('alto', lo), fb = filtro('bajo', hi);
    let s = 0;
    for (let i = a; i < b; i++) { const x = fb(fa((p.l[i] + p.r[i]) / 2)); s += x * x; }
    zonas[nombre] = +db(Math.sqrt(s / (b - a))).toFixed(1);
  }
  return { lufs: +l(prom(fuertes)).toFixed(1), pico: +db(pico).toFixed(1), zonas };
}

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -TAU / len;
    for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(ang * k), s = Math.sin(ang * k), a = i + k, b = a + len / 2;
      const xr = re[b] * c - im[b] * s, xi = re[b] * s + im[b] * c;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
    }
  }
}

/** El sonido en una imagen: arriba la onda; abajo el espectrograma, de 60 Hz a 16 kHz, con una línea cada décima de segundo. */
export function imagen(archivo, p, { ancho = 1400, alto = 420, desde = 0, hasta = p.n / SR } = {}) {
  const N = 2048, onda = 90, px = Buffer.alloc((ancho * 3 + 1) * (alto + onda)), a = desde * SR, tramo = (hasta - desde) * SR;
  const punto = (x, y, r, g, b) => { const o = y * (ancho * 3 + 1) + 1 + x * 3; px[o] = r; px[o + 1] = g; px[o + 2] = b; };
  for (let x = 0; x < ancho; x++) {
    const i0 = Math.floor(a + (x / ancho) * tramo), i1 = Math.floor(a + ((x + 1) / ancho) * tramo);
    let max = 0;
    for (let i = i0; i < i1 && i < p.n; i++) max = Math.max(max, Math.abs(p.l[i] + p.r[i]) / 2);
    for (let y = 0; y < onda; y++) punto(x, y, ...(Math.abs(y - onda / 2) < max * onda / 2 ? [232, 255, 58] : [17, 17, 17]));
    const re = new Float64Array(N), im = new Float64Array(N), c = Math.floor((i0 + i1) / 2) - N / 2;
    for (let i = 0; i < N; i++) { const k = c + i; if (k >= 0 && k < p.n) re[i] = ((p.l[k] + p.r[k]) / 2) * (0.5 - 0.5 * Math.cos((TAU * i) / N)); }
    fft(re, im);
    for (let y = 0; y < alto; y++) {
      const f = 60 * (16000 / 60) ** (1 - y / alto), b = Math.max(1, Math.round((f * N) / SR));
      const v = Math.max(0, Math.min(1, (db(Math.hypot(re[b], im[b]) / (N / 4)) + 85) / 75));
      punto(x, y + onda, Math.round(255 * Math.min(1, v * 1.8)), Math.round(255 * Math.max(0, v * 1.7 - 0.6)), Math.round(255 * Math.max(0, Math.sin(v * Math.PI) * 0.6)));
    }
  }
  for (let d = Math.ceil(desde * 10); d / 10 < hasta; d++) {
    const x = Math.round(((d / 10 - desde) / (hasta - desde)) * ancho);
    for (let y = onda; y < onda + (d % 10 ? 8 : 26); y++) if (x < ancho) punto(x, y, 255, 255, 255);
  }
  const trozo = (tipo, datos) => {
    const largo = Buffer.alloc(4), crc = Buffer.alloc(4), cuerpo = Buffer.concat([Buffer.from(tipo), datos]);
    largo.writeUInt32BE(datos.length); crc.writeUInt32BE(zlib.crc32(cuerpo));
    return Buffer.concat([largo, cuerpo, crc]);
  };
  const cab = Buffer.alloc(13);
  cab.writeUInt32BE(ancho, 0); cab.writeUInt32BE(alto + onda, 4); cab[8] = 8; cab[9] = 2;
  fs.writeFileSync(archivo, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), trozo('IHDR', cab), trozo('IDAT', zlib.deflateSync(px)), trozo('IEND', Buffer.alloc(0))]));
}
