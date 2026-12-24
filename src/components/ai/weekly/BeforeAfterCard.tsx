import React, { useId, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { PhotoRecord } from '../../../types';
import type { PhotoComment, PhotoPair } from '../../../utils/weeklyRecap';
import { DeckPhoto, delay, fit, TornEdge } from '../deck/pieces';
import { shortDay } from './dates';

interface BeforeAfterCardProps {
  pair: PhotoPair;
  /** Lo que dijo la IA (sin él: lo está mirando, o no se pudo). */
  comment?: PhotoComment;
  asking: boolean;
  seed: number;
  userId?: string;
}

/** La foto de esta semana encima de la anterior: la línea se corre con el dedo (o con las flechas del teclado). */
export const BeforeAfterCard: React.FC<BeforeAfterCardProps> = ({ pair, comment, asking, seed, userId }) => {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [value, setValue] = useState(50);
  // si el comentario llega con la tarjeta ya abierta, aparece en el momento
  const [startedWithout] = useState(!comment);
  const move = (v: number) => {
    setValue(v);
    const el = box.current;
    if (!el) return;
    el.dataset.tocada = '';
    el.style.setProperty('--corte', `${v}%`);
  };
  const caption = (p: PhotoRecord) => `${shortDay(p.date, pair.after.date)}${p.dayOfCultivation > 0 ? `, día ${p.dayOfCultivation}` : ''}`;
  const { plant, before, after, days } = pair;
  // los nombres largos van más chicos: la palabra más larga entra entera, y el nombre en unos pocos renglones
  const longest = Math.max(...plant.split(/\s+/).map((w) => w.length));
  const text = comment
    ? { by: 'Cultiveta IA comparó tus dos fotos', title: comment.title, detail: comment.detail }
    : asking
      ? { by: 'Cultiveta IA está mirando tus dos fotos', title: 'A ver, a ver…', detail: 'En un ratito te cuenta qué cambió. Mientras, corré la línea.' }
      : { by: 'Tus dos fotos', title: days === 1 ? 'Un día de diferencia' : `${days} días de diferencia`, detail: 'Corré la línea para ver el cambio.' };

  return (
    <div className="sem-lienzo sem-comparar" data-ojo={comment?.alert || undefined}>
      <div className="sem-comparar-fotos" ref={box}>
        <figure className="sem-foto-ahora">
          <DeckPhoto photo={after} userId={userId} alt={`${plant} el ${shortDay(after.date, after.date)}`} />
          <figcaption><b>Ahora</b> {caption(after)}</figcaption>
        </figure>
        <figure className="sem-foto-antes">
          <DeckPhoto photo={before} userId={userId} alt={`${plant} el ${shortDay(before.date, after.date)}`} />
          <figcaption><b>Antes</b> {caption(before)}</figcaption>
        </figure>
        <h2 className="sem-comparar-nombre" style={fit(13.4, 112, Math.max(longest, plant.length / 2))}>
          <span className="sem-pinta" style={delay(0)}>{plant}</span>
        </h2>
        <label className="sr-only" htmlFor={id}>Comparar las dos fotos de {plant}</label>
        <input id={id} className="sem-comparar-rango" type="range" min={0} max={100} value={value} onChange={(e) => move(+e.target.value)} aria-valuetext={`${value} % la foto de antes`} />
        <div className="sem-linea" aria-hidden="true">
          <span className="sem-manija"><svg viewBox="0 0 24 24"><path d="M9 6 3 12l6 6M15 6l6 6-6 6" /></svg></span>
        </div>
      </div>
      <div className="sem-comentario" aria-live="polite">
        <TornEdge seed={seed} color={comment?.alert ? '#FFE14D' : '#FFFDF4'} className="sem-borde-comentario" />
        <p className="sem-mirada"><Sparkles aria-hidden="true" /> {text.by}</p>
        <h3 key={text.title} className="sem-sello" style={delay(startedWithout ? 0 : 8 / 3)}>{text.title}</h3>
        <p key={text.detail} className="sem-detalle sem-sube" style={delay(startedWithout ? 0.2 : 3)}>{text.detail}</p>
      </div>
    </div>
  );
};
