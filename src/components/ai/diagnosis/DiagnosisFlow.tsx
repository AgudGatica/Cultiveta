import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import type { AIPhotoAnalysis, Cultivation, EnvironmentRecord, Genetics, PhotoRecord, Watering } from '../../../types';
import { playSound, preloadSounds, setMusic } from '../../../services/audio';
import { diagnosisService, type DiagnosisPhoto } from '../../../services/diagnosisService';
import { buildDiagnosis, diagnosisForChat, type SavedDiagnosis, type ShownPhoto } from '../../../utils/plantDiagnosis';
import { looseSignals, pastForPrompt, plantSignals, type PlantAnswers } from '../../../utils/plantSignals';
import { AnswersStep } from './AnswersStep';
import { DiagnosisDeck } from './DiagnosisDeck';
import { PhotoStep } from './PhotoStep';
import { ScanningStep } from './ScanningStep';
import '../deck/deck.css';
import './diagnostico.css';

/** Cómo se entra: de cero, para saber si es macho o hembra, con una foto de la galería, con una duda del chat o a ver uno guardado. */
export interface DiagnosisStart {
  cropId?: string;
  about?: SavedDiagnosis['about'];
  photo?: PhotoRecord;
  question?: string;
  saved?: AIPhotoAnalysis;
}

export interface DiagnosisFlowProps {
  start: DiagnosisStart;
  userId: string;
  /** Los cultivos para elegir (activos, y el de la foto aunque ya haya terminado). */
  cultivations: Cultivation[];
  waterings: Watering[];
  envRecords: EnvironmentRecord[];
  geneticsList: Genetics[];
  /** Los diagnósticos anteriores. */
  history: AIPhotoAnalysis[];
  onClose: () => void;
  /** Seguir hablando de esto en el chat: va el diagnóstico contado en un mensaje. */
  onAsk: (text: string, cropId: string) => void;
}

type Step = 'fotos' | 'datos' | 'mirando' | 'fallo' | 'listo';
interface Result {
  diagnosis: SavedDiagnosis;
  /** Las fotos para mostrar (recién sacadas se ven en su tamaño, no en miniatura). */
  photos: ShownPhoto[];
  cropId: string;
  /** El documento guardado (no hay si no se vio una planta). */
  id?: string;
}

/** Aunque la respuesta llegue enseguida, el escaneo se tiene que alcanzar a ver. */
const MIN_SCAN_MS = 4200;
/** El agua que usa cada quien casi no cambia: se recuerda en este celular. */
const WATER_KEY = 'cultiveta_agua_de_riego';
const remembered = (): PlantAnswers => {
  const water = localStorage.getItem(WATER_KEY) as PlantAnswers['water'] | null;
  return water ? { water } : {};
};

