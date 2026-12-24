/**
 * Recorta las fotos de referencia del diagnóstico y arma las láminas que mira la IA para comparar.
 *
 *   node arte/diagnostico/recortar.mjs              todo
 *   node arte/diagnostico/recortar.mjs calcio-hoja  solo las fotos cuyo id empieza así (no rehace las láminas)
 *
 * Entra:  originales/ (no va a git, pesa 70 MB: se baja de nuevo con bajar.mjs), fotos.mjs y fuentes.mjs
 * Sale:   src/assets/diagnostico/<id>.webp     lo que ve la persona
 *         src/data/plantProblemPhotos.ts       el índice, con el crédito de cada una
 *         public/diagnostico/lamina-N.jpg      lo que recibe la IA junto con la foto de la persona
 *         public/diagnostico/creditos.txt      los créditos de lo que sale en las láminas
 */
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOTOS } from './fotos.mjs';
import { FUENTES } from './fuentes.mjs';
import { LAMINAS } from './laminas.mjs';

const AQUI = dirname(fileURLToPath(import.meta.url));
const RAIZ = join(AQUI, '..', '..');
const ORIGINALES = join(AQUI, 'originales');
const SALIDA = join(RAIZ, 'src', 'assets', 'diagnostico');
const PUBLICO = join(RAIZ, 'public', 'diagnostico');
/** El tamaño de cada recorte ya hecho, para rehacer el índice sin recortar todo de nuevo. */
const MEDIDAS = join(AQUI, 'medidas.json');
/** Lado más largo de cada foto recortada: alcanza para el celular a pantalla completa. */
const LADO = 860;
const LADO_TIRA = 1100;

const pedidas = process.argv.slice(2);
const elegidas = FOTOS.filter((f) => !pedidas.length || pedidas.some((p) => f.id.startsWith(p)));
const rutaDe = (f) => join(ORIGINALES, f.dir || f.f, f.a);

const faltan = [...new Set(elegidas.map(rutaDe))].filter((r) => !existsSync(r));
if (faltan.length) {
  console.error(`Faltan ${faltan.length} originales (corré antes: node arte/diagnostico/bajar.mjs):\n${faltan.join('\n')}`);
  process.exit(1);
}

