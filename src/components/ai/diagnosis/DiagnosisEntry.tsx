import React from 'react';
import { Camera } from 'lucide-react';
import { plantProblem } from '../../../data/plantProblems';
import type { AIPhotoAnalysis } from '../../../types';
import { buildDiagnosis, savedInBrief, type SavedDiagnosis } from '../../../utils/plantDiagnosis';
import { LeafDrawing } from './LeafDrawing';
import '../deck/deck.css';
import './diagnostico.css';

const LAST = 8;
const shortDay = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Lo que entra debajo de la miniatura: «Oídio», o «¿Falta magnesio?» si no se pudo asegurar. */
const label = ({ answer, signals, was }: SavedDiagnosis) => {
  const { kind, options } = buildDiagnosis(answer, signals);
  const found = was && plantProblem(was);
  const short = (found || options[0]?.problem)?.short || 'Sin nombre';
  return kind === 'varios' && !found ? `¿${short.replace(/[¿?¡!]/g, '')}?` : short;
};

interface DiagnosisEntryProps {
  history: AIPhotoAnalysis[];
  /** 'sexo': solo si es macho o hembra. */
  onStart: (about?: SavedDiagnosis['about']) => void;
  onOpen: (saved: AIPhotoAnalysis) => void;
}

/** La tarjeta de Cultiveta IA que abre el diagnóstico, con los últimos para volver a verlos. */
export const DiagnosisEntry: React.FC<DiagnosisEntryProps> = ({ history, onStart, onOpen }) => {
  const last = history
    .filter((a) => a.diagnosis?.photos[0])
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, LAST);
  return (
    <section className="dia-entrada" aria-labelledby="dia-entrada-titulo">
      <div className="dia-entrada-hoja" aria-hidden="true">
        <LeafDrawing look={{ marks: ['entre-venas', 'punta-seca'] }} />
        <div className="dia-mira"><i /><i /><i /><i /></div>
      </div>
      <h2 id="dia-entrada-titulo">¿Qué le pasa a tu planta?</h2>
      <p>Mostrámela y te digo qué puede ser y cómo salir de la duda. Miro la foto junto con tus riegos, el pH y lo que le diste.</p>
      <button type="button" className="sem-boton sem-boton-rosa" onClick={() => onStart()}><Camera aria-hidden="true" />Sacale una foto</button>
      <button type="button" className="dia-entrada-sexo" onClick={() => onStart('sexo')}>
        <LeafDrawing look={{ node: 'macho' }} />
        <span><b>¿Es macho o hembra?</b> Si es macho, conviene sacarlo antes de que suelte polen.</span>
      </button>
      {last.length > 0 && (
        <>
          <h3>Los últimos</h3>
          <ul className="dia-ultimos">
            {last.map((a) => (
              <li key={a.id}>
                <button type="button" onClick={() => onOpen(a)} aria-label={`Ver el diagnóstico: ${savedInBrief(a)}${a.diagnosis!.cropName ? `, ${a.diagnosis!.cropName}` : ''}`}>
                  <img src={a.diagnosis!.photos[0].src} alt="" loading="lazy" decoding="async" />
                  <b>{label(a.diagnosis!)}</b>
                  <span>{shortDay.format(new Date(`${a.date}T12:00:00Z`))}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
