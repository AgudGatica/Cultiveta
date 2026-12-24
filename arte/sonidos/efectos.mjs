// Los efectos de Cultiveta: el agua y el festejo del riego, y los ruiditos de los mazos de tarjetas.
// Uso: node arte/sonidos/efectos.mjs <carpeta de salida>
// Deja riego.wav, tarjetas.wav (cada uno con varios sonidos en fila) y sonidos.json (dónde empieza y cuánto dura cada uno).
//
// Los archivos arrancan con una marca (un pulso corto y fuerte a los 50 ms): cada celular le agrega distinto silencio al MP3,
// y la app busca esa marca para saber cuánto se corrió todo.
import fs from 'node:fs';
import path from 'node:path';
import { SR, TAU, Pista, dado, emparejar, env, filtro, guardarWav, hz, imagen, medir, sala } from './sintetizador.mjs';

const carpeta = process.argv[2];
fs.mkdirSync(carpeta, { recursive: true });

/* ==========================================================================
   Agua. Cada gota, chorro o "glu" son burbujas: una burbuja de radio r (en metros) suena a 3/r hertz, se apaga
   más rápido cuanto más chica es, y su tono sube mientras sale a la superficie (van den Doel, 2005).
   ========================================================================== */
function burbuja(p, t, r, vol, pan, subida = 0.1) {
  const f0 = 3 / r, d = 0.13 / r + 0.0072 * r ** -1.5, sigma = subida * d, largo = Math.min(0.5, 6 / d + 0.004);
  let fase = 0;
  p.tocar(t, largo, vol, pan, (s) => {
    fase += (TAU * f0 * (1 + sigma * s)) / SR;
    return Math.sin(fase) * Math.min(1, s / 0.0012) * Math.exp(-d * s);
  });
}
/** Una gota que cae en el agua: el golpecito y, un instante después, su burbuja (el "plip"). */
function gota(p, g, t, r, vol, pan) {
  const hp = filtro('alto', 2500);
  p.tocar(t, 0.012, vol * 0.25, pan, (s) => hp(g.ruido()) * Math.exp(-s / 0.002));
  burbuja(p, t + 0.012 + r * 1.5, r, vol, pan, 0.16);
}

const IMPACTO = 0.69; // cuando la ola de la animación llega abajo

