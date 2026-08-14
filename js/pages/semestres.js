/** NEXO Page - Current semester and fast weekly schedule setup. */

import { store } from '../store/store.js';
import { escapeHtml } from '../utils/escape-html.js';
import { toLocalDateKey } from '../utils/engine.js';
import { academicSemesterStatus, scheduleOccurrences, SEMESTER_START, WEEKDAYS } from '../utils/schedule.js';

const dayOptions = value => WEEKDAYS.map(day =>
  `<option value="${day.value}" ${Number(value) === day.value ? 'selected' : ''}>${day.label}</option>`
).join('');

function scheduleRow(row = {}, materias = [], index = Date.now()) {
  const materia = materias.find(item => item.id === row.materiaId);
  return `<div class="schedule-setup-row" data-schedule-row>
    <div class="form-group schedule-subject-field">
      <label class="form-label" for="schedule-subject-${index}">Asignatura</label>
      <input class="input-field" id="schedule-subject-${index}" data-field="subject" list="semester-subjects" value="${escapeHtml(materia?.nombre || row.subjectName || '')}" autocomplete="off" placeholder="Nombre de la asignatura">
    </div>
    <div class="form-group">
      <label class="form-label" for="schedule-day-${index}">Día</label>
      <select class="select-field" id="schedule-day-${index}" data-field="day"><option value="">Elegir</option>${dayOptions(row.day)}</select>
    </div>
    <div class="form-group">
      <label class="form-label" for="schedule-start-${index}">Inicio</label>
      <input class="input-field" id="schedule-start-${index}" data-field="start" type="time" value="${escapeHtml(row.startTime || '')}">
    </div>
    <div class="form-group">
      <label class="form-label" for="schedule-end-${index}">Fin</label>
      <input class="input-field" id="schedule-end-${index}" data-field="end" type="time" value="${escapeHtml(row.endTime || '')}">
    </div>
    <button type="button" class="btn btn-icon btn-ghost schedule-remove" aria-label="Quitar bloque" title="Quitar bloque" onclick="this.closest('[data-schedule-row]').remove()">×</button>
  </div>`;
}

