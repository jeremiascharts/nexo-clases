/** NEXO Page - Contextual seven-day calendar from real recurring data. */

import { store } from '../store/store.js';
import { toLocalDateKey } from '../utils/engine.js';
import { reconcileClassOccurrences, scheduleForDate, weekDateKeys, WEEKDAYS } from '../utils/schedule.js';
import { escapeHtml } from '../utils/escape-html.js';

export function render() {
  const state = store.getState();
  const today = toLocalDateKey();
  const materiaById = new Map(state.materias.map(item => [item.id, item.nombre]));
  const days = weekDateKeys(new Date(), 7);

  const dayHtml = days.map(dateKey => {
    const actual = state.clases.filter(item => item.date === dateKey);
    const scheduled = scheduleForDate(state.schedule, dateKey, state.semester, state.materias);
    const evaluations = state.evaluations.filter(item => item.date === dateKey);
    const tasks = state.tareas.filter(item => !item.completed && item.date === dateKey && item.type !== 'evaluacion');
    const classEvents = reconcileClassOccurrences(actual, scheduled).sort((a, b) => (a.startTime || '').localeCompare(b.startTime || '')).map(item => {
      const handler = item.isScheduled
        ? `store.openScheduledClass('${item.scheduleId}','${dateKey}')`
        : `store.openClass('${item.id}')`;
      return `<button type="button" class="calendar-event" onclick="${handler}"><strong>${escapeHtml(item.startTime || 'Clase')}</strong><span>${escapeHtml(materiaById.get(item.materiaId) || item.title)}</span></button>`;
    });
    const evaluationEvents = evaluations.map(item => `<button type="button" class="calendar-event calendar-event-evaluation" onclick="store.setActiveMateria('${item.materiaId}');store.setPage('evaluaciones')"><strong>Evaluación</strong><span>${escapeHtml(item.name)}</span></button>`);
    const taskEvents = tasks.map(item => `<button type="button" class="calendar-event calendar-event-task" onclick="store.setPage('tareas')"><strong>Tarea</strong><span>${escapeHtml(item.title)}</span></button>`);
    const events = [...classEvents, ...evaluationEvents, ...taskEvents];
    const date = new Date(`${dateKey}T12:00:00`);
    const weekday = WEEKDAYS[(date.getDay() || 7) - 1];
    return `<section class="calendar-day ${dateKey === today ? 'calendar-day-active' : ''}" aria-label="${weekday.label} ${date.getDate()}"><span class="label-caps ${dateKey === today ? 'calendar-today' : ''}">${weekday.short} ${date.getDate()}</span>${events.join('') || `<p class="caption-meta calendar-empty">Sin eventos</p>`}</section>`;
  }).join('');

  return `<div class="page-shell page-shell-workspace">
    <header class="page-header"><div><span class="label-caps">Hoy + próximos siete días</span><h1 class="display-lg">Calendario</h1></div>${state.schedule.length ? '' : `<button type="button" class="btn btn-primary" onclick="store.setPage('semestres')">Configurar horario</button>`}</header>
    <div class="glass-panel calendar-scroll"><div class="calendar-week">${dayHtml}</div></div>
    <p class="caption-meta">Las clases recurrentes se calculan desde el horario semanal. Solo se crea una clase en Firestore cuando la abres para tomar apuntes.</p>
  </div>`;
}
