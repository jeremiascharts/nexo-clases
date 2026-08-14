/** NEXO Page - one explicit class context per note-taking session. */

import { store } from '../store/store.js';
import { Input, showDialog } from '../components/ui-elements.js';
import { Editor } from '../components/editor.js';
import { toLocalDateKey } from '../utils/engine.js';
import { escapeHtml } from '../utils/escape-html.js';
import { EMPTY_CLASS_CONTENT, hasClassNotes, resolveClassProfessor } from '../utils/schedule.js';
import { openConceptForm } from './notas.js';

function formattedDate(dateKey) {
  const date = new Date(`${dateKey}T12:00:00`);
  return Number.isNaN(date.getTime()) ? dateKey : date.toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' });
}

function classStatus(clase) {
  if (hasClassNotes(clase.content)) return 'Con apuntes';
  const now = new Date();
  const today = toLocalDateKey(now);
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (clase.date < today || (clase.date === today && clase.endTime && clase.endTime <= currentTime)) return 'Finalizada';
  return 'Programada';
}

function renderClassList(classes, materia) {
  if (!classes.length) return '<p class="caption-meta class-empty">Aún no hay clases para esta asignatura.</p>';
  const groups = new Map();
  classes
    .slice()
    .sort((a, b) => `${b.date || ''}${b.startTime || ''}`.localeCompare(`${a.date || ''}${a.startTime || ''}`))
    .forEach(clase => {
      if (!groups.has(clase.date)) groups.set(clase.date, []);
      groups.get(clase.date).push(clase);
    });

  return [...groups.entries()].map(([date, items]) => `
    <section class="class-date-group" aria-labelledby="class-date-${escapeHtml(date)}">
      <h2 class="label-caps class-date-heading" id="class-date-${escapeHtml(date)}">${escapeHtml(formattedDate(date))}</h2>
      <div class="class-session-list">
        ${items.map(clase => {
          const professor = resolveClassProfessor(clase, materia) || 'Docente no registrado';
          const status = classStatus(clase);
          const action = hasClassNotes(clase.content) ? 'Continuar apuntes' : 'Tomar apuntes';
          const time = clase.startTime ? `${clase.startTime}${clase.endTime ? `–${clase.endTime}` : ''}` : 'Sin horario';
          return `<article class="class-session-row">
            <div class="class-session-row-copy">
              <div class="class-session-row-heading"><strong>${escapeHtml(clase.title || materia.nombre)}</strong><span class="class-status class-status-${status.toLowerCase().replace(' ', '-')}">${status}</span></div>
              <span class="caption-meta">${escapeHtml(time)} · Prof. ${escapeHtml(professor)}</span>
            </div>
            <button type="button" class="btn btn-primary btn-small" onclick="store.openClass('${escapeHtml(clase.id)}')">${action}</button>
          </article>`;
        }).join('')}
      </div>
    </section>`).join('');
}

