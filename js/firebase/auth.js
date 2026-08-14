import { app, clearFirestoreCache } from './config.js';
import {
  browserLocalPersistence,
  getRedirectResult,
  getAuth,
  GoogleAuthProvider,
  onIdTokenChanged,
  setPersistence,
  signInWithPopup,
  signInWithRedirect,
  signOut
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { isAuthorizedGoogleUser, shouldUseRedirect } from '../utils/auth-policy.js';

const auth = getAuth(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });
const persistenceReady = setPersistence(auth, browserLocalPersistence).catch(error => {
  console.warn('[NEXO Auth] La sesión funcionará sin persistencia en este navegador.', error.message || error);
});
const lockChannel = 'BroadcastChannel' in window ? new BroadcastChannel('nexo-auth') : null;
const LOCK_SIGNAL_KEY = 'nexo_lock_signal';

async function receiveDeviceLock() {
  window.dispatchEvent(new CustomEvent('nexo:device-lock'));
  await signOut(auth);
  await clearFirestoreCache();
  location.reload();
}

function handleDeviceLock() {
  receiveDeviceLock().catch(error => {
    console.error('[NEXO Auth] El bloqueo coordinado encontró un error.', error);
    location.reload();
  });
}

lockChannel?.addEventListener('message', event => {
  if (event.data === 'lock') handleDeviceLock();
});
window.addEventListener('storage', event => {
  if (event.key === LOCK_SIGNAL_KEY && event.newValue) handleDeviceLock();
});

export function observeAccess(callback) {
  let cancelled = false;
  let unsubscribe = () => {};
  persistenceReady.then(async () => {
    let redirectError = '';
    try {
      await getRedirectResult(auth);
    } catch (error) {
      console.error('[NEXO Auth] No fue posible completar el retorno de Google.', error);
      redirectError = 'No fue posible completar el inicio de sesión. Intenta nuevamente.';
    }
    if (cancelled) return;
    unsubscribe = onIdTokenChanged(auth, async user => {
      if (!user) {
        callback({ ready: true, authorized: false, error: redirectError });
        redirectError = '';
        return;
      }
      if (!isAuthorizedGoogleUser(user)) {
        await signOut(auth);
        await clearFirestoreCache();
        if (!cancelled) callback({ ready: true, authorized: false, error: 'Cuenta no autorizada.' });
        return;
      }
      try {
        await user.getIdToken();
        if (!cancelled && auth.currentUser?.uid === user.uid) {
          callback({ ready: true, authorized: true, uid: user.uid, email: user.email });
        }
      } catch (error) {
        console.error('[NEXO Auth] No fue posible preparar la sesión protegida.', error);
        if (!cancelled) callback({ ready: true, authorized: false, error: 'No fue posible autenticar la sesión.' });
      }
    }, error => {
      console.error('[NEXO Auth] No fue posible comprobar la sesión.', error);
      callback({ ready: true, authorized: false, error: 'No fue posible comprobar la sesión.' });
    });
  });
  return () => {
    cancelled = true;
    unsubscribe();
  };
}

export async function startGoogleSignIn() {
  await persistenceReady;
  if (shouldUseRedirect()) {
    await signInWithRedirect(auth, googleProvider);
    return;
  }
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (error) {
    const redirectFallback = new Set([
      'auth/popup-blocked',
      'auth/cancelled-popup-request',
      'auth/operation-not-supported-in-this-environment'
    ]);
    if (!redirectFallback.has(error?.code)) throw error;
    await signInWithRedirect(auth, googleProvider);
  }
}

export async function lockNexo() {
  lockChannel?.postMessage('lock');
  try {
    localStorage.setItem(LOCK_SIGNAL_KEY, crypto.randomUUID());
  } catch (error) {
    console.warn('[NEXO Auth] No fue posible coordinar el bloqueo por almacenamiento local.', error.message || error);
  }
  await signOut(auth);
  return clearFirestoreCache();
}

export { auth };
