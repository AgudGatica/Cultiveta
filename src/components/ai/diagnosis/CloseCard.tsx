import React from 'react';
import { Camera, Check, Images, MessageCircle, NotebookPen, ThumbsDown, ThumbsUp } from 'lucide-react';
import { PROBLEM_SOURCES, type PlantProblem } from '../../../data/plantProblems';
import { playSound } from '../../../services/audio';
import type { DiagnosisKind, SavedDiagnosis } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { CardTitle } from './CardTitle';
import { LeafDrawing } from './LeafDrawing';

type Feedback = NonNullable<SavedDiagnosis['feedback']>;
const THANKS: Record<Feedback, string> = {
  si: '¡Buenísimo! Gracias por contarme.',
  'mas-o-menos': 'Gracias. Con otra foto de cerca puedo afinar más.',
  no: 'Gracias por avisar. Probá con otra foto, o contame más en el chat.',
};

interface CloseCardProps {
  kind: DiagnosisKind;
  problem?: PlantProblem;
  missing: string[];
  feedback?: Feedback;
  onFeedback?: (value: Feedback) => void;
  noted: boolean;
  onNote?: () => void;
  kept: boolean;
  onKeep?: () => void;
  onAsk: () => void;
  onAgain: () => void;
}

/** El cierre: si acertó, qué guardar, por dónde seguir y de dónde sale todo esto. */
export const CloseCard: React.FC<CloseCardProps> = ({ problem, missing, feedback, onFeedback, noted, onNote, kept, onKeep, onAsk, onAgain }) => (
  <div className="sem-lienzo dia-cierre">
    <CardTitle lines={['¿Le', 'acerté?']} />
    {onFeedback && (
      <div className="dia-acerte sem-sube" style={delay(0.35)}>
        {([['si', 'Sí', <ThumbsUp key="i" aria-hidden="true" />], ['mas-o-menos', 'Más o menos', null], ['no', 'No', <ThumbsDown key="i" aria-hidden="true" />]] as Array<[Feedback, string, React.ReactNode]>).map(([value, label, icon]) => (
          <button key={value} type="button" aria-pressed={feedback === value} onClick={() => { onFeedback(value); playSound('sello', { volume: 0.7 }); }}>{icon}{label}</button>
        ))}
        <p role="status">{feedback ? THANKS[feedback] : 'Me ayuda para la próxima vez que la mire.'}</p>
      </div>
    )}
    {missing.length > 0 && (
      <div className="dia-ayudaria sem-sube" style={delay(0.6)}>
        <h3>Para afinar más</h3>
        <ul>{missing.map((m) => <li key={m}>{m}</li>)}</ul>
      </div>
    )}
    <div className="dia-acciones sem-sube" style={delay(0.85)}>
      <button type="button" className="sem-boton sem-boton-amarillo" onClick={onAsk}><MessageCircle aria-hidden="true" />Seguir en el chat</button>
      <button type="button" className="sem-boton" onClick={onAgain}><Camera aria-hidden="true" />Otra foto</button>
      {onNote && <button type="button" className="sem-boton" onClick={onNote} disabled={noted}>{noted ? <><Check aria-hidden="true" />En el diario</> : <><NotebookPen aria-hidden="true" />Anotar en el diario</>}</button>}
      {onKeep && <button type="button" className="sem-boton" onClick={onKeep} disabled={kept}>{kept ? <><Check aria-hidden="true" />En la galería</> : <><Images aria-hidden="true" />Guardar la foto</>}</button>}
    </div>
    {problem && problem.sources.length > 0 && (
      <details className="dia-fuentes">
        <summary>De dónde sale esto</summary>
        <ul>{problem.sources.map((s) => PROBLEM_SOURCES[s] && <li key={s}><a href={PROBLEM_SOURCES[s].url} target="_blank" rel="noreferrer">{PROBLEM_SOURCES[s].name}</a></li>)}</ul>
      </details>
    )}
    {problem && <LeafDrawing look={problem.leaf} className="dia-cierre-hoja" />}
    <p className="dia-aviso">Es una ayuda, no una certeza: antes de un cambio grande, confirmalo.</p>
  </div>
);
