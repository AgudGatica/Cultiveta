/**
 * Inicio de sesión con Google en la app instalada del iPhone.
 *
 * En el iPhone, la app agregada a la pantalla de inicio no puede volver de una ventana emergente, así que ahí se
 * entra "por redirección" (la página va a Google y vuelve). Safari bloquea esa vuelta si pasa por otro dominio
 * (gen-lang-client-….firebaseapp.com), así que Firebase recomienda que las páginas de ayuda del inicio de sesión
 * (/__/auth/…) se sirvan desde el dominio de la app, reenviándolas tal cual a firebaseapp.com
 * (https://firebase.google.com/docs/auth/web/redirect-best-practices, opción 3).
 *
 * Solo reenvía a ese dominio fijo, solo estas rutas y solo GET/HEAD/POST.
 */
import type express from 'express';

/** Rutas de Firebase que se reenvían. */
export const FIREBASE_AUTH_PATHS = ['/__/auth', '/__/firebase'];

const FORWARD_REQUEST_HEADERS = ['accept', 'accept-language', 'content-type', 'user-agent', 'cookie', 'if-none-match', 'if-modified-since'];
// el cuerpo ya llega descomprimido y con otro largo; la conexión es de cada lado
const DROP_RESPONSE_HEADERS = new Set(['content-encoding', 'content-length', 'transfer-encoding', 'connection', 'keep-alive', 'set-cookie']);
const MAX_BODY_BYTES = 1024 * 1024;

/** Dominio de Firebase válido (proyecto.firebaseapp.com o proyecto.web.app), o null. */
export function firebaseAuthHost(authDomain: string | undefined | null): string | null {
  const host = String(authDomain || '').trim().toLowerCase();
  return /^[a-z0-9-]{1,63}\.(firebaseapp\.com|web\.app)$/.test(host) ? host : null;
}

/** A dónde se reenvía un pedido (o null si no corresponde). */
export function firebaseAuthTarget(authDomain: string | undefined | null, originalUrl: string): string | null {
  const host = firebaseAuthHost(authDomain);
  if (!host) return null;
  if (!FIREBASE_AUTH_PATHS.some((p) => originalUrl === p || originalUrl.startsWith(`${p}/`) || originalUrl.startsWith(`${p}?`))) return null;
  if (originalUrl.includes('..') || originalUrl.includes('\\')) return null;
  return `https://${host}${originalUrl}`;
}

async function readBody(req: express.Request): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > MAX_BODY_BYTES) throw new Error('too_large');
    chunks.push(buf);
  }
  return Buffer.concat(chunks);
}

/** Middleware: va antes de los lectores de JSON y formularios (el cuerpo se reenvía sin tocar). */
export function firebaseAuthProxy(getAuthDomain: () => string | undefined | null, fetchImpl: typeof fetch = fetch): express.RequestHandler {
  return async (req, res, next) => {
    const target = firebaseAuthTarget(getAuthDomain(), req.originalUrl);
    if (!target) return next();
    if (!['GET', 'HEAD', 'POST'].includes(req.method)) return res.status(405).end();
    try {
      const headers: Record<string, string> = {};
      for (const h of FORWARD_REQUEST_HEADERS) {
        const v = req.headers[h];
        if (typeof v === 'string' && v) headers[h] = v;
      }
      const body = req.method === 'POST' ? await readBody(req) : undefined;
      const upstream = await fetchImpl(target, { method: req.method, headers, body, redirect: 'manual' });
      res.status(upstream.status);
      upstream.headers.forEach((value, key) => {
        if (!DROP_RESPONSE_HEADERS.has(key.toLowerCase())) res.setHeader(key, value);
      });
      if (req.method === 'HEAD') return res.end();
      res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (err) {
      console.warn('[firebaseAuthProxy] No se pudo reenviar', req.originalUrl.split('?')[0], (err as Error)?.message);
      if (!res.headersSent) res.status(502).send('No se pudo completar el inicio de sesión. Probá de nuevo.');
    }
  };
}
