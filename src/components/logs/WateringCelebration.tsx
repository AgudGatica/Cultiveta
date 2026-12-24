import React, { useCallback, useEffect, useRef, useState } from 'react';
import { WATERING_HIT_MS, WATERING_SIGN_MS, type WateringNews } from '../../hooks/useWateringTransition';
import { playSound, preloadSounds } from '../../services/audio';
import { preloadWateringTransition, prefersReducedMotion, WateringTransition, type WaterFormat, type WaterMode } from './WateringTransition';
import { preloadSplash, WateringSign } from './WateringSign';

/** Lo que tarda el cartel en caerse de la pantalla. */
const LEAVE_MS = 420;

/** Deja todo listo mientras se llena el formulario: el agua, el cartel y los sonidos. */
export function preloadWateringCelebration(format?: WaterFormat) {
  preloadSounds('riego');
  preloadSplash();
  return preloadWateringTransition(format);
}

interface WateringCelebrationProps {
  watering: WateringNews;
  xp?: number;
  streak?: number;
  /** Se llama una sola vez, cuando no queda nada en pantalla. */
  onDone: () => void;
  /** Solo para pruebas: obliga una forma de mostrar el agua. */
  mode?: WaterMode;
  /** Solo para pruebas: obliga el formato. */
  format?: WaterFormat;
}

/**
 * El festejo de un riego: cae el agua (con su sonido) y, cuando pega, salta el cartel "¡Riego hecho!".
 * No frena nada: la app sigue andando atrás y cualquier toque se lleva el cartel.
 */
export const WateringCelebration: React.FC<WateringCelebrationProps> = ({ watering, xp, streak, onDone, mode, format }) => {
  const [still] = useState(() => mode === 'reduced' || (!mode && prefersReducedMotion()));
  // el cartel y el sonido esperan a que el agua arranque de verdad (el video puede tardar un instante)
  const [falling, setFalling] = useState(false);
  const [wet, setWet] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  const start = useCallback(() => setFalling(true), []);
  /** Se fue el agua. Si no se pudo mostrar (sin señal la primera vez), igual sale el cartel. */
  const drained = useCallback(() => {
    setWet(false);
    setFalling(true);
  }, []);

  useEffect(() => {
    if (!falling) return undefined;
    const hit = WATERING_HIT_MS / 1000;
    playSound('agua');
    playSound('festejo', { delay: hit });
    const timers = [
      // en Android, el golpe también se siente en la mano: el agua y después el sello de los XP
      window.setTimeout(() => navigator.vibrate?.([45, 250, 20, 580, 35]), WATERING_HIT_MS),
      window.setTimeout(() => setLeaving(true), WATERING_SIGN_MS - LEAVE_MS),
    ];
    // un toque en cualquier lado se lleva el cartel (y sigue de largo a lo que se tocó)
    const dismiss = () => setLeaving(true);
    timers.push(window.setTimeout(() => window.addEventListener('pointerdown', dismiss, { once: true, capture: true }), WATERING_HIT_MS + 250));
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.removeEventListener('pointerdown', dismiss, { capture: true });
    };
  }, [falling]);

  useEffect(() => {
    if (!leaving) return undefined;
    const t = window.setTimeout(() => done.current(), LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [leaving]);

  return (
    <>
      {wet && <WateringTransition onStart={start} onDone={drained} mode={mode} format={format} />}
      {falling && (
        // z-[66]: arriba del agua y debajo de los avisos de XP y los festejos (z-[70])
        <div data-testid="watering-sign" aria-hidden="true" className="fixed inset-0 z-[66] pointer-events-none overflow-hidden select-none">
          <WateringSign watering={watering} xp={xp} streak={streak} startsIn={WATERING_HIT_MS} leaving={leaving} still={still} />
        </div>
      )}
    </>
  );
};
