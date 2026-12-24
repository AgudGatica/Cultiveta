// Arma las imágenes del cartel "¡Riego hecho!" con los renders de splash.py (con Chrome: no hace falta instalar nada).
// node arte/riego/juntar.mjs <carpeta de los renders>   → src/assets/riego/{estallido,splash,splash-b,sombra,gotas}.webp
import { chromium } from 'playwright';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const de = process.argv[2];
const a = fileURLToPath(new URL('../../src/assets/riego/', import.meta.url));
mkdirSync(a, { recursive: true });
/** Los cuadros del estallido van en una grilla de 4 por 3 (igual que @keyframes rie-abre en riego.css). */
const COLUMNAS = 4;

const leer = (n) => `data:image/png;base64,${readFileSync(`${de}/${n}`).toString('base64')}`;
const lista = (r) => readdirSync(de).filter((n) => r.test(n)).sort().map(leer);
const chrome = await chromium.launch({ executablePath: process.env.CHROME || 'C:/Program Files/Google/Chrome/Application/chrome.exe' });
const pagina = await chrome.newPage();

/**
 * Pone cada imagen en su lugar de la grilla, achicada a `ancho`, y la guarda en WebP.
 * sombra: en vez de la imagen, su silueta en azul oscuro y desenfocada (chiquita: al agrandarla queda suave).
 */
async function juntar(nombre, imagenes, { ancho, columnas = 1, calidad, sombra = 0 }) {
  const datos = await pagina.evaluate(async ({ imagenes, ancho, columnas, calidad, sombra }) => {
    const fotos = await Promise.all(imagenes.map(async (src) => createImageBitmap(await (await fetch(src)).blob())));
    const alto = Math.round((ancho * fotos[0].height) / fotos[0].width);
    const c = new OffscreenCanvas(ancho * columnas, alto * Math.ceil(fotos.length / columnas));
    const g = c.getContext('2d');
    g.imageSmoothingQuality = 'high';
    if (sombra) g.filter = `brightness(0) blur(${ancho * 0.017}px)`;
    fotos.forEach((f, i) => g.drawImage(f, (i % columnas) * ancho, Math.floor(i / columnas) * alto, ancho, alto));
    if (sombra) Object.assign(g, { filter: 'none', globalCompositeOperation: 'source-in', fillStyle: `rgba(9, 34, 74, ${sombra})` }).fillRect(0, 0, c.width, c.height);
    const b = new Uint8Array(await (await c.convertToBlob({ type: 'image/webp', quality: calidad })).arrayBuffer());
    let s = '';
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return { b64: btoa(s), w: c.width, h: c.height };
  }, { imagenes, ancho, columnas, calidad, sombra });
  const archivo = Buffer.from(datos.b64, 'base64');
  writeFileSync(`${a}${nombre}.webp`, archivo);
  console.log(`${nombre}.webp ${datos.w}×${datos.h} · ${(archivo.length / 1024).toFixed(1)} KB`);
}

if (existsSync(`${de}/quieto.png`)) {
  const quieto = lista(/^quieto\.png$/);
  await juntar('splash', quieto, { ancho: 1200, calidad: 0.8 });
  await juntar('splash-b', lista(/^quieto_b\.png$/), { ancho: 1200, calidad: 0.7 });
  await juntar('sombra', quieto, { ancho: 120, calidad: 0.6, sombra: 0.5 });
}
const cuadros = lista(/^cuadro_\d+\.png$/);
if (cuadros.length) await juntar('estallido', cuadros, { ancho: 460, columnas: COLUMNAS, calidad: 0.6 });
const gotas = lista(/^gota_\d+\.png$/);
if (gotas.length) await juntar('gotas', gotas, { ancho: 120, columnas: gotas.length, calidad: 0.85 });
await chrome.close();
