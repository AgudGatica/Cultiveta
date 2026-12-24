import React from 'react';
import type { PlantProblem } from '../../../data/plantProblems';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { stripOf } from './referencePhotos';

const longDay = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });

/** Lo que empeora las cosas, y qué esperar: en cuánto tiempo volver a mirar. */
export const FollowCard: React.FC<{ problem: PlantProblem; again: string; added: boolean }> = ({ problem, again, added }) => {
  const strip = stripOf(problem.id);
  return (
    <div className="sem-lienzo dia-sigue">
      <CardTitle lines={['Qué', 'no hacer']} />
      <ul className="dia-evitar">
        {problem.avoid.map((text, i) => (
          <li key={text} className="sem-sube" style={delay(0.35 + i * 0.35)}>
            <svg viewBox="0 0 32 32" aria-hidden="true"><path pathLength={1} style={delay(0.55 + i * 0.35)} d="M6 7 26 25M25 6 7 26" /></svg>
            {text}
          </li>
        ))}
      </ul>
      <div className="dia-calendario sem-sube" style={delay(1.2)}>
        <p>Volvé a mirarla en</p>
        <b className="sem-sello" style={delay(1.5)}>{problem.recheckDays}</b>
        <p>{problem.recheckDays === 1 ? 'día' : 'días'}<small>{added ? 'te lo recuerdo' : ''} el {longDay.format(new Date(`${again}T12:00:00Z`))}</small></p>
      </div>
      <p className="dia-esperar sem-sube" style={delay(1.7)}>{problem.expect}</p>
      {strip && (
        <figure className="dia-tira sem-sube" style={delay(1.9)}>
          <img src={strip.src} alt={strip.caption} decoding="async" />
          <figcaption>Si no se corrige, semana a semana. Foto recortada: <a href={strip.by.url} target="_blank" rel="noreferrer">{strip.by.author}</a>, {strip.by.license}.</figcaption>
        </figure>
      )}
    </div>
  );
};
