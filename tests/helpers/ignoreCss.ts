/**
 * Las pantallas que traen su propia hoja de estilo (import './algo.css') la resuelve Vite, que en las
 * pruebas no está: acá los .css cuentan como vacíos. La pantalla se importa después, con await import(...).
 */
import { registerHooks } from 'node:module';

registerHooks({
  load: (url, context, next) => (url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context)),
});
