import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { PLANT_PROBLEMS } from '../../../data/plantProblems';
import { playSound } from '../../../services/audio';
import type { SavedDiagnosis, ShownPhoto } from '../../../utils/plantDiagnosis';
import { LeafDrawing } from './LeafDrawing';

/** Los que se distinguen de un vistazo: van pasando mientras compara. */
const HEALTH = PLANT_PROBLEMS.filter((p) => p.leaf.marks?.length || (p.leaf.shape && p.leaf.shape !== 'normal'));
const SEX = PLANT_PROBLEMS.filter((p) => ['macho', 'hembra', 'hermafrodita'].includes(p.id));
const FLIP_MS = 620;
const LINE_MS = 3400;
/** Dónde se posa la mira en cada vuelta (en % de la foto). */
const TARGETS = [[34, 38], [64, 30], [52, 58], [28, 62], [70, 55], [45, 26]];

interface ScanningStepProps {
  about?: SavedDiagnosis['about'];
  photos: ShownPhoto[];
  cropName?: string;
  onCancel: () => void;
}

/** La espera: la foto con el escáner que sube y baja, y lo que puede ser que va pasando. */
export const ScanningStep: React.FC<ScanningStepProps> = ({ about, photos, cropName, onCancel }) => {
  const lines = about ? ['Buscando los nudos', 'Mirando si hay bolitas', 'Buscando pelitos blancos', 'Viendo si se puede asegurar'] : [
    'Mirando los colores y las manchas',
    'Buscando bichos y hongos',
    'Comparando con más de 50 problemas',
    cropName ? 'Cruzando con tus riegos, el pH y el clima' : 'Cruzando con lo que me contaste',
    'Viendo qué puede ser y qué no',
  ];
  const [line, setLine] = useState(0);
  const [flip, setFlip] = useState(0);
  useEffect(() => {
    playSound('luz');
    const next = setInterval(() => {
      setLine((l) => Math.min(l + 1, lines.length - 1));
      playSound('nota', { volume: 0.35, rate: 2 ** ([-5, -2, 0, 3, 7][Math.floor(Math.random() * 5)] / 12) });
    }, LINE_MS);
    const flips = setInterval(() => setFlip((f) => f + 1), FLIP_MS);
    return () => {
      clearInterval(next);
      clearInterval(flips);
    };
  }, [lines.length]);
  const photo = photos[Math.floor(line / 2) % photos.length];
  const [x, y] = TARGETS[Math.floor(flip / 3) % TARGETS.length];
  const deck = about ? SEX : HEALTH;
  const problem = deck[(flip * 7) % deck.length];

  return (
    <div className="dia-mirando">
      <img key={photo.src} className="dia-mirando-foto" src={photo.src} alt="Tu foto" />
      <div className="dia-escaner" aria-hidden="true" />
      <div className="dia-mira" aria-hidden="true" style={{ left: `${x}%`, top: `${y}%` }}><i /><i /><i /><i /></div>
      <button type="button" className="sem-control dia-cancelar" onClick={onCancel} aria-label="Cancelar"><X aria-hidden="true" /></button>
      <div className="dia-mirando-pie">
        <div className="dia-calco" key={problem.id} aria-hidden="true"><LeafDrawing look={problem.leaf} /><p>{about ? problem.name : problem.short}</p></div>
        <div>
          <p className="dia-mirando-linea" role="status" key={line}>{lines[line]}…</p>
          <ol aria-hidden="true">{lines.map((l, i) => <li key={l} data-hecha={i < line || undefined} data-aca={i === line || undefined} />)}</ol>
          <p className="dia-mirando-nota">Puede tardar un minuto.</p>
        </div>
      </div>
    </div>
  );
};
