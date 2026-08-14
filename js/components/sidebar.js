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
    store.subscribe((state, change) => {
      if (change === 'navigation') this.render(state);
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
    this.render(store.getState());
  }

  render(state) {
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

    const sidebarState = this.expanded ? 'sidebar-expanded' : 'sidebar-compact';
    this.container.classList.toggle('sidebar-expanded', this.expanded);
    this.container.classList.toggle('sidebar-compact', !this.expanded);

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
      <nav class="sidebar-nav ${sidebarState}">
        ${navHtml}
      </nav>
      <div class="sidebar-footer">
        <p class="caption-meta">NEXO v1.0.0 · Local</p>
      </div>
    `;

    this.container.querySelector('.sidebar-toggle')?.addEventListener('click', () => {
      this.setExpanded(!this.expanded);
    });

    // Hook click listeners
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
