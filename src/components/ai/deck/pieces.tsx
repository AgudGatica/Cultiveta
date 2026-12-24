import React from 'react';
import type { PhotoRecord } from '../../../types';
import { usePhotoPreview } from '../../../hooks/usePhotoPreview';

function random(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Línea de papel cortado a mano, de 0 a 432 de ancho. */
function tornLine(seed: number, center: number, amplitude: number): string {
  const r = random(seed);
  let x = -4;
  let y = center;
  let d = `M-4 31V${y}`;
  while (x < 436) {
    x += 2.5 + r() * 8;
    y += (r() - 0.5) * amplitude * 1.1 + (center - y) * 0.18;
    d += `L${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return `${d}V31Z`;
}

const mask = (d: string): React.CSSProperties => {
  const url = `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 432 30' preserveAspectRatio='none'><path d='${d}'/></svg>`)}")`;
  return { WebkitMaskImage: url, maskImage: url };
};

/** El borde de arriba de un afiche: el papel roto deja ver su fibra blanca. */
export const TornEdge: React.FC<{ seed: number; color: string; className?: string }> = ({ seed, color, className }) => {
  const [fiber, front] = React.useMemo(() => [mask(tornLine(seed, 9, 7)), mask(tornLine(seed + 40, 15, 6))], [seed]);
  return (
    <div className={`sem-borde ${className || ''}`} aria-hidden="true">
      <i style={fiber} />
      <i className="sem-borde-frente" style={{ ...front, '--color': color } as React.CSSProperties} />
    </div>
  );
};

/**
 * Demora de cada parte de la tarjeta, en segundos desde que queda a la vista. Nunca es cero: una animación en pausa
 * y sin demora ya cuenta como empezada, y su sonido saldría antes de llegar a la tarjeta.
 */
export const delay = (s: number, extra?: React.CSSProperties) => ({ '--d': `${Math.max(0.02, s)}s`, ...extra }) as React.CSSProperties;

/** Tamaño de letra para que un texto entre en un renglón: hasta `max`, o menos si tiene muchas letras. */
export const fit = (max: number, room: number, letters: number, extra?: React.CSSProperties) => ({ '--n': Math.min(max, room / letters), ...extra }) as React.CSSProperties;
/** Un renglón al lado de los botones de arriba, con las letras de marcador. */
export const BESIDE_CONTROLS = 104;

/** Una foto de la persona (también las que todavía están en este celular, sin subir). */
export const DeckPhoto: React.FC<{ photo: PhotoRecord; userId?: string; alt: string }> = ({ photo, userId, alt }) => {
  const { imageUrl, hasError, handleImageError } = usePhotoPreview(photo, userId);
  if (imageUrl) return <img src={imageUrl} alt={alt} onError={handleImageError} decoding="async" />;
  return <span className="sem-sin-foto" role="img" aria-label={alt}>{hasError && 'No se pudo cargar esta foto'}</span>;
};