function agua() {
  const p = new Pista(3.3), g = dado(420);
  // 1. Las primeras gotas, mientras llueve
  const lluvia = [0.02, 0.07, 0.1, 0.16, 0.19, 0.25, 0.28, 0.33, 0.36, 0.4, 0.43, 0.46];
  lluvia.forEach((t, k) => gota(p, g, t + g.entre(0, 0.015), g.entre(0.0013, 0.0034), g.entre(0.16, 0.3), (k % 2 ? 1 : -1) * g.entre(0.2, 0.85)));
  // 2. La ola que baja: se acerca, así que crece y se abre
  for (const lado of [-0.8, 0.8]) {
    const bp = filtro('banda', 400, 0.7), hp = filtro('alto', 250), lp = filtro('bajo', 3200);
    let rizo = 1;
    p.tocar(0.14, IMPACTO - 0.14 + 0.05, 0.75, lado, (s, i) => {
      const k = Math.min(1, s / (IMPACTO - 0.14));
      if (i % 40 === 0) { bp.poner(380 + 1500 * k ** 1.7, 0.7); rizo += (g.azar() ** 1.6 * 2.2 - rizo) * 0.22; }
      return lp(hp(bp(g.ruido()))) * k ** 2.4 * rizo * (s < IMPACTO - 0.14 ? 1 : Math.exp(-(s - IMPACTO + 0.14) / 0.02));
    });
  }
  for (let k = 0; k < 120; k++) { const u = g.azar() ** 0.5; burbuja(p, 0.18 + u * (IMPACTO - 0.2), 0.0011 * 5 ** g.azar(), 0.3 * u * g.azar(), g.entre(-0.9, 0.9)); }
  // 3. ¡SPLASH! El golpe grave (con armónicos, para que se note en el parlante del celular), la cachetada y la corona de agua
  let fase = 0;
  p.tocar(IMPACTO - 0.004, 0.4, 0.5, 0, (s) => { fase += (TAU * (92 + 240 * Math.exp(-s / 0.028))) / SR; return Math.tanh(2.2 * Math.sin(fase)) * env(s, 0.002, 0.06); });
  for (const lado of [-0.75, 0.75]) {
    const hp = filtro('alto', 350), lp = filtro('bajo', 3800, 0.6), corona = filtro('banda', 2400, 0.6), suave = filtro('bajo', 5200, 0.6), cola = filtro('banda', 1100, 0.6);
    let grano = 1;
    p.tocar(IMPACTO, 1.3, 0.8, lado, (s, i) => {
      const n = g.ruido();
      if (i % 96 === 0) { grano += (g.azar() ** 3 * 3.6 - grano) * 0.7; corona.poner(1900 * Math.exp(-s / 0.35) + 800, 0.6); cola.poner(1000 * Math.exp(-s / 0.6) + 320, 0.6); }
      return lp(hp(n)) * (Math.exp(-s / 0.014) * 0.8 + Math.exp(-s / 0.055) * 0.24) + suave(corona(n)) * grano * env(s, 0.02, 0.17) * 0.7 + cola(n) * env(s, 0.05, 0.34) * 0.3;
    });
  }
  // Las burbujas del golpe: muchas y chicas, cada vez menos, y unas pocas grandes que son las que dan el "plosh"
  for (let k = 0; k < 420; k++) { const t = -Math.log(1 - g.azar() * 0.985) * 0.19, r = 0.0009 * 8.5 ** g.azar(); burbuja(p, IMPACTO + 0.01 + t, r, 0.5 * g.azar() ** 1.7 * Math.exp(-t / 0.55) * (0.5 + r * 110), g.entre(-0.95, 0.95), 0.13); }
  [[0.035, 0.0118], [0.075, 0.0094], [0.13, 0.0104]].forEach(([d, r], k) => burbuja(p, IMPACTO + d, r, 0.95 - k * 0.14, [0, -0.35, 0.35][k], 0.2));
  // 4. La pantalla llena de agua: "glu, glu, glu"
  [0.9, 0.965, 1.045, 1.11, 1.2, 1.29, 1.36, 1.46].forEach((t, k) => burbuja(p, t, [0.0082, 0.0066, 0.0074, 0.0055, 0.0069, 0.0058, 0.0063, 0.005][k], 0.62 - k * 0.04, k % 2 ? 0.45 : -0.45, 0.24));
  // 5. El agua se va por abajo
  for (const lado of [-0.7, 0.7]) {
    const bp = filtro('banda', 1300, 0.9), lp = filtro('bajo', 3000);
    let rizo = 1;
    p.tocar(1.12, 0.95, 0.38, lado, (s, i) => { const k = s / 0.95; if (i % 96 === 0) { bp.poner(1400 * (1 - k) ** 1.3 + 360, 0.9); rizo += (g.azar() ** 2 * 2.8 - rizo) * 0.5; } return lp(bp(g.ruido())) * Math.sin(Math.PI * k ** 0.7) ** 1.4 * rizo; });
  }
  for (let k = 0; k < 150; k++) { const u = g.azar(); burbuja(p, 1.12 + u * 0.85, 0.0013 * 4.6 ** g.azar(), 0.3 * (1 - u) ** 0.8 * g.azar() ** 1.4, g.entre(-0.85, 0.85), 0.15); }
  // 6. Las últimas gotitas, cada vez más separadas
  [[1.93, 0.0021, 0.4], [2.06, 0.0028, -0.5], [2.24, 0.0018, 0.1], [2.47, 0.0024, -0.2], [2.78, 0.002, 0.45]].forEach(([t, r, pan], k) => gota(p, g, t, r, 0.36 - k * 0.045, pan));
  return conSala(p, 0.2, 0.74, 0.4);
}

/** Le suma una sala chica (cuánto, cuánto dura y qué tan brillante). */
function conSala(p, cuanto, fb = 0.78, brillo = 0.35) {
  const l = sala(p.l, [29.7, 37.1, 41.1, 43.7], fb, brillo), r = sala(p.r, [30.9, 36.1, 42.3, 45.1], fb, brillo);
  for (let i = 0; i < p.n; i++) { p.l[i] += l[i] * cuanto; p.r[i] += r[i] * cuanto; }
  return p;
}

/* ==========================================================================
   Notas y golpes
   ========================================================================== */
