/**
   NEXO App Header Navigation Component
 */

import { store } from '../store/store.js';
import { Icon } from './ui-elements.js';

const pageTitles = {
  'estado-actual': 'Estado Actual',
  hoy: 'Hoy',
  materias: 'Materias',
  semestres: 'Semestres',
  clase: 'Clase',
  notas: 'Conceptos',
  bitacora: 'Bitácora',
  hilos: 'Hilos',
  calendario: 'Calendario',
  tareas: 'Tareas',
  evaluaciones: 'Evaluaciones',
  configuracion: 'Configuración'
};

export class Header {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    store.subscribe((state, change) => {
      if (change === 'navigation' || change === 'theme' || change === 'auth') this.render(state);
    });
    window.addEventListener('nexo:sync-status', () => this.updateSyncStatus());
    this.render(store.getState());
  }

  updateSyncStatus() {
    const status = store.getState().syncStatus;
    const labels = {
      saving: 'Guardando…',
      syncing: 'Sincronizando…',
      saved: 'Guardado',
      offline: 'Sin conexión',
      error: 'Error al sincronizar'
    };
    const element = this.container.querySelector('#sync-status');
    if (element) {
      clearTimeout(this.savedTimer);
      element.className = `sync-status sync-status-${status}`;
      element.textContent = labels[status] || '';
      if (status === 'saved') {
        this.savedTimer = setTimeout(() => {
          if (store.getState().syncStatus === 'saved' && element.isConnected) element.textContent = '';
        }, 1800);
      }
    }
  }

  render(state) {
    const formattedTitle = pageTitles[state.activePage] || state.activePage;

    const lockIcon = state.isAuthenticated
      ? `<button type="button" class="btn btn-icon btn-ghost" id="header-lock-btn" title="Bloquear NEXO" aria-label="Bloquear NEXO">${Icon('lock')}</button>` 
      : '';

    this.container.innerHTML = `
      <header class="app-header">
        <div class="app-header-context">
          <span class="app-header-brand" aria-hidden="true">NEXO</span>
          <h2 class="title-2">${formattedTitle}</h2>
        </div>
        <div class="app-header-actions">
          <span class="sync-status sync-status-${state.syncStatus}" id="sync-status" role="status" aria-live="polite"></span>
          ${lockIcon}
          <button type="button" class="btn btn-icon btn-ghost" id="theme-toggle-btn" title="Cambiar tema" aria-label="${state.theme === 'light' ? 'Activar modo oscuro' : 'Activar modo claro'}">
            ${Icon(state.theme === 'light' ? 'moon' : 'sun')}
          </button>
        </div>
      </header>
    `;
    this.updateSyncStatus();

    // Hook listeners
    const themeBtn = this.container.querySelector('#theme-toggle-btn');
    if (themeBtn) {
      themeBtn.onclick = () => store.toggleTheme();
    }

    const lockBtn = this.container.querySelector('#header-lock-btn');
    if (lockBtn) {
      lockBtn.onclick = async () => {
        lockBtn.disabled = true;
        lockBtn.setAttribute('aria-busy', 'true');
        await store.lock();
      };
    }
  }
}
export default Header;
