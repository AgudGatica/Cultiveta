import React, { useState } from 'react';
import { ArrowLeft, Check, Search } from 'lucide-react';
import { playSound } from '../../../services/audio';
import type { Change, FeedKind, PlantAnswers, PlantSignals, Since, SoilFeel, WaterKind, Where } from '../../../utils/plantSignals';
import { delay, TornEdge } from '../deck/pieces';
import { PlantMap, ZONE_LABEL } from './PlantMap';

const ZONES: Where[] = ['arriba', 'medio', 'abajo', 'cogollo', 'tallo', 'raiz'];
const LEAVES: Where[] = ['arriba', 'medio', 'abajo'];
const SINCE: Array<[Since, string]> = [['hoy', 'Hoy'], ['dias', 'Unos días'], ['semana', 'Una semana'], ['mas', 'Más']];
const CHANGES: Array<[Change, string]> = [['trasplante', 'La trasplanté'], ['fertilizante', 'Otro fertilizante'], ['luz', 'La luz'], ['poda', 'La podé'], ['rociado', 'La rocié'], ['clima', 'Calor o frío'], ['ninguno', 'Nada']];
const SOIL: Array<[SoilFeel, string]> = [['seca', 'Seca'], ['humeda', 'Húmeda'], ['empapada', 'Empapada']];
const FEEDING: Array<[FeedKind, string]> = [['nada', 'Solo agua'], ['crecimiento', 'De crecimiento'], ['floracion', 'De floración'], ['calmag', 'CalMag'], ['organico', 'Orgánico']];
const WATER: Array<[WaterKind, string]> = [['canilla', 'De la canilla'], ['filtrada', 'Filtrada u ósmosis'], ['lluvia', 'De lluvia'], ['pozo', 'De pozo']];

/** Suma o saca de una lista; una opción «ninguna» se queda sola. */
function toggled<T extends string>(list: T[] | undefined, value: T, alone?: T): T[] | undefined {
  const had = list || [];
  const next = had.includes(value) ? had.filter((v) => v !== value) : value === alone ? [value] : [...had.filter((v) => v !== alone), value];
  return next.length ? next : undefined;
}

interface AnswersStepProps {
  cropName?: string;
  signals: PlantSignals;
  answers: PlantAnswers;
  onAnswers: (answers: PlantAnswers) => void;
  onBack: () => void;
  onNext: () => void;
  children?: React.ReactNode;
}

