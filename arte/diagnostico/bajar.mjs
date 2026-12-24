/**
 * Baja los originales de las fotos de referencia que falten en originales/ (no van a git).
 *
 *   node arte/diagnostico/bajar.mjs
 *
 * Las de artículos salen del repositorio oficial de PubMed Central; las de iNaturalist y Wikimedia Commons, de su página.
 * Tres no se pueden bajar solas y hay que sacarlas a mano (el script avisa): las páginas del PDF de Cockson 2019, el material
 * suplementario de Llewellyn 2023 y las de Bugwood.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { FOTOS } from './fotos.mjs';
import { FUENTES } from './fuentes.mjs';

const ORIGINALES = join(dirname(fileURLToPath(import.meta.url)), 'originales');
const A_MANO = {
  cockson2019: 'páginas 4, 6, 7, 8 y 10 del PDF (p04-6.jpg es la imagen 6 de la página 4)',
  llewellyn2023: 'S1.png, S2.png y S3.png están en el material suplementario (plants-12-00422-s001.zip)',
  cranshaw: 'imágenes 5574606 y 5574608 de la guía de NC State',
};
/** Archivos que se guardaron con otro nombre que el de la figura. */
const OTRO_NOMBRE = { 'saloner2020/g001.jpg': 'fpls-11-572293-g001.jpg', 'anderson2021/g001.png': 'pone.0252985.g001.png' };

const pedidos = new Map(FOTOS.map((f) => [`${f.dir || f.f}/${f.a}`, f]));
let bajadas = 0;
const pendientes = [];
for (const [ruta, foto] of pedidos) {
  const destino = join(ORIGINALES, ruta);
  if (existsSync(destino)) continue;
  const fuente = FUENTES[foto.f];
  let url = '';
  if (fuente.origen && !/^S\d/.test(foto.a)) url = fuente.origen + (OTRO_NOMBRE[ruta] || foto.a);
  else if (fuente.url.includes('inaturalist.org')) {
    const obs = await (await fetch(`https://api.inaturalist.org/v1/observations/${fuente.url.match(/\d+$/)[0]}`)).json();
    pendientes.push(`${ruta}: elegir entre ${obs.results?.[0]?.photos?.map((p) => p.url.replace('square', 'large')).join(' ') || fuente.url}`);
    continue;
  } else if (fuente.url.includes('commons.wikimedia.org')) url = fuente.url.replace('/wiki/File:', '/wiki/Special:FilePath/') + '?width=1600';
  if (!url) {
    pendientes.push(`${ruta}: ${A_MANO[foto.f] || fuente.url}`);
    continue;
  }
  const r = await fetch(url);
  const tipo = r.headers.get('content-type') || '';
  if (!r.ok || !/^(image|binary|application\/octet)/.test(tipo)) {
    pendientes.push(`${ruta}: ${url} contestó ${r.status} (${tipo})`);
    continue;
  }
  mkdirSync(dirname(destino), { recursive: true });
  writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
  bajadas++;
  await new Promise((ok) => setTimeout(ok, url.includes('wikimedia') ? 4000 : 300));
}
console.log(`${pedidos.size} originales en la lista, ${bajadas} bajados ahora.`);
if (pendientes.length) console.log(`A mano:\n- ${pendientes.join('\n- ')}`);
