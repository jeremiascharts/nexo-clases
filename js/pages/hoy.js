/** NEXO Page - Today's real academic agenda. */

import { store } from '../store/store.js';
import { toLocalDateKey } from '../utils/engine.js';
import { hasClassNotes, reconcileClassOccurrences, resolveClassProfessor, scheduleForDate } from '../utils/schedule.js';
import { escapeHtml } from '../utils/escape-html.js';

function agendaRow({ title, meta, badge, action = 'Abrir', current = false, onClick }) {
  return `<article class="today-row ${current ? 'today-row-current' : ''}">
    <span class="today-time">${escapeHtml(badge)}</span>
    <span class="today-copy"><strong>${escapeHtml(title)}</strong><span class="caption-meta">${escapeHtml(meta)}</span></span>
    ${current ? '<span class="today-now">Ahora</span>' : ''}
    <button type="button" class="btn btn-primary btn-small today-action" onclick="${onClick}">${escapeHtml(action)}</button>
  </article>`;
}

export function render() {
  const state = store.getState();
  const today = toLocalDateKey();
  const materiaById = new Map(state.materias.map(materia => [materia.id, materia]));
  const actualClasses = state.clases.filter(clase => clase.date === today);
  const scheduledClasses = scheduleForDate(state.schedule, today, state.semester, state.materias);
  const classes = reconcileClassOccurrences(actualClasses, scheduledClasses).sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
  const tasks = state.tareas.filter(task => !task.completed && task.date === today && task.type !== 'evaluacion');
  const evaluations = state.evaluations.filter(item => item.date === today);
  const reviews = state.conceptos.filter(concept => concept.nextReviewDate && concept.nextReviewDate <= today);
  const total = classes.length + tasks.length + evaluations.length + reviews.length;
  const now = new Date();
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

  const agenda = [
    ...classes.map(clase => {
      const scheduled = clase.isScheduled;
      const materia = materiaById.get(clase.materiaId) || {};
      const notesStarted = hasClassNotes(clase.content);
      const professor = resolveClassProfessor(clase, materia) || 'Docente no registrado';
      const current = Boolean(clase.startTime && clase.endTime && currentTime >= clase.startTime && currentTime < clase.endTime);
      return agendaRow({
        title: materia.nombre || clase.title,
        meta: `Prof. ${professor}${scheduled ? ' · Programada' : notesStarted ? ' · Con apuntes' : ''}`,
        badge: clase.startTime || 'Clase',
        action: notesStarted ? 'Continuar apuntes' : 'Tomar apuntes',
        current,
        onClick: scheduled
          ? `store.openScheduledClass('${clase.scheduleId}','${today}')`
          : `store.openClass('${clase.id}')`
      });
    }),
    ...evaluations.map(evaluation => agendaRow({
      title: evaluation.name,
      meta: `${materiaById.get(evaluation.materiaId)?.nombre || 'General'} · ${evaluation.type || 'Evaluación'} · ${Number(evaluation.weight || 0)} %`,
      badge: 'Evaluación',
      onClick: `store.setActiveMateria('${evaluation.materiaId}');store.setPage('evaluaciones')`
    })),
    ...tasks.map(task => agendaRow({ title: task.title, meta: `${materiaById.get(task.materia)?.nombre || 'General'} · Prioridad ${task.priority || 'media'}`, badge: 'Tarea', action: 'Abrir', onClick: "store.setPage('tareas')" })),
    ...reviews.map(concept => agendaRow({ title: concept.nombre, meta: materiaById.get(concept.materia)?.nombre || 'General', badge: 'Revisión', action: 'Revisar', onClick: "store.setPage('notas')" }))
  ].join('');

  const summary = total ? `${total} ${total === 1 ? 'evento académico' : 'eventos académicos'} para hoy` : 'El día está despejado';
  const scheduleMissing = !state.schedule.length;

  return `<div class="page-shell today-page">
    <header class="page-heading"><span class="label-caps">Hoy</span><h1 class="display-lg">${new Date().toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })}</h1><p class="body-standard">${summary}</p></header>
    <section aria-labelledby="today-agenda-title"><span class="label-caps section-label" id="today-agenda-title">Agenda académica</span><div class="surface-card today-list">
      ${agenda || `<div class="empty-inline today-empty"><strong>Nada exige tu atención hoy</strong><p class="caption-meta">${scheduleMissing ? 'Tu horario aún no está cargado. Configúralo una sola vez para que las clases aparezcan automáticamente.' : 'Puedes avanzar con calma o consultar Estado Actual para elegir el mejor siguiente paso.'}</p><button type="button" class="btn btn-secondary" onclick="store.setPage('${scheduleMissing ? 'semestres' : 'estado-actual'}')">${scheduleMissing ? 'Configurar horario' : 'Ver próxima acción'}</button></div>`}
    </div></section>
    ${reviews.length ? `<p class="caption-meta today-note">Las revisiones vencidas aparecen aquí hasta que las consolides; Estado Actual solo prioriza la más relevante.</p>` : ''}
  </div>`;
}
