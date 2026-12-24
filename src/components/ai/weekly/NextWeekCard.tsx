import React from 'react';
import { Check } from 'lucide-react';
import type { RecapTodo, WeekRecap } from '../../../utils/weeklyRecapCards';
import { delay } from '../deck/pieces';

interface NextWeekCardProps {
  todos: RecapTodo[];
  nextHarvest: WeekRecap['nextHarvest'];
  added: boolean;
  onAdd: () => void;
}

export const NextWeekCard: React.FC<NextWeekCardProps> = ({ todos, nextHarvest, added, onAdd }) => (
  <div className="sem-lienzo sem-proxima" data-llena={todos.length > 2 || undefined}>
    <h2 className="sem-marca sem-proxima-titulo">
      <span className="sem-pinta" style={delay(0)}>Para la</span>{' '}
      <span className="sem-pinta" style={delay(0.2)}>que viene</span>
    </h2>
    <ul className="sem-pendientes">
      {todos.map((t, i) => (
        <li key={t.id} className="sem-sube" style={delay(0.67 + i * 0.67)}>
          <svg viewBox="0 0 32 32" aria-hidden="true"><path pathLength={1} style={delay(0.75 + i * 0.67)} d="M5 6.5 26.5 5 27 26 6 27.5 4.6 5" /></svg>
          <div>
            <h3>{t.title}</h3>
            <p>{t.why}</p>
          </div>
        </li>
      ))}
    </ul>
    {todos.some((t) => !t.automatic) && (
      <button type="button" className="sem-boton sem-boton-amarillo sem-sube" style={delay(2.67)} onClick={onAdd} disabled={added}>
        {added ? <><Check aria-hidden="true" /> Ya está en «Para hoy»</> : 'Sumar a «Para hoy»'}
      </button>
    )}
    {nextHarvest && (
      <p className="sem-cosecha">
        <b className="sem-sello" style={delay(3.33)}>{nextHarvest.days}</b>
        <span className="sem-sube" style={delay(3.5)}>{nextHarvest.days === 1 ? 'día' : 'días'} para cosechar {nextHarvest.name}</span>
      </p>
    )}
  </div>
);
