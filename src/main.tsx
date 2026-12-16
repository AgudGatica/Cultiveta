import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {BrowserRouter} from 'react-router';
import App from './App.tsx';
import './index.css';
// Tema "Barrio" y sus letras (van con la app: no dependen de Google ni de tener conexión)
import '@fontsource/permanent-marker/latin.css';
import '@fontsource/archivo-black/latin.css';
import '@fontsource-variable/bricolage-grotesque/wght.css';
import './barrio.css';
import { isIOS, isStandalone } from './utils/platform';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);

// Service worker para abrir la app sin conexión e instalarla (PWA / TWA).
// Solo en producción: en desarrollo cachearía los módulos de Vite.
// Que el celular no borre lo guardado en el dispositivo (fotos sin subir, datos sin conexión) por falta de
// espacio o, en iPhone, por no usar Safari unos días. En la app instalada el sistema lo concede solo.
if ((isStandalone() || isIOS()) && navigator.storage?.persist) {
  navigator.storage
    .persisted()
    .then((already) => already || navigator.storage.persist())
    .catch(() => undefined);
}

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch((err) => {
      console.warn('[PWA] No se pudo registrar el service worker:', err);
    });
  });
}
