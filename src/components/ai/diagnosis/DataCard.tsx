import React from 'react';
import type { DiagnosisOption } from '../../../utils/plantDiagnosis';
import { worthNoting, type PlantSignal, type PlantSignals } from '../../../utils/plantSignals';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';

const STATUS: Record<PlantSignal['status'], string> = { bien: 'bien', bajo: 'bajo', alto: 'alto', ojo: 'ojo', falta: '' };
const MAX_ROWS = 5;

/** Una regla con lo ideal marcado y dónde cayó el dato. */
const Ruler: React.FC<{ gauge: NonNullable<PlantSignal['gauge']>; at: number }> = ({ gauge: g, at }) => {
  const pct = (v: number) => Math.min(100, Math.max(0, ((v - g.from) / (g.to - g.from)) * 100));
  return (
    <div className="dia-regla" aria-hidden="true">
      <i className="dia-regla-ideal" style={{ left: `${pct(g.min)}%`, right: `${100 - pct(g.max)}%` }} />
      <i className="dia-regla-dato" style={delay(at, { left: `${pct(g.value)}%` })} />
    </div>
  );
};

/** Qué dicen sus registros: primero lo que apunta a este problema, después lo que no cierra y lo demás. Sin ninguno, qué conviene anotar. */
export const DataCard: React.FC<{ signals: PlantSignals; option: DiagnosisOption; yourCase?: string }> = ({ signals, option, yourCase }) => {
  const id = option.problem.id;
  const weight = (s: PlantSignal) => (s.supports.includes(id) ? 0 : s.against.includes(id) ? 1 : s.status === 'bien' ? 3 : 2);
  const known = signals.signals.filter((s) => s.status !== 'falta').sort((a, b) => weight(a) - weight(b));
  const none = !known.length;
  const onlyPhoto = none && !yourCase;
  const rows = none ? worthNoting() : known.slice(0, yourCase ? MAX_ROWS - 1 : MAX_ROWS);
  const missing = signals.signals.filter((s) => s.status === 'falta').map((s) => (s.id === 'ph' ? 'el pH' : s.id === 'riego' ? 'los riegos' : s.id === 'comida' ? 'qué le das' : 'el clima'));
  return (
    <div className="sem-lienzo dia-datos" data-llena={rows.length > 3 || undefined} data-solo-foto={onlyPhoto || undefined}>
      <CardTitle lines={onlyPhoto ? ['No tengo', 'tus datos'] : ['Tus datos', 'dicen']} />
      {(yourCase || none) && <p className="dia-tu-caso sem-sube" style={delay(0.35)}>{yourCase || 'Miré solo la foto. Con estos datos puedo descartar más cosas:'}</p>}
      <ul>
        {rows.map((s, i) => (
          <li key={s.id} className="sem-sube" style={delay(0.6 + i * 0.25)} data-estado={s.status}>
            <div className="dia-dato-nombre">
              <p>{onlyPhoto ? <b>{s.label}</b> : <>{s.label} <b>{s.value}</b></>}</p>
              {STATUS[s.status] && <span className="dia-dato-estado">{STATUS[s.status]}</span>}
            </div>
            {s.gauge && <Ruler gauge={s.gauge} at={0.85 + i * 0.25} />}
            <p className="dia-dato-texto">{s.text}</p>
          </li>
        ))}
      </ul>
      {(none || missing.length > 0) && (
        <p className="dia-falta sem-sube" style={delay(0.7 + rows.length * 0.25)}>
          {none
            ? 'Creá un cultivo para esta planta y andá anotando: la próxima miro todo junto con la foto.'
            : `Me faltó saber ${missing.length > 1 ? `${missing.slice(0, -1).join(', ')} y ${missing[missing.length - 1]}` : missing[0]}. Si lo anotás, la próxima puedo descartar más cosas.`}
        </p>
      )}
    </div>
  );
};
