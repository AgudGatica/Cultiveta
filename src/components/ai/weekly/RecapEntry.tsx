import React from 'react';
import { CalendarClock, Volume2 } from 'lucide-react';
import { nextRecapDay, recapClock, type WeekRange } from '../../../utils/weeklyRecap';
import type { WeekRecap } from '../../../utils/weeklyRecapCards';
import { DeckPhoto } from '../deck/pieces';
import { sundayText, weekText } from './dates';
import '../deck/deck.css';
import './semana.css';

/** Cuándo sale: quien entra a mitad de semana no va a encontrar todavía lo que acaba de anotar. */
const Schedule: React.FC<{ week: WeekRange }> = ({ week }) => {
  const { today } = recapClock(Date.now());
  const next = nextRecapDay(week);
  return (
    <small className="sem-sale">
      <CalendarClock aria-hidden="true" />
      <span><b>Sale cada domingo a las 4:20&nbsp;p.&nbsp;m.</b> {next === today ? 'El nuevo sale hoy.' : `Lo de esta semana lo ves el ${sundayText(next, today)}.`}</span>
    </small>
  );
};

/** La tarjeta de Cultiveta IA que abre "Tu semana". */
export const RecapEntry: React.FC<{ recap: WeekRecap; userId?: string; onOpen: () => void }> = ({ recap, userId, onOpen }) => {
  if (!recap.active) {
    return (
      <section className="sem-entrada" aria-labelledby="sem-entrada-titulo">
        <h2 id="sem-entrada-titulo">Tu semana</h2>
        <p>Te contamos cómo te fue: tus riegos, el clima y cuánto cambiaron tus plantas. Solo hace falta que anotes algo.</p>
        <Schedule week={recap.week} />
      </section>
    );
  }
  const parts = [
    (recap.waterings || recap.tank) && (recap.waterings ? 'tus riegos' : 'tu tanque'),
    recap.climates.length > 0 && 'el clima',
    recap.pairs.length > 0 ? `cómo ${recap.pairs.length === 1 ? 'cambió tu planta' : 'cambiaron tus plantas'}` : recap.photos.length > 0 && 'tus fotos',
    recap.harvests.length > 0 && 'tu cosecha',
  ].filter(Boolean) as string[];
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}` : parts[0] || 'lo que anotaste';
  return (
    <section className="sem-entrada" data-fotos={recap.photos.length > 0 || undefined} aria-labelledby="sem-entrada-titulo">
      <div className="sem-entrada-fotos" aria-hidden="true">
        {recap.photos.slice(-3).map((p) => <div key={p.id}><DeckPhoto photo={p} userId={userId} alt="" /></div>)}
      </div>
      <h2 id="sem-entrada-titulo">Tu semana está lista</h2>
      <p>{weekText(recap.week)}: {list}.</p>
      <button type="button" className="sem-boton sem-boton-amarillo" onClick={onOpen}><Volume2 aria-hidden="true" />Ver mi semana</button>
      <Schedule week={recap.week} />
    </section>
  );
};
