import React from 'react';
import { CERTAINTY_LABEL, type DiagnosisOption } from '../../../utils/plantDiagnosis';
import { playSound } from '../../../services/audio';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { LeafDrawing } from './LeafDrawing';

/** Con más letras que esto se aprieta un poco para que entren todas. */
const ROOMY = 260;

/** Lo que puede ser, con lo que lo apoya y lo que no cierra. La elegida se abre, y es la que siguen las demás tarjetas. */
export const OptionsCard: React.FC<{ options: DiagnosisOption[]; chosen: number; onChoose: (index: number) => void }> = ({ options, chosen, onChoose }) => {
  const sure = options[0].certainty === 'alta';
  return (
    <div className="sem-lienzo dia-opciones" data-apretada={options.length > 2 || options.reduce((n, o) => n + o.why.length + (o.doubt?.length || 0), 0) > ROOMY ? (sure ? 'mucho' : 'algo') : undefined}>
      <CardTitle lines={sure ? ['Lo que', 'encontré'] : ['¿Cuál', 'es?']} />
      <div role="radiogroup" aria-label="Qué puede ser">
        {options.map((o, i) => (
          <button
            key={o.problem.id}
            type="button"
            role="radio"
            aria-checked={i === chosen}
            className="dia-opcion sem-sube"
            style={delay(0.35 + i * 0.3)}
            onClick={() => {
              if (i === chosen) return;
              onChoose(i);
              playSound('sello', { volume: 0.7 });
            }}
          >
            <LeafDrawing look={o.problem.leaf} />
            <span>
              <b>{o.problem.name}</b>
              {/* si ninguna es segura, «puede ser» ya lo dicen el título y la tapa */}
              {(sure || o.certainty === 'media') && <span className="dia-firmeza" data-certeza={o.certainty}>{CERTAINTY_LABEL[o.certainty]}</span>}
              {(i === chosen || !o.doubt) && <span className="dia-porque">{o.why}</span>}
              {o.doubt && <span className="dia-porque"><strong>No cierra:</strong> {o.doubt.charAt(0).toLowerCase()}{o.doubt.slice(1)}</span>}
            </span>
          </button>
        ))}
      </div>
      <p className="dia-opciones-nota sem-sube" style={delay(1.4)}>Lo que sigue es sobre la amarilla. Tocá otra para cambiar.</p>
    </div>
  );
};
