import React from 'react';
import type { WeekRecap } from '../../../utils/weeklyRecapCards';
import { delay } from '../deck/pieces';
import { weekText } from './dates';

/** La tapa. Si se entra desde el aviso, los registros tardan un momento en llegar: mientras tanto lo dice. */
export const CoverCard: React.FC<{ recap: WeekRecap; status: 'ready' | 'loading' | 'empty' }> = ({ recap, status }) => (
  // data-cover: el estilo Barrio no toca los títulos que van sobre una portada
  <div className="sem-lienzo sem-portada" data-cover="semana">
    <img className="sem-portada-carpa" src={recap.cover} alt="" />
    <div className="sem-portada-noche" style={delay(0)} />
    <h1 className="sem-portada-titulo">
      <span className="sem-pinta" style={delay(0.33)}>Tu</span>{' '}
      <span className="sem-pinta" style={delay(0.55)}>semana</span>
    </h1>
    <p className="sem-portada-fecha sem-sello" style={delay(1)}>{weekText(recap.week)}</p>
    <p className="sem-portada-seguir sem-sube" style={delay(status === 'ready' ? 1.33 : 0)} role="status" key={status}>
      {status === 'ready' && (
        <>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17M4.5 13 12 20.5 19.5 13" /></svg>
          Deslizá para abajo
        </>
      )}
      {status === 'loading' && 'Juntando tus registros…'}
      {status === 'empty' && 'Esta semana no anotaste nada'}
    </p>
  </div>
);