/** Lo que la foto no dice. Todo se puede saltear: lo que ya está en los registros no se pregunta. */
export const AnswersStep: React.FC<AnswersStepProps> = ({ cropName, signals, answers, onAnswers, onBack, onNext, children }) => {
  const [ph, setPh] = useState(answers.ph ? String(answers.ph).replace('.', ',') : '');
  // se decide al entrar: contestar una pregunta no la puede hacer desaparecer
  const [ask] = useState(() => {
    const missing = (id: string) => !cropName || signals.signals.some((s) => s.id === id && s.status === 'falta');
    return { ph: signals.method !== 'living_soil' && (missing('ph') || !!answers.ph), feeding: missing('comida') || !!answers.feeding, soil: signals.method !== 'hidro' };
  });
  const flowering = signals.flowerWeek !== null || !cropName;
  const known = signals.signals.filter((s) => s.status !== 'falta' && ['etapa', 'riego', 'ph', 'ec', 'comida', 'temperatura', 'humedad'].includes(s.id));
  const set = (patch: Partial<PlantAnswers>) => {
    playSound('toque');
    onAnswers({ ...answers, ...patch });
  };
  const where = answers.where || [];
  const zone = (z: Where) => {
    // las tres partes con hojas juntas son «toda la planta»
    const spread = where.includes('toda') ? [...where.filter((w) => w !== 'toda'), ...LEAVES] : where;
    const next = toggled(spread, z) || [];
    set({ where: LEAVES.every((l) => next.includes(l)) ? ['toda', ...next.filter((w) => !LEAVES.includes(w))] : next.length ? next : undefined });
  };
  const isOn = (z: Where) => where.includes(z) || (where.includes('toda') && LEAVES.includes(z));

  const chips = <T extends string>(name: string, title: string, options: Array<[T, string]>, checked: (v: T) => boolean, pick: (v: T) => void, many = false) => (
    <fieldset className="dia-grupo">
      <legend>{title}</legend>
      {options.map(([value, label]) => (
        // en las de una sola, tocar la elegida la borra
        <label key={value} className="dia-ficha"><input type={many ? 'checkbox' : 'radio'} name={name} checked={checked(value)} onChange={() => pick(value)} onClick={() => !many && checked(value) && pick(value)} /><span>{label}</span></label>
      ))}
    </fieldset>
  );
  const single = <K extends 'since' | 'soil' | 'water'>(key: K) => (v: PlantAnswers[K]) => set({ [key]: answers[key] === v ? undefined : v });

  return (
    <div className="dia-paso dia-datos-paso">
      <div className="dia-hoja-de-paso">
        <button type="button" className="dia-volver" onClick={onBack}><ArrowLeft aria-hidden="true" />Fotos</button>
        <h1 className="sem-marca dia-titulo"><span className="sem-pinta" style={delay(0.05)}>¿Dónde</span>{' '}<span className="sem-pinta" style={delay(0.25)}>lo ves?</span></h1>
        <div className="dia-mapa">
          <PlantMap lit={where} flowering={flowering} onToggle={zone} />
          <fieldset className="dia-grupo dia-zonas">
            <legend className="sr-only">Marcá en qué parte de la planta pasa</legend>
            {ZONES.filter((z) => z !== 'cogollo' || flowering).map((z) => (
              <label key={z} className="dia-ficha"><input type="checkbox" checked={isOn(z)} onChange={() => zone(z)} /><span>{ZONE_LABEL[z]}</span></label>
            ))}
          </fieldset>
        </div>
      </div>
      <div className="dia-papel">
        <TornEdge seed={21} color="#FFFDF4" />
        {known.length > 0 && (
          <div className="dia-se">
            <h2><Check aria-hidden="true" />Ya sé de {cropName}</h2>
            <ul>{known.map((s) => <li key={s.id}>{s.label === 'Etapa' ? '' : `${s.label}: `}<b>{s.value}</b></li>)}</ul>
          </div>
        )}
        {chips('dia-desde', '¿Desde cuándo?', SINCE, (v) => answers.since === v, single('since'))}
        {chips('dia-cambio', '¿Cambiaste algo hace poco?', CHANGES, (v) => !!answers.changes?.includes(v), (v) => set({ changes: toggled(answers.changes, v, 'ninguno') }), true)}
        {ask.soil && chips('dia-tierra', 'Meté un dedo en la tierra: ¿cómo está?', SOIL, (v) => answers.soil === v, single('soil'))}
        {ask.feeding && chips('dia-comida', '¿Qué le ponés al agua?', FEEDING, (v) => !!answers.feeding?.includes(v), (v) => set({ feeding: toggled(answers.feeding, v, 'nada') }), true)}
        {chips('dia-agua', '¿Con qué agua regás?', WATER, (v) => answers.water === v, single('water'))}
        {ask.ph && (
          <label className="dia-grupo dia-ph">
            <b>Si lo mediste, ¿qué pH tiene el agua?</b>
            <input
              type="text"
              inputMode="decimal"
              placeholder="6,5"
              maxLength={4}
              value={ph}
              onChange={(e) => {
                setPh(e.target.value);
                const value = parseFloat(e.target.value.replace(',', '.'));
                onAnswers({ ...answers, ph: value >= 3 && value <= 10 ? value : undefined });
              }}
            />
          </label>
        )}
        <label className="dia-grupo dia-duda">
          <b>¿Querés contarme o preguntarme algo?</b>
          <textarea rows={3} maxLength={300} placeholder="Por ejemplo: ¿le puedo seguir dando fertilizante?" value={answers.question || ''} onChange={(e) => onAnswers({ ...answers, question: e.target.value || undefined })} />
        </label>
      </div>
      <div className="dia-pie">
        <button type="button" className="sem-boton sem-boton-amarillo" onClick={onNext}><Search aria-hidden="true" />Ver qué tiene</button>
      </div>
      {children}
    </div>
  );
};
