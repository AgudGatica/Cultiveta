import { useCallback, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import type { ChatTopic } from '../components/ai/AIAssistantView';
import type { DiagnosisStart } from '../components/ai/diagnosis/DiagnosisFlow';

/**
 * El diagnóstico por foto se abre encima de cualquier pantalla. Suma una entrada al historial: así «atrás» (o deslizar
 * desde el borde en el iPhone) lo cierra a él y no a la pantalla de abajo.
 */
export function useDiagnosis() {
  const location = useLocation();
  const navigate = useNavigate();
  const [start, setStart] = useState<DiagnosisStart | null>(null);
  const open = useCallback(
    (next: DiagnosisStart) => {
      setStart(next);
      navigate(location.pathname + location.search, { replace: !!location.state?.diagnostico, state: { ...location.state, diagnostico: true } });
    },
    [navigate, location]
  );
  const close = useCallback(() => navigate(-1), [navigate]);
  /** Sigue la charla en el chat, en el lugar del historial que ocupaba el diagnóstico. */
  const ask = useCallback(
    (text: string, cropId: string) => navigate('/ia', { replace: true, state: { tema: { id: `tema-${Date.now()}`, cropId, text } satisfies ChatTopic } }),
    [navigate]
  );
  return { start: location.state?.diagnostico ? start : null, open, close, ask, topic: location.state?.tema as ChatTopic | undefined };
}
