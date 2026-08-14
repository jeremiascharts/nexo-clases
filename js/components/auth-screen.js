/** NEXO Google access screen. */

import { observeAccess, startGoogleSignIn } from '../firebase/auth.js';
import { store } from '../store/store.js';

export class AuthScreen {
  constructor(overlayElementId) {
    this.overlay = document.getElementById(overlayElementId);
    this.busy = true;
    this.unsubscribeAuth = observeAccess(session => {
      store.setAuthState(session);
      this.handleSession(session);
    });

    store.subscribe((state, change) => {
      if (change === 'auth') this.handleStateChange(state);
    });
    this.render();
    this.show(true);
  }

  handleSession(session) {
    if (session.authorized) {
      this.hide();
      return;
    }
    this.show(false);
    this.setStatus(session.error || 'Inicia sesión para continuar.', session.error ? 'danger' : '');
  }

  handleStateChange(state) {
    if (!state.authReady || !state.isAuthenticated) this.show(!state.authReady);
    else this.hide();
  }

  show(authenticating = false) {
    const app = document.getElementById('app-container');
    document.body.dataset.locked = 'true';
    app?.setAttribute('inert', '');
    app?.setAttribute('aria-hidden', 'true');
    this.overlay.style.display = 'flex';
    this.overlay.setAttribute('aria-hidden', 'false');
    if (!this.overlay.firstElementChild) this.render();
    this.setBusy(authenticating);
    if (authenticating) this.setStatus('Autenticando…');
    else this.overlay.querySelector('#google-sign-in')?.focus();
  }

  hide() {
    const app = document.getElementById('app-container');
    delete document.body.dataset.locked;
    app?.removeAttribute('inert');
    app?.removeAttribute('aria-hidden');
    this.overlay.style.display = 'none';
    this.overlay.setAttribute('aria-hidden', 'true');
  }

  setStatus(message, tone = '') {
    const status = this.overlay.querySelector('#auth-status');
    if (!status) return;
    status.textContent = message;
    status.dataset.tone = tone;
  }

  setBusy(busy) {
    this.busy = busy;
    const button = this.overlay.querySelector('#google-sign-in');
    if (!button) return;
    button.disabled = busy;
    button.setAttribute('aria-busy', String(busy));
  }

  async signIn() {
    if (this.busy) return;
    this.setBusy(true);
    this.setStatus('Autenticando…');
    try {
      await startGoogleSignIn();
    } catch (error) {
      console.error('[NEXO Auth] No fue posible iniciar sesión con Google.', error);
      const cancelled = error?.code === 'auth/popup-closed-by-user';
      this.setStatus(cancelled ? 'Inicio de sesión cancelado.' : 'No fue posible iniciar sesión. Intenta nuevamente.', cancelled ? '' : 'danger');
      this.setBusy(false);
    }
  }

  render() {
    this.overlay.innerHTML = `
      <main class="auth-container" role="dialog" aria-modal="true" aria-labelledby="auth-title" aria-describedby="auth-status">
        <div class="auth-brand" aria-hidden="true"><span></span>NEXO</div>
        <div class="auth-copy">
          <h1 class="title-1" id="auth-title">Tu espacio académico</h1>
          <p class="body-standard">Accede con tu cuenta autorizada de Google.</p>
        </div>
        <button type="button" class="btn auth-google-button" id="google-sign-in">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M21.35 12.2c0-.64-.06-1.25-.16-1.84H12v3.48h5.25a4.5 4.5 0 0 1-1.95 2.95v2.26h3.16c1.85-1.7 2.89-4.22 2.89-6.85Z"/><path fill="#34A853" d="M12 21.75c2.64 0 4.86-.87 6.47-2.7l-3.16-2.26c-.88.59-2 .94-3.31.94-2.55 0-4.71-1.72-5.49-4.04H3.25v2.33A9.75 9.75 0 0 0 12 21.75Z"/><path fill="#FBBC05" d="M6.51 13.69A5.86 5.86 0 0 1 6.2 12c0-.59.1-1.16.31-1.69V7.98H3.25A9.75 9.75 0 0 0 2.25 12c0 1.44.35 2.81 1 4.02l3.26-2.33Z"/><path fill="#EA4335" d="M12 6.27c1.44 0 2.72.49 3.73 1.46l2.8-2.8A9.4 9.4 0 0 0 12 2.25a9.75 9.75 0 0 0-8.75 5.73l3.26 2.33C7.29 7.99 9.45 6.27 12 6.27Z"/></svg>
          <span>Continuar con Google</span>
        </button>
        <p class="auth-status caption-meta" id="auth-status" role="status" aria-live="polite">Autenticando…</p>
      </main>`;
    this.overlay.querySelector('#google-sign-in').onclick = () => this.signIn();
  }
}

export default AuthScreen;
