import React, { useMemo, useState } from 'react';
import type { Cultivation } from '../../../types';
import { diagnosisService } from '../../../services/diagnosisService';
import { diaryService } from '../../../services/diaryService';
import { photoService } from '../../../services/photoService';
import { taskService, type Reminder } from '../../../services/taskService';
import { addDays, daysBetween, getLocalTodayDateOnly } from '../../../utils/growthStageUtils';
import { buildDiagnosis, explained, inBrief, URGENCY_LABEL, type SavedDiagnosis, type ShownPhoto } from '../../../utils/plantDiagnosis';
import { Deck, type DeckCard } from '../deck/Deck';
import { CheckCard } from './CheckCard';
import { CloseCard } from './CloseCard';
import { CompareCard } from './CompareCard';
import { DataCard } from './DataCard';
import { DiagnosisCover } from './DiagnosisCover';
import { FollowCard } from './FollowCard';
import { OptionsCard } from './OptionsCard';
import { ReplyCard } from './ReplyCard';
import { SeenCard } from './SeenCard';
import { StepsCard } from './StepsCard';

interface DiagnosisDeckProps {
  diagnosis: SavedDiagnosis;
  photos: ShownPhoto[];
  /** El documento guardado. */
  savedId?: string;
  crop?: Cultivation;
  userId: string;
  /** Las fotos nuevas, por si las quiere guardar en la galería. */
  files: File[];
  onClose: () => void;
  onAgain: () => void;
  onAsk: () => void;
}

