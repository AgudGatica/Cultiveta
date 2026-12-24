import React from 'react';
import { dayName, num, type ClimateWeek } from '../../../utils/weeklyRecapCards';
import { BESIDE_CONTROLS, delay, fit } from '../deck/pieces';

/** Si el día tiene una sola medición (o muy parejas), la cápsula igual se tiene que ver. */
const MIN_CAPSULE = 0.07;

/** La temperatura de cada día en un ambiente, contra lo ideal para la etapa de sus plantas (al aire libre, contra lo seguro). */
export const ClimateCard: React.FC<{ climate: ClimateWeek }> = ({ climate }) => {
  const { place, outdoors, days, readings, worst, daysOff, avgTemp, avgHumidity } = climate;
  const [lo, hi] = climate.idealTemp;
  const values = days.flatMap((d) => d.range || []);
  const floor = Math.min(lo, ...values) - 1.5;
  const ceil = Math.max(hi, ...values) + 1.5;
  const y = (v: number) => ((ceil - v) / (ceil - floor)) * 100;
  const [hLo, hHi] = climate.idealHumidity;
  const measured = days.filter((d) => d.range).length;
  const title = worst ? `El ${dayName(worst.date)}` : outdoors ? 'Buen clima' : 'Clima ideal';
  const rest = daysOff > 1 ? `Se fue de ${outdoors ? 'rango' : 'lo ideal'} ${daysOff} días.` : measured > 1 ? 'Los otros días anduvo bien.' : '';

  return (
    <div className="sem-lienzo sem-clima">
      <h2 className="sem-marca sem-clima-titulo" style={fit(13, BESIDE_CONTROLS, title.length)}>
        <span className="sem-pinta" style={delay(0)}>{title}</span>{' '}
        {worst && <span className="sem-pinta" style={delay(0.25)}>hizo {worst.hot ? 'calor' : 'frío'}</span>}
      </h2>
      <p className="sem-clima-bajada sem-sube" style={delay(0.67)}>
        {worst ? (
          <>En {place} hubo <b>{num(worst.value)} °C</b>. {rest}</>
        ) : outdoors ? (
          `En ${place} hubo entre ${num(Math.min(...values), 0)} y ${num(Math.max(...values), 0)} °C.`
        ) : measured > 4 ? (
          `${place} estuvo en lo ideal toda la semana.`
        ) : (
          `${place} estuvo en lo ideal ${readings === 1 ? 'cuando mediste' : `las ${readings} veces que mediste`}.`
        )}
      </p>
      <div className="sem-grafico" data-pico={worst ? (worst.hot ? 'arriba' : 'abajo') : undefined} role="img" aria-label={days.map((d) => (d.range ? `${dayName(d.date)}: de ${num(d.range[0])} a ${num(d.range[1])} °C` : `${dayName(d.date)}: sin datos`)).join('. ')}>
        <div className="sem-ideal" style={{ top: `${y(hi)}%`, bottom: `${100 - y(lo)}%` }}>
          <span className="sem-ideal-alto">{hi}°</span>
          {/* si la franja quedó finita, el texto no entra */}
          {(hi - lo) / (ceil - floor) > 0.24 && <span className="sem-ideal-texto">{outdoors ? 'Sin riesgo' : 'Lo ideal'}</span>}
          <span className="sem-ideal-bajo">{lo}°</span>
        </div>
        {days.map(({ date, range }, i) => {
          const marked = worst?.date === date;
          if (!range) return <div key={date} className="sem-dia"><span className="sem-dia-letra">{dayName(date).charAt(0)}</span></div>;
          const pad = Math.max(0, ((ceil - floor) * MIN_CAPSULE - (range[1] - range[0])) / 2);
          const [min, max] = [range[0] - pad, range[1] + pad];
          const out = (over: number) => ({ height: `${Math.min(1, over / (max - min)) * 100}%` });
          return (
            <div key={date} className="sem-dia" data-marcado={marked || undefined}>
              <div className="sem-capsula" style={delay(1 + i / 6, { top: `${y(max)}%`, bottom: `${100 - y(min)}%` })}>
                {range[1] > hi && <i className="sem-fuera" style={out(max - hi)} />}
                {range[0] < lo && <i className="sem-fuera sem-fuera-abajo" style={out(lo - min)} />}
              </div>
              {marked && (
                <span className="sem-pico sem-sello" style={delay(8 / 3, worst.hot ? { bottom: `calc(${100 - y(max)}% + 8px)` } : { top: `calc(${y(min)}% + 8px)` })}>{num(worst.value)}°</span>
              )}
              <span className="sem-dia-letra">{dayName(date).charAt(0)}</span>
            </div>
          );
        })}
      </div>
      <dl className="sem-clima-datos">
        <div className="sem-sube" style={delay(3)}>
          <dd>{num(avgTemp)}°</dd>
          <dt>de promedio</dt>
        </div>
        <div className="sem-sube" style={delay(3.33)}>
          <dd>{num(avgHumidity, 0)}%</dd>
          <dt>de humedad{avgHumidity > hHi ? ', un poco alta' : avgHumidity < hLo ? ', un poco baja' : outdoors ? '' : ', en lo ideal'}</dt>
        </div>
      </dl>
    </div>
  );
};
