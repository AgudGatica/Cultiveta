import { useCallback, useEffect, useRef, useState } from 'react';
import type { Watering } from '../types';

/** La transición de agua dura 2 segundos (48 cuadros a 24 por segundo). */
export const WATERING_TRANSITION_MS = 2000;
/** Cuándo pega la ola contra el piso: ahí salta el cartel. */
export const WATERING_HIT_MS = 690;
/** Desde que cae el agua hasta que el cartel se fue. */
export const WATERING_SIGN_MS = 3900;

/** Lo que cuenta el cartel. */
export type WateringNews = Pick<Watering, 'kind' | 'solutionChange'> & { liters: number; ph?: number; ec?: number; crop: string };

export const wateringNews = (w: Watering, crop = ''): WateringNews => ({ kind: w.kind, solutionChange: w.solutionChange, liters: w.volumeLiters || 0, ph: w.phIn, ec: w.ecIn, crop });

/** Lo mismo, para el lector de pantalla: "Riego registrado: 2,5 litros en Gorilla Glue." */
export function wateringAnnouncement({ kind, liters, crop }: WateringNews): string {
  const amount = liters > 0 ? `${liters.toLocaleString('es-AR', { maximumFractionDigits: 2 })} ${liters === 1 ? 'litro' : 'litros'}` : '';
  return `${kind === 'tanque' ? 'Control del tanque registrado' : 'Riego registrado'}${amount && `: ${amount}`}${crop && ` en ${crop}`}.`;
}

/**
 * Estado del festejo de un riego: el agua que cae, el cartel y el sonido (WateringCelebration).
 *
 * - `play()` se llama recién cuando el riego quedó anotado (no al abrir el formulario, ni si falló o se canceló).
 * - `playKey` cambia en cada riego: se usa como `key` para que la animación arranque de cero una sola vez.
 * - `announcement` va en una región `aria-live` oculta: el cartel es un dibujo y el lector de pantalla no lo lee.
 */
export function useWateringTransition() {
  const [playKey, setPlayKey] = useState(0);
  const [news, setNews] = useState<WateringNews | null>(null);
  const [announcement, setAnnouncement] = useState('');
  const seq = useRef(0);
  const timers = useRef<number[]>([]);

  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);

  /** Termina la animación `key` (si ya arrancó otra más nueva, esa sigue). */
  const finish = useCallback((key?: number) => {
    setPlayKey((current) => (key === undefined || key === current ? 0 : current));
  }, []);

  const play = useCallback(
    (watering: WateringNews) => {
      clearTimers();
      seq.current += 1;
      const key = seq.current;
      setNews(watering);
      setPlayKey(key);
      // Se vacía y se vuelve a escribir: así el lector de pantalla lo anuncia también en riegos seguidos.
      setAnnouncement('');
      timers.current.push(window.setTimeout(() => setAnnouncement(wateringAnnouncement(watering)), 60));
      timers.current.push(window.setTimeout(() => setAnnouncement(''), 6000));
      // Si la animación no se pudo bajar o mostrar, igual se da por terminada.
      timers.current.push(window.setTimeout(() => finish(key), WATERING_SIGN_MS + 2500));
    },
    [finish]
  );

  return { playKey, isPlaying: playKey > 0, news, play, finish, announcement };
}
