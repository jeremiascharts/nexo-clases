/**
   NEXO Quick Capture
   One short input that reuses existing academic models and context.
 */

import { store } from '../store/store.js';
import { calculateNextReview, toLocalDateKey } from '../utils/engine.js';
import { escapeHtml } from '../utils/escape-html.js';

const captureTypes = [
  { id: 'tarea', label: 'Tarea', placeholder: '¿Qué necesitas hacer?' },
  { id: 'concepto', label: 'Concepto', placeholder: 'Nombre del concepto' },
  { id: 'hilo', label: 'Duda', placeholder: '¿Qué queda por resolver?' },
  { id: 'nota', label: 'Nota', placeholder: 'Escribe una nota breve' },
  { id: 'clase', label: 'Clase', placeholder: 'Título de la clase' },
  { id: 'idea', label: 'Idea', placeholder: 'Captura la idea antes de perderla' }
];

export class QuickCapture {
  constructor(mountId) {
    this.container = document.getElementById(mountId);
    this.activeType = 'tarea';
    this.previousFocus = null;
    this.closeTimer = null;
    this.render();
    this.bind();
    window.addEventListener('nexo:quick-capture', event => this.open(event.detail?.type));
  }

  render() {
    this.container.innerHTML = `
      <button type="button" class="quick-capture-trigger glass-elevated" id="quick-capture-trigger" aria-label="Abrir captura rápida" aria-keyshortcuts="Control+Shift+K Meta+Shift+K">
        <span class="quick-capture-plus" aria-hidden="true">+</span>
        <span class="quick-capture-trigger-label">Capturar</span>
      </button>
      <div class="quick-capture-overlay" id="quick-capture-overlay" hidden>
        <section class="quick-capture-sheet glass-elevated" role="dialog" aria-modal="true" aria-labelledby="quick-capture-title">
          <div class="bottom-sheet-drag-handle" aria-hidden="true"></div>
          <header class="quick-capture-header">
            <div>
              <span class="label-caps">Captura rápida</span>
              <h2 class="title-2" id="quick-capture-title">Guárdalo antes de perder el hilo</h2>
            </div>
            <button type="button" class="btn btn-icon btn-ghost" id="quick-capture-close" aria-label="Cerrar captura rápida">✕</button>
          </header>
          <div class="quick-capture-types" role="group" aria-label="Tipo de captura">
            ${captureTypes.map(type => `<button type="button" class="quick-capture-type" data-capture-type="${type.id}" aria-pressed="false">${type.label}</button>`).join('')}
          </div>
          <form id="quick-capture-form" class="quick-capture-form">
            <label class="sr-only" for="quick-capture-input">Contenido de la captura</label>
            <input id="quick-capture-input" class="quick-capture-input" autocomplete="off" maxlength="180" required>
            <div id="quick-capture-materia-wrap" class="quick-capture-materia-wrap" hidden>
              <label class="form-label" for="quick-capture-materia">Materia</label>
              <select id="quick-capture-materia" class="select-field"></select>
            </div>
            <div class="quick-capture-footer">
              <span class="quick-capture-context" id="quick-capture-context"></span>
              <button type="submit" class="btn btn-primary" id="quick-capture-save">Guardar</button>
            </div>
            <p class="quick-capture-status caption-meta" id="quick-capture-status" role="status" aria-live="polite">Pulsa Enter para guardar</p>
          </form>
        </section>
      </div>
    `;
  }

  bind() {
    this.trigger = this.container.querySelector('#quick-capture-trigger');
    this.overlay = this.container.querySelector('#quick-capture-overlay');
    this.sheet = this.container.querySelector('.quick-capture-sheet');
    this.input = this.container.querySelector('#quick-capture-input');
    this.status = this.container.querySelector('#quick-capture-status');
    this.materiaWrap = this.container.querySelector('#quick-capture-materia-wrap');
    this.materiaSelect = this.container.querySelector('#quick-capture-materia');

    this.trigger.onclick = () => this.open();
    this.container.querySelector('#quick-capture-close').onclick = () => this.close();
    this.container.querySelector('#quick-capture-form').onsubmit = event => {
      event.preventDefault();
      this.save();
    };
    this.input.onkeydown = event => {
      if (event.key === 'Enter' && !event.isComposing) {
        event.preventDefault();
        this.save();
      }
    };
    this.container.querySelectorAll('[data-capture-type]').forEach(button => {
      button.onclick = () => this.setType(button.dataset.captureType);
    });
    this.overlay.onclick = event => {
      if (event.target === this.overlay) this.close();
    };
    this.sheet.onkeydown = event => this.handleKeydown(event);
  }