/** El diagnóstico entero, a pantalla completa: fotos, preguntas, espera y las tarjetas con lo que tiene. */
export const DiagnosisFlow: React.FC<DiagnosisFlowProps> = ({ start, userId, cultivations, waterings, envRecords, geneticsList, history, onClose, onAsk }) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const aborter = useRef<AbortController | null>(null);
  const [step, setStep] = useState<Step>(start.saved?.diagnosis ? 'listo' : 'fotos');
  const [photos, setPhotos] = useState<DiagnosisPhoto[]>([]);
  const [cropId, setCropId] = useState(start.cropId ?? cultivations[0]?.id ?? '');
  const [answers, setAnswers] = useState<PlantAnswers>(() => ({ ...remembered(), question: start.question }));
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result | null>(() =>
    start.saved?.diagnosis ? { diagnosis: start.saved.diagnosis, photos: start.saved.diagnosis.photos, cropId: start.saved.cultivationId, id: start.saved.id } : null
  );
  const about = start.about ?? start.saved?.diagnosis?.about;
  const crop = cultivations.find((c) => c.id === cropId);
  const signals = useMemo(
    () => (crop ? plantSignals(crop, { waterings, envRecords, genetics: geneticsList }, answers) : looseSignals(answers)),
    [crop, waterings, envRecords, geneticsList, answers]
  );

  const showing = step !== 'listo';
  // antes de que se dibuje: al pasar de una ventana a otra no se llega a ver la app de atrás
  useLayoutEffect(() => {
    if (showing && !dialog.current?.open) dialog.current?.showModal();
  }, [showing]);
  useEffect(() => {
    preloadSounds('tarjetas', 'musica', 'riego');
    return () => {
      aborter.current?.abort();
      setMusic(null);
    };
  }, []);

  // Las fotos nuevas viven en la memoria del navegador hasta que se cierra
  const kept = useRef(new Set<string>());
  photos.forEach((p) => p.file && kept.current.add(p.src));
  useEffect(() => {
    const urls = kept.current;
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, []);

  // Desde la galería la foto ya está elegida: directo a las preguntas
  useEffect(() => {
    if (!start.photo) return;
    let mounted = true;
    diagnosisService
      .photoFromRecord(start.photo)
      .then((photo) => {
        if (!mounted) return;
        setPhotos([photo]);
        setStep((s) => (s === 'fotos' ? 'datos' : s));
      })
      .catch(() => undefined); // queda en el primer paso, para sacar otra
    return () => {
      mounted = false;
    };
  }, [start.photo]);

  const go = (next: Step) => {
    playSound(next === 'fotos' ? 'pasada2' : 'pasada');
    setStep(next);
  };

  const run = async () => {
    const abort = new AbortController();
    aborter.current = abort;
    if (answers.water) localStorage.setItem(WATER_KEY, answers.water);
    setStep('mirando');
    setMusic('lejos');
    try {
      const [answer] = await Promise.all([diagnosisService.ask(photos, signals, answers, about ? '' : pastForPrompt(history, crop?.id || ''), abort.signal, about), new Promise((done) => setTimeout(done, MIN_SCAN_MS))]);
      const diagnosis = await diagnosisService.pack(photos, signals, answers, answer, crop?.name, about);
      if (abort.signal.aborted) return;
      const seen = !['sin-planta', 'foto-mala'].includes(buildDiagnosis(answer, signals).kind);
      const saved = seen ? diagnosisService.save(userId, crop?.id || '', diagnosis, crop?.isDemo) : null;
      setResult({ diagnosis, photos, cropId: crop?.id || '', id: saved?.id });
      setStep('listo');
    } catch (err) {
      if (abort.signal.aborted) return;
      setMusic(null);
      setError(navigator.onLine ? (err instanceof Error ? err.message : '') : 'No hay señal. Cuando vuelva, tocá «Probar de nuevo»: las fotos quedan acá.');
      setStep('fallo');
    }
  };
  /** El paso de antes de mirarla. Para saber si es macho o hembra no hay preguntas: van solo las fotos. */
  const before: Step = about ? 'fotos' : 'datos';
  const cancel = () => {
    aborter.current?.abort();
    setMusic(null);
    go(before);
  };
  /** «Atrás» del celular o Esc: vuelve un paso, y desde el primero cierra. */
  const back = (event: React.SyntheticEvent<HTMLDialogElement>) => {
    // salir de la cámara sin sacar nada también avisa con «cancel», y no es para esta ventana
    if (event.target !== event.currentTarget || step === 'fotos') return;
    event.preventDefault();
    if (step === 'mirando') cancel();
    else go(step === 'fallo' ? before : 'fotos');
  };

  if (step === 'listo' && result) {
    return (
      <DiagnosisDeck
        diagnosis={result.diagnosis}
        photos={result.photos}
        savedId={result.id}
        crop={cultivations.find((c) => c.id === result.cropId)}
        userId={userId}
        files={photos.flatMap((p) => p.file || [])}
        onClose={onClose}
        onAgain={() => {
          setResult(null);
          setPhotos([]);
          setAnswers(remembered());
          setCropId(result.cropId);
          setStep('fotos');
        }}
        onAsk={() => onAsk(diagnosisForChat(result.diagnosis), result.cropId)}
      />
    );
  }

  const shut = <button type="button" className="sem-control dia-cerrar" onClick={() => dialog.current?.close()} aria-label="Cerrar"><X aria-hidden="true" /></button>;
  return (
    <dialog ref={dialog} className="sem-dialogo dia-dialogo" aria-label={about ? '¿Es macho o hembra?' : 'Qué le pasa a tu planta'} onCancel={back} onClose={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sem-marco">
        {step === 'fotos' && <PhotoStep about={about} photos={photos} onPhotos={setPhotos} crops={cultivations} cropId={crop?.id || ''} onCrop={setCropId} onNext={about ? run : () => go('datos')}>{shut}</PhotoStep>}
        {step === 'datos' && <AnswersStep cropName={crop?.name} signals={signals} answers={answers} onAnswers={setAnswers} onBack={() => go('fotos')} onNext={run}>{shut}</AnswersStep>}
        {step === 'mirando' && <ScanningStep about={about} photos={photos} cropName={crop?.name} onCancel={cancel} />}
        {step === 'fallo' && (
          <div className="dia-paso dia-fallo" role="alert">
            <h1 className="sem-marca dia-titulo">No pude mirarla</h1>
            <p>{error || 'No se pudo analizar la foto. Probá de nuevo en un rato.'}</p>
            <button type="button" className="sem-boton sem-boton-amarillo" onClick={run}><RotateCcw aria-hidden="true" />Probar de nuevo</button>
            <button type="button" className="sem-boton" onClick={() => go('fotos')}>Cambiar las fotos</button>
            {shut}
          </div>
        )}
      </div>
    </dialog>
  );
};
