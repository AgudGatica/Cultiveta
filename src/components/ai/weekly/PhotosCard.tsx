import React from 'react';
import { dayName, type WeekRecap } from '../../../utils/weeklyRecapCards';
import { DeckPhoto, delay } from '../deck/pieces';

// Dónde va cada foto en la pared: izquierda y ancho en % del ancho, arriba en % del alto del mural.
const WALL = [
  { x: -6, y: 0, w: 57, r: -3 },
  { x: 46, y: 4, w: 60, r: 2.5 },
  { x: -8, y: 43, w: 56, r: 2 },
  { x: 57, y: 50, w: 52, r: -3.5 },
  { x: 25, y: 31, w: 50, r: -1.5 },
  { x: 9, y: 69, w: 66, r: 3 },
];
// Con una o dos fotos, más grandes
const FEW: Record<number, typeof WALL> = {
  1: [{ x: 4, y: 6, w: 90, r: -2 }],
  2: [{ x: -5, y: 0, w: 72, r: -3 }, { x: 34, y: 45, w: 70, r: 2.5 }],
};

/** Las fotos de la semana, pegadas una arriba de la otra (las últimas 6). */
export const PhotosCard: React.FC<{ recap: WeekRecap; userId?: string }> = ({ recap, userId }) => {
  const n = recap.photos.length;
  const spots = FEW[n] || WALL;
  return (
    <div className="sem-lienzo sem-fotos">
      <h2 className="sem-marca sem-fotos-titulo">
        <span className="sem-pinta" style={delay(0)}>Sacaste</span>{' '}
        <span className="sem-pinta" style={delay(0.15)}>{n === 1 ? 'una foto' : `${n} fotos`}</span>
      </h2>
      <ul className="sem-mural">
        {recap.photos.slice(-spots.length).map((p, i) => (
          <li key={p.id} className="sem-pegada" style={delay((i + 1) / 3, { left: `${spots[i].x}%`, top: `${spots[i].y}%`, width: `${spots[i].w}%`, '--r': `${spots[i].r}deg` } as React.CSSProperties)}>
            <DeckPhoto photo={p} userId={userId} alt={`${recap.cropNames[p.cultivationId] || 'Tu planta'}, ${dayName(p.date)}`} />
            <span className="sem-pegada-dia" aria-hidden="true">{dayName(p.date).slice(0, 3)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
