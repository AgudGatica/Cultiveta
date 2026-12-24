import React from 'react';
import { Camera, Clock } from 'lucide-react';
import { CERTAINTY_LABEL, URGENCY_LABEL, type Diagnosis, type ShownPhoto } from '../../../utils/plantDiagnosis';
import { delay, fit, TornEdge } from '../deck/pieces';
import { LeafDrawing } from './LeafDrawing';

/** Los papelitos que caen cuando la planta está sana. */
const CONFETTI = Array.from({ length: 26 }, (_, i) => ({ left: `${(i * 37) % 100}%`, '--giro': `${(i * 83) % 360}deg`, '--color': ['#E8FF3A', '#FF2E93', '#39C9E7', '#FFFDF4', '#6A4DF0'][i % 5], '--d': `${0.5 + ((i * 7) % 13) / 10}s`, '--ancho': `${1.6 + (i % 3)}` }) as React.CSSProperties);

/** Parte un nombre corto en renglones parejos: «Falta magnesio» en dos, «Oídio» en uno. */
const lines = (name: string) => {
  const words = name.split(' ');
  if (words.length < 3) return words;
  const cut = words.slice(0, -1).join(' ').length > words.slice(1).join(' ').length + 3 ? 1 : words.length - 1;
  return [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
};

interface DiagnosisCoverProps {
  diagnosis: Diagnosis;
  photo?: ShownPhoto;
  cropName?: string;
  onAgain: () => void;
}

/** La tapa: la foto de la persona con el nombre de lo que tiene. */
export const DiagnosisCover: React.FC<DiagnosisCoverProps> = ({ diagnosis: d, photo, cropName, onAgain }) => {
  const option = d.options[0];
  const lost = d.kind === 'sin-planta' || d.kind === 'foto-mala';
  const title = d.kind === 'sin-planta' ? ['No veo', 'una planta'] : d.kind === 'foto-mala' ? ['No llego', 'a verla'] : d.kind === 'sana' ? ['¡Está', 'sana!'] : lines(option.problem.short);
  const longest = Math.max(...title.map((l) => l.length));
  const color = d.kind === 'problema' ? '#111' : lost ? '#FFFDF4' : '#E8FF3A';
  const goTo = (event: React.MouseEvent<HTMLElement>, id: string) => event.currentTarget.closest('.sem-mazo')?.querySelector(`[data-id="${id}"]`)?.scrollIntoView();

  return (
    // data-cover: el estilo Barrio no toca los títulos que van sobre una portada
    <div className="sem-lienzo dia-portada" data-cover="diagnostico" data-tipo={d.kind}>
      {photo && <img className="dia-portada-foto" src={photo.src} alt="Tu foto" />}
      {d.kind === 'sana' && (
        <div className="dia-fiesta" aria-hidden="true">{CONFETTI.map((style, i) => <i key={i} style={style} />)}</div>
      )}
      <div className="dia-portada-cartel">
        <TornEdge seed={33} color={color} />
        {option && d.kind !== 'sana' && <LeafDrawing look={option.problem.leaf} className="dia-portada-hoja" animated />}
        {option && d.kind === 'sana' && <LeafDrawing look={option.problem.leaf} className="dia-portada-hoja dia-baila" />}
        {d.kind === 'problema' && <p className="dia-certeza sem-sello" style={delay(1.15)} data-certeza={option.certainty}>{CERTAINTY_LABEL[option.certainty]}</p>}
        {d.kind === 'normal' && <p className="dia-certeza sem-sello" style={delay(1.15)}>Tranqui</p>}
        <h1 className="sem-marca dia-portada-titulo" style={fit(19, 118, longest)}>
          {title.map((line, i) => <React.Fragment key={line}><span className="sem-pinta" style={delay(0.35 + i * 0.25)}>{line}</span>{' '}</React.Fragment>)}
        </h1>
        <p className="dia-portada-bajada sem-sube" style={delay(1.35)}>
          {lost ? d.answer.photoTip || 'Probá con otra foto: de día o con luz blanca, cerca y enfocada.' : d.kind === 'sana' ? d.answer.summary : option.problem.summary}
        </p>
        <div className="dia-portada-datos sem-sube" style={delay(1.6)}>
          {d.kind === 'problema' && <span data-urgencia={option.problem.urgency}><Clock aria-hidden="true" />{URGENCY_LABEL[option.problem.urgency]}</span>}
          {cropName && <span>{cropName}</span>}
        </div>
        {lost ? (
          <button type="button" className="sem-boton sem-boton-rosa sem-sube" style={delay(1.6)} onClick={onAgain}><Camera aria-hidden="true" />Sacar otra foto</button>
        ) : (
          <div className="dia-portada-seguir sem-sube" style={delay(1.9)}>
            <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17M4.5 13 12 20.5 19.5 13" /></svg>Deslizá para abajo</p>
            {d.kind === 'problema' && <button type="button" onClick={(e) => goTo(e, 'hacer')}>Ir a qué hacer</button>}
          </div>
        )}
      </div>
    </div>
  );
};
