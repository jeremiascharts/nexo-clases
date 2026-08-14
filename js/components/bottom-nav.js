/**
   NEXO Bottom Navigation Component (Mobile Layout)
 */

import { store } from '../store/store.js';
import { Icon } from './ui-elements.js';

export class BottomNav {
  constructor(containerId) {
    this.container = document.getElementById(containerId);
    store.subscribe((state, change) => {
      if (change === 'navigation') this.render(state);
    });
    this.render(store.getState());
  }

  render(state) {
    const bottomItems = [
      { id: 'estado-actual', label: 'Estado', icon: 'spark' },
      { id: 'hoy', label: 'Hoy', icon: 'today' },
      { id: 'calendario', label: 'Calendario', icon: 'calendar' },
      { id: 'materias', label: 'Materias', icon: 'knowledge' },
      { id: 'configuracion', label: 'Ajustes', icon: 'settings' }
    ];

    const itemsHtml = bottomItems.map(item => {
      const activeClass = state.activePage === item.id ? 'active' : '';
      return `
        <a href="#${item.id}" class="bottom-nav-item ${activeClass}" data-page="${item.id}" ${activeClass ? 'aria-current="page"' : ''}>
          ${Icon(item.icon)}
          <span class="bottom-nav-label">${item.label}</span>
        </a>
      `;
    }).join('');

    this.container.innerHTML = itemsHtml;

    // Hook click listeners
    this.container.querySelectorAll('.bottom-nav-item').forEach(link => {
      link.onclick = (e) => {
        e.preventDefault();
        const page = link.getAttribute('data-page');
        store.setPage(page);
      };
    });
  }
}
export default BottomNav;
