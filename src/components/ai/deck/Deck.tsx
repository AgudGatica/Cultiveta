import React, { useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import { isSoundBlocked, isSoundOn, playSound, preloadSounds, setMusic, setSoundOn, subscribeSound, type MusicMood } from '../../../services/audio';
import { playCue } from './cues';
import { TornEdge } from './pieces';
import './deck.css';

export interface DeckCard {
  id: string;
  color: string;
  node: React.ReactNode;
  /** Cómo suena la música mientras se ve (si no dice, de frente). */
  mood?: MusicMood;
}

interface DeckProps {
  /** Nombre de la ventana: "Tu semana", "Tu diagnóstico". */
  title: string;
  cards: DeckCard[];
  /** La tarjeta que se está viendo. */
  active: number;
  onActive: (index: number) => void;
  onClose: () => void;
}

const useSound = () => ({
  on: useSyncExternalStore(subscribeSound, isSoundOn, () => true),
  blocked: useSyncExternalStore(subscribeSound, isSoundBlocked, () => false),
});

/** Afiches a pantalla completa, uno abajo del otro, con música y un sonido para cada movimiento. */
export const Deck: React.FC<DeckProps> = ({ title, cards, active, onActive, onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const seen = useRef(active);
  const sound = useSound();
  const last = cards.length > 1 && active === cards.length - 1;

  useLayoutEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);
  useEffect(() => {
    preloadSounds('tarjetas', 'musica');
    return () => setMusic(null);
  }, []);

  const mood = cards[active]?.mood || 'cerca';
  useEffect(() => setMusic(mood), [mood]);

  // El dedo pasó a otra tarjeta
  useEffect(() => {
    if (seen.current === active) return;
    seen.current = active;
    playSound(active % 2 ? 'pasada' : 'pasada2');
    if (last) playSound('cierre', { delay: 0.16, volume: 0.8 });
  }, [active, last]);

  // Cada tarjeta arranca su animación cuando queda a la vista (IntersectionObserver anda en todos los navegadores).
  const ids = cards.map((c) => c.id).join(' ');
  useEffect(() => {
    const el = deck.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) onActive(Number((e.target as HTMLElement).dataset.n));
      },
      { root: el, threshold: 0.6 }
    );
    el.querySelectorAll('.sem-tarjeta').forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [ids, onActive]);

  return (
    <dialog ref={dialog} className="sem-dialogo" aria-label={title} onClose={onClose}>
      <div className="sem-marco">
        <div className="sem-mazo" ref={deck} tabIndex={0} role="region" aria-label={`${title}, tarjeta por tarjeta`} onAnimationStart={playCue}>
          {cards.map((c, i) => (
            <section key={c.id} className="sem-tarjeta" data-id={c.id} data-n={i} data-activa={i === active || undefined} style={{ '--color': c.color } as React.CSSProperties}>
              {i > 0 && <TornEdge seed={i * 13} color={c.color} />}
              {/* solo la que se ve y las de al lado: las fotos son grandes y así no se cargan todas juntas */}
              {Math.abs(i - active) < 2 && c.node}
            </section>
          ))}
        </div>
        {cards.length > 1 && (
          <ol className="sem-avance" aria-hidden="true">
            {cards.map((c, i) => <li key={c.id} data-aca={i === active || undefined} data-vista={i < active || undefined} />)}
          </ol>
        )}
        <p className="sem-acostado">Girá el celular para ver {title.toLowerCase()}</p>
        <p className="sr-only" aria-live="polite">Tarjeta {active + 1} de {cards.length}</p>
        <div className="sem-controles">
          {/* Entrando desde el aviso, el celular no deja sonar nada hasta el primer toque: tocar acá ya lo destraba */}
          <button type="button" className="sem-control" data-trabado={sound.blocked || undefined} aria-pressed={sound.on && !sound.blocked} onClick={() => !sound.blocked && setSoundOn(!sound.on)} aria-label="Sonido">
            {sound.on && !sound.blocked ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
          </button>
          <button type="button" className="sem-control sem-cerrar" onClick={() => dialog.current?.close()} aria-label={`Cerrar ${title.toLowerCase()}`}><X aria-hidden="true" /></button>
        </div>
        {sound.blocked && active === 0 && <p className="sem-toca" aria-hidden="true">Tocá para escuchar</p>}
      </div>
    </dialog>
  );
};
