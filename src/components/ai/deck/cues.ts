import type React from 'react';
import { playSound } from '../../../services/audio';

type Cue = (el: HTMLElement, pan: number) => void;

/** Va alternando, para que dos iguales seguidos no suenen idénticos. */
let turn = 0;
const next = <T,>(...options: T[]): T => options[turn++ % options.length];

/** La menor pentatónica (va con cualquier acorde de la música), de La 4 a Mi 6. */
const SCALE = [69, 72, 74, 76, 79, 81, 84, 88];
const NOTE = 81; // la que está grabada
let lastStamp = 0;

/**
 * Qué suena cuando arranca cada movimiento. La clave es el nombre de la animación (deck.css y los .css de cada mazo):
 * así el sonido va siempre pegado a lo que se ve, aunque cambien los tiempos o el comentario de la IA llegue tarde.
 */
export const CUES: Record<string, Cue> = {
  // la luz de la carpa se prende
  'sem-prende': () => playSound('luz'),
  // un título con marcador
  'sem-pinta': (_, pan) => playSound(next('marcador', 'marcador2', 'marcador3'), { pan, volume: 0.85 }),
  // un sello pega a mitad de su animación; si vienen varios seguidos, los otros van más bajito
  'sem-sello': (_, pan) => {
    const now = performance.now();
    playSound(next('sello', 'sello2'), { delay: 0.12, pan, volume: now - lastStamp < 260 ? 0.5 : 1 });
    lastStamp = now;
  },
  // una foto que se pega
  'sem-pega': (_, pan) => playSound('camara', { pan }),
  // cada capa de agua, un poco más aguda que la de abajo
  'sem-llena': (el, pan) => {
    const layer = el.closest('.sem-capa');
    playSound(next('chorro', 'chorro2'), { pan, rate: 0.84 + 0.08 * (layer?.parentElement ? [...layer.parentElement.children].indexOf(layer) : 0) });
  },
  // la temperatura de cada día: más aguda cuanto más calor hizo
  'sem-crece': (el, pan) => {
    const heat = 1 - Math.min(1, (parseFloat(el.style.top) || 0) / 55);
    playSound('nota', { pan, volume: 0.4, rate: 2 ** ((SCALE[Math.round(heat * (SCALE.length - 1))] - NOTE) / 12) });
  },
  // un casillero dibujado
  'sem-traza': (_, pan) => playSound('marcador2', { pan, volume: 0.8 }),
  // un círculo a mano alzada en la foto
  'dia-rodea': (_, pan) => playSound(next('marcador', 'marcador3', 'marcador2'), { pan, volume: 0.8 }),
  // un dato que cae en su regla: agudo si está en lo ideal, grave si se fue
  'dia-corre': (el, pan) => playSound('nota', { pan, volume: 0.45, rate: 2 ** ((el.closest('[data-estado="bien"]') ? 0 : -9) / 12) }),
  // la planta está sana
  'dia-festeja': () => playSound('festejo', { volume: 0.9 }),
  // eso no es una planta: tres notas que se desinflan
  'dia-fumada': () => [-2, -5, -10].forEach((tone, i) => playSound('nota', { delay: i * 0.24, volume: 0.6, rate: 2 ** (tone / 12) })),
  // la línea que destapa la foto de ahora y vuelve al medio
  'sem-comparo': () => {
    playSound('baja', { delay: 0.19 });
    playSound('sube', { delay: 1.49 });
  },
};

export function playCue(event: React.AnimationEvent<HTMLElement>) {
  const cue = CUES[event.animationName];
  if (!cue) return;
  const el = event.target as HTMLElement;
  const box = el.getBoundingClientRect();
  cue(el, ((box.left + box.width / 2) / window.innerWidth - 0.5) * 1.2);
}
