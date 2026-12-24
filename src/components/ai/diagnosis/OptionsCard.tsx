import React from 'react';
import { CERTAINTY_LABEL, type DiagnosisOption } from '../../../utils/plantDiagnosis';
import { playSound } from '../../../services/audio';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { LeafDrawing } from './LeafDrawing';

const DOTS = { alta: 3, media: 2, baja: 1 };

/** Con más letras que esto se aprieta un poco para que entren todas. */
const ROOMY = 260;

/** Las posibilidades, de la más a la menos probable. La elegida se abre, y es la que siguen las demás tarjetas. */
export const OptionsCard: React.FC<{ options: DiagnosisOption[]; chosen: number; onChoose: (index: number) => void }> = ({ options, chosen, onChoose }) => (
  <div className="sem-lienzo dia-opciones" data-apretada={options.length > 2 || options.reduce((n, o) => n + o.why.length + (o.doubt?.length || 0), 0) > ROOMY || undefined}>
    <CardTitle lines={['Puede', 'ser']} />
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
            <span className="dia-puntos" data-nivel={DOTS[o.certainty]}><i /><i /><i />{CERTAINTY_LABEL[o.certainty]}</span>
            {(i === chosen || !o.doubt) && <span className="dia-porque">{o.why}</span>}
            {o.doubt && <span className="dia-porque"><strong>No cierra:</strong> {o.doubt.charAt(0).toLowerCase()}{o.doubt.slice(1)}</span>}
          </span>
        </button>
      ))}
    </div>
    <p className="dia-opciones-nota sem-sube" style={delay(1.4)}>Lo que sigue es sobre la amarilla. Tocá otra para cambiar.</p>
  </div>
);
