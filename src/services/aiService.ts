import {
  collection,
  doc,
  getDocs,
  query,
  where
} from 'firebase/firestore';
import { db, auth } from '../firebase/config';
import {
  AIPhotoAnalysis,
  AIConversationMessage,
  Cultivation,
  Watering,
  EnvironmentRecord,
  DiaryEntry,
  PhotoRecord,
  CultivationIntelligenceContext,
} from '../types';
import type { PhotoComment } from '../utils/weeklyRecap';

export interface CultivationAnalysisContext {
  id?: string;
  name?: string;
  cropName?: string;
  stage?: string;
  currentStage?: string;
  day?: number;
  dayOfCultivation?: number;
  genetics?: string;
  geneticsName?: string;
  type?: string;
  substrate?: string;
  lighting?: string;
  /** Resúmenes de los últimos registros (no los documentos completos). */
  recentWaterings?: Array<Partial<Watering> | Record<string, unknown>>;
  recentEnv?: Array<Partial<EnvironmentRecord> | Record<string, unknown>>;
}

/**
 * Obtiene los encabezados requeridos para invocar los endpoints protegidos /api/ai/*.
 * Requiere estrictamente una identidad verificada de Firebase Auth (FASE 1).
 */
async function getAuthHeaders(): Promise<{ Authorization: string; 'Content-Type': string }> {
  const currentUser = auth.currentUser;

  if (!currentUser) {
    throw new Error('Debes iniciar sesión con una cuenta para utilizar las funciones de Cultiveta IA.');
  }

  const token = await currentUser.getIdToken();
  if (!token || token.length === 0) {
    throw new Error('No se pudo verificar el token de sesión. Por favor renueva tu inicio de sesión.');
  }

  return {
    'Authorization': `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

export const aiService = {
  async getAnalysesByCultivation(cultivationId: string, userId?: string): Promise<AIPhotoAnalysis[]> {
    const uid = userId || auth.currentUser?.uid;
    if (!uid) return [];
    const q = query(
      collection(db, 'photoAnalyses'),
      where('cultivationId', '==', cultivationId),
      where('userId', '==', uid)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({ id: d.id, ...d.data() } as AIPhotoAnalysis))
      .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime());
  },

  async askAssistant(params: {
    question: string;
    cultivationContext?: CultivationAnalysisContext;
    chatHistory?: { role: string; content: string }[];
    condensedSummary?: string[];
    intelligenceContext?: CultivationIntelligenceContext;
    cultivation?: Cultivation;
    waterings?: Watering[];
    envRecords?: EnvironmentRecord[];
    photos?: PhotoRecord[];
    diaryEntries?: DiaryEntry[];
  }): Promise<string> {
    const targetCultivation: Cultivation | undefined = params.cultivation;

    const res = await this.chatWithCropContext({
      message: params.question,
      history: (params.chatHistory || []).map((h, i) => ({
        id: `hist-${i}`,
        sender: h.role === 'user' ? 'user' : 'assistant',
        text: h.content,
        timestamp: '',
      })),
      cultivation: targetCultivation,
      recentWaterings: params.waterings || params.cultivationContext?.recentWaterings || [],
      recentEnv: params.envRecords || params.cultivationContext?.recentEnv || [],
      recentPhotos: params.photos || [],
      recentNotes: params.diaryEntries || [],
      condensedSummary: params.condensedSummary,
      intelligenceContext: params.intelligenceContext,
    });

    return res.reply;
  },

  async chatWithCropContext(params: {
    message: string;
    history: AIConversationMessage[];
    cultivation?: Cultivation;
    recentWaterings?: Watering[];
    recentEnv?: EnvironmentRecord[];
    recentPhotos?: PhotoRecord[];
    recentNotes?: DiaryEntry[];
    condensedSummary?: string[];
    intelligenceContext?: CultivationIntelligenceContext;
  }): Promise<{
    reply: string;
    evidence?: {
      recordsReferenced: string[];
      metricsReferenced: string[];
      datesReferenced: string[];
    };
  }> {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/ai/chat', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Error comunicando con Cultiveta IA' }));
      throw new Error(err.error || 'Error en asistente Cultiveta IA');
    }

    return await response.json();
  },

  async get7DaySummary(params: {
    cultivation: Cultivation;
    waterings7d: Watering[];
    env7d: EnvironmentRecord[];
    photos7d: PhotoRecord[];
    notes7d: DiaryEntry[];
  }): Promise<{
    summary: string;
    wateringsCount: number;
    photosCount: number;
    avgTemp?: number;
    avgHumidity?: number;
    notableObservations: string[];
    missingDataTips: string[];
  }> {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/ai/summary', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Error generando resumen' }));
      throw new Error(err.error || 'Error en resumen Cultiveta IA');
    }

    return await response.json();
  },

  /** Lo que Cultiveta IA vio en los pares de fotos de "Tu semana" (src/server/recap/weeklyRecapService.ts). */
  async getPhotoComments(pairs: string[]): Promise<Record<string, PhotoComment>> {
    const response = await fetch('/api/semana', { method: 'POST', headers: await getAuthHeaders(), body: JSON.stringify({ pairs }) });
    if (!response.ok) throw new Error('No se pudieron comparar las fotos de la semana.');
    return (await response.json()).comments || {};
  },

  async comparePhotos(params: {
    photoA: { id?: string; cultivationId?: string; storagePath?: string; url: string; dayOfCultivation?: number; day?: number; stage: string };
    photoB: { id?: string; cultivationId?: string; storagePath?: string; url: string; dayOfCultivation?: number; day?: number; stage: string };
    geneticsName?: string;
  }): Promise<{
    visualChanges: string;
    structuralGrowth: string;
    healthNotes: string;
    confidence: 'Baja' | 'Media' | 'Alta';
  }> {
    const headers = await getAuthHeaders();
    const response = await fetch('/api/ai/compare-photos', {
      method: 'POST',
      headers,
      body: JSON.stringify(params),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: 'Error comparando imágenes' }));
      throw new Error(err.error || 'Error en comparación visual');
    }

    return await response.json();
  }
};