  getContext() {
    const state = store.getState();
    const inAcademicContext = state.activePage === 'clase';
    const materia = inAcademicContext ? state.materias.find(m => m.id === state.activeMateriaId) : null;
    const clase = inAcademicContext ? state.clases.find(c => c.id === state.activeClaseId) : null;
    return {
      materiaId: materia?.id || '',
      materiaName: materia?.nombre || '',
      claseId: clase?.id || '',
      claseName: clase?.title || ''
    };
  }

  open(type = 'tarea') {
    const state = store.getState();
    if (!state.isAuthenticated) return;
    clearTimeout(this.closeTimer);
    this.previousFocus = document.activeElement;
    this.context = this.getContext();
    this.overlay.hidden = false;
    requestAnimationFrame(() => this.overlay.classList.add('active'));
    this.input.value = '';
    this.status.textContent = 'Pulsa Enter para guardar';
    this.setType(captureTypes.some(item => item.id === type) ? type : 'tarea');
    this.input.focus();
  }

  close() {
    if (this.overlay.hidden) return;
    clearTimeout(this.closeTimer);
    this.overlay.classList.remove('active');
    this.closeTimer = setTimeout(() => {
      this.overlay.hidden = true;
      this.previousFocus?.focus?.();
    }, 220);
  }

  setType(type) {
    this.activeType = type;
    const definition = captureTypes.find(item => item.id === type);
    this.container.querySelectorAll('[data-capture-type]').forEach(button => {
      const selected = button.dataset.captureType === type;
      button.classList.toggle('active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
    this.input.placeholder = definition.placeholder;
    this.configureContext();
    this.input.focus();
  }

  configureContext() {
    const state = store.getState();
    const contextLabel = this.context.claseName
      ? `${this.context.materiaName} · ${this.context.claseName}`
      : this.context.materiaName || 'Contexto general';
    const contextElement = this.container.querySelector('#quick-capture-context');
    contextElement.textContent = contextLabel;
    contextElement.dataset.materiaId = this.context.materiaId;
    contextElement.dataset.claseId = this.context.claseId;

    const needsMateria = this.activeType === 'clase' && !this.context.materiaId;
    const duplicatesOpenClass = this.activeType === 'clase' && Boolean(this.context.claseId);
    this.materiaWrap.hidden = !needsMateria;
    if (duplicatesOpenClass) {
      this.container.querySelector('#quick-capture-save').disabled = true;
      this.status.textContent = 'Esta clase ya está abierta; usa sus apuntes directamente';
    } else if (needsMateria) {
      this.materiaSelect.innerHTML = state.materias.map(m => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nombre)}</option>`).join('');
      this.container.querySelector('#quick-capture-save').disabled = state.materias.length === 0;
      if (state.materias.length === 0) this.status.textContent = 'Crea una materia antes de registrar una clase';
    } else {
      this.container.querySelector('#quick-capture-save').disabled = false;
      this.status.textContent = 'Pulsa Enter para guardar';
    }
  }

  save() {
    const text = this.input.value.trim();
    if (!text) {
      this.status.textContent = 'Escribe algo breve para guardar';
      this.input.focus();
      return;
    }

    const state = store.getState();
    const materiaId = this.context.materiaId || (this.activeType === 'clase' ? this.materiaSelect.value : '');
    const claseId = this.context.claseId || '';
    const today = toLocalDateKey();

    if (this.activeType === 'tarea') {
      store.saveTarea({ title: text, materia: materiaId, priority: 'media', date: today, completed: false });
    } else if (this.activeType === 'concepto') {
      store.saveConcepto({ nombre: text, explicacion: '', materia: materiaId, clase: claseId, estado: 'descubierto', tags: [], observaciones: '', nextReviewDate: calculateNextReview('descubierto') });
    } else if (this.activeType === 'hilo') {
      store.saveHilo({ title: text, reason: 'Capturado rápidamente para continuar después.', materiaId, claseId, status: 'abierto', priority: 'media' });
    } else if (this.activeType === 'clase') {
      if (!materiaId || claseId) return;
      store.saveClase({ materiaId, title: text, professor: '', date: today, content: '<p>Comienza a escribir apuntes de esta sesión...</p>', observations: '' });
    } else {
      store.saveCaptureLog(this.activeType, text, materiaId, claseId);
    }

    const label = captureTypes.find(item => item.id === this.activeType)?.label || 'Captura';
    this.status.textContent = `${label} guardada`;
    this.input.value = '';
    this.closeTimer = setTimeout(() => this.close(), 420);
  }

  handleKeydown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'Tab') return;
    const focusable = [...this.sheet.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled])')].filter(element => !element.closest('[hidden]'));
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }
}

export default QuickCapture;
