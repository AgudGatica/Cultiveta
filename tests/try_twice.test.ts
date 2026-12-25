/**
 * tests/try_twice.test.ts
 *
 * El reintento de lo que se le pide a la IA (src/server/tryTwice.ts): una falla de un instante no llega a la persona, y lo que
 * no se arregla solo no se repite.
 */
import { GoogleGenAI } from '@google/genai';
import { tryTwice } from '../src/server/tryTwice';

let passed = 0;
let failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ [PASÓ] ${name}`);
  } catch (err: any) {
    failed++;
    console.error(`  ✗ [FALLÓ] ${name}: ${err?.message || err}`);
  }
}
const equal = (a: unknown, b: unknown) => {
  if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`esperaba ${JSON.stringify(b)} y dio ${JSON.stringify(a)}`);
};

/** Falla con cada error, en orden, y después contesta. Devuelve qué salió y cuántas veces se preguntó. */
async function ask(...errors: unknown[]) {
  let times = 0;
  const result = await tryTwice(async () => {
    const error = errors[times++];
    if (error) throw error;
    return 'bien';
  }, 1).catch((err) => `falló: ${err.message}`);
  return [result, times];
}
const noDns = () => new TypeError('fetch failed', { cause: Object.assign(new Error('getaddrinfo EAI_AGAIN'), { code: 'EAI_AGAIN' }) });
const google = (status: number) => Object.assign(new Error(`estado ${status}`), { status });

console.warn = () => undefined;
console.log('🔁 La segunda oportunidad de la IA');

await check('1. si anda, se pregunta una sola vez', async () => equal(await ask(), ['bien', 1]));
await check('2. si la red falla un instante, prueba de nuevo', async () => equal(await ask(noDns()), ['bien', 2]));
await check('3. si Google está saturado, también', async () => {
  for (const status of [500, 502, 503, 504]) equal(await ask(google(status)), ['bien', 2]);
});
await check('4. a la segunda falla avisa: no insiste', async () => equal(await ask(google(503), noDns(), google(503)), ['falló: fetch failed', 2]));
await check('5. un pedido mal hecho, sin cupo, un error propio o que tardó de más no se repite', async () => {
  for (const error of [google(400), google(403), google(429), new TypeError('x is not a function'), new DOMException('tardó', 'TimeoutError')]) equal((await ask(error))[1], 1);
});
await check('6. con la librería de Google, igual que en server.ts', async () => {
  const realFetch = globalThis.fetch;
  let times = 0;
  globalThis.fetch = (async () => {
    if (!times++) throw noDns();
    return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [{ text: '{"ok":true}' }] } }] }), { headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  try {
    const client = new GoogleGenAI({ apiKey: 'de-mentira' });
    const { generateContent } = client.models;
    client.models.generateContent = (params) => tryTwice(() => generateContent(params), 1);
    const response = await client.models.generateContent({ model: 'gemini-3.8-flash', contents: 'hola' });
    equal([response.text, times], ['{"ok":true}', 2]);
  } finally {
    globalThis.fetch = realFetch;
  }
});

console.log(`\nResultado: ${passed} bien, ${failed} mal`);
if (failed) process.exit(1);
