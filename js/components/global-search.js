/**
   NEXO Global Search and lightweight Command Palette
 */

import { store } from '../store/store.js';
import { escapeHtml } from '../utils/escape-html.js';

const normalize = value => String(value || '').toLocaleLowerCase('es');

export class GlobalSearch {
  constructor(mountId) {
    this.container = document.getElementById(mountId);
    this.results = [];
    this.activeIndex = 0;
    this.previousFocus = null;
    this.isOpen = false;

    store.subscribe((state, change) => {
      if (change !== 'search') return;
      if (state.searchOpen) this.show(state);
      else this.hide();
    });
  }

  show(state) {
    if (this.isOpen) return;
    this.isOpen = true;
    this.previousFocus = document.activeElement;
    this.container.style.display = 'flex';
    this.render();
    this.state = state;
    this.input = this.container.querySelector('#global-search-input');
    this.resultsContainer = this.container.querySelector('#global-search-results');
    this.modal = this.container.querySelector('.search-modal');
    this.input.addEventListener('input', () => this.search(this.input.value));
    this.modal.addEventListener('keydown', event => this.handleKeydown(event));
    this.container.querySelector('#global-search-close').onclick = () => store.setSearchOpen(false);
    this.container.querySelector('.search-overlay-backdrop').onclick = event => {
      if (event.target === event.currentTarget) store.setSearchOpen(false);
    };
    this.search('');
    this.input.focus();
  }

