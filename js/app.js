import { store } from './store/store.js';
import { Header } from './components/header.js';
import { Sidebar } from './components/sidebar.js';
import { BottomNav } from './components/bottom-nav.js';
import { AuthScreen } from './components/auth-screen.js';
import { GlobalSearch } from './components/global-search.js';
import { QuickCapture } from './components/quick-capture.js';

// Page templates use small inline handlers; keep their existing store bridge explicit.
window.store = store;

// Register Service Worker for PWA
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js?v=20')
      .then(reg => console.log('[PWA] Service Worker registered successfully', reg.scope))
      .catch(err => console.warn('[PWA] Service Worker registration failed', err));
  });
}

// App Orchestration Class
class App {
  constructor() {
    this.pageContainer = document.getElementById('page-container');
    this.toastContainer = document.getElementById('toast-container');
    this.renderVersion = 0;
    
    // Mount search container dynamically
    let searchMount = document.getElementById('search-mount');
    if (!searchMount) {
      searchMount = document.createElement('div');
      searchMount.id = 'search-mount';
      document.body.appendChild(searchMount);
    }

    let captureMount = document.getElementById('quick-capture-mount');
    if (!captureMount) {
      captureMount = document.createElement('div');
      captureMount.id = 'quick-capture-mount';
      document.body.appendChild(captureMount);
    }
    
    // Initialize Navigation & UI Panels
    this.header = new Header('header-mount');
    this.sidebar = new Sidebar('sidebar-mount');
    this.bottomNav = new BottomNav('bottom-nav-mount');
    this.authScreen = new AuthScreen('auth-screen-overlay');
    this.globalSearch = new GlobalSearch('search-mount');
    this.quickCapture = new QuickCapture('quick-capture-mount');
    
    // Search and capture stay close on the keyboard without sharing a shortcut.
    window.addEventListener('keydown', (e) => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k') return;
      if (!store.getState().isAuthenticated) return;
      if (e.shiftKey) {
        e.preventDefault();
        if (store.getState().searchOpen) store.setSearchOpen(false);
        window.dispatchEvent(new CustomEvent('nexo:quick-capture'));
        return;
      }
      e.preventDefault();
      store.setSearchOpen(!store.getState().searchOpen);
    });

    // Subscribe to state change
    store.subscribe((state, change) => {
      if (change === 'toast') {
        this.renderToasts(state.toastQueue);
        return;
      }
      if (change === 'search' || change === 'theme') return;
      this.render(state);
    });
    
    // Initial Render
    this.render(store.getState());
  }

  async render(state) {
    const version = ++this.renderVersion;
    this.renderToasts(state.toastQueue);

    // Academic modules never render before Firebase confirms authorization.
    if (!state.authReady || !state.isAuthenticated) {
      this.pageContainer.innerHTML = '';
      return;
    }
    
    // Route Rendering
    try {
      const pageModule = await import(`./pages/${state.activePage}.js`);
      if (version !== this.renderVersion) return;
      window.dispatchEvent(new CustomEvent('nexo:before-render'));
      this.pageContainer.innerHTML = pageModule.render();
    } catch (error) {
      if (version !== this.renderVersion) return;
      console.error(`Failed to load page: ${state.activePage}`, error);
      this.pageContainer.innerHTML = `
        <div class="error-state">
          <h2 class="title-2">Error de carga</h2>
          <p class="body-standard">No pudimos abrir la pantalla solicitada.</p>
        </div>
      `;
    }
  }

  renderToasts(toastQueue) {
    this.toastContainer.innerHTML = '';
    toastQueue.forEach(toast => {
      const toastEl = document.createElement('div');
      toastEl.className = `toast toast-${toast.type}`;
      toastEl.setAttribute('role', toast.type === 'danger' ? 'alert' : 'status');
      toastEl.innerHTML = toast.message;
      
      this.toastContainer.appendChild(toastEl);
    });
  }
}

// Boot App on DOM Load
document.addEventListener('DOMContentLoaded', () => {
  window.nexoApp = new App();
});
