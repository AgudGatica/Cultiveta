/** El diagnóstico por foto, del lado del celular: preparar las fotos, preguntarle a Cultiveta IA y guardar lo que contestó. */
import { collection, doc, setDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import type { AIPhotoAnalysis, PhotoRecord } from '../types';
import { cleanFirestoreData } from '../utils/firestoreUtils';
import { getLocalTodayDateOnly } from '../utils/growthStageUtils';
import { buildDiagnosis, type Certainty, type DiagnosisAnswer, type PhotoView, type SavedDiagnosis, type ShownPhoto } from '../utils/plantDiagnosis';
import { answersForPrompt, signalsForPrompt, type PlantAnswers, type PlantSignals } from '../utils/plantSignals';
import { authFetch } from './apiClient';
import { preparePhoto } from './imagePrep';
import { photoOfflineQueue } from './photoOfflineQueue';

/** Una foto elegida para el diagnóstico: nueva (con su archivo) o de la galería (con su registro). */
export interface DiagnosisPhoto extends ShownPhoto {
  file?: File;
  record?: PhotoRecord;
}

/** Alcanza para ver un ácaro y viaja rápido con datos móviles. */
const SEND = { maxEdge: 1600, quality: 0.86, keepOriginalUnderBytes: 700 * 1024 };
/** La miniatura que queda guardada: la primera se ve grande en las tarjetas; las otras, chicas. */
const THUMBS = [
  { maxEdge: 680, quality: 0.62, keepOriginalUnderBytes: 0 },
  { maxEdge: 440, quality: 0.55, keepOriginalUnderBytes: 0 },
];

const toDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const imageSize = (src: string) =>
  new Promise<{ width: number; height: number }>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('No se pudo abrir la foto. Fijate si tenés señal.'));
    img.src = src;
  });

/** Qué parte de la planta es, según cómo se la guardó en la galería. */
export const viewOf = (photo: PhotoRecord): PhotoView =>
  photo.category === 'planta completa' ? 'planta' : photo.category === 'hoja superior' || photo.category === 'hoja inferior' || photo.category === 'zona problemática' ? 'hoja' : 'otra';

const CONFIDENCE: Record<Certainty, AIPhotoAnalysis['confidence']> = { alta: 'Alta', media: 'Media', baja: 'Baja' };

export const diagnosisService = {
  /** Una foto recién sacada o elegida del celular, ya achicada. Hay que soltar su `src` con URL.revokeObjectURL. */
  async photoFromFile(input: File, view: PhotoView): Promise<DiagnosisPhoto> {
    const { file, width, height } = await preparePhoto(input, SEND);
    return { view, file, width, height, src: URL.createObjectURL(file) };
  },

  /** Una foto de la galería. Si todavía no se subió, se manda la que está en el celular. */
  async photoFromRecord(record: PhotoRecord): Promise<DiagnosisPhoto> {
    const waiting = await photoOfflineQueue.getQueuedPhotoById(record.id).catch(() => null);
    if (waiting?.fileBlob) return this.photoFromFile(new File([waiting.fileBlob], 'foto.jpg', { type: waiting.fileBlob.type }), viewOf(record));
    return { view: viewOf(record), record, src: record.url, ...(await imageSize(record.url)) };
  },

  /** `past`: lo que ya se le dijo de esta planta (pastForPrompt). `about`: solo si es macho o hembra. */
  async ask(photos: DiagnosisPhoto[], signals: PlantSignals, answers: PlantAnswers, past: string, signal?: AbortSignal, about?: SavedDiagnosis['about']): Promise<DiagnosisAnswer> {
    const body = {
      about,
      photos: await Promise.all(
        photos.map(async (p) => (p.file ? { view: p.view, photoBase64OrUrl: await toDataUrl(p.file) } : { view: p.view, storagePath: p.record?.storagePath, photoBase64OrUrl: p.src }))
      ),
      records: [signalsForPrompt(signals), past].filter(Boolean).join('\n'),
      told: answersForPrompt(answers),
      question: answers.question || '',
    };
    const response = await authFetch('/api/ai/diagnose', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal }).catch((err) => {
      if (signal?.aborted) throw err;
      throw new Error('Se cortó la conexión. Fijate si tenés buena señal y probá de nuevo.'); // el del navegador viene en inglés
    });
    if (!response.ok) {
      const { error } = await response.json().catch(() => ({ error: '' }));
      throw new Error(error || 'No se pudo analizar la foto. Probá de nuevo en un rato.');
    }
    return response.json();
  },

  /** Lo que queda guardado de un diagnóstico. */
  async pack(photos: DiagnosisPhoto[], signals: PlantSignals, answers: PlantAnswers, answer: DiagnosisAnswer, cropName?: string, about?: SavedDiagnosis['about']): Promise<SavedDiagnosis> {
    const shown = await Promise.all(
      photos.map(async ({ view, src, width, height, file }, i): Promise<ShownPhoto> => {
        if (!file) return { view, src, width, height };
        const thumb = await preparePhoto(file, THUMBS[Math.min(i, 1)]);
        return { view, width: thumb.width, height: thumb.height, src: await toDataUrl(thumb.file) };
      })
    );
    return { version: 1, about, answer, signals, answers, cropName, photos: shown };
  },

  /** Lo guarda en la cuenta: aparece en la línea de tiempo y se puede volver a abrir. No espera a la nube. */
  save(userId: string, cultivationId: string, diagnosis: SavedDiagnosis, isDemo?: boolean): AIPhotoAnalysis {
    const { options, answer, signals } = buildDiagnosis(diagnosis.answer, diagnosis.signals);
    const ref = doc(collection(db, 'photoAnalyses'));
    const analysis: AIPhotoAnalysis = {
      id: ref.id,
      userId,
      cultivationId,
      photoUrl: diagnosis.photos.find((p) => p.src.startsWith('http'))?.src || '',
      photoCategory: 'zona problemática',
      date: getLocalTodayDateOnly(),
      userComments: diagnosis.answers.question,
      observed: answer.summary,
      possibleCauses: options.map((o) => o.problem.name),
      relatedCultivationData: signals.signals.filter((s) => s.status !== 'falta').map((s) => `${s.label}: ${s.value}`),
      missingInformation: answer.missing,
      confidence: CONFIDENCE[options[0]?.certainty || 'baja'],
      isDemo,
      createdAt: new Date().toISOString(),
      diagnosis,
    };
    setDoc(ref, cleanFirestoreData(analysis)).catch((err) => console.warn('[Diagnóstico] No se pudo guardar:', err?.message || err));
    return analysis;
  },

  /** Lo que contestó cuando se le preguntó si acertó, y cuál era si había varias posibilidades. */
  saveFeedback(id: string, feedback: NonNullable<SavedDiagnosis['feedback']>, was = '') {
    setDoc(doc(db, 'photoAnalyses', id), { diagnosis: { feedback, was } }, { merge: true }).catch((err) => console.warn('[Diagnóstico] No se pudo guardar la respuesta:', err?.message || err));
  },
};
