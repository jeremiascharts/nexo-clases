/**
   NEXO Firebase Configuration & Initialization
 */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  clearIndexedDbPersistence,
  terminate
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js';

const productionAuthDomains = new Set([
  'nexo-clases.web.app',
  'nexo-clases.firebaseapp.com',
  'nexo-clases.vercel.app'
]);
const firebaseConfig = {
  apiKey: "AIzaSyCEBW9w1C75E-k4fc0budD_zJcWjWlaEnA",
  authDomain: productionAuthDomains.has(location.hostname) ? location.hostname : "nexo-clases.firebaseapp.com",
  projectId: "nexo-clases",
  storageBucket: "nexo-clases.firebasestorage.app",
  messagingSenderId: "120443019187",
  appId: "1:120443019187:web:20a8acfd1867e523a7f5c6"
};

// Initialize Firebase App
let app;
let db = null;

try {
  app = initializeApp(firebaseConfig);
} catch (error) {
  console.error('[NEXO Firebase] No fue posible inicializar Firebase.', error);
}

export function getDb() {
  if (!app) throw new Error('Firebase no está disponible');
  if (!db) {
    db = initializeFirestore(app, {
      ignoreUndefinedProperties: true,
      localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
    });
  }
  return db;
}

// Firestore keeps an offline cache by design. Explicit lock removes it from
// this browser when no other NEXO tab is using the database.
export async function clearFirestoreCache() {
  const current = db || getDb();
  await terminate(current);
  db = null;
  try {
    await clearIndexedDbPersistence(current);
    return { cleared: true };
  } catch (error) {
    console.warn('[NEXO Security] Otra pestaña mantiene la caché local en uso.', error.message || error);
    return { cleared: false };
  }
}

export { app };
export default getDb;
