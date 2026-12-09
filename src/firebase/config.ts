import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, setLogLevel, Firestore, doc, getDocFromServer } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfigJson from '../../firebase-applet-config.json';
import { isIOSInstalledApp } from '../utils/platform';

// Suppress benign connection retry / offline mode warnings
setLogLevel('error');

/**
 * Dominios publicados que sirven las páginas de ayuda del inicio de sesión (/__/auth, ver
 * src/server/firebaseAuthProxy.ts) y que están anotados en Google como vuelta del inicio de sesión
 * (https://<dominio>/__/auth/handler en el cliente OAuth del proyecto).
 */
export const AUTH_PROXY_HOSTS = ['cultiveta.ai.studio'];

/**
 * App instalada en el iPhone: ahí no se puede volver de una ventana emergente, así que se entra con Google
 * por redirección (la página va a Google y vuelve) y pasando por el dominio de la app (si no, Safari corta la
 * vuelta). En Android, en la computadora y en Safari sin instalar sigue la ventana emergente de siempre.
 */
export const GOOGLE_SIGN_IN_REDIRECT =
  typeof window !== 'undefined' && isIOSInstalledApp() && AUTH_PROXY_HOSTS.includes(window.location.hostname);

const firebaseConfig = {
  apiKey: firebaseConfigJson.apiKey,
  authDomain: GOOGLE_SIGN_IN_REDIRECT ? window.location.host : firebaseConfigJson.authDomain,
  projectId: firebaseConfigJson.projectId,
  storageBucket: firebaseConfigJson.storageBucket,
  messagingSenderId: firebaseConfigJson.messagingSenderId,
  appId: firebaseConfigJson.appId,
};

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

export const auth = getAuth(app);
export const CALENDAR_SCOPES = ['https://www.googleapis.com/auth/calendar.events'];
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const calendarGoogleProvider = new GoogleAuthProvider();
calendarGoogleProvider.addScope('https://www.googleapis.com/auth/calendar.events');
calendarGoogleProvider.setCustomParameters({ prompt: 'consent' });

const firestoreDatabaseId = (firebaseConfigJson as { firestoreDatabaseId?: string }).firestoreDatabaseId;

let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(
    app,
    {
      experimentalForceLongPolling: true,
      // Lo anotado sin conexión queda en el celular y se manda solo aunque se cierre la app
      ...(typeof indexedDB !== 'undefined' ? { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) } : {}),
    },
    firestoreDatabaseId || undefined
  );
} catch {
  firestoreInstance = firestoreDatabaseId ? getFirestore(app, firestoreDatabaseId) : getFirestore(app);
}

export const db = firestoreInstance;
export const storage = getStorage(app);

export const FIREBASE_CONFIG_METADATA = {
  projectId: firebaseConfigJson.projectId,
  firestoreDatabaseId: firestoreDatabaseId || '(default)',
  storageBucket: firebaseConfigJson.storageBucket,
};

// Connection test on boot as recommended by Firebase guidelines
getDocFromServer(doc(db, '_connection_test', 'status')).catch((error: unknown) => {
  if (error instanceof Error && error.message.includes('the client is offline')) {
    console.error('Please check your Firebase configuration.');
  }
});

export default app;
