import React from 'react';
import { Check } from 'lucide-react';
import type { DiagnosisOption } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';

interface StepsCardProps {
  option: DiagnosisOption;
  /** No hay nada que curar: son cuidados para que siga así. */
  healthy: boolean;
  added: boolean;
  /** Suma los pasos a «Para hoy». Sin cultivo no hay dónde. */
  onAdd?: () => void;
}

export const StepsCard: React.FC<StepsCardProps> = ({ option, healthy, added, onAdd }) => (
  <div className="sem-lienzo dia-hacer" data-pasos={option.steps.length}>
    <CardTitle lines={healthy ? ['Para que', 'siga bien'] : ['Qué', 'hacer']} />
    <ol>
      {option.steps.map((s, i) => (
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
      <button type="button" className="sem-boton sem-boton-rosa sem-sube" style={delay(0.6 + option.steps.length * 0.35)} onClick={onAdd} disabled={added}>
        {added ? <><Check aria-hidden="true" />Ya está en «Para hoy»</> : 'Sumar a «Para hoy»'}
      </button>
    )}
  </div>
);
