import React from 'react';
import { howToTellApart, plantProblem } from '../../../data/plantProblems';
import type { DiagnosisOption } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { LeafDrawing } from './LeafDrawing';

/** Cómo estar seguro antes de actuar: qué mirar o medir, y en qué se diferencia de lo que se le parece. */
export const CheckCard: React.FC<{ option: DiagnosisOption; others: DiagnosisOption[] }> = ({ option: { problem, certainty }, others }) => {
  // primero las otras posibilidades de este diagnóstico
  const alike = [
    ...others.flatMap(({ problem: p }) => ({ problem: p, text: howToTellApart(problem.id, p.id) })),
    ...problem.lookAlikes.filter((l) => !others.some((o) => o.problem.id === l.id)).map((l) => ({ problem: plantProblem(l.id), text: l.how })),
  ].slice(0, 3);
  return (
    <div className="sem-lienzo dia-seguro">
      <CardTitle lines={certainty === 'alta' ? ['Para', 'confirmar'] : ['Salí de', 'la duda']} />
      <ul className="dia-confirmar">
        {problem.confirm.map((text, i) => <li key={text} className="sem-sube" style={delay(0.45 + i * 0.25)}>{text}</li>)}
      </ul>
      <h3 className="sem-sello" style={delay(0.95)}>{certainty === 'alta' ? 'Se confunde con' : 'En qué se diferencian'}</h3>
      <ul className="dia-parecidos">
        {alike.map(({ problem: p, text }, i) => p && text && (
          <li key={p.id} className="sem-sube" style={delay(1.1 + i * 0.25)}>
            <LeafDrawing look={p.leaf} />
            <p><b>{p.name}</b> {text}</p>
          </li>
        ))}
      </ul>
    </div>
  );
};
