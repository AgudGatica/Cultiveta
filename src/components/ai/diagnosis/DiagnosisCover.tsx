import React from 'react';
import { Camera, Clock } from 'lucide-react';
import { CERTAINTY_LABEL, looksFine, URGENCY_LABEL, type Diagnosis, type ShownPhoto } from '../../../utils/plantDiagnosis';
import { delay, fit, TornEdge } from '../deck/pieces';
import { LeafDrawing } from './LeafDrawing';
import { notAPlant } from './notAPlant';
import { StonedLeaf } from './StonedLeaf';

/** Los papelitos que caen cuando la planta está sana o es hembra. */
const CONFETTI = Array.from({ length: 26 }, (_, i) => ({ left: `${(i * 37) % 100}%`, '--giro': `${(i * 83) % 360}deg`, '--color': ['#E8FF3A', '#FF2E93', '#39C9E7', '#FFFDF4', '#6A4DF0'][i % 5], '--d': `${0.5 + ((i * 7) % 13) / 10}s`, '--ancho': `${1.6 + (i % 3)}` }) as React.CSSProperties);

const PAPER: Record<Diagnosis['kind'], string> = { problema: '#111', varios: '#6A4DF0', sana: '#E8FF3A', normal: '#E8FF3A', 'sin-planta': '#FFFDF4', 'foto-mala': '#FFFDF4' };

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

/** La tapa: la foto de la persona con el nombre de lo que tiene. Si no se puede asegurar, con todo lo que puede ser. */
export const DiagnosisCover: React.FC<DiagnosisCoverProps> = ({ diagnosis: d, photo, cropName, onAgain }) => {
  const option = d.options[0];
  const problem = option?.problem;
  const joke = d.kind === 'sin-planta' ? notAPlant(d.answer.instead) : null;
  const lost = d.kind === 'sin-planta' || d.kind === 'foto-mala';
  const unsure = d.kind === 'varios';
  const fine = looksFine(d);
  const party = (d.kind === 'sana' && !fine) || (d.kind === 'normal' && problem.id === 'hembra');
  const title = joke ? joke.title : lost ? ['No llego', 'a verla'] : unsure ? ['Puede ser…'] : fine ? ['No veo', 'nada raro'] : d.kind === 'sana' ? ['¡Se ve', 'sana!'] : lines(problem.short);
  const text = joke
    ? joke.text
    : lost
      ? d.answer.photoTip || 'Probá con otra foto: de día o con luz blanca, cerca y enfocada.'
      : unsure
        ? `Con la foto sola no lo puedo asegurar${problem.ifUnsure ? ', así que todavía no la cortes' : ''}. Más abajo te digo cómo salir de la duda.`
        : fine
          ? `Pero con esta foto no lo puedo asegurar. ${d.answer.photoTip || 'Sacale otra de día o con luz blanca, cerca y enfocada.'}`
          : d.kind === 'sana'
            ? d.answer.summary
            : problem.summary;
  const urgency = unsure ? Math.max(...d.options.map((o) => o.problem.urgency)) : d.kind === 'problema' ? problem.urgency : 0;
  const goTo = (event: React.MouseEvent<HTMLElement>, id: string) => event.currentTarget.closest('.sem-mazo')?.querySelector(`[data-id="${id}"]`)?.scrollIntoView();

  return (
    // data-cover: el estilo Barrio no toca los títulos que van sobre una portada
    <div className="sem-lienzo dia-portada" data-cover="diagnostico" data-tipo={fine ? 'foto-mala' : d.kind}>
      {photo && <img className="dia-portada-foto" src={photo.src} alt="Tu foto" />}
      {party && <div className="dia-fiesta" aria-hidden="true">{CONFETTI.map((style, i) => <i key={i} style={style} />)}</div>}
      <div className="dia-portada-cartel">
        <TornEdge seed={33} color={PAPER[fine ? 'foto-mala' : d.kind]} />
        {joke && <StonedLeaf className="dia-portada-hoja" />}
        {option && !unsure && <LeafDrawing look={problem.leaf} className={`dia-portada-hoja ${party ? 'dia-baila' : ''}`} animated={!party} />}
        {(d.kind === 'problema' || (d.kind === 'normal' && problem.id === 'hembra')) && <p className="dia-certeza sem-sello" style={delay(1.15)}>{CERTAINTY_LABEL.alta}</p>}
        {d.kind === 'normal' && problem.id !== 'hembra' && <p className="dia-certeza sem-sello" style={delay(1.15)}>Tranqui</p>}
        <h1 className="sem-marca dia-portada-titulo" style={fit(19, 118, Math.max(...title.map((l) => l.length)))}>
          {title.map((line, i) => <React.Fragment key={line}><span className="sem-pinta" style={delay(0.35 + i * 0.25)}>{line}</span>{' '}</React.Fragment>)}
        </h1>
        {unsure && (
          <ul className="dia-sospechosos" style={{ '--cuantos': d.options.length } as React.CSSProperties}>
            {d.options.map((o, i) => (
              <li key={o.problem.id} className="sem-sello" style={delay(0.75 + i * 0.32)}>
                <LeafDrawing look={o.problem.leaf} />
                <p><b>{o.problem.name}</b>{o.certainty === 'media' && <small>{CERTAINTY_LABEL.media}</small>}</p>
              </li>
            ))}
          </ul>
        )}
        <p className="dia-portada-bajada sem-sube" style={delay(unsure ? 1.7 : 1.35)}>{text}</p>
        <div className="dia-portada-datos sem-sube" style={delay(unsure ? 1.8 : 1.6)}>
          {urgency > (unsure ? 2 : 0) && <span data-urgencia={urgency}><Clock aria-hidden="true" />{unsure ? 'Fijate hoy' : URGENCY_LABEL[urgency]}</span>}
          {cropName && !lost && <span>{cropName}</span>}
        </div>
        {lost ? (
          <button type="button" className="sem-boton sem-boton-rosa sem-sube" style={delay(1.6)} onClick={onAgain}><Camera aria-hidden="true" />Sacar otra foto</button>
        ) : (
          <div className="dia-portada-seguir sem-sube" style={delay(1.9)}>
            <p><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17M4.5 13 12 20.5 19.5 13" /></svg>Deslizá para abajo</p>
            {unsure && <button type="button" onClick={(e) => goTo(e, 'seguro')}>Salir de la duda</button>}
            {d.kind === 'problema' && <button type="button" onClick={(e) => goTo(e, 'hacer')}>Ir a qué hacer</button>}
          </div>
        )}
      </div>
    </div>
  );
};