export function render() {
  const state = store.getState();
  const status = academicSemesterStatus(state.semester);
  const today = new Date();
  const todayKey = toLocalDateKey(today);
  const currentTime = `${String(today.getHours()).padStart(2, '0')}:${String(today.getMinutes()).padStart(2, '0')}`;
  const countUntil = state.semester.endDate || (() => {
    const date = new Date();
    date.setDate(date.getDate() + 28);
    return date.toLocaleDateString('en-CA');
  })();
  const occurredTo = todayKey < SEMESTER_START ? SEMESTER_START : todayKey;
  const completedClasses = todayKey < SEMESTER_START ? 0 : scheduleOccurrences(state.schedule, SEMESTER_START, occurredTo, state.semester, state.materias)
    .filter(item => item.date < todayKey || (item.date === todayKey && item.endTime <= currentTime)).length;
  const futureFrom = todayKey < SEMESTER_START ? SEMESTER_START : todayKey;
  const futureClasses = scheduleOccurrences(state.schedule, futureFrom, countUntil, state.semester, state.materias)
    .filter(item => item.date > todayKey || (item.date === todayKey && item.endTime > currentTime)).length;
  const rows = state.schedule.length
    ? state.schedule
    : state.materias.filter(item => item.status !== 'archivada').map(item => ({ materiaId: item.id }));

  window.addScheduleSetupRow = () => {
    document.getElementById('schedule-rows')?.insertAdjacentHTML('beforeend', scheduleRow({}, state.materias));
  };

  window.saveSemesterSetup = () => {
    const endDate = document.getElementById('semester-end')?.value || '';
    const gradeMin = Number(document.getElementById('semester-grade-min')?.value || 1);
    const gradeMax = Number(document.getElementById('semester-grade-max')?.value || 7);
    const passingGrade = Number(document.getElementById('semester-passing-grade')?.value || 4);
    const scheduleRows = [...document.querySelectorAll('[data-schedule-row]')].map(element => ({
      subjectName: element.querySelector('[data-field="subject"]')?.value.trim() || '',
      day: element.querySelector('[data-field="day"]')?.value || '',
      startTime: element.querySelector('[data-field="start"]')?.value || '',
      endTime: element.querySelector('[data-field="end"]')?.value || ''
    })).filter(row => row.subjectName || row.day || row.startTime || row.endTime);

    if (!scheduleRows.length || scheduleRows.some(row => !row.subjectName || !row.day || !row.startTime || !row.endTime)) {
      store.addToast('Completa asignatura, día, inicio y fin en cada bloque', 'danger');
      return;
    }
    if (scheduleRows.some(row => row.endTime <= row.startTime)) {
      store.addToast('La hora de término debe ser posterior al inicio', 'danger');
      return;
    }
    if (endDate && endDate < SEMESTER_START) {
      store.addToast('El término no puede ser anterior al 10 de agosto', 'danger');
      return;
    }
    if (gradeMin >= gradeMax || passingGrade < gradeMin || passingGrade > gradeMax) {
      store.addToast('Revisa la escala y la nota de aprobación', 'danger');
      return;
    }
    store.saveSemesterSetup({ endDate, gradeScale: { min: gradeMin, max: gradeMax, passing: passingGrade } }, scheduleRows);
    store.addToast('Semestre y horario guardados', 'success');
    store.setPage('semestres');
  };
  window.openSemesterEvaluations = materiaId => {
    store.setActiveMateria(materiaId);
    store.setPage('evaluaciones');
  };

  const progressLabel = status.progress === null
    ? 'Agrega la fecha de término para calcular el progreso temporal.'
    : `${Math.round(status.progress)} % del periodo transcurrido`;
  const weekLabel = status.started ? `Semana académica ${status.week}` : 'Comienza mañana, 10 de agosto';

  const gradeScale = { min: 1, max: 7, passing: 4, ...(state.semester.gradeScale || {}) };

  return `<div class="page-shell page-shell-workspace semester-page">
    <header class="page-header">
      <div><span class="label-caps">Semestre actual</span><h1 class="display-lg">Agosto 2026</h1></div>
      <button type="button" class="btn btn-primary" onclick="saveSemesterSetup()">Guardar horario</button>
    </header>

    <section class="surface-card semester-summary" aria-labelledby="semester-summary-title">
      <div><span class="label-caps">Inicio confirmado</span><h2 class="title-2" id="semester-summary-title">10 de agosto de 2026</h2><p class="caption-meta">${weekLabel} · ${status.elapsedDays} días transcurridos</p></div>
      <div class="semester-metrics" aria-label="Resumen del semestre">
        <span><strong>${completedClasses}</strong><small>clases realizadas</small></span>
        <span><strong>${futureClasses}</strong><small>${state.semester.endDate ? 'clases futuras' : 'próximas 4 semanas'}</small></span>
      </div>
      <p class="caption-meta semester-progress-copy">${progressLabel}</p>
    </section>

    <section class="semester-overview-grid" aria-label="Configuración académica">
      <div class="surface-card semester-config-card">
        <span class="label-caps">Periodo y notas</span>
        <div class="semester-config-fields">
          <div class="form-group"><label class="form-label" for="semester-start">Inicio</label><input class="input-field" id="semester-start" type="date" value="${SEMESTER_START}" readonly></div>
          <div class="form-group"><label class="form-label" for="semester-end">Término</label><input class="input-field" id="semester-end" type="date" min="${SEMESTER_START}" value="${escapeHtml(state.semester.endDate || '')}"></div>
          <div class="form-group"><label class="form-label" for="semester-grade-min">Nota mínima</label><input class="input-field" id="semester-grade-min" type="number" inputmode="decimal" step="0.1" value="${gradeScale.min}"></div>
          <div class="form-group"><label class="form-label" for="semester-grade-max">Nota máxima</label><input class="input-field" id="semester-grade-max" type="number" inputmode="decimal" step="0.1" value="${gradeScale.max}"></div>
          <div class="form-group"><label class="form-label" for="semester-passing-grade">Aprobación</label><input class="input-field" id="semester-passing-grade" type="number" inputmode="decimal" step="0.1" value="${gradeScale.passing}"></div>
        </div>
      </div>
      <div class="surface-card semester-config-card">
        <span class="label-caps">Asignaturas y evaluaciones</span>
        <div class="semester-subject-list">${state.materias.map(materia => {
          const count = state.evaluations.filter(item => item.materiaId === materia.id).length;
          return `<button type="button" class="semester-subject-row" onclick="openSemesterEvaluations('${escapeHtml(materia.id)}')"><span>${escapeHtml(materia.nombre)}</span><small>${count} ${count === 1 ? 'evaluación' : 'evaluaciones'} · Abrir</small></button>`;
        }).join('')}</div>
      </div>
    </section>

    <section aria-labelledby="schedule-setup-title">
      <div class="section-heading-inline">
        <div><span class="label-caps">Configuración rápida</span><h2 class="title-2" id="schedule-setup-title">Horario semanal</h2></div>
        <button type="button" class="btn btn-secondary" onclick="addScheduleSetupRow()">Agregar bloque</button>
      </div>
      <p class="body-standard schedule-intro">${state.schedule.length ? 'Ajusta todos los bloques desde un solo lugar.' : 'Completa los cuatro ramos en una sola operación. Puedes añadir varios bloques por asignatura.'}</p>
      <datalist id="semester-subjects">${state.materias.map(item => `<option value="${escapeHtml(item.nombre)}"></option>`).join('')}</datalist>
      <div class="schedule-setup-list" id="schedule-rows">${rows.map((row, index) => scheduleRow(row, state.materias, index)).join('')}</div>
      ${rows.length ? '' : `<div class="empty-copy">Agrega el primer bloque para configurar tu semana completa.</div>`}
      <p class="caption-meta semester-progress-copy">El horario guardado se utiliza inmediatamente en Hoy, Calendario, Clases y Estado Actual.</p>
    </section>
  </div>`;
}
