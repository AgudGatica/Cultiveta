import React from 'react';
import type { SeenMark, ShownPhoto } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { MarkedPhoto } from './marks';

interface SeenCardProps {
  photos: ShownPhoto[];
  seen: SeenMark[];
  summary: string;
  /** Lo que lo asegura, si se ve claro. */
  proof?: string;
}

/** Lo que se ve en sus fotos, marcado a mano encima y numerado. */
export const SeenCard: React.FC<SeenCardProps> = ({ photos, seen, summary, proof }) => {
  const marked = photos
    .map((photo, i) => ({ photo, i, marks: seen.flatMap((s, n) => (s.photo === i && s.box ? [{ n: n + 1, box: s.box }] : [])) }))
    .filter((p, _, all) => p.marks.length > 0 || (p.i === 0 && all.every((x) => !x.marks.length)))
    .slice(0, 2);
  let before = 0;
  return (
    <div className="sem-lienzo dia-vi" data-apretada={(proof && seen.length > 3) || undefined}>
      <CardTitle lines={['Mirá lo', 'que vi']} />
      <div className="dia-vi-fotos">
        {marked.map(({ photo, i, marks }) => {
          const start = 0.3 + before * 0.55;
          before += marks.length;
          return <MarkedPhoto key={i} photo={photo} marks={marks} start={start} alt={`Tu foto${photos.length > 1 ? ` ${i + 1}` : ''}`} />;
        })}
      </div>
      {seen.length ? (
        <ol className="dia-vi-lista">
          {seen.map((s, i) => <li key={i} className="sem-sube" style={delay(0.95 + i * 0.55)}><b>{i + 1}</b>{s.text}</li>)}
        </ol>
      ) : (
        <p className="dia-vi-resumen sem-sube" style={delay(0.8)}>{summary}</p>
      )}
      {proof && <p className="dia-prueba sem-sube" style={delay(1.1 + seen.length * 0.55)}><b>La prueba:</b> {proof}</p>}
    </div>
  );
};
