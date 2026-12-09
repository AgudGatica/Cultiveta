import React, { useEffect, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';

/**
 * "Hay una versión nueva de Cultiveta": la app instalada queda abierta en el celular por días y en el iPhone
 * no hay forma de recargarla (no tiene "deslizar para actualizar" ni botón de recargar). Al volver a la app
 * se fija si se publicó una versión nueva y ofrece actualizar con un toque. Solo en la app publicada.
 */

const CHECK_EVERY_MS = 15 * 60 * 1000;

/** El archivo principal de la app que está corriendo (cambia de nombre con cada versión publicada). */
export function runningBuildScript(doc: Pick<Document, 'querySelector'> = document): string | null {
  const el = doc.querySelector('script[type="module"][src*="/assets/index-"]') as HTMLScriptElement | null;
  if (!el) return null;
  try {
    return new URL(el.getAttribute('src') || '', 'https://x.invalid').pathname;
  } catch {
    return null;
  }
}

/** El archivo principal que nombra la página publicada ahora. */
export function publishedBuildScript(html: string): string | null {
  const m = /<script\b[^>]*\bsrc="([^"]*\/assets\/index-[^"]+\.js)"/i.exec(html);
  if (!m) return null;
  try {
    return new URL(m[1], 'https://x.invalid').pathname;
  } catch {
    return null;
  }
}

export const AppUpdateBanner: React.FC = () => {
  const [available, setAvailable] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!import.meta.env.PROD) return undefined;
    const running = runningBuildScript();
    if (!running) return undefined;
    let lastCheck = Date.now();
    let alive = true;

    const check = async () => {
      if (!alive || document.visibilityState !== 'visible' || !navigator.onLine) return;
      if (Date.now() - lastCheck < CHECK_EVERY_MS) return;
      lastCheck = Date.now();
      try {
        const res = await fetch('/', { cache: 'no-store', headers: { Accept: 'text/html' } });
        if (!res.ok) return;
        const published = publishedBuildScript(await res.text());
        if (alive && published && published !== running) setAvailable(true);
      } catch {
        /* sin señal: se prueba la próxima vez */
      }
    };

    const onVisible = () => void check();
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    return () => {
      alive = false;
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, []);

  if (!available || dismissed) return null;

  return (
    <div
      role="status"
      id="app-update-banner"
      className="fixed left-1/2 -translate-x-1/2 top-[calc(4.75rem+env(safe-area-inset-top,0px))] z-50 w-[calc(100%-2rem)] max-w-md cultiveta-card px-4 py-3 shadow-xl flex items-center gap-3"
    >
      <RefreshCw className="w-5 h-5 text-brand shrink-0" aria-hidden="true" />
      <p className="text-sm font-semibold text-ink flex-1">Hay una versión nueva de Cultiveta.</p>
      <button type="button" onClick={() => window.location.reload()} className="cultiveta-btn-primary text-sm min-h-11 px-4">
        Actualizar
      </button>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        aria-label="Ahora no"
        className="min-h-11 min-w-11 flex items-center justify-center rounded-full text-ink-muted hover:bg-track"
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  );
};