function tecla(p, t, m, largo, vol, brillo = 1) {
  const f = hz(m), lp = filtro('bajo', 2200 + 2600 * brillo);
  const sus = (s) => (s < largo ? 1 : Math.exp(-(s - largo) / 0.12));
  p.tocar(t, largo + 0.7, vol, (m - 66) / 26, (s) => {
    const mod = Math.sin(TAU * f * s) * (1.7 * Math.exp(-s / 0.3) + 0.3) * brillo;
    return lp(Math.sin(TAU * f * 1.0015 * s + mod) + 0.3 * Math.sin(TAU * f * 2 * s) * Math.exp(-s / 0.4) + Math.sin(TAU * f * 7.01 * s) * Math.exp(-s / 0.05) * 0.2 * brillo) * env(s, 0.004, 1.1) * sus(s);
  });
}
const kali = (p, t, m, vol, pan = 0) => {
  const f = hz(m);
  p.tocar(t, 1.3, vol, pan, (s) => Math.sin(TAU * f * s) * env(s, 0.002, 0.34) + Math.sin(TAU * f * 2.003 * s) * 0.28 * Math.exp(-s / 0.12) + Math.sin(TAU * f * 5.42 * s) * 0.18 * Math.exp(-s / 0.03));
};
function bajo(p, t, m, largo, vol) {
  const f = hz(m);
  p.tocar(t, largo + 0.1, vol, 0, (s) => Math.tanh(2.2 * Math.sin(TAU * f * s) + 0.5 * Math.sin(TAU * f * 2 * s)) * Math.min(1, s / 0.004) * (s < largo ? 0.5 + 0.5 * Math.exp(-s / 0.25) : 0.5 * Math.exp(-(s - largo) / 0.04)));
}
function choque(p, g, t, vol, caida = 0.6) {
  for (const lado of [-0.6, 0.6]) { const hp = filtro('alto', 4600); p.tocar(t, 1.9, vol, lado, (s) => hp(g.ruido()) * env(s, 0.002, caida)); }
}
function palmas(p, g, t, vol) {
  for (let k = 0; k < 5; k++) {
    const bp = filtro('banda', g.entre(1100, 2100), 1.1), d = g.entre(0, 0.022);
    p.tocar(t + d, 0.16, vol, g.entre(-0.7, 0.7), (s) => bp(g.ruido()) * (Math.exp(-s / 0.005) + 0.35 * Math.exp(-s / 0.03)) * 2.2);
  }
}
/** El sello contra el papel. */
function sello(p, g, t, vol) {
  const lp = filtro('bajo', 900), bp = filtro('banda', 1900, 0.8);
  p.tocar(t, 0.2, vol, 0, (s) => { const n = g.ruido(); return Math.sin(TAU * (150 - 260 * s) * s) * Math.exp(-s / 0.04) + lp(n) * Math.exp(-s / 0.03) * 1.2 + bp(n) * Math.exp(-s / 0.012) * 0.7; });
}

/** El cartel de «riego hecho»: suena desde que pega contra la pantalla. ¡Ta-dá!, los litros que suben, y el sello de los puntos. */
export const FESTEJO = { litros: 0.3, xp: 0.98 };
function festejo() {
  const p = new Pista(3), g = dado(77);
  // "Ta": Sol; "¡dá!": Do, que es donde uno espera que caiga
  sello(p, g, 0, 0.6);
  [55, 59, 62, 67].forEach((m, k) => tecla(p, k * 0.004, m, 0.07, 0.13, 1));
  bajo(p, 0, 43, 0.08, 0.16);
  [60, 64, 67, 71, 74, 79].forEach((m, k) => tecla(p, 0.17 + k * 0.009, m, 1.05, 0.13, 0.95));
  bajo(p, 0.17, 36, 0.5, 0.16); bajo(p, 0.17, 48, 0.5, 0.14);
  choque(p, g, 0.17, 0.12);
  palmas(p, g, 0.17, 0.3); palmas(p, g, 0.5, 0.2); palmas(p, g, 0.667, 0.24);
  // Los litros que suben: gotas afinadas, cada una más aguda
  [72, 74, 76, 79, 81, 84, 86, 88].forEach((m, k) => {
    const t = FESTEJO.litros + k * 0.062, f = hz(m);
    let fase = 0;
    p.tocar(t, 0.2, 0.2 + k * 0.012, k % 2 ? 0.4 : -0.4, (s) => { fase += (TAU * f * (0.82 + 0.18 * Math.min(1, s / 0.05))) / SR; return Math.sin(fase) * env(s, 0.004, 0.04); });
  });
  // Los puntos: sello y campanita
  sello(p, g, FESTEJO.xp, 0.5);
  kali(p, FESTEJO.xp + 0.01, 88, 0.22, -0.2); kali(p, FESTEJO.xp + 0.09, 95, 0.24, 0.2);
  // Brillitos que suben
  [79, 84, 88, 91, 96].forEach((m, k) => kali(p, FESTEJO.xp + 0.22 + k * 0.07, m, 0.13 - k * 0.012, (k - 2) * 0.35));
  return conSala(p, 0.3, 0.8);
}

