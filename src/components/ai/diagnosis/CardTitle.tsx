import React from 'react';
import { BESIDE_CONTROLS, delay } from '../deck/pieces';

/** Un renglón entero, sin los puntitos del avance. */
const FULL_ROW = 128;

/**
 * El título de una tarjeta, en dos renglones: el primero entra al lado de los botones y el tamaño lo decide el más largo.
 * En pantallas bajitas pasa a uno solo si la letra no queda chica (--una es su tamaño), para dejarle lugar al resto.
 */
export const CardTitle: React.FC<{ lines: [string, string] }> = ({ lines: [first, second] }) => {
  const one = BESIDE_CONTROLS / (first.length + 1 + second.length);
  return (
    <h2 className="sem-marca dia-tarjeta-titulo" data-una={one > 8 || undefined} style={{ '--n': Math.min(BESIDE_CONTROLS / first.length, FULL_ROW / second.length), '--una': one } as React.CSSProperties}>
      <span className="sem-pinta" style={delay(0)}>{first}</span>{' '}
      <span className="sem-pinta" style={delay(0.2)}>{second}</span>
    </h2>
  );
};
