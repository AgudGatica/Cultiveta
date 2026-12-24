import React, { useEffect, useRef, useState } from 'react';
import { Download, Share2, Sprout } from 'lucide-react';
import type { PhotoRecord } from '../../../types';
import { saveFile } from '../../../utils/saveFile';
import type { PhotoComment } from '../../../utils/weeklyRecap';
import { posterPhotos, type WeekRecap } from '../../../utils/weeklyRecapCards';
import { DeckPhoto, delay, fit } from '../deck/pieces';
import { shortDay, weekText } from './dates';
import { drawPoster } from './poster';

interface PosterCardProps {
  recap: WeekRecap;
  comments: Record<string, PhotoComment>;
  userId?: string;
  /** Está a la vista. */
  active: boolean;
}

const FILE_NAME = 'mi-semana-cultiveta.jpg';
const MESSAGES = {
  idle: '',
  working: 'Armando el afiche…',
  saved: 'Listo.',
  needs_tap: 'Ya está armado. Tocá de nuevo.',
  error: 'No se pudo armar. Revisá la conexión y probá de nuevo.',
};

/** El afiche para compartir: la planta que más cambió y los números de la semana. */
export const PosterCard: React.FC<PosterCardProps> = ({ recap, comments, userId, active }) => {
  const [state, setState] = useState<keyof typeof MESSAGES>('idle');
  const image = useRef<{ key: string; blob: Promise<Blob> } | null>(null);
  const { photos, name } = posterPhotos(recap, comments);
  const label = (p: PhotoRecord) => (p.dayOfCultivation > 0 ? `Día ${p.dayOfCultivation}` : shortDay(p.date, recap.week.to));
  const key = photos.map((p) => p.id).join();

  const prepare = () => {
    if (image.current?.key !== key) {
      const blob = drawPoster({ range: weekText(recap.week), photos: photos.map((photo) => ({ photo, label: label(photo) })), cover: recap.cover, name, numbers: recap.numbers });
      image.current = { key, blob };
      // si falla, el próximo toque lo intenta otra vez
      blob.catch(() => {
        if (image.current?.blob === blob) image.current = null;
      });
    }
    return image.current.blob;
  };

  // Se arma apenas se llega a esta tarjeta: el celular solo deja compartir justo después del toque
  useEffect(() => {
    if (active) prepare().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, key]);

  const send = async (share: boolean) => {
    setState('working');
    try {
      const result = await saveFile(await prepare(), FILE_NAME, { share });
      setState(result === 'cancelled' ? 'idle' : result);
    } catch {
      setState('error');
    }
  };

  return (
    <div className="sem-lienzo sem-cierre">
      <h2 className="sem-marca sem-cierre-titulo"><span className="sem-pinta" style={delay(0)}>Tu afiche</span></h2>
      <article className="sem-afiche">
        <header>
          <h3 className="sem-marca"><span className="sem-pinta" style={delay(0.33)}>Mi semana</span></h3>
          <p>{weekText(recap.week)}</p>
        </header>
        <div className="sem-afiche-fotos">
          {photos.map((p, i) => (
            <figure key={p.id} className="sem-pegada" style={delay(0.67 + i / 3, { '--r': '0deg' } as React.CSSProperties)}>
              <DeckPhoto photo={p} userId={userId} alt="" />
              <figcaption>{label(p)}</figcaption>
            </figure>
          ))}
          {!photos.length && <figure className="sem-pegada" style={delay(0.67, { '--r': '0deg' } as React.CSSProperties)}><img src={recap.cover} alt="" /></figure>}
          {name && <p className="sem-etiqueta sem-sello" style={fit(5, 130, name.length, delay(1.33))}>{name}</p>}
        </div>
        {recap.numbers.length > 0 && (
          <dl style={fit(9.6, 114, recap.numbers.map((n) => n.value).join('').length)}>
            {recap.numbers.map((n, i) => (
              <div key={n.label} className="sem-sello" style={delay(1.67 + i / 6)}>
                <dd>{n.value}</dd>
                <dt>{n.label}</dt>
              </div>
            ))}
          </dl>
        )}
        <footer><Sprout aria-hidden="true" /> Cultiveta <span>cultiveta.ai.studio</span></footer>
      </article>
      <div className="sem-cierre-botones">
        <button type="button" className="sem-boton sem-boton-rosa sem-sube" style={delay(2.67)} onClick={() => send(true)} disabled={state === 'working'}><Share2 aria-hidden="true" /> Compartir</button>
        <button type="button" className="sem-boton sem-sube" style={delay(2.83)} onClick={() => send(false)} disabled={state === 'working'}><Download aria-hidden="true" /> Guardar</button>
        <p role="status">{MESSAGES[state]}</p>
      </div>
    </div>
  );
};
