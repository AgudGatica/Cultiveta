import React, { useState } from 'react';
import type { PlantProblem } from '../../../data/plantProblems';
import { playSound } from '../../../services/audio';
import type { SeenMark, ShownPhoto } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { LeafDrawing } from './LeafDrawing';
import { CloseUp } from './marks';
import { photosOf } from './referencePhotos';

/** La foto de la persona al lado de cómo se ve ese problema (una foto real con su crédito o, si no hay, un dibujo). */
export const CompareCard: React.FC<{ problem: PlantProblem; photos: ShownPhoto[]; seen: SeenMark[] }> = ({ problem, photos, seen }) => {
  const references = photosOf(problem.id).slice(0, 4);
  const [shown, setShown] = useState(0);
  const reference = references[shown];
  const mark = seen.find((s) => s.box);
  const mine = photos[mark?.photo ?? 0];
  return (
    <div className="sem-lienzo dia-comparo">
      <CardTitle lines={['¿Se', 'parece?']} />
      <div className="dia-comparo-fotos">
        <figure className="sem-pegada" style={delay(0.35, { '--r': '-3deg' } as React.CSSProperties)}>
          {mine && <CloseUp photo={mine} box={mark?.box} alt="Tu foto, de cerca" />}
          <figcaption>La tuya</figcaption>
        </figure>
        <figure className="sem-pegada" style={delay(0.65, { '--r': '2.5deg' } as React.CSSProperties)}>
          {reference ? <div className="dia-recorte"><img className="dia-cubre" src={reference.src} alt={reference.caption} decoding="async" /></div> : <div className="dia-recorte dia-dibujo"><LeafDrawing look={problem.leaf} label={`Dibujo: ${problem.name}`} animated /></div>}
          <figcaption>{reference ? problem.short : `${problem.short} (dibujo)`}</figcaption>
        </figure>
      </div>
      {references.length > 1 && (
        <div className="dia-mas-fotos sem-sube" style={delay(0.95)}>
          {references.map((r, i) => (
            <button key={r.id} type="button" aria-pressed={i === shown} aria-label={`Ver otra foto: ${r.caption}`} onClick={() => { setShown(i); playSound('toque'); }}><img src={r.src} alt="" decoding="async" /></button>
          ))}
        </div>
      )}
      <h3 className="sem-sube" style={delay(1)}>Fijate si</h3>
      <ul className="dia-senas">
        {problem.signs.map((sign, i) => (
          <li key={sign} className="sem-sube" style={delay(1.1 + i * 0.3)}>
            <svg viewBox="0 0 32 32" aria-hidden="true"><path pathLength={1} style={delay(1.3 + i * 0.3)} d="M5 17 13 25 28 6" /></svg>
            {sign}
          </li>
        ))}
      </ul>
      {reference && (
        <p className="dia-credito">
          {reference.caption}. Foto recortada: <a href={reference.by.url} target="_blank" rel="noreferrer">{reference.by.author}</a>, {reference.by.license}.
        </p>
      )}
    </div>
  );
};
