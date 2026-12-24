import React from 'react';
import { num, type WeekRecap } from '../../../utils/weeklyRecapCards';
import { BESIDE_CONTROLS, delay, fit } from '../deck/pieces';

/** Si hubo cosecha esa semana: los gramos, bien grandes. */
export const HarvestCard: React.FC<{ harvests: WeekRecap['harvests'] }> = ({ harvests }) => {
  const grams = harvests.reduce((a, h) => a + h.grams, 0);
  return (
    <div className="sem-lienzo sem-cosechaste">
      <h2 className="sem-marca sem-cosechaste-titulo" style={fit(12.4, BESIDE_CONTROLS, 12)}><span className="sem-pinta" style={delay(0)}>¡Cosechaste!</span></h2>
      {grams > 0 && (
        <p className="sem-cosechaste-total">
          <b className="sem-gigante sem-sello" style={fit(47, 140, num(grams, 0).length, delay(0.5))}>{num(grams, 0)}</b>
          <span className="sem-sube" style={delay(0.8)}>{Math.round(grams) === 1 ? 'gramo seco' : 'gramos secos'}</span>
        </p>
      )}
      <ul className="sem-cosechaste-lista">
        {harvests.slice(0, 5).map((h, i) => (
          <li key={h.id} className="sem-etiqueta sem-sube" style={delay(1.1 + i / 6)}>
            {h.name}{h.grams > 0 && harvests.length > 1 ? `, ${num(h.grams)} g` : ''}
          </li>
        ))}
      </ul>
    </div>
  );
};
