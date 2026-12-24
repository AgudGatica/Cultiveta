import React from 'react';
import { Check } from 'lucide-react';
import type { DiagnosisOption } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';

interface StepsCardProps {
  option: DiagnosisOption;
  added: boolean;
  /** Suma los pasos (o, si no es seguro, salir de la duda) a «Para hoy». Sin cultivo no hay dónde. */
  onAdd?: () => void;
}

export const StepsCard: React.FC<StepsCardProps> = ({ option: { problem, certainty, steps }, added, onAdd }) => {
  const sure = certainty === 'alta';
  // si hay pasos para mientras no es seguro, van esos: lo que no tiene vuelta atrás espera
  const waiting = !sure && !!problem.ifUnsure;
  const caring = sure && problem.urgency === 0 && problem.id !== 'sexo-no-se-ve';
  return (
    <div className="sem-lienzo dia-hacer" data-pasos={steps.length}>
      <CardTitle lines={caring ? ['Para que', 'siga bien'] : sure ? ['Qué', 'hacer'] : waiting ? ['Mientras', 'tanto'] : ['Si es', 'eso']} />
      {!sure && !waiting && <p className="dia-hacer-antes sem-sube" style={delay(0.3)}><b>{problem.name}.</b> Primero salí de la duda, y cambiá una sola cosa por vez.</p>}
      <ol>
        {steps.map((s, i) => (
          <li key={s.title} className="sem-sube" style={delay(0.4 + i * 0.35)}>
            <span className="dia-paso-numero sem-sello" style={delay(0.45 + i * 0.35)} aria-hidden="true">{i + 1}</span>
            <div>
              <h3>{s.title}</h3>
              <p>{s.detail}</p>
            </div>
          </li>
        ))}
      </ol>
      {onAdd && (
        <button type="button" className="sem-boton sem-boton-rosa sem-sube" style={delay(0.6 + steps.length * 0.35)} onClick={onAdd} disabled={added}>
          {added ? <><Check aria-hidden="true" />Ya está en «Para hoy»</> : sure ? 'Sumar a «Para hoy»' : 'Recordame salir de la duda'}
        </button>
      )}
    </div>
  );
};
