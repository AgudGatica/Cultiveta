import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { aiService } from '../../../services/aiService';
import { taskService } from '../../../services/taskService';
import type { PhotoComment, PhotoPair } from '../../../utils/weeklyRecap';
import { recapTodos, type WeekRecap } from '../../../utils/weeklyRecapCards';
import { BeforeAfterCard } from './BeforeAfterCard';
import { ClimateCard } from './ClimateCard';
import { CoverCard } from './CoverCard';
import { HarvestCard } from './HarvestCard';
import { NextWeekCard } from './NextWeekCard';
import { PhotosCard } from './PhotosCard';
import { PosterCard } from './PosterCard';
import { WateringCard } from './WateringCard';
import { TornEdge } from './pieces';
import './semana.css';

/** Entrando desde el aviso, cuánto se esperan los registros antes de decir que no hay nada. */
const WAIT_MS = 8000;

/** Lo que dijo la IA de cada par. Casi siempre ya está guardado; si falta alguno, el servidor lo pide ahora. */
function usePhotoComments(pairs: PhotoPair[]) {
  const ids = pairs.map((p) => p.id).join(' ');
  const [answer, setAnswer] = useState<{ ids: string; comments: Record<string, PhotoComment> }>({ ids: '', comments: {} });
  useEffect(() => {
    if (!ids) return;
    let mounted = true;
    aiService
      .getPhotoComments(ids.split(' '))
      .catch(() => ({}))
      .then((comments) => mounted && setAnswer({ ids, comments }));
    return () => {
      mounted = false;
    };
  }, [ids]);
  return { comments: answer.comments, asking: answer.ids !== ids };
}

interface RecapDeckProps {
  recap: WeekRecap;
  userId: string;
  onClose: () => void;
}

/** "Tu semana": afiches a pantalla completa, uno abajo del otro. */
export const RecapDeck: React.FC<RecapDeckProps> = ({ recap, userId, onClose }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const deck = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const [waited, setWaited] = useState(false);
  const { comments, asking } = usePhotoComments(recap.pairs);

  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
    const timer = setTimeout(() => setWaited(true), WAIT_MS);
    return () => clearTimeout(timer);
  }, []);

  const todos = recapTodos(recap, comments);
  const reminders = todos.filter((t) => !t.automatic).map((t) => ({ id: `semana_${recap.week.from}_${t.id}`, cultivationId: t.cultivationId, cultivationName: recap.cropNames[t.cultivationId] || '', title: t.title, description: t.why }));
  const [savedReminders, setSavedReminders] = useState(() => taskService.getReminders(userId).map((t) => t.id));
  const addReminders = () => {
    taskService.addReminders(userId, reminders);
    setSavedReminders(taskService.getReminders(userId).map((t) => t.id));
  };

  const cards: { id: string; color: string; node: React.ReactNode }[] = [
    { id: 'portada', color: '#38254E', node: <CoverCard recap={recap} status={recap.active ? 'ready' : waited ? 'empty' : 'loading'} /> },
  ];
  if (recap.active) {
    if (recap.waterings) cards.push({ id: 'riegos', color: '#FFFDF4', node: <WateringCard data={recap.waterings} words={['riego', 'riegos']} /> });
    if (recap.tank) cards.push({ id: 'tanque', color: '#FFFDF4', node: <WateringCard data={recap.tank} words={['control del tanque', 'controles del tanque']} /> });
    for (const c of recap.climates) cards.push({ id: `clima-${c.id}`, color: '#E8FF3A', node: <ClimateCard climate={c} /> });
    if (recap.photos.length) cards.push({ id: 'fotos', color: '#FF2E93', node: <PhotosCard recap={recap} userId={userId} /> });
    recap.pairs.forEach((p, i) =>
      cards.push({ id: p.id, color: '#FFFDF4', node: <BeforeAfterCard pair={p} comment={comments[p.id]} asking={asking} seed={70 + i * 9} userId={userId} /> })
    );
    if (recap.harvests.length) cards.push({ id: 'cosecha', color: '#6A4DF0', node: <HarvestCard harvests={recap.harvests} /> });
    if (todos.length || recap.nextHarvest) {
      const added = reminders.length > 0 && reminders.every((r) => savedReminders.includes(r.id));
      cards.push({ id: 'proxima', color: '#111', node: <NextWeekCard todos={todos} nextHarvest={recap.nextHarvest} added={added} onAdd={addReminders} /> });
    }
    cards.push({ id: 'cierre', color: '#6A4DF0', node: <PosterCard recap={recap} comments={comments} userId={userId} active={active === cards.length} /> });
  }

  // Cada tarjeta arranca su animación cuando queda a la vista (IntersectionObserver anda en todos los navegadores).
  const ids = cards.map((c) => c.id).join(' ');
  useEffect(() => {
    const el = deck.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.n));
      },
      { root: el, threshold: 0.6 }
    );
    el.querySelectorAll('.sem-tarjeta').forEach((s) => observer.observe(s));
    return () => observer.disconnect();
  }, [ids]);

  return (
    <dialog ref={dialog} className="sem-dialogo" aria-label="Tu semana" onClose={onClose}>
      <div className="sem-marco">
        <div className="sem-mazo" ref={deck} tabIndex={0} role="region" aria-label="Tu semana, tarjeta por tarjeta">
          {cards.map((c, i) => (
            <section key={c.id} className="sem-tarjeta" data-n={i} data-activa={i === active || undefined} style={{ '--color': c.color } as React.CSSProperties}>
              {i > 0 && <TornEdge seed={i * 13} color={c.color} />}
              {/* solo la que se ve y las de al lado: las fotos son grandes y así no se cargan todas juntas */}
              {Math.abs(i - active) < 2 && c.node}
            </section>
          ))}
        </div>
        {cards.length > 1 && (
          <ol className="sem-avance" aria-hidden="true">
            {cards.map((c, i) => <li key={c.id} data-aca={i === active || undefined} data-vista={i < active || undefined} />)}
          </ol>
        )}
        <p className="sem-acostado">Girá el celular para ver tu semana</p>
        <p className="sr-only" aria-live="polite">Tarjeta {active + 1} de {cards.length}</p>
        <button type="button" className="sem-cerrar" onClick={() => dialog.current?.close()} aria-label="Cerrar tu semana"><X aria-hidden="true" /></button>
      </div>
    </dialog>
  );
};