export function render() {
  const state = store.getState();
  const materia = state.materias.find(item => item.id === state.activeMateriaId);
  if (!materia) {
    return `<div class="page-shell empty-state page-empty"><span class="empty-state-mark" aria-hidden="true"></span><h2 class="title-2">Selecciona una materia</h2><p class="body-standard">Abre una asignatura para elegir la clase exacta antes de tomar apuntes.</p><button type="button" class="btn btn-primary" onclick="store.setPage('materias')">Ir a Materias</button></div>`;
  }

  const classes = state.clases.filter(clase => clase.materiaId === materia.id);
  const activeClass = classes.find(clase => clase.id === state.activeClaseId);

  window.openNewClassForm = () => {
    const content = `<div class="dialog-form">
      ${Input({ label: 'Título de la clase', id: 'form-clase-title', placeholder: 'Ej. Introducción', required: true })}
      ${Input({ label: 'Profesor / docente (opcional)', id: 'form-clase-professor', placeholder: materia.professor ? `Por defecto: ${materia.professor}` : 'Nombre del docente' })}
      ${Input({ label: 'Fecha', type: 'date', id: 'form-clase-date', value: toLocalDateKey() })}
      <div class="class-time-fields">${Input({ label: 'Inicio (opcional)', type: 'time', id: 'form-clase-start' })}${Input({ label: 'Término (opcional)', type: 'time', id: 'form-clase-end' })}</div>
    </div>`;
    showDialog({
      title: 'Registrar clase', content, confirmText: 'Crear clase',
      onConfirm: () => {
        const title = document.getElementById('form-clase-title').value.trim();
        if (!title) {
          store.addToast('El título es obligatorio', 'danger');
          return false;
        }
        const created = store.saveClase({
          materiaId: materia.id,
          title,
          professor: document.getElementById('form-clase-professor').value.trim(),
          date: document.getElementById('form-clase-date').value,
          startTime: document.getElementById('form-clase-start').value,
          endTime: document.getElementById('form-clase-end').value,
          content: EMPTY_CLASS_CONTENT,
          observations: ''
        });
        store.addToast(created.title === title ? 'Clase lista para tomar apuntes' : 'La clase de ese bloque ya existía', 'success');
        store.openClass(created.id);
        return true;
      }
    });
  };

  if (!activeClass) {
    return `<div class="page-shell page-shell-workspace class-browser">
      <header class="page-header class-browser-header"><div><button type="button" class="context-back" onclick="store.setPage('materias')">← Materias</button><span class="label-caps">Clases de la asignatura</span><h1 class="display-lg">${escapeHtml(materia.nombre)}</h1>${materia.professor ? `<p class="body-standard">Prof. ${escapeHtml(materia.professor)}</p>` : ''}</div><button type="button" class="btn btn-primary" onclick="openNewClassForm()">Registrar clase</button></header>
      <div class="class-group-list">${renderClassList(classes, materia)}</div>
    </div>`;
  }

  const classId = activeClass.id;
  const professor = resolveClassProfessor(activeClass, materia) || 'Docente no registrado';
  const time = activeClass.startTime ? `${activeClass.startTime}${activeClass.endTime ? `–${activeClass.endTime}` : ''}` : '';

  window.editActiveClassProfessor = () => {
    showDialog({
      title: 'Docente de esta clase',
      content: `<div class="dialog-form">${Input({ label: 'Profesor / docente', id: 'form-class-professor-edit', value: activeClass.professor || '', placeholder: materia.professor ? `Por defecto: ${materia.professor}` : 'Nombre del docente' })}<p class="caption-meta">Déjalo vacío para usar el docente actual de la materia.</p></div>`,
      confirmText: 'Guardar',
      onConfirm: () => {
        const latest = store.getState().clases.find(clase => clase.id === classId);
        if (!latest) return false;
        store.saveClase({ ...latest, professor: document.getElementById('form-class-professor-edit').value.trim() });
        store.setPage('clase');
        return true;
      }
    });
  };

  window.createConceptFromClass = () => {
    const selectedText = window.getSelection?.().toString().trim() || '';
    openConceptForm('', materia.id, classId, selectedText);
  };

  window.createThreadFromClass = () => {
    showDialog({
      title: 'Abrir hilo de continuidad',
      content: `<div class="dialog-form">${Input({ label: 'Título del hilo', id: 'form-hilo-title', placeholder: '¿Qué queda por resolver?' })}<div class="form-group"><label class="form-label" for="form-hilo-reason">Motivo</label><textarea id="form-hilo-reason" class="input-field"></textarea></div></div>`,
      confirmText: 'Abrir hilo',
      onConfirm: () => {
        const title = document.getElementById('form-hilo-title').value.trim();
        if (!title) return false;
        store.saveHilo({ title, reason: document.getElementById('form-hilo-reason').value.trim(), materiaId: materia.id, claseId: classId, status: 'abierto', priority: 'media' });
        store.addToast('Hilo abierto', 'success');
        return true;
      }
    });
  };

  requestAnimationFrame(() => {
    const observations = document.getElementById('clase-observations-area');
    let observationTimer;
    const saveObservations = () => {
      clearTimeout(observationTimer);
      if (observations) store.saveClassObservations(classId, observations.value.trim());
    };
    if (observations) observations.addEventListener('input', () => {
      clearTimeout(observationTimer);
      store.setSyncStatus(navigator.onLine ? 'saving' : 'offline');
      observationTimer = setTimeout(saveObservations, 700);
    });
    const leave = event => {
      if (event.type === 'nexo:before-class-change' && event.detail?.fromId !== classId) return;
      if (observationTimer) saveObservations();
      window.removeEventListener('nexo:before-class-change', leave);
      window.removeEventListener('nexo:before-navigation', leave);
      window.removeEventListener('nexo:before-render', leave);
    };
    window.addEventListener('nexo:before-class-change', leave);
    window.addEventListener('nexo:before-navigation', leave);
    window.addEventListener('nexo:before-render', leave);

    if (document.getElementById('class-editor-mount')) {
      new Editor({
        containerId: 'class-editor-mount',
        classId,
        initialContent: activeClass.content,
        onPending: () => store.setSyncStatus(navigator.onLine ? 'saving' : 'offline'),
        onSave: (openedClassId, html) => store.saveClassContent(openedClassId, html)
      });
    }
  });

  window.closeActiveClass = () => {
    const obsArea = document.getElementById('clase-observations-area');
    if (obsArea) {
      store.saveClassObservations(classId, obsArea.value.trim());
    }
    store.closeClase(classId);
    store.addToast('Clase cerrada y registrada en bitácora', 'success');
  };

  const classConcepts = state.conceptos.filter(c => c.clase === classId);
  const stateColorMap = {
    descubierto: 'indigo',
    comprendido: 'cyan',
    practicado: 'warning',
    aplicado: 'purple',
    dominado: 'success'
  };

  const conceptsSectionHtml = `
    <section class="class-concepts-section">
      <div class="class-concepts-header">
        <div>
          <span class="label-caps">Conocimiento de la sesión</span>
          <h2 class="title-2">Conceptos de esta clase (${classConcepts.length})</h2>
        </div>
        <button type="button" class="btn btn-secondary btn-small" onclick="createConceptFromClass()">+ Crear concepto</button>
      </div>
      ${classConcepts.length > 0 ? `
        <div class="class-concepts-grid">
          ${classConcepts.map(c => `
            <article class="class-concept-card surface-card card-state-${stateColorMap[c.estado] || 'accent'}">
              <div class="class-concept-top">
                <strong class="class-concept-name">${escapeHtml(c.nombre)}</strong>
                <span class="tag">${escapeHtml(c.estado.toUpperCase())}</span>
              </div>
              ${c.explicacion ? `<p class="class-concept-desc">${escapeHtml(c.explicacion)}</p>` : ''}
              ${c.observaciones ? `<small class="caption-meta">Evidencia: ${escapeHtml(c.observaciones)}</small>` : ''}
              <div class="class-concept-actions">
                <button type="button" class="btn btn-ghost btn-small" onclick="openConceptForm('${c.id}')">Editar</button>
              </div>
            </article>
          `).join('')}
        </div>
      ` : `
        <p class="caption-meta class-concepts-empty">No hay conceptos vinculados a esta clase aún. Pulsa "+ Crear concepto" para registrar términos clave.</p>
      `}
    </section>
  `;

  return `<div class="page-shell page-shell-workspace class-session-shell">
    <header class="class-session-context">
      <div class="class-session-identity"><span class="label-caps">${escapeHtml(classStatus(activeClass))}</span><h1 class="title-1">${escapeHtml(materia.nombre)}</h1>${activeClass.title && activeClass.title !== materia.nombre ? `<strong class="class-session-title">${escapeHtml(activeClass.title)}</strong>` : ''}<span class="body-standard">${escapeHtml(formattedDate(activeClass.date))}${time ? ` · ${escapeHtml(time)}` : ''}</span><span class="caption-meta">Prof. ${escapeHtml(professor)}</span></div>
      <div class="class-header-actions">
        <button type="button" class="btn btn-primary btn-small" onclick="closeActiveClass()">✓ Cerrar clase</button>
        <button type="button" class="btn btn-ghost btn-small" onclick="store.openClassList('${escapeHtml(materia.id)}')">Cambiar clase</button>
      </div>
    </header>
    <div id="class-editor-mount"></div>
    <div class="class-context-actions"><button type="button" class="btn btn-primary" onclick="closeActiveClass()">✓ Cerrar clase</button><button type="button" class="btn btn-secondary" onclick="createConceptFromClass()">Crear concepto</button><button type="button" class="btn btn-secondary" onclick="createThreadFromClass()">Abrir hilo</button><button type="button" class="btn btn-ghost" onclick="editActiveClassProfessor()">Cambiar docente</button></div>
    ${conceptsSectionHtml}
    <div class="field-stack class-observations"><label class="form-label" for="clase-observations-area">Observaciones de continuidad</label><textarea id="clase-observations-area" class="input-field" placeholder="Pendientes o enlaces para la próxima clase...">${escapeHtml(activeClass.observations || '')}</textarea></div>
    <div class="class-footer-actions"><button type="button" class="btn btn-primary" onclick="closeActiveClass()">✓ Cerrar clase</button><button type="button" class="btn btn-destructive" onclick="store.deleteClase('${escapeHtml(classId)}');store.openClassList('${escapeHtml(materia.id)}')">Eliminar esta clase</button></div>
  </div>`;
}