/* ==========================================================================
   Los mazos: un sonido por cada movimiento de las tarjetas (los del video)
   ========================================================================== */
const hacer = (segundos, semilla, f) => { const p = new Pista(segundos), g = dado(semilla); f(p, g); return p; };

/** El dedo pasa la tarjeta: aire y papel. */
const pasada = (semilla, tono) => hacer(0.5, semilla, (p, g) => {
  const bp = filtro('banda', 700, 0.9), hp = filtro('alto', 3000), pico = 0.17;
  p.tocar(0, 0.46, 0.55, 0, (s, i) => {
    if (i % 32 === 0) bp.poner(tono * (500 + 2600 * Math.min(1, s / pico) ** 1.6), 1.1);
    const n = g.ruido(), e = s < pico ? (s / pico) ** 1.8 : Math.exp(-(s - pico) / 0.055);
    return bp(n) * e * 1.3 + hp(n) * (g.azar() < 0.12 ? 1 : 0.12) * Math.exp(-Math.abs(s - pico) / 0.05) * 0.5;
  });
});
/** La punta del marcador sobre la pared. */
const marcador = (semilla, largo) => hacer(largo + 0.05, semilla, (p, g) => {
  const bp = filtro('banda', 3400, 2.2), a = g.entre(27, 34), b = g.entre(52, 62), c = g.entre(20, 27);
  p.tocar(0, largo, 0.42, 0.1, (s, i) => {
    if (i % 64 === 0) bp.poner(2900 + 900 * Math.sin(s * a) + 500 * Math.sin(s * b), 2.2);
    return bp(g.ruido()) * (0.45 + 0.55 * Math.abs(Math.sin(s * c))) * Math.min(1, s / 0.02) * Math.min(1, (largo - s) / 0.03);
  });
});
/** El clic de la cámara y la foto que se pega. */
const camara = () => hacer(0.32, 9, (p, g) => {
  const hp = filtro('alto', 2400), hp2 = filtro('alto', 1800), lp = filtro('bajo', 1500);
  p.tocar(0, 0.05, 0.42, 0, (s) => hp(g.ruido()) * Math.exp(-s / 0.006));
  p.tocar(0.045, 0.05, 0.32, 0, (s) => hp2(g.ruido()) * Math.exp(-s / 0.008));
  p.tocar(0.075, 0.16, 0.8, 0, (s) => lp(g.ruido()) * Math.exp(-s / 0.022) * 1.4 + Math.sin(TAU * (120 - 180 * s) * s) * Math.exp(-s / 0.035) * 0.7);
});
/** Un día de riego: el agua que llena la capa. */
const chorro = (semilla) => hacer(0.55, semilla, (p, g) => {
  for (let k = 0; k < 9; k++) gota(p, g, k * 0.03 + g.entre(0, 0.02), g.entre(0.0028, 0.0085), 0.42 * (1 - k * 0.07), g.entre(-0.6, 0.6));
  const bp = filtro('banda', 900, 0.7);
  p.tocar(0, 0.45, 0.3, 0, (s, i) => { if (i % 64 === 0) bp.poner(600 + 1500 * s, 0.7); return bp(g.ruido()) * Math.sin(Math.PI * Math.min(1, s / 0.45)); });
});
/** La línea que corre entre las dos fotos. */
const corrida = (semilla, largo, sube) => hacer(largo + 0.05, semilla, (p, g) => {
  const bp = filtro('banda', 900, 1.6);
  p.tocar(0, largo, 0.42, 0, (s, i) => { const k = s / largo; if (i % 32 === 0) bp.poner(sube ? 700 + 1700 * k : 2000 - 1100 * k, 1.8); return bp(g.ruido()) * Math.sin(Math.PI * k) ** 1.5 * 1.6; });
});
/** El panel de luz que se prende. */
const luz = () => hacer(0.62, 5, (p) => {
  for (const [a, b, v] of [[0, 0.07, 0.7], [0.13, 0.42, 1]]) {
    const lp = filtro('bajo', 2600);
    p.tocar(a, b, 0.2 * v, 0.1, (s) => lp(Math.sign(Math.sin(TAU * 100 * s)) * 0.7 + Math.sin(TAU * 300 * s) * 0.4) * Math.min(1, s / 0.004) * Math.exp(-s / 0.22));
  }
});
/** Un La para tocarlo en cualquier nota (la app cambia la velocidad). */
const nota = () => hacer(1.35, 6, (p) => { kali(p, 0, 81, 0.5); conSala(p, 0.35); });
const toque = () => hacer(0.14, 7, (p) => {
  p.tocar(0, 0.08, 0.5, 0, (s) => Math.sin(TAU * (900 - 3200 * s) * s) * Math.exp(-s / 0.014));
  p.tocar(0.055, 0.06, 0.28, 0, (s) => Math.sin(TAU * 1500 * s) * Math.exp(-s / 0.009));
});
/** El final de un mazo: un acorde que se abre y la kalimba que sube. Solo La, Si y Mi: van con cualquier acorde de la música, caiga donde caiga. */
const cierre = () => hacer(2.6, 8, (p, g) => {
  sello(p, g, 0, 0.55); choque(p, g, 0, 0.1, 0.5);
  [57, 64, 69, 71, 76].forEach((m, k) => tecla(p, k * 0.028, m, 1.4, 0.14, 0.75));
  bajo(p, 0, 45, 0.8, 0.26);
  [76, 81, 83, 88].forEach((m, k) => kali(p, 0.12 + k * 0.11, m, 0.24, (k - 1.5) * 0.4));
  conSala(p, 0.34, 0.8);
});

