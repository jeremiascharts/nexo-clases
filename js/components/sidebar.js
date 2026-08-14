/**
   NEXO Sidebar Navigation Component (Desktop Layout)
 */

import { store } from '../store/store.js';
import { Icon } from './ui-elements.js';

export class Sidebar {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    this.storageKey = 'nexo_sidebar_expanded';
    this.expanded = this.readExpandedPreference();
    this.rendered = false;
    store.subscribe((state, change) => {
      if (change === 'navigation') this.updateActive(state);
    });
    this.render(store.getState());
  }

  readExpandedPreference() {
    const stored = localStorage.getItem(this.storageKey);
    if (stored) return stored === 'true';
    return window.matchMedia('(min-width: 1100px)').matches;
  }

  setExpanded(expanded) {
    this.expanded = expanded;
    localStorage.setItem(this.storageKey, String(expanded));
    this.applySidebarState();
  }

  applySidebarState() {
    this.container.classList.toggle('sidebar-expanded', this.expanded);
    this.container.classList.toggle('sidebar-compact', !this.expanded);
    const btn = this.container.querySelector('.sidebar-toggle');
    if (btn) {
      btn.setAttribute('aria-expanded', String(this.expanded));
      btn.setAttribute('aria-label', this.expanded ? 'Contraer menú lateral' : 'Expandir menú lateral');
    }
  }

  updateActive(state) {
    this.container.querySelectorAll('.nav-item').forEach(link => {
      const page = link.getAttribute('data-page');
      const isActive = state.activePage === page;
      link.classList.toggle('active', isActive);
      if (isActive) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
  }

  render(state) {
    if (this.rendered) { this.updateActive(state); return; }
    this.rendered = true;

    const navItems = [
      { id: 'estado-actual', label: 'Estado Actual', icon: 'spark' },
      { id: 'hoy', label: 'Hoy', icon: 'today' },
      { id: 'materias', label: 'Materias', icon: 'knowledge' },
      { id: 'semestres', label: 'Semestres', icon: 'semesters' },
      { id: 'clase', label: 'Clase', icon: 'class' },
      { id: 'notas', label: 'Conceptos', icon: 'notes' },
      { id: 'bitacora', label: 'Bitácora', icon: 'log' },
      { id: 'hilos', label: 'Hilos', icon: 'threads' },
      { id: 'calendario', label: 'Calendario', icon: 'calendar' },
      { id: 'tareas', label: 'Tareas', icon: 'tasks' },
      { id: 'configuracion', label: 'Configuración', icon: 'settings' }
    ];

    const navHtml = navItems.map(item => {
      const activeClass = state.activePage === item.id ? 'active' : '';
      return `
        <a href="#${item.id}" class="nav-item ${activeClass}" data-page="${item.id}" title="${item.label}" ${activeClass ? 'aria-current="page"' : ''}>
          ${Icon(item.icon)}
          <span class="nav-label">${item.label}</span>
        </a>
      `;
    }).join('');

    this.container.innerHTML = `
      <div class="sidebar-header">
        <button type="button" class="sidebar-toggle" aria-label="${this.expanded ? 'Contraer menú lateral' : 'Expandir menú lateral'}" aria-expanded="${this.expanded}">
          ${Icon('menu')}
        </button>
        <div class="sidebar-logo">
          <div class="logo-dot"></div>
          <span>NEXO</span>
        </div>
      </div>
      <nav class="sidebar-nav">
        ${navHtml}
      </nav>
      <div class="sidebar-footer">
        <p class="caption-meta">NEXO v1.0.0 · Local</p>
      </div>
    `;

    this.applySidebarState();

    this.container.querySelector('.sidebar-toggle')?.addEventListener('click', () => {
      this.setExpanded(!this.expanded);
    });

    this.container.querySelectorAll('.nav-item').forEach(link => {
      link.onclick = (e) => {
        e.preventDefault();
        const page = link.getAttribute('data-page');
        if (page === 'clase') store.setActiveClase('');
        store.setPage(page);
      };
    });
  }
}
export default Sidebar;

