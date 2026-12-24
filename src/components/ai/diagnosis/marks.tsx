import React from 'react';
import type { SeenMark, ShownPhoto } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { seeded } from './leafGeometry';

type Box = NonNullable<SeenMark['box']>;

/** Un círculo hecho a mano alzada alrededor de un recuadro: no cierra justo y se pasa un poco. */
function ring(box: Box, W: number, H: number, seed: number) {
  const rand = seeded(seed * 71 + 9);
  const rx = Math.max(W * 0.07, (box.w * W) / 2 + W * 0.03);
  const ry = Math.max(W * 0.07, (box.h * H) / 2 + W * 0.03);
  // que no se salga de la foto
  const x = Math.min(W - rx - 14, Math.max(rx + 14, (box.x + box.w / 2) * W));
  const y = Math.min(H - ry - 14, Math.max(ry + 14, (box.y + box.h / 2) * H));
  const steps = 15;
  const points = Array.from({ length: steps }, (_, i) => {
    const a = -2.2 + (i / (steps - 1)) * (Math.PI * 2 + 0.75);
    const k = 0.95 + rand() * 0.1 + (i / steps) * 0.05;
    return [x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k];
  });
  let d = `M${points[0].map((v) => v.toFixed(0)).join(' ')}`;
  for (let i = 1; i < points.length - 1; i++) d += `Q${points[i].map((v) => v.toFixed(0)).join(' ')} ${((points[i][0] + points[i + 1][0]) / 2).toFixed(0)} ${((points[i][1] + points[i + 1][1]) / 2).toFixed(0)}`;
  return { d, tag: [Math.min(W - 52, Math.max(52, x - rx * 0.78)), Math.min(H - 52, Math.max(52, y - ry * 0.82))] };
}

/** Una foto de la persona con lo que se vio marcado encima. */
export const MarkedPhoto: React.FC<{ photo: ShownPhoto; marks: Array<{ n: number; box: Box }>; alt: string; start: number }> = ({ photo, marks, alt, start }) => {
  const W = 1000;
  const H = Math.round((W * photo.height) / photo.width) || W;
  return (
    <figure className="dia-foto sem-sube" style={delay(start, { '--forma': photo.width / photo.height } as React.CSSProperties)}>
      <img src={photo.src} alt={alt} decoding="async" />
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {marks.map(({ n, box }, i) => {
          const { d, tag } = ring(box, W, H, n);
          const at = start + 0.55 + i * 0.55;
          return (
            <g key={n}>
              <path className="dia-circulo-sombra" pathLength={1} d={d} style={delay(at)} />
              <path className="dia-circulo" pathLength={1} d={d} style={delay(at)} />
              <g className="dia-numero" style={delay(at + 0.3)}>
                <circle cx={tag[0]} cy={tag[1]} r={46} />
                <text x={tag[0]} y={tag[1] + 23} textAnchor="middle">{n}</text>
              </g>
            </g>
          );
        })}
      </svg>
    </figure>
  );
};

/** Un pedazo cuadrado de una foto, acercado a donde está el problema. */
export const CloseUp: React.FC<{ photo: ShownPhoto; box?: Box; alt: string }> = ({ photo, box, alt }) => {
  const { width: W, height: H } = photo;
  const short = Math.min(W, H);
  // el recuadro ocupa buena parte del cuadro, sin agrandar tanto que se vean los píxeles
  const side = box ? Math.min(short, Math.max(short / 2.4, Math.max(box.w * W, box.h * H) * 1.5)) : short;
  const clamp = (center: number, total: number) => Math.min(total - side, Math.max(0, center - side / 2));
  const x = clamp(box ? (box.x + box.w / 2) * W : W / 2, W);
  const y = clamp(box ? (box.y + box.h / 2) * H : H / 2, H);
  return (
    <div className="dia-recorte">
      <img src={photo.src} alt={alt} decoding="async" style={{ width: `${(W / side) * 100}%`, left: `${(-x / side) * 100}%`, top: `${(-y / side) * 100}%` }} />
    </div>
  );
};
