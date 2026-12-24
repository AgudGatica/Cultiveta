// La música de los mazos de Cultiveta IA («Tu semana» y el diagnóstico): la del video, hecha loop.
// 90 pulsos por minuto, 16 compases (42,67 s), La menor. Uso: node arte/sonidos/musica.mjs <salida.wav>
//
// El archivo trae un poco del final antes del principio y un poco del principio después del final (MARGEN de cada lado):
// así, aunque cada celular le agregue unos milisegundos de silencio al MP3, el loop se corta en cualquier punto y no se nota.
import { SR, TAU, Pista, dado, db, emparejar, env, filtro, guardarWav, hz, imagen, medir, sala } from './sintetizador.mjs';

const T = 60 / 90; // un tiempo
const C = 4 * T; // un compás
export const COMPASES = 16;
export const LARGO = COMPASES * C;
export const MARGEN = 0.25;

const { azar, ruido } = dado(12345);
const pista = () => new Pista(LARGO, true);
const bateria = pista(), bajo = pista(), teclas = pista(), kalimba = pista();
const N = bateria.n;
const agacha = new Float32Array(N).fill(1); // el bombo hace lugar: baja un poco lo demás

/* ---------- batería ---------- */
function bombo(t, v = 1) {
  let fase = 0;
  const clic = filtro('alto', 1800);
  bateria.tocar(t, 0.42, 0.95 * v, 0, (s) => {
    fase += (TAU * (47 + 120 * Math.exp(-s / 0.018) + 26 * Math.exp(-s / 0.09))) / SR;
    return Math.tanh(1.5 * Math.sin(fase) * env(s, 0.001, 0.15)) + clic(ruido()) * Math.exp(-s / 0.003) * 0.35;
  });
  const i0 = Math.round(t * SR);
  for (let i = 0; i < SR * 0.24; i++) { const k = (i0 + i) % N; agacha[k] = Math.min(agacha[k], 1 - 0.45 * v * Math.exp(-i / SR / 0.08)); }
}
function redoblante(t, v = 1) {
  const hp = filtro('alto', 1300), bp = filtro('banda', 2600, 0.6);
  bateria.tocar(t, 0.32, 0.5 * v, 0.04, (s) => {
    const n = ruido();
    const palma = (Math.exp(-s / 0.004) + 0.8 * Math.exp(-Math.abs(s - 0.011) / 0.004) + 0.8 * Math.exp(-Math.abs(s - 0.021) / 0.005)) * 0.5;
    return bp(n) * (palma + Math.exp(-s / 0.075)) * 1.5 + hp(n) * Math.exp(-s / 0.055) * 0.35 + Math.sin(TAU * (178 + 40 * Math.exp(-s / 0.012)) * s) * Math.exp(-s / 0.05) * 0.7;
  });
}
function platillo(t, v = 1, abierto = false) {
  const hp = filtro('alto', 7800), hp2 = filtro('alto', 6500);
  bateria.tocar(t, abierto ? 0.3 : 0.07, 0.27 * v, 0.22, (s) => hp2(hp(ruido())) * env(s, 0.0008, abierto ? 0.085 : 0.018) * 1.8);
}
function choque(t, v = 1) {
  const hp = filtro('alto', 4200);
  bateria.tocar(t, 2.6, 0.16 * v, -0.15, (s) => hp(ruido()) * env(s, 0.002, 0.75));
}
const semi = (compas, paso) => compas * C + (paso * T) / 4 + (paso % 2 ? 0.026 : 0); // semicorcheas con swing
function compasRitmo(c, { bombos = [0, 7, 10], cajas = [4, 12], abierto = false, v = 1 } = {}) {
  for (const p of bombos) bombo(semi(c, p), p === 0 ? v : 0.82 * v);
  for (const p of cajas) redoblante(semi(c, p), p > 12 ? 0.7 * v : v);
  for (let p = 0; p < 16; p++) {
    if (p % 2 && azar() > 0.34) continue;
    platillo(semi(c, p) + ruido() * 0.002, (p % 4 === 0 ? 0.75 : p % 2 ? 0.4 : 1) * (0.85 + azar() * 0.3) * v, abierto && p === 14);
  }
}