/** El resultado, tarjeta por tarjeta. Si puede ser más de una cosa, elegir otra cambia las tarjetas que siguen. */
export const DiagnosisDeck: React.FC<DiagnosisDeckProps> = ({ diagnosis: saved, photos, savedId, crop, userId, files, onClose, onAgain, onAsk }) => {
  const d = useMemo(() => buildDiagnosis(saved.answer, saved.signals), [saved]);
  const [active, setActive] = useState(0);
  const [chosen, setChosen] = useState(0);
  const [feedback, setFeedback] = useState<Pick<SavedDiagnosis, 'feedback' | 'was'>>(saved);
  const [noted, setNoted] = useState(false);
  const [kept, setKept] = useState(false);
  const option = d.options[chosen];
  const problem = option?.problem;
  const sure = option?.certainty === 'alta';

  const today = getLocalTodayDateOnly();
  const again = problem ? addDays(today, problem.recheckDays) : today;
  // de una duda no salen los remedios: primero hay que saber cuál es. Y lo que está bien no tiene nada para recordar
  const toDo: Array<Pick<Reminder, 'title' | 'description'>> = !option || problem.id === 'sana' || (sure && !problem.urgency) ? [] : sure || problem.ifUnsure ? option.steps.map((s) => ({ title: s.title, description: s.detail })) : [{ title: 'Salir de la duda', description: `${inBrief(d)}. ${problem.confirm.join(' ')}` }];
  const reminders: Reminder[] = crop && (toDo.length || problem?.id === 'sexo-no-se-ve')
    ? [
        ...toDo.map((r, i) => ({ ...r, id: `dia_${savedId}_${problem.id}_${i}` })),
        { id: `dia_${savedId}_${problem.id}_mirar`, title: problem.group === 'flor' ? `Mirale los nudos a ${crop.name}` : `Mirá cómo sigue ${crop.name}`, description: sure ? `${problem.name}: ${problem.expect}` : `${inBrief(d)}.`, dueDate: again },
      ].map((r) => ({ ...r, cultivationId: crop.id, cultivationName: crop.name }))
    : [];
  const [reminded, setReminded] = useState(() => taskService.getReminders(userId).map((t) => t.id));
  const added = reminders.length > 0 && reminders.every((r) => reminded.includes(r.id));
  const remind = () => {
    taskService.addReminders(userId, reminders, 'Diagnóstico');
    setReminded(taskService.getReminders(userId).map((t) => t.id));
  };

  const note = () => {
    if (!crop || !option) return;
    setNoted(true);
    diaryService
      .addDiaryEntry({
        userId,
        cultivationId: crop.id,
        date: today,
        title: `Diagnóstico: ${inBrief(d)}`,
        content: explained(d, 'diario', option).join('\n\n'),
        tags: ['Diagnóstico IA', ...(sure ? [URGENCY_LABEL[problem.urgency]] : [])],
        photoUrls: photos.map((p) => p.src).filter((src) => src.startsWith('http')),
        isDemo: crop.isDemo,
      })
      .catch(() => setNoted(false));
  };
  const keep = () => {
    if (!crop) return;
    setKept(true);
    const day = Math.max(1, daysBetween(crop.startDate, today) + 1);
    Promise.all(
      files.map((file) => photoService.savePhotoWithOfflineFallback({ userId, cultivationId: crop.id, file, date: today, dayOfCultivation: day, stage: crop.currentStage, category: 'zona problemática', caption: d.options.length ? inBrief(d) : undefined, isDemo: crop.isDemo }))
    ).catch(() => setKept(false));
  };

  const close = option && (
    <CloseCard
      diagnosis={d}
      chosen={chosen}
      feedback={feedback.feedback}
      was={feedback.was}
      onFeedback={savedId ? (value, was) => { setFeedback({ feedback: value, was }); diagnosisService.saveFeedback(savedId, value, was); } : undefined}
      noted={noted}
      onNote={crop && savedId ? note : undefined}
      kept={kept}
      onKeep={crop && files.length ? keep : undefined}
      onAsk={onAsk}
      onAgain={onAgain}
    />
  );
  const cards: DeckCard[] = [{ id: 'portada', color: '#111', mood: 'lejos', node: <DiagnosisCover diagnosis={d} photo={photos[0]} cropName={saved.cropName} onAgain={onAgain} /> }];
  if (option) {
    const question = saved.answers.question;
    if (question && saved.answer.reply) cards.push({ id: 'respuesta', color: '#6A4DF0', node: <ReplyCard question={question} reply={saved.answer.reply} /> });
    cards.push({ id: 'vi', color: '#FFFDF4', node: <SeenCard photos={photos} seen={saved.answer.seen} summary={saved.answer.summary} proof={d.kind === 'sana' ? undefined : d.options[0].certainty === 'alta' ? d.options[0].proof : undefined} /> });
    if (d.options.length > 1) cards.push({ id: 'opciones', color: '#6A4DF0', node: <OptionsCard options={d.options} chosen={chosen} onChoose={setChosen} /> });
    if (problem.id !== 'sana' && problem.id !== 'nada-malo') cards.push({ id: 'comparo', color: '#E8FF3A', node: <CompareCard key={problem.id} problem={problem} photos={photos} seen={saved.answer.seen} /> });
    // si es macho o hembra no lo dicen los riegos ni el pH
    if (saved.about !== 'sexo') cards.push({ id: 'datos', color: '#111', mood: 'calma', node: <DataCard signals={saved.signals} option={option} yourCase={saved.answer.yourCase} /> });
    const open = d.kind === 'problema' || d.kind === 'varios';
    if (open) cards.push({ id: 'seguro', color: '#FFFDF4', node: <CheckCard option={option} others={d.options.filter((o) => o !== option)} /> });
    cards.push({ id: 'hacer', color: problem.urgency || !sure ? '#E8FF3A' : '#FFFDF4', node: <StepsCard option={option} added={added} onAdd={reminders.length ? remind : undefined} /> });
    // si todavía no se sabe si es macho, qué hacer mientras tanto ya lo dice la tarjeta anterior
    if (open && (sure || !problem.ifUnsure)) cards.push({ id: 'sigue', color: '#FF2E93', node: <FollowCard problem={problem} again={again} added={added} /> });
    cards.push({ id: 'cierre', color: '#6A4DF0', node: close });
  }
  return <Deck title="Tu diagnóstico" cards={cards} active={active} onActive={setActive} onClose={onClose} />;
};