  hide() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.container.style.display = 'none';
    this.container.innerHTML = '';
    this.previousFocus?.focus?.();
  }

  commandItems() {
    const capture = (type, label) => ({
      group: 'Acciones',
      type: 'Acción',
      title: label,
      description: 'Captura rápida',
      search: `${label} capturar nuevo nueva`,
      run: () => {
        store.setSearchOpen(false);
        window.dispatchEvent(new CustomEvent('nexo:quick-capture', { detail: { type } }));
      }
    });
    return [
      capture('tarea', 'Crear tarea'),
      capture('concepto', 'Crear concepto'),
      capture('hilo', 'Abrir duda'),
      capture('nota', 'Crear nota'),
      capture('clase', 'Nueva clase'),
      capture('idea', 'Capturar idea'),
      {
        group: 'Acciones', type: 'Acción', title: 'Ver hilos abiertos',
        description: 'Continuar lo inconcluso', search: 'ver hilos abiertos dudas',
        run: () => { store.setSearchOpen(false); store.setPage('hilos'); }
      }
    ];
  }

  dataItems(state) {
    const materiaById = new Map(state.materias.map(materia => [materia.id, materia]));
    const items = [];
    state.materias.forEach(materia => items.push({
      group: 'Materias', type: 'Materia', title: materia.nombre,
      description: materia.description || 'Abrir materia', materiaId: materia.id,
      search: `${materia.nombre} ${materia.description || ''}`,
      run: () => { store.setSearchOpen(false); store.openClassList(materia.id); }
    }));
    state.clases.forEach(clase => items.push({
      group: 'Clases', type: 'Clase', title: clase.title,
      description: materiaById.get(clase.materiaId)?.nombre || clase.observations || 'Abrir clase', materiaId: clase.materiaId,
      search: `${clase.title} ${clase.content || ''} ${clase.observations || ''}`,
      run: () => { store.setSearchOpen(false); store.openClass(clase.id); }
    }));
    state.conceptos.forEach(concepto => items.push({
      group: 'Conceptos', type: 'Concepto', title: concepto.nombre,
      description: concepto.explicacion || 'Abrir conceptos', materiaId: concepto.materia,
      tags: concepto.tags || [], search: `${concepto.nombre} ${concepto.explicacion || ''} ${concepto.observaciones || ''}`,
      run: () => { if (concepto.materia) store.setActiveMateria(concepto.materia); store.setSearchOpen(false); store.setPage('notas'); }
    }));
    state.hilos.forEach(hilo => items.push({
      group: 'Hilos', type: 'Hilo', title: hilo.title,
      description: hilo.reason || 'Abrir hilo', materiaId: hilo.materiaId,
      search: `${hilo.title} ${hilo.reason || ''}`,
      run: () => { if (hilo.materiaId) store.setActiveMateria(hilo.materiaId); store.setSearchOpen(false); store.setPage('hilos'); }
    }));
    state.tareas.forEach(tarea => items.push({
      group: 'Tareas', type: 'Tarea', title: tarea.title,
      description: tarea.date ? `Para ${tarea.date}` : 'Abrir tareas', materiaId: tarea.materia,
      search: tarea.title,
      run: () => { if (tarea.materia) store.setActiveMateria(tarea.materia); store.setSearchOpen(false); store.setPage('tareas'); }
    }));
    state.bitacora.filter(log => log.type === 'nota' || log.type === 'idea').forEach(log => items.push({
      group: 'Notas rápidas', type: log.type === 'idea' ? 'Idea' : 'Nota',
      title: String(log.activity || '').replace(/^(Idea|Nota):\s*/, ''),
      description: 'Bitácora', materiaId: log.materiaId, search: log.activity,
      run: () => { store.setSearchOpen(false); store.setPage('bitacora'); }
    }));
    return items;
  }

  parseQuery(rawQuery) {
    const query = normalize(rawQuery).trim();
    const materiaMatch = query.match(/(?:^|\s)materia:([^#]+?)(?=\s+#|$)/);
    const tagMatch = query.match(/(?:^|\s)(?:tag:|#)([^\s]+)/);
    return {
      text: query.replace(/(?:^|\s)materia:[^#]+?(?=\s+#|$)/, ' ').replace(/(?:^|\s)(?:tag:|#)[^\s]+/, ' ').trim(),
      materia: normalize(materiaMatch?.[1]).trim(),
      tag: normalize(tagMatch?.[1]).trim()
    };
  }

  search(rawQuery) {
    const { text, materia, tag } = this.parseQuery(rawQuery);
    const materiaById = new Map(this.state.materias.map(item => [item.id, normalize(item.nombre)]));
    const commands = this.commandItems();
    const data = this.dataItems(this.state);
    const source = text || materia || tag ? [...commands, ...data] : commands;
    this.results = source.filter(item => {
      if (materia && !materiaById.get(item.materiaId)?.includes(materia) && !(item.group === 'Materias' && normalize(item.title).includes(materia))) return false;
      if (tag && !(item.tags || []).some(itemTag => normalize(itemTag).includes(tag))) return false;
      return !text || normalize(`${item.title} ${item.description} ${item.search}`).includes(text);
    }).slice(0, 30);
    this.activeIndex = 0;
    this.renderResults();
  }

  renderResults() {
    if (!this.results.length) {
      this.resultsContainer.innerHTML = '<p class="caption-meta search-empty">No encontré coincidencias. Prueba una palabra más breve.</p>';
      this.input.removeAttribute('aria-activedescendant');
      return;
    }
    let currentGroup = '';
    this.resultsContainer.innerHTML = this.results.map((result, index) => {
      const group = result.group !== currentGroup ? `<p class="search-result-group label-caps">${escapeHtml(result.group)}</p>` : '';
      currentGroup = result.group;
      return `${group}<button type="button" class="search-result-item${index === this.activeIndex ? ' active' : ''}" id="search-result-${index}" role="option" aria-selected="${index === this.activeIndex}" data-index="${index}">
        <span class="search-result-heading"><strong>${escapeHtml(result.title)}</strong><span class="search-result-type">${escapeHtml(result.type)}</span></span>
        <span class="caption-meta search-result-description">${escapeHtml(result.description || 'Abrir')}</span>
      </button>`;
    }).join('');
    this.input.setAttribute('aria-activedescendant', `search-result-${this.activeIndex}`);
    this.resultsContainer.querySelectorAll('[data-index]').forEach(button => {
      button.onpointermove = () => this.setActive(Number(button.dataset.index), false);
      button.onclick = () => this.run(Number(button.dataset.index));
    });
  }

  setActive(index, scroll = true) {
    if (!this.results.length) return;
    this.activeIndex = (index + this.results.length) % this.results.length;
    this.resultsContainer.querySelectorAll('[data-index]').forEach((button, buttonIndex) => {
      const active = buttonIndex === this.activeIndex;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });
    const activeElement = this.resultsContainer.querySelector(`[data-index="${this.activeIndex}"]`);
    this.input.setAttribute('aria-activedescendant', activeElement.id);
    if (scroll) activeElement.scrollIntoView({ block: 'nearest' });
  }

  run(index = this.activeIndex) {
    this.results[index]?.run();
  }

  handleKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      store.setSearchOpen(false);
    } else if (event.key === 'ArrowDown') {
      event.preventDefault();
      this.setActive(this.activeIndex + 1);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.setActive(this.activeIndex - 1);
    } else if (event.key === 'Enter' && document.activeElement === this.input) {
      event.preventDefault();
      this.run();
    } else if (event.key === 'Tab') {
      const focusable = [this.input, this.container.querySelector('#global-search-close')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault(); last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus();
      }
    }
  }

  render() {
    this.container.innerHTML = `
      <div class="search-overlay-backdrop">
        <div class="search-modal glass-elevated" role="dialog" aria-modal="true" aria-label="Búsqueda global y acciones rápidas">
          <div class="search-field-row">
            <span class="search-field-icon" aria-hidden="true"></span>
            <input type="search" id="global-search-input" role="combobox" aria-expanded="true" aria-controls="global-search-results" aria-autocomplete="list" aria-label="Buscar o ejecutar una acción" placeholder="Buscar o ejecutar una acción…" autocomplete="off">
            <button type="button" class="btn btn-ghost search-close" id="global-search-close" aria-label="Cerrar búsqueda">Esc</button>
          </div>
          <div id="global-search-results" class="search-results" role="listbox" aria-label="Resultados"></div>
          <p class="search-hint caption-meta"><span>↑↓ Navegar</span><span>↵ Abrir</span><span>#tag · materia:</span></p>
        </div>
      </div>`;
  }
}

export default GlobalSearch;