/* ==========================================================================
   Los archivos: los sonidos en fila, con aire entre uno y otro
   ========================================================================== */
const MARCA = 0.05, AIRE = 0.12;
const lista = {
  riego: { agua: [agua(), 0.9], festejo: [festejo(), 0.86] },
  tarjetas: {
    pasada: [pasada(1, 1), 0.5], pasada2: [pasada(2, 0.86), 0.5],
    sello: [hacer(0.24, 3, (p, g) => sello(p, g, 0, 0.8)), 0.72], sello2: [hacer(0.24, 13, (p, g) => sello(p, g, 0, 0.8)), 0.62],
    marcador: [marcador(4, 0.4), 0.42], marcador2: [marcador(14, 0.34), 0.4], marcador3: [marcador(24, 0.46), 0.42],
    camara: [camara(), 0.7], chorro: [chorro(10), 0.6], chorro2: [chorro(20), 0.6],
    baja: [corrida(11, 1.06, false), 0.4], sube: [corrida(12, 0.92, true), 0.4],
    luz: [luz(), 0.34], nota: [nota(), 0.62], toque: [toque(), 0.5], cierre: [cierre(), 0.8],
  },
};

const mapa = {};
for (const [archivo, sonidos] of Object.entries(lista)) {
  let t = MARCA + AIRE + 0.05;
  const lugares = {};
  for (const [nombre, [p]] of Object.entries(sonidos)) { lugares[nombre] = [+t.toFixed(4), +(p.n / SR).toFixed(4)]; t += p.n / SR + AIRE; }
  const fila = new Pista(t);
  const m = Math.round(MARCA * SR); // la marca: un pulso de 0,3 ms
  for (let i = 0; i < 16; i++) { fila.l[m + i] = 0.98; fila.r[m + i] = 0.98; }
  for (const [nombre, [p, pico]] of Object.entries(sonidos)) {
    emparejar(p, pico, archivo === 'riego' ? 0.8 : 1.05);
    const i0 = Math.round(lugares[nombre][0] * SR);
    for (let i = 0; i < p.n && i0 + i < fila.n; i++) { fila.l[i0 + i] += p.l[i]; fila.r[i0 + i] += p.r[i]; }
    const { lufs, zonas } = medir(p);
    console.log(archivo.padEnd(9), nombre.padEnd(10), `${(p.n / SR).toFixed(2)} s`.padEnd(8), `${lufs} LUFS`.padEnd(12), JSON.stringify(zonas));
    imagen(path.join(carpeta, `${archivo}-${nombre}.png`), p);
  }
  guardarWav(path.join(carpeta, `${archivo}.wav`), fila);
  mapa[archivo] = { marca: MARCA, sonidos: lugares };
  console.log(archivo, (fila.n / SR).toFixed(2), 's');
}
fs.writeFileSync(path.join(carpeta, 'sonidos.json'), JSON.stringify(mapa, null, 2) + '\n');
