/**
 * Una segunda oportunidad para lo que se le pide a la IA. A veces el servidor no llega a Google por un instante (pasó el
 * 2026-12-25: EAI_AGAIN) o Google contesta que está saturado: un rato después anda, y así la persona no ve un error ni gasta
 * otra de sus consultas. El reintento que trae la librería no alcanza: no toma «fetch failed» como una falla de la red.
 */
const BUSY = [500, 502, 503, 504];

const isMomentary = (error: any): boolean => BUSY.includes(error?.status) || (error instanceof TypeError && error.message === 'fetch failed');

export async function tryTwice<T>(ask: () => Promise<T>, waitMs = 1500): Promise<T> {
  try {
    return await ask();
  } catch (error: any) {
    if (!isMomentary(error)) throw error;
    console.warn('[Cultiveta IA] Falla momentánea, se prueba otra vez:', error.cause?.code || error.status || error.message);
    await new Promise((done) => setTimeout(done, waitMs));
    return ask();
  }
}
