/**
   NEXO Page - Hilos (Open Learning Threads CRUD Panel)
 */

import { store } from '../store/store.js';
import { Card, Input, Select, showDialog } from '../components/ui-elements.js';

export function render() {
  const state = store.getState();
  const activeHilos = state.hilos.filter(h => h.status !== 'resuelto' && h.status !== 'consolidado');
  const resolvedHilos = state.hilos.filter(h => h.status === 'resuelto' || h.status === 'consolidado');

  // Helper: Open thread form
  window.openHiloForm = (hiloId = '') => {
    const hilo = state.hilos.find(h => h.id === hiloId) || {
      title: '',
      reason: '',
      materiaId: state.activeMateriaId || (state.materias[0]?.id || ''),
      claseId: '',
      status: 'abierto',
      priority: 'media'
    };

    const isEdit = !!hiloId;
    const title = isEdit ? 'Editar Hilo Abierto' : 'Abrir Hilo de Continuidad';

    // Generate subject options
    const subjectOpts = [{ value: '', label: 'General / Sin Materia' }, ...state.materias.map(m => ({ value: m.id, label: m.nombre }))];

    const content = `
      <div class="dialog-form">
        ${Input({ label: 'Título del Hilo', id: 'form-hilo-title', value: hilo.title, placeholder: 'Frase accionable que resuma la duda o pendiente', required: true })}
        <div class="form-group">
          <label class="form-label" for="form-hilo-reason">Detalle / Motivo de Continuidad</label>
          <textarea id="form-hilo-reason" class="input-field">${hilo.reason}</textarea>
        </div>
        ${Select({ label: 'Materia Relacionada', id: 'form-hilo-materia', options: subjectOpts, value: hilo.materiaId })}
        ${Select({
          label: 'Prioridad',
          id: 'form-hilo-priority',
          options: [
            { value: 'baja', label: 'Baja' },
            { value: 'media', label: 'Media' },
            { value: 'alta', label: 'Alta' }
          ],
          value: hilo.priority
        })}
      </div>
    `;

    showDialog({
      title,
      content,
      confirmText: 'Registrar',
      onConfirm: () => {
        const titleVal = document.getElementById('form-hilo-title').value.trim();
        const reason = document.getElementById('form-hilo-reason').value.trim();
        const materiaId = document.getElementById('form-hilo-materia').value;
        const priority = document.getElementById('form-hilo-priority').value;

        if (titleVal) {
          store.saveHilo({
            ...hilo,
            title: titleVal,
            reason,
            materiaId,
            priority
          });
          store.addToast(isEdit ? 'Hilo actualizado' : 'Hilo abierto en tu flujo', 'success');
          store.setPage('hilos');
        } else {
          store.addToast('El título es obligatorio', 'danger');
        }
      }
    });
  };

  window.closeHilo = (id) => {
    const hilo = state.hilos.find(h => h.id === id);
    if (hilo) {
      hilo.status = 'resuelto';
      store.saveHilo(hilo);
      store.addToast('Hilo marcado como resuelto', 'success');
      store.setPage('hilos');
    }
  };

  window.reopenHilo = (id) => {
    const hilo = state.hilos.find(h => h.id === id);
    if (hilo) {
      hilo.status = 'abierto';
      store.saveHilo(hilo);
      store.addToast('Hilo reabierto', 'info');
      store.setPage('hilos');
    }
  };

  window.deleteHiloConfirm = (id) => {
    showDialog({
      title: '¿Eliminar Hilo?',
      content: '<p class="body-standard">Esta acción borrará por completo el hilo.</p>',
      confirmText: 'Eliminar',
      onConfirm: () => {
        store.deleteHilo(id);
        store.addToast('Hilo eliminado', 'info');
        store.setPage('hilos');
      }
    });
  };

  const priorityColor = {
    baja: 'indigo',
    media: 'warning',
    alta: 'danger'
  };

  const renderHiloCard = (h) => {
    const matName = state.materias.find(m => m.id === h.materiaId)?.nombre || 'General';
    const statusLabel = h.status === 'resuelto' ? 'Resuelto' : h.status.toUpperCase();
    
    const actions = `
      <button type="button" class="btn btn-ghost btn-small" onclick="openHiloForm('${h.id}')">Editar</button>
      ${h.status === 'resuelto' 
        ? `<button type="button" class="btn btn-ghost btn-small" onclick="reopenHilo('${h.id}')">Reabrir</button>`
        : `<button type="button" class="btn btn-ghost btn-small" onclick="closeHilo('${h.id}')">Resolver</button>`
      }
      <button type="button" class="btn btn-ghost btn-small btn-danger-ghost" onclick="deleteHiloConfirm('${h.id}')">Eliminar</button>
    `;

    return Card({
      title: h.title,
      content: `
        <p>${h.reason || 'Sin detalles adicionales.'}</p>
        <span class="caption-meta">Materia: ${matName} · Prioridad: ${h.priority.toUpperCase()}</span>
      `,
      meta: `Estado: ${statusLabel}`,
      actions,
      borderState: priorityColor[h.priority] || 'accent'
    });
  };

  const activeHtml = activeHilos.length > 0
    ? activeHilos.map(renderHiloCard).join('')
    : '<p class="caption-meta empty-copy">No hay hilos abiertos. Cuando algo interrumpa la continuidad, aparecerá aquí.</p>';

  const resolvedHtml = resolvedHilos.length > 0
    ? `<section class="archived-section">
        <span class="label-caps">Hilos Resueltos</span>
        <div class="card-list archived-list">
          ${resolvedHilos.map(renderHiloCard).join('')}
        </div>
       </section>`
    : '';

  return `
    <div class="page-shell">
      
      <header class="page-header">
        <div>
          <span class="label-caps">Hilos de Continuidad</span>
          <h1 class="display-lg">Dudas & Seguimientos</h1>
        </div>
        <button type="button" class="btn btn-primary" onclick="openHiloForm()">Abrir hilo</button>
      </header>

      <div class="card-list">
        ${activeHtml}
        ${resolvedHtml}
      </div>

    </div>
  `;
}
