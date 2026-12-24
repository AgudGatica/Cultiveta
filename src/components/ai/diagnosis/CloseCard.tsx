import React from 'react';
import { Camera, Check, Images, MessageCircle, NotebookPen, ThumbsDown, ThumbsUp } from 'lucide-react';
import { PROBLEM_SOURCES } from '../../../data/plantProblems';
import { playSound } from '../../../services/audio';
import type { Diagnosis, SavedDiagnosis } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { LeafDrawing } from './LeafDrawing';

type Feedback = NonNullable<SavedDiagnosis['feedback']>;
const THANKS: Record<Feedback, string> = {
  si: '¡Buenísimo! Gracias por contarme.',
  'mas-o-menos': 'Gracias. Con otra foto de cerca puedo afinar más.',
  no: 'Gracias por avisar. Probá con otra foto, o contame más en el chat.',
};
const ANSWERS: Array<[Feedback, string, React.ReactNode]> = [
  ['si', 'Sí', <ThumbsUp key="i" aria-hidden="true" />],
  ['mas-o-menos', 'Más o menos', null],
  ['no', 'No', <ThumbsDown key="i" aria-hidden="true" />],
];

interface CloseCardProps {
  diagnosis: Diagnosis;
  /** La posibilidad elegida. */
  chosen: number;
  feedback?: Feedback;
  was?: string;
  onFeedback?: (value: Feedback, was?: string) => void;
  noted: boolean;
  onNote?: () => void;
  kept: boolean;
  onKeep?: () => void;
  onAsk: () => void;
  onAgain: () => void;
}

/** El cierre: si acertó (o cuál era), qué guardar, por dónde seguir y de dónde sale todo esto. */
export const CloseCard: React.FC<CloseCardProps> = ({ diagnosis: { kind, options, answer: { missing } }, chosen, feedback, was, onFeedback, noted, onNote, kept, onKeep, onAsk, onAgain }) => {
  const { problem } = options[chosen];
  const tell = (value: Feedback, found?: string) => {
    onFeedback?.(value, found);
    playSound('sello', { volume: 0.7 });
  };
  return (
    <div className="sem-lienzo dia-cierre" data-apretada={missing.length > 1 || undefined}>
      <CardTitle lines={kind === 'varios' ? ['¿Cuál', 'era?'] : ['¿Le', 'acerté?']} />
      {onFeedback && (
        <div className="dia-acerte sem-sube" style={delay(0.35)} data-cual={kind === 'varios' || undefined}>
          {kind === 'varios' ? (
            <>
              {options.map((o) => <button key={o.problem.id} type="button" aria-pressed={was === o.problem.id} onClick={() => tell('si', o.problem.id)}>{o.problem.name}</button>)}
              <button type="button" aria-pressed={feedback === 'no'} onClick={() => tell('no')}>Otra cosa</button>
            </>
          ) : (
            ANSWERS.map(([value, label, icon]) => <button key={value} type="button" aria-pressed={feedback === value} onClick={() => tell(value)}>{icon}{label}</button>)
          )}
          <p role="status">{feedback ? THANKS[feedback] : kind === 'varios' ? 'Cuando lo confirmes, contame. Lo encontrás en «Los últimos».' : 'Me ayuda para la próxima vez que la mire.'}</p>
        </div>
      )}
      {missing.length > 0 && (
        <div className="dia-ayudaria sem-sube" style={delay(0.6)}>
          <h3>{kind === 'varios' ? 'Con esto te digo cuál es' : 'Para afinar más'}</h3>
          <ul>{missing.map((m) => <li key={m}>{m}</li>)}</ul>
        </div>
      )}
      <div className="dia-acciones sem-sube" style={delay(0.85)}>
        <button type="button" className="sem-boton sem-boton-amarillo" onClick={onAsk}><MessageCircle aria-hidden="true" />Seguir en el chat</button>
        <button type="button" className="sem-boton" onClick={onAgain}><Camera aria-hidden="true" />Otra foto</button>
        {onNote && <button type="button" className="sem-boton" onClick={onNote} disabled={noted}>{noted ? <><Check aria-hidden="true" />En el diario</> : <><NotebookPen aria-hidden="true" />Anotar en el diario</>}</button>}
        {onKeep && <button type="button" className="sem-boton" onClick={onKeep} disabled={kept}>{kept ? <><Check aria-hidden="true" />En la galería</> : <><Images aria-hidden="true" />Guardar la foto</>}</button>}
      </div>
      {problem.sources.length > 0 && (
        <details className="dia-fuentes">
          <summary>De dónde sale esto</summary>
          <ul>{problem.sources.map((s) => PROBLEM_SOURCES[s] && <li key={s}><a href={PROBLEM_SOURCES[s].url} target="_blank" rel="noreferrer">{PROBLEM_SOURCES[s].name}</a></li>)}</ul>
        </details>
      )}
      <LeafDrawing look={problem.leaf} className="dia-cierre-hoja" />
      <p className="dia-aviso">Es una ayuda, no una certeza: antes de un cambio grande, confirmalo.</p>
    </div>
  );
};
