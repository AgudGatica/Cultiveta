import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { completeEwelinkReturn, takeEwelinkReturn } from '../../services/devicesService';

/**
 * Vuelta de eWeLink en una ventana sin la sesión de Cultiveta. Pasa en iPhone con la app instalada en la
 * pantalla de inicio: iOS abre eWeLink en una ventana de Safari aparte y la vuelta llega ahí. Se termina de
 * conectar con el servidor (que reconoce la cuenta por el inicio de sesión) y se pide volver a la app.
 */
export const EwelinkReturnScreen: React.FC<{ onDone: () => void }> = ({ onDone }) => {
  const [state, setState] = useState<{ status: 'busy' | 'ok' | 'error'; text: string }>({ status: 'busy', text: 'Conectando tus equipos de eWeLink…' });

  useEffect(() => {
    const back = takeEwelinkReturn();
    if (!back) {
      onDone();
      return;
    }
    completeEwelinkReturn(back)
      .then((r) =>
        setState({
          status: 'ok',
          text: r.warning || `Listo: eWeLink quedó conectado con ${r.devices} equipo${r.devices === 1 ? '' : 's'}.`,
        })
      )
      .catch((e) => setState({ status: 'error', text: e?.message || 'No se pudo conectar eWeLink.' }));
  }, [onDone]);

  return (
    <div className="min-h-screen cultiveta-page-background flex items-center justify-center p-4">
      <div id="ewelink-return" data-status={state.status} className="cultiveta-card max-w-sm w-full p-6 text-center space-y-3">
        <div className="flex justify-center">
          {state.status === 'busy' && <Loader2 className="w-10 h-10 text-brand animate-spin" aria-hidden="true" />}
          {state.status === 'ok' && <CheckCircle2 className="w-10 h-10 text-ok-ink" aria-hidden="true" />}
          {state.status === 'error' && <XCircle className="w-10 h-10 text-error" aria-hidden="true" />}
        </div>
        <p className="text-base font-extrabold text-ink" role="status">
          {state.text}
        </p>
        {state.status !== 'busy' && (
          <>
            <p className="text-sm text-ink-muted">
              {state.status === 'ok'
                ? 'Ya podés cerrar esta ventana y volver a la app de Cultiveta: tus equipos aparecen en Equipos.'
                : 'Cerrá esta ventana, volvé a la app de Cultiveta y tocá "Iniciar sesión en eWeLink" de nuevo.'}
            </p>
            <button type="button" onClick={onDone} className="cultiveta-btn-secondary text-sm w-full justify-center">
              Seguir en esta ventana
            </button>
          </>
        )}
      </div>
    </div>
  );
};
