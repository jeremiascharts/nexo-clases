/**
   NEXO Page - Estado Actual
   A calm control center centered on one explainable next action.
 */

import { store } from '../store/store.js';
import { calculateSemesterHealth, calculateAcademicStats, prioritizeContinuity } from '../utils/engine.js';
import { escapeHtml } from '../utils/escape-html.js';
import { KnowledgeMap } from '../components/knowledge-map.js';

function actionHandler(action) {
  if (action.page === 'clase' && action.claseId) return `store.openClass('${action.claseId}')`;
  const context = [
    action.materiaId ? `store.setActiveMateria('${action.materiaId}')` : '',
    action.claseId ? `store.setActiveClase('${action.claseId}')` : ''
  ].filter(Boolean).join(';');
  return `${context}${context ? ';' : ''}store.setPage('${action.page}')`;
}

export function render() {
  const state = store.getState();
  const health = calculateSemesterHealth(state);
  const stats = calculateAcademicStats(state);
  const priorities = prioritizeContinuity(state);
  const primary = priorities.primary;
  const recent = state.bitacora.slice(0, 3);

  window.triggerKnowledgeMap = () => KnowledgeMap.show();

  const secondaryHtml = priorities.secondary.length
    ? priorities.secondary.map(action => `
        <button type="button" class="control-secondary-row" onclick="${actionHandler(action)}">
          <span class="control-secondary-copy">
            <strong>${escapeHtml(action.title)}</strong>
            <span class="caption-meta">${escapeHtml(action.reason)}</span>
          </span>
          <span class="search-result-type">${escapeHtml(action.context)}</span>
        </button>`).join('')
    : `<div class="empty-inline">
        <strong>Sin pendientes secundarios</strong>
        <p class="caption-meta">Tu sistema está despejado. Usa la acción principal para mantener continuidad.</p>
      </div>`;

  const recentHtml = recent.length
    ? recent.map(log => `
        <li class="activity-row">
          <span class="activity-mark" aria-hidden="true"></span>
          <span><strong>${escapeHtml(log.activity)}</strong><span class="caption-meta">${new Date(log.date).toLocaleString('es-CL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span></span>
        </li>`).join('')
    : `<li class="empty-inline"><strong>Tu actividad comienza aquí</strong><span class="caption-meta">Captura una tarea, idea o clase y NEXO construirá continuidad.</span></li>`;

  return `
    <div class="page-shell page-shell-wide control-center">
      <section class="control-primary" aria-labelledby="next-action-title">
        <span class="label-caps">Próxima acción natural</span>
        <div class="surface-card control-primary-card">
          <div class="control-primary-copy">
            <span class="search-result-type">${escapeHtml(primary.context)}</span>
            <h1 class="display-lg" id="next-action-title">${escapeHtml(primary.title)}</h1>
            <p class="body-standard">${escapeHtml(primary.reason)}</p>
          </div>
          <button type="button" class="btn btn-primary" onclick="${actionHandler(primary)}">Continuar</button>
        </div>
      </section>

      <div class="control-center-grid">
        <section aria-labelledby="important-title">
          <span class="label-caps section-label" id="important-title">También conviene atender</span>
          <div class="surface-card control-secondary-list">${secondaryHtml}</div>
        </section>

        <section class="surface-card control-health" aria-labelledby="health-title">
          <div>
            <span class="label-caps" id="health-title">Salud académica</span>
            <h2 class="title-2 pulse-${health.color}">${escapeHtml(health.label)}</h2>
            <p class="caption-meta">${stats.conceptosDominados} de ${stats.conceptosTotal} conceptos dominados · ${stats.hilosAbiertos} hilos abiertos</p>
          </div>
          <button type="button" class="btn btn-secondary" onclick="triggerKnowledgeMap()">Ver mapa</button>
        </section>
      </div>

      <section aria-labelledby="recent-title">
        <span class="label-caps section-label" id="recent-title">Actividad reciente</span>
        <ul class="surface-card activity-list">${recentHtml}</ul>
      </section>
    </div>`;
}