mkdirSync(SALIDA, { recursive: true });
mkdirSync(PUBLICO, { recursive: true });

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage();
await page.route('http://fotos.local/**', (route) => {
  const url = new URL(route.request().url());
  if (url.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><canvas></canvas>' });
  return route.fulfill({ body: readFileSync(decodeURIComponent(url.pathname.slice(1))) });
});
await page.goto('http://fotos.local/');
await page.evaluate(() => {
  const cargadas = new Map();
  window.imagen = async (ruta) => {
    if (!cargadas.has(ruta)) {
      const blob = await (await fetch('/' + encodeURIComponent(ruta))).blob();
      // las capturas de celular traen la rotación aparte: se aplica
      cargadas.set(ruta, await createImageBitmap(blob, { imageOrientation: 'from-image' }));
    }
    return cargadas.get(ruta);
  };
  /** Achica de a mitades: un solo paso grande deja la foto con dientes. */
  window.recorte = (img, [x0, y0, x1, y1], ancho, alto) => {
    let sw = ((x1 - x0) / 100) * img.width;
    let sh = ((y1 - y0) / 100) * img.height;
    let sx = (x0 / 100) * img.width;
    let sy = (y0 / 100) * img.height;
    let origen = img;
    while (sw > ancho * 2 && sh > alto * 2) {
      const c = new OffscreenCanvas(Math.round(sw / 2), Math.round(sh / 2));
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(origen, sx, sy, sw, sh, 0, 0, c.width, c.height);
      origen = c;
      sx = sy = 0;
      sw = c.width;
      sh = c.height;
    }
    const c = new OffscreenCanvas(ancho, alto);
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    g.drawImage(origen, sx, sy, sw, sh, 0, 0, ancho, alto);
    return c;
  };
  window.base64 = async (canvas, type, quality) => {
    const bytes = new Uint8Array(await (await canvas.convertToBlob({ type, quality })).arrayBuffer());
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(s);
  };
});

const medidas = existsSync(MEDIDAS) ? JSON.parse(readFileSync(MEDIDAS, 'utf8')) : {};
let peso = 0;
for (const foto of elegidas) {
  const { data, w, h } = await page.evaluate(
    async ({ ruta, cortes, lado }) => {
      const img = await window.imagen(ruta);
      const tam = cortes.map(([x0, y0, x1, y1]) => [((x1 - x0) / 100) * img.width, ((y1 - y0) / 100) * img.height]);
      // las tiras: todos los cuadros a la misma altura, pegados con una línea fina
      const alto0 = Math.min(...tam.map((t) => t[1]));
      const anchos0 = tam.map((t) => (t[0] * alto0) / t[1]);
      const junta = cortes.length > 1 ? 6 : 0;
      const total0 = anchos0.reduce((a, b) => a + b, 0);
      const escala = Math.min(1, lado / Math.max(total0, alto0));
      const alto = Math.round(alto0 * escala);
      const anchos = anchos0.map((a) => Math.round(a * escala));
      const c = new OffscreenCanvas(anchos.reduce((a, b) => a + b, 0) + junta * (cortes.length - 1), alto);
      const g = c.getContext('2d');
      g.fillStyle = '#111';
      g.fillRect(0, 0, c.width, c.height);
      let x = 0;
      cortes.forEach((corte, i) => {
        g.drawImage(window.recorte(img, corte, anchos[i], alto), x, 0);
        x += anchos[i] + junta;
      });
      return { data: await window.base64(c, 'image/webp', 0.8), w: c.width, h: c.height };
    },
    { ruta: rutaDe(foto), cortes: foto.tira || [foto.c], lado: foto.tira ? LADO_TIRA : LADO }
  );
  const bytes = Buffer.from(data, 'base64');
  peso += bytes.length;
  medidas[foto.id] = [w, h];
  writeFileSync(join(SALIDA, `${foto.id}.webp`), bytes);
}
console.log(`${elegidas.length} fotos recortadas, ${Math.round(peso / 1024)} KB`);

if (!pedidas.length) {
  // lo que ya no está en la lista se borra
  const ids = new Set(FOTOS.map((f) => f.id));
  for (const a of readdirSync(SALIDA)) if (a.endsWith('.webp') && !ids.has(a.slice(0, -5))) rmSync(join(SALIDA, a));
  for (const id of Object.keys(medidas)) if (!ids.has(id)) delete medidas[id];

  // ------------------------------------------------------------ las láminas para la IA
  const CUADRO = { ancho: 372, alto: 330, rotulo: 44, columnas: 5, borde: 8 };
  const creditos = [];
  for (const [n, lamina] of LAMINAS.entries()) {
    const fotos = lamina.fotos.map((pedida) => {
      const [id, rotulo] = [pedida].flat();
      const f = FOTOS.find((x) => x.id === id);
      if (!f) throw new Error(`La lámina ${n + 1} pide la foto ${id}, que no está en fotos.mjs`);
      return { id, p: rotulo || f.p, t: f.t, ruta: join(SALIDA, `${id}.webp`) };
    });
    const data = await page.evaluate(
      async ({ titulo, fotos, k }) => {
        const filas = Math.ceil(fotos.length / k.columnas);
        const c = new OffscreenCanvas(k.columnas * (k.ancho + k.borde) + k.borde, 52 + filas * (k.alto + k.rotulo + k.borde) + k.borde);
        const g = c.getContext('2d');
        g.fillStyle = '#fff';
        g.fillRect(0, 0, c.width, c.height);
        g.fillStyle = '#111';
        g.textBaseline = 'middle';
        g.font = '700 30px Arial';
        g.fillText(titulo, k.borde * 2, 28);
        for (const [i, f] of fotos.entries()) {
          const x = k.borde + (i % k.columnas) * (k.ancho + k.borde);
          const y = 52 + Math.floor(i / k.columnas) * (k.alto + k.rotulo + k.borde);
          const img = await window.imagen(f.ruta);
          // la foto entera, sin recortar: lo que importa puede estar en una punta
          const e = Math.min(k.ancho / img.width, k.alto / img.height);
          const w = Math.round(img.width * e);
          const h = Math.round(img.height * e);
          g.fillStyle = '#e9e9e9';
          g.fillRect(x, y, k.ancho, k.alto);
          g.drawImage(window.recorte(img, [0, 0, 100, 100], w, h), x + (k.ancho - w) / 2, y + (k.alto - h) / 2);
          g.fillStyle = '#111';
          g.fillRect(x, y + k.alto, k.ancho, k.rotulo);
          g.fillStyle = '#fff';
          let px = 25;
          do g.font = `700 ${px--}px Arial`;
          while (g.measureText(f.p).width > k.ancho - 16);
          g.fillText(f.p, x + 8, y + k.alto + k.rotulo / 2 + 1);
        }
        return window.base64(c, 'image/jpeg', 0.84);
      },
      { titulo: lamina.titulo, fotos, k: CUADRO }
    );
    const bytes = Buffer.from(data, 'base64');
    writeFileSync(join(PUBLICO, `lamina-${n + 1}.jpg`), bytes);
    console.log(`lámina ${n + 1}: ${fotos.length} fotos, ${Math.round(bytes.length / 1024)} KB`);
    creditos.push(
      `Lámina ${n + 1}. ${lamina.titulo}`,
      ...fotos.map((f) => {
        const s = FUENTES[FOTOS.find((x) => x.id === f.id).f];
        return `- ${f.p} (${f.id}): ${s.autor}. ${s.obra}. ${s.licencia}. ${s.url}`;
      }),
      ''
    );
  }
  for (const a of readdirSync(PUBLICO)) if (/^lamina-\d+\.jpg$/.test(a) && Number(a.match(/\d+/)[0]) > LAMINAS.length) rmSync(join(PUBLICO, a));
  writeFileSync(
    join(PUBLICO, 'creditos.txt'),
    [
      'Fotos de referencia del diagnóstico de Cultiveta. Todas están recortadas y achicadas a partir del original.',
      'Se usan con la licencia que eligió cada autor; las CC BY-SA recortadas se comparten con esa misma licencia.',
      'Licencias: https://creativecommons.org/licenses/',
      '',
      ...creditos,
    ].join('\n')
  );
}
await browser.close();
writeFileSync(MEDIDAS, JSON.stringify(medidas));

// ------------------------------------------------------------ el índice de la app
const fuentesUsadas = [...new Set(FOTOS.map((f) => f.f))];
const comilla = (t) => `'${String(t).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
writeFileSync(
  join(RAIZ, 'src', 'data', 'plantProblemPhotos.ts'),
  `/**
 * Las fotos de referencia del diagnóstico, con su crédito. Lo escribe arte/diagnostico/recortar.mjs: no se edita a mano.
 * Todas tienen licencia libre para usarse en la app y están recortadas del original (hay que nombrar a quien la sacó).
 */
export interface PhotoCredit {
  author: string;
  work: string;
  url: string;
  license: string;
}

export interface ProblemPhoto {
  /** Es también el nombre del archivo en src/assets/diagnostico/. */
  id: string;
  /** El problema que muestra (id de src/data/plantProblems/). */
  problem: string;
  /** Qué hay que mirar en la foto. */
  caption: string;
  stage: 'plantula' | 'vege' | 'flora' | 'cualquiera';
  progress: 'inicio' | 'media' | 'avanzada';
  view: 'hoja' | 'planta' | 'punta' | 'cogollo' | 'raiz' | 'tallo' | 'bicho' | 'tira';
  /** Las tiras muestran la misma falta semana a semana de la floración. */
  weeks?: number[];
  width: number;
  height: number;
  credit: string;
}

export const PHOTO_CREDITS: Record<string, PhotoCredit> = {
${fuentesUsadas.map((k) => `  ${k}: { author: ${comilla(FUENTES[k].autor)}, work: ${comilla(FUENTES[k].obra)}, url: ${comilla(FUENTES[k].url)}, license: ${comilla(FUENTES[k].licencia)} },`).join('\n')}
};

export const PROBLEM_PHOTOS: ProblemPhoto[] = [
${FOTOS.map((f) => `  { id: ${comilla(f.id)}, problem: ${comilla(f.p)}, caption: ${comilla(f.t)}, stage: ${comilla(f.e)}, progress: ${comilla(f.g)}, view: ${comilla(f.v)}, ${f.semanas ? `weeks: [${f.semanas.join(', ')}], ` : ''}width: ${medidas[f.id]?.[0] ?? 0}, height: ${medidas[f.id]?.[1] ?? 0}, credit: ${comilla(f.f)} },`).join('\n')}
];
`
);
