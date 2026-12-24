import React, { useEffect, useState } from 'react';
import { aiService } from '../../../services/aiService';
import { taskService } from '../../../services/taskService';
import type { PhotoComment, PhotoPair } from '../../../utils/weeklyRecap';
import { recapTodos, type WeekRecap } from '../../../utils/weeklyRecapCards';
import { Deck, type DeckCard } from '../deck/Deck';
import { BeforeAfterCard } from './BeforeAfterCard';
import { ClimateCard } from './ClimateCard';
import { CoverCard } from './CoverCard';
import { HarvestCard } from './HarvestCard';
import { NextWeekCard } from './NextWeekCard';
import { PhotosCard } from './PhotosCard';
import { PosterCard } from './PosterCard';
import { WateringCard } from './WateringCard';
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

/** "Tu semana": qué tarjetas van y en qué orden. */
export const RecapDeck: React.FC<RecapDeckProps> = ({ recap, userId, onClose }) => {
  const [active, setActive] = useState(0);
  const [waited, setWaited] = useState(false);
  const { comments, asking } = usePhotoComments(recap.pairs);

  useEffect(() => {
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

  const cards: DeckCard[] = [
    { id: 'portada', color: '#38254E', mood: 'lejos', node: <CoverCard recap={recap} status={recap.active ? 'ready' : waited ? 'empty' : 'loading'} /> },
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
      cards.push({ id: 'proxima', color: '#111', mood: 'calma', node: <NextWeekCard todos={todos} nextHarvest={recap.nextHarvest} added={added} onAdd={addReminders} /> });
    }
    cards.push({ id: 'cierre', color: '#6A4DF0', node: <PosterCard recap={recap} comments={comments} userId={userId} active={active === cards.length} /> });
  }

  return <Deck title="Tu semana" cards={cards} active={active} onActive={setActive} onClose={onClose} />;
};