/* ---------- armonía: La menor, Fa, Re menor, Mi ---------- */
const ACORDES = [
  { bajo: 33, notas: [55, 59, 60, 64] },
  { bajo: 29, notas: [57, 60, 64, 67] },
  { bajo: 38, notas: [53, 57, 60, 64] },
  { bajo: 28, notas: [56, 62, 64, 67] },
];
function tecla(t, m, largo, v, brillo = 1) {
  const f = hz(m), lp = filtro('bajo', 1700 + 2300 * brillo * v), corte = filtro('alto', 210, 0.6);
  const sus = (s) => (s < largo ? 1 : Math.exp(-(s - largo) / 0.09));
  teclas.tocar(t, largo + 0.5, 0.1 * v, (m - 60) / 26, (s) => {
    const mod = Math.sin(TAU * f * s) * (1.5 * Math.exp(-s / 0.35) + 0.35) * brillo;
    const campana = Math.sin(TAU * f * 7.01 * s) * Math.exp(-s / 0.05) * 0.22 * brillo;
    return corte(lp(Math.sin(TAU * f * 1.0015 * s + mod) + 0.3 * Math.sin(TAU * f * 2 * s) * Math.exp(-s / 0.5) + campana)) * env(s, 0.004, 1.5) * sus(s) * (1 + 0.16 * Math.sin(TAU * 4.6 * s));
  });
}
function acorde(c, { brillo = 0.9, v = 1 } = {}) {
  ACORDES[c % 4].notas.forEach((m, k) => {
    tecla(semi(c, 0) + k * 0.012, m, T * 2.1, v, brillo);
    tecla(semi(c, 10) + k * 0.008, m, T * 0.55, 0.72 * v, brillo);
  });
}
function notaBajo(t, m, largo, v = 1) {
  const f = hz(m), lp = filtro('bajo', 520, 0.9);
  let fase = 0;
  bajo.tocar(t, largo + 0.08, 0.42 * v, 0, (s) => {
    fase += f / SR;
    const sierra = 2 * (fase % 1) - 1;
    const e = Math.min(1, s / 0.006) * (s < largo ? 0.55 + 0.45 * Math.exp(-s / 0.22) : Math.exp(-(s - largo) / 0.03) * 0.6);
    return Math.tanh((Math.sin(TAU * fase) + lp(sierra) * 0.62) * 1.35) * e;
  });
}
function lineaBajo(c, v = 1) {
  const b = ACORDES[c % 4].bajo, sig = ACORDES[(c + 1) % 4].bajo;
  notaBajo(semi(c, 0), b, T * 1.35, v);
  notaBajo(semi(c, 7), b, T * 0.3, 0.8 * v);
  notaBajo(semi(c, 10), b + 12, T * 0.42, 0.75 * v);
  notaBajo(semi(c, 14), sig + (sig > b ? -2 : 2), T * 0.36, 0.7 * v);
}
function kali(t, m, v = 1, pan = 0) {
  const f = hz(m);
  kalimba.tocar(t, 1.1, 0.17 * v, pan, (s) => Math.sin(TAU * f * s) * env(s, 0.002, 0.3) + Math.sin(TAU * f * 2.003 * s) * 0.28 * Math.exp(-s / 0.12) + Math.sin(TAU * f * 5.42 * s) * 0.2 * Math.exp(-s / 0.03));
}
// Frases de dos compases (paso, nota): la A va sobre La menor y Fa; la B, sobre Re menor y Mi
const FRASE_A = [[0, 76], [3, 74], [6, 72], [8, 69], [14, 72], [16, 74], [19, 72], [22, 69], [24, 67], [28, 69]];
const FRASE_B = [[0, 77], [3, 76], [6, 74], [8, 72], [12, 74], [14, 76], [16, 76], [20, 74], [24, 71], [28, 68]];
const frase = (c, notas, v = 1) => notas.forEach(([p, m], k) => kali(semi(c, p), m, v * (k % 3 ? 0.8 : 1), k % 2 ? 0.3 : -0.3));

