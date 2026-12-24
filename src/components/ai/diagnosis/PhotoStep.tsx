import React, { useRef, useState } from 'react';
import { ArrowRight, Camera, Image as ImageIcon, Sun, X } from 'lucide-react';
import type { Cultivation } from '../../../types';
import { playSound } from '../../../services/audio';
import { diagnosisService, type DiagnosisPhoto } from '../../../services/diagnosisService';
import type { PhotoView, SavedDiagnosis } from '../../../utils/plantDiagnosis';
import { delay } from '../deck/pieces';
import { LeafDrawing } from './LeafDrawing';
import { PlantMap } from './PlantMap';

const MAX = 3;
interface Slot {
  view: PhotoView;
  name: string;
  hint: string;
  drawing: React.ReactNode;
}
const HEALTH: Slot[] = [
  { view: 'hoja', name: 'La hoja', hint: 'Acercate a la hoja más rara, que llene la foto.', drawing: <LeafDrawing look={{ marks: ['puntos'] }} level={0.7} /> },
  { view: 'planta', name: 'La planta', hint: 'Entera: sirve para ver si pasa arriba o abajo.', drawing: <PlantMap lit={[]} /> },
  { view: 'enves', name: 'Por abajo', hint: 'Da vuelta la hoja: ahí se esconden los bichos.', drawing: <LeafDrawing look={{ tone: 'palida', marks: ['bichitos'] }} level={0.6} /> },
];
const SEX: Slot[] = [
  { view: 'nudo', name: 'El nudo', hint: 'De bien cerca, donde la rama sale del tallo. Uno de los de arriba.', drawing: <LeafDrawing look={{ node: 'hembra' }} /> },
  { view: 'nudo2', name: 'Otro nudo', hint: 'Con dos se ve mejor: las flores no salen todas juntas.', drawing: <LeafDrawing look={{ node: 'macho' }} /> },
  { view: 'planta', name: 'La planta', hint: 'Entera, por si hay flores en las puntas.', drawing: <PlantMap lit={['arriba']} /> },
];

interface PhotoStepProps {
  /** Para saber si es macho o hembra se le sacan los nudos, no las hojas. */
  about?: SavedDiagnosis['about'];
  photos: DiagnosisPhoto[];
  onPhotos: (photos: DiagnosisPhoto[]) => void;
  crops: Cultivation[];
  cropId: string;
  onCrop: (id: string) => void;
  onNext: () => void;
  /** El botón de cerrar: va adentro para que se corra con la página. */
  children?: React.ReactNode;
}

