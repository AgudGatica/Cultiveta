import React from 'react';
import { plantProblem, type PlantProblem } from '../../../data/plantProblems';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { LeafDrawing } from './LeafDrawing';

interface CheckCardProps {
  problem: PlantProblem;
  /** La otra posibilidad que salió en este diagnóstico: va primera. */
  other?: PlantProblem;
  how: (a: string, b: string) => string | undefined;
}

/** Cómo estar seguro antes de actuar: qué mirar o medir, y con qué se confunde. */
export const CheckCard: React.FC<CheckCardProps> = ({ problem, other, how }) => {
  const apart = other && how(problem.id, other.id);
  const alike = [
    ...(other && apart ? [{ problem: other, text: apart }] : []),
    ...problem.lookAlikes.filter((l) => l.id !== other?.id).flatMap((l) => {
      const p = plantProblem(l.id);
      return p ? [{ problem: p, text: l.how }] : [];
    }),
  ].slice(0, 3);
  return (
    <div className="sem-lienzo dia-seguro">
      <CardTitle lines={['Para', 'confirmar']} />
      <ul className="dia-confirmar">
        {problem.confirm.map((text, i) => <li key={text} className="sem-sube" style={delay(0.45 + i * 0.25)}>{text}</li>)}
      </ul>
      {alike.length > 0 && (
        <>
          <h3 className="sem-sello" style={delay(0.95)}>Se confunde con</h3>
          <ul className="dia-parecidos">
            {alike.map((a, i) => (
              <li key={a.problem.id} className="sem-sube" style={delay(1.1 + i * 0.25)}>
                <LeafDrawing look={a.problem.leaf} />
                <p><b>{a.problem.name}</b> {a.text}</p>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
};
