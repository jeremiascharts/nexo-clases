/**
   NEXO Page - Bitácora (Automatically generated Technical logs)
 */

import { store } from '../store/store.js';
import { escapeHtml } from '../utils/escape-html.js';

export function render() {
  const state = store.getState();
  
  const renderLogItem = (log) => {
    const formattedDate = new Date(log.date).toLocaleDateString('es-ES', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    
    const matName = state.materias.find(m => m.id === log.materiaId)?.nombre || '';
    const claseTitle = state.clases.find(c => c.id === log.claseId)?.title || '';
    
    let badgeText = matName;
    if (claseTitle) {
      badgeText = matName ? `${matName} · ${claseTitle}` : claseTitle;
    }
    
    const matBadge = badgeText 
      ? `<span class="activity-badge">${escapeHtml(badgeText)}</span>` 
      : '';

    return `
      <div class="log-row">
        <div>
          <span class="log-title">${escapeHtml(log.activity)}</span>
          <span class="caption-meta">${formattedDate}</span>
        </div>
        ${matBadge}
      </div>
    `;
  };

  const logsHtml = state.bitacora.length > 0
    ? state.bitacora.map(renderLogItem).join('')
    : '<p class="caption-meta empty-copy">Aquí aparecerá la continuidad técnica de tus decisiones y aprendizajes.</p>';

  return `
    <div class="page-shell">
      
      <header class="page-heading">
        <span class="label-caps">Historial de Operaciones</span>
        <h1 class="display-lg">Bitácora Automática</h1>
      </header>

      <div class="surface-card log-list">
        ${logsHtml}
      </div>

    </div>
  `;
}