/** Hasta tres fotos: la hoja de cerca, la planta entera y la hoja por abajo (o dos nudos y la planta). Con una alcanza. */
export const PhotoStep: React.FC<PhotoStepProps> = ({ about, photos, onPhotos, crops, cropId, onCrop, onNext, children }) => {
  const SLOTS = about ? SEX : HEALTH;
  const has = (view: PhotoView) => photos.find((p) => p.view === view);
  const [wanted, setWanted] = useState<PhotoView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const latest = useRef(photos);
  latest.current = photos;
  const empty = SLOTS.filter((s) => !has(s.view));
  const slot = SLOTS.find((s) => s.view === wanted) || empty[0] || SLOTS[0];
  const others = photos.filter((p) => !SLOTS.some((s) => s.view === p.view));
  // la fila de cultivos se desliza: el que ya venía elegido va primero, así se ve
  const [first] = useState(cropId);
  const inOrder = [...crops].sort((a, b) => Number(b.id === first) - Number(a.id === first));

  const add = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files || [])];
    event.target.value = ''; // elegir la misma otra vez también cuenta
    if (!files.length) return;
    setBusy(true);
    setError('');
    // la primera va al lugar marcado; si eligió varias juntas, las demás a los que queden libres
    const places = [slot.view, ...SLOTS.map((s) => s.view).filter((v) => v !== slot.view && !has(v))];
    for (const [i, file] of files.slice(0, Math.min(places.length, MAX)).entries()) {
      try {
        const photo = await diagnosisService.photoFromFile(file, places[i]);
        const rest = latest.current.filter((p) => p.view !== photo.view);
        latest.current = [...rest, photo].slice(-MAX);
        onPhotos(latest.current);
        playSound('camara');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No se pudo abrir esa foto. Probá con otra.');
      }
    }
    setWanted(null);
    setBusy(false);
  };
  const remove = (photo: DiagnosisPhoto) => {
    onPhotos(photos.filter((p) => p !== photo));
    playSound('toque');
  };

  const picture = (photo: DiagnosisPhoto, name: string) => (
    <>
      <img src={photo.src} alt={`${name}: tu foto`} />
      <button type="button" className="dia-sacar" onClick={() => remove(photo)} aria-label={`Quitar la foto: ${name}`}><X aria-hidden="true" /></button>
    </>
  );

  return (
    <div className="dia-paso dia-fotos">
      <div className="dia-hoja-de-paso">
        <h1 className="sem-marca dia-titulo">
          <span className="sem-pinta" style={delay(0.05)}>{about ? '¿Macho' : '¿Qué le'}</span>{' '}
          <span className="sem-pinta" style={delay(0.25)}>{about ? 'o hembra?' : 'pasa?'}</span>
        </h1>
        {crops.length > 0 && (
          <fieldset className="dia-grupo dia-cultivos">
            <legend>{about ? '¿De qué planta?' : '¿Cuál es? Así miro sus registros'}</legend>
            <div className="dia-grupo dia-fila" data-muchos={crops.length > 2 || undefined}>
            {inOrder.map((c) => (
              <label key={c.id} className="dia-ficha"><input type="radio" name="dia-cultivo" checked={cropId === c.id} onChange={() => onCrop(c.id)} /><span>{c.name}</span></label>
            ))}
            <label className="dia-ficha"><input type="radio" name="dia-cultivo" checked={!cropId} onChange={() => onCrop('')} /><span>Otra planta</span></label>
            </div>
          </fieldset>
        )}
        <ul className="dia-huecos">
          {others.map((p) => <li key={p.src} className="dia-hueco" data-foto>{picture(p, 'La planta')}<p>Tu foto</p></li>)}
          {SLOTS.slice(0, MAX - others.length).map((s, i) => {
            const photo = has(s.view);
            return (
              <li key={s.view} className="dia-hueco sem-sello" style={delay(0.45 + i * 0.13)} data-foto={!!photo || undefined} data-sigue={(!photo && s === slot) || undefined}>
                {photo ? picture(photo, s.name) : (
                  <button type="button" onClick={() => { setWanted(s.view); playSound('toque'); }} aria-pressed={s === slot} aria-label={`${s.name}. ${s.hint}`}>{s.drawing}</button>
                )}
                <p>{s.name}</p>
              </li>
            );
          })}
        </ul>
        <p className="dia-pista" aria-live="polite">{busy ? 'Preparando la foto…' : error || (empty.length || !photos.length ? <><b>{slot.name}:</b> {slot.hint}</> : 'Perfecto, con esto alcanza y sobra.')}</p>
        <p className="dia-luz"><Sun aria-hidden="true" />{about ? 'Con luz blanca, y tocá la pantalla para que enfoque.' : 'Con luz blanca o de día: la luz violeta cambia los colores.'}</p>
      </div>
      <div className="dia-pie">
        <input id="dia-camara" type="file" accept="image/*" capture="environment" onChange={add} className="sr-only" tabIndex={-1} />
        <input id="dia-galeria" type="file" accept="image/*" multiple onChange={add} className="sr-only" aria-label="Elegir fotos de la galería" />
        {photos.length < MAX && (
          // un label por botón: abre la cámara o la galería sin depender de JavaScript (anda en todos los celulares)
          <div className="dia-camara" data-otra={photos.length > 0 || undefined}>
            <label htmlFor="dia-camara" className="sem-boton sem-boton-rosa"><Camera aria-hidden="true" />{photos.length ? 'Otra foto' : 'Sacar foto'}</label>
            <label htmlFor="dia-galeria" className="sem-boton"><ImageIcon aria-hidden="true" />Galería</label>
          </div>
        )}
        {photos.length > 0 && <button type="button" className="sem-boton sem-boton-amarillo" disabled={busy} onClick={onNext}>{about ? 'Decime qué es' : 'Seguir'}<ArrowRight aria-hidden="true" /></button>}
      </div>
      {children}
    </div>
  );
};
