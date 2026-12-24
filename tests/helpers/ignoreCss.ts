/**
 * Las pantallas que traen su propia hoja de estilo (import './algo.css') o sus fotos (import.meta.glob) las resuelve
 * Vite, que en las pruebas no está: acá los .css cuentan como vacíos y cada foto es la dirección de su archivo.
 * La pantalla se importa después, con await import(...).
 */
import { registerHooks } from 'node:module';
import { readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** import.meta.glob('../fotos/*.webp', …) → { '../fotos/una.webp': '../fotos/una.webp', … } */
const listFiles = (source: string, url: string) =>
  source.replace(/import\.meta\.glob\(\s*["']([^"'*]+)\*(\.\w+)["'][^;]*?\)/g, (_, folder: string, ext: string) =>
    JSON.stringify(Object.fromEntries(readdirSync(fileURLToPath(new URL(folder, url))).filter((f) => f.endsWith(ext)).map((f) => [folder + f, folder + f])))
  );

registerHooks({
  load: (url, context, next) => {
    if (url.endsWith('.css')) return { format: 'module', source: '', shortCircuit: true };
    const loaded = next(url, context);
    if (!/\/src\/.*\.tsx?(\?|$)/.test(url) || !loaded.source) return loaded;
    const source = typeof loaded.source === 'string' ? loaded.source : Buffer.from(loaded.source as Uint8Array).toString('utf8');
    return source.includes('import.meta.glob(') ? { ...loaded, source: listFiles(source, url) } : loaded;
  },
});
