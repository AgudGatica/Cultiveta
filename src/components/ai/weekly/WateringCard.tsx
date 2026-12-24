import React from 'react';
import { dayName, num, type WateringWeek } from '../../../utils/weeklyRecapCards';
import { delay, fit } from '../deck/pieces';

// El agua de más abajo es la que entró primero: por eso es la más oscura.
const TONES = ['#1E93C9', '#27A5D6', '#33B7E0', '#43C8E8', '#56D6EE', '#6BE1F3', '#82EAF7'];
const STEP = 1 / 3;
/** % del alto de la pantalla que ocupa el agua, y lo mínimo de cada capa. */
const HEIGHT = 51;
const MIN_LAYER = 5;

const Wave = () => (
  <svg className="sem-ola" viewBox="0 0 864 16" preserveAspectRatio="none" aria-hidden="true">
    <path className="sem-ola-agua" d="M0 8Q27 0 54 8T108 8T162 8T216 8T270 8T324 8T378 8T432 8T486 8T540 8T594 8T648 8T702 8T756 8T810 8T864 8V17H0Z" />
    <path className="sem-ola-linea" d="M0 8Q27 0 54 8T108 8T162 8T216 8T270 8T324 8T378 8T432 8T486 8T540 8T594 8T648 8T702 8T756 8T810 8T864 8" />
  </svg>
);

/** Cada día que regaste (o que revisaste el tanque) es una capa de agua: el alto son los litros. */
export const WateringCard: React.FC<{ data: WateringWeek; words: [one: string, many: string] }> = ({ data, words }) => {
  const { days, count, liters, previous } = data;
  const diff = previous === null ? null : count - previous;
  const word = count === 1 ? words[0] : words[1];
  const spare = HEIGHT - MIN_LAYER * days.length;
  let base = 0;
  let total = 0;
  const layers = days.map((d, i) => {
    const h = MIN_LAYER + (liters ? d.liters / liters : 1 / days.length) * spare;
    total += d.liters;
    const layer = { ...d, h, base, total, tone: TONES[Math.round((i * (TONES.length - 1)) / Math.max(1, days.length - 1))], at: STEP * (2 + i) };
    base += h;
    return layer;
  });

  return (
    <div className="sem-lienzo sem-riegos">
      <h2 className="sem-riegos-titulo" data-largo={count > 99 || undefined}>
        <span className="sem-gigante sem-sello" style={delay(0)}>{count}</span>{' '}
        <span className="sem-marca sem-pinta" style={fit(14.6, 140, word.length, delay(0.2))}>{word}</span>
      </h2>
      {diff !== null && (
        <p className="sem-etiqueta sem-riegos-dif sem-sello" style={delay(STEP * 8)}>
          {diff === 0 ? 'Igual que la semana pasada' : `${Math.abs(diff)} ${diff > 0 ? 'más' : 'menos'} que la semana pasada`}
        </p>
      )}
      <ol className="sem-agua" aria-label={liters ? `${num(liters)} litros en total` : 'Día por día'}>
        {layers.map((l, i) => (
          <li key={l.date} className="sem-capa" style={{ '--h': `${l.h}cqh`, '--base': `${l.base}cqh`, '--tono': l.tone, '--d': `${l.at}s`, zIndex: layers.length - i } as React.CSSProperties}>
            <div className="sem-capa-recorte">
              <div className="sem-capa-agua">
                <Wave />
                <span className="sem-capa-dia">{dayName(l.date)}</span>
                {l.liters > 0 && <span className="sem-capa-litros">{num(l.liters)} L</span>}
              </div>
            </div>
            {liters > 0 && (
              <span className="sem-capa-total" data-ultima={i === layers.length - 1 || undefined} style={{ '--fin': `${l.at + STEP}s` } as React.CSSProperties} aria-hidden="true">
                <b>{num(l.total)}</b> {l.total === 1 ? 'litro' : 'litros'}
              </span>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
};