/* ---------- arreglo ---------- */
for (let c = 0; c < COMPASES; c++) {
  const descanso = c === 8 || c === 9; // a la mitad baja un poco, para que no canse
  acorde(c, { brillo: descanso ? 0.5 : 0.9 });
  compasRitmo(c, {
    bombos: descanso ? [0, 10] : c % 2 ? [0, 7, 10] : [0, 3, 10],
    cajas: descanso ? [8] : c === 7 || c === 15 ? [4, 12, 15] : [4, 12],
    abierto: c % 4 === 3,
    v: descanso ? 0.8 : 1,
  });
  lineaBajo(c, descanso ? 0.8 : 1);
}
choque(0, 0.8); choque(10 * C, 0.7);
frase(2, FRASE_B, 0.7); frase(4, FRASE_A, 0.9); frase(6, FRASE_B, 1); frase(10, FRASE_B, 0.7); frase(12, FRASE_A, 1); frase(14, FRASE_B, 1);

/* ---------- mezcla ---------- */
// Eco de la kalimba (corchea con puntillo, cruzado). Dos vueltas: el eco del final ya suena en el principio
{
  const d = Math.round(T * 0.75 * SR), l0 = kalimba.l.slice(), r0 = kalimba.r.slice();
  for (let v = 0; v < 2; v++) for (let i = 0; i < N; i++) {
    const k = (i - d + N) % N, l = l0[i] + kalimba.r[k] * 0.32, r = r0[i] + kalimba.l[k] * 0.32;
    kalimba.l[i] = l; kalimba.r[i] = r;
  }
}
const envio = (lado) => Float32Array.from({ length: N }, (_, i) => bateria[lado][i] * 0.1 + teclas[lado][i] * 0.35 + kalimba[lado][i] * 0.4);
const salaL = sala(envio('l'), [29.7, 37.1, 41.1, 43.7], 0.78, 0.35, true), salaR = sala(envio('r'), [30.9, 36.1, 42.3, 45.1], 0.78, 0.35, true);

const mezcla = pista();
{
  const bp = filtro('banda', 2600, 0.8), lp = filtro('bajo', 3000), hpL = filtro('alto', 32), hpR = filtro('alto', 32);
  for (let i = 0; i < N; i++) {
    const a = agacha[i], pua = bp(azar() < 0.00012 ? ruido() * 9 : 0) * 0.35 + lp(ruido()) * 0.0035; // un poquito de disco viejo
    mezcla.l[i] = hpL(bateria.l[i] * 0.8 + (bajo.l[i] * 0.72 + teclas.l[i] * 2.1 + kalimba.l[i] * 1.5) * a + pua + salaL[i] * a);
    mezcla.r[i] = hpR(bateria.r[i] * 0.8 + (bajo.r[i] * 0.72 + teclas.r[i] * 2.1 + kalimba.r[i] * 1.5) * a + pua + salaR[i] * a);
  }
}
emparejar(mezcla, 0.89);

// Con los márgenes de cada lado
const m = Math.round(MARGEN * SR), salida = new Pista(LARGO + 2 * MARGEN);
for (let i = 0; i < salida.n; i++) { const k = (i - m + N) % N; salida.l[i] = mezcla.l[k]; salida.r[i] = mezcla.r[k]; }

const archivo = process.argv[2];
guardarWav(archivo, salida);
imagen(archivo.replace(/\.wav$/, '.png'), salida);

/* ---------- control ---------- */
let salto = 0, normal = 0;
for (let i = 1; i < N; i++) normal = Math.max(normal, Math.abs(mezcla.l[i] - mezcla.l[i - 1]));
salto = Math.abs(mezcla.l[0] - mezcla.l[N - 1]);
console.log('música', (salida.n / SR).toFixed(2), 's ·', JSON.stringify(medir(salida)));
console.log('costura del loop:', db(salto).toFixed(1), 'dB (el salto más grande dentro de la música es de', db(normal).toFixed(1), 'dB)');
