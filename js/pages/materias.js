/**
   NEXO Page - Materias (Full CRUD Panel)
 */

import { store } from '../store/store.js';
import { Card, Input, Select, showDialog } from '../components/ui-elements.js';

export function render() {
  const state = store.getState();
  const activeMaterias = state.materias.filter(m => m.status !== 'archivada');
  const archivedMaterias = state.materias.filter(m => m.status === 'archivada');

  // Helper for adding/editing materias
  window.openMateriaForm = (materiaId = '') => {
    const materia = state.materias.find(m => m.id === materiaId) || {
      nombre: '',
      color: 'blue',
      icono: '📚',
      semestre: '1',
      description: '',
      professor: ''
    };

    const isEdit = !!materiaId;
    const title = isEdit ? 'Editar Materia' : 'Nueva Materia';

    const content = `
      <div class="dialog-form">
        ${Input({ label: 'Nombre de la Materia', id: 'form-mat-nombre', value: materia.nombre, required: true })}
        ${Select({
          label: 'Color Visual',
          id: 'form-mat-color',
          options: [
            { value: 'blue', label: 'Azul (Construcción)' },
            { value: 'green', label: 'Verde (Comprendido)' },
            { value: 'warning', label: 'Ámbar (Pendiente)' },
            { value: 'purple', label: 'Morado (Proyectos)' },
            { value: 'indigo', label: 'Índigo (Estudio)' }
          ],
          value: materia.color
        })}
        ${Input({ label: 'Icono (Emoji)', id: 'form-mat-icono', value: materia.icono })}
        ${Input({ label: 'Semestre', id: 'form-mat-semestre', value: materia.semestre })}
        ${Input({ label: 'Profesor / docente (opcional)', id: 'form-mat-professor', value: materia.professor || materia.docente || '', placeholder: 'Nombre del docente' })}
        <div class="form-group">
          <label class="form-label" for="form-mat-desc">Descripción</label>
          <textarea id="form-mat-desc" class="input-field">${materia.description}</textarea>
        </div>
      </div>
    `;

    showDialog({
      title,
      content,
      confirmText: 'Guardar',
      onConfirm: () => {
        const nombre = document.getElementById('form-mat-nombre').value.trim();
        const color = document.getElementById('form-mat-color').value;
        const icono = document.getElementById('form-mat-icono').value.trim();
        const semestre = document.getElementById('form-mat-semestre').value.trim();
        const professor = document.getElementById('form-mat-professor').value.trim();
        const description = document.getElementById('form-mat-desc').value.trim();

        if (nombre) {
          store.saveMateria({
            ...materia,
            nombre,
            color,
            icono,
            semestre,
            professor,
            description
          });
          store.addToast(isEdit ? 'Materia actualizada' : 'Materia creada', 'success');
          store.setPage('materias');
        } else {
          store.addToast('El nombre es obligatorio', 'danger');
        }
      }
    });
  };

  window.archiveMateria = (id) => {
    const materia = state.materias.find(m => m.id === id);
    if (materia) {
      materia.status = 'archivada';
      store.saveMateria(materia);
      store.addToast('Materia archivada', 'info');
      store.setPage('materias');
    }
  };

  window.unarchiveMateria = (id) => {
    const materia = state.materias.find(m => m.id === id);
    if (materia) {
      materia.status = 'activa';
      store.saveMateria(materia);
      store.addToast('Materia reactivada', 'success');
      store.setPage('materias');
    }
  };

  window.deleteMateriaConfirm = (id) => {
    showDialog({
      title: '¿Eliminar Materia?',
      content: '<p class="body-standard">Esta acción eliminará la materia y no se puede deshacer de forma sencilla.</p>',
      confirmText: 'Eliminar Definitivamente',
      cancelText: 'Cancelar',
      onConfirm: () => {
        store.deleteMateria(id);
        store.addToast('Materia eliminada', 'info');
        store.setPage('materias');
      }
    });
  };

  // Render cards
  const renderMateriaCard = (m) => {
    const classesCount = state.clases.filter(c => c.materiaId === m.id).length;
    const desc = m.description || 'Sin descripción académica.';
    const actions = `
      <button type="button" class="btn btn-secondary btn-small" onclick="store.setActiveMateria('${m.id}'); store.setPage('evaluaciones');">Evaluaciones</button>
      <button type="button" class="btn btn-ghost btn-small" onclick="store.openClassList('${m.id}')">Clases (${classesCount})</button>
      <button type="button" class="btn btn-ghost btn-small" onclick="openMateriaForm('${m.id}')">Editar</button>
      ${m.status === 'archivada' 
        ? `<button type="button" class="btn btn-ghost btn-small" onclick="unarchiveMateria('${m.id}')">Reactivar</button>`
        : `<button type="button" class="btn btn-ghost btn-small" onclick="archiveMateria('${m.id}')">Archivar</button>`
      }
      <button type="button" class="btn btn-ghost btn-small btn-danger-ghost" onclick="deleteMateriaConfirm('${m.id}')">Eliminar</button>
    `;
    return Card({
      title: `${m.icono} ${m.nombre}`,
      content: `${desc}<br><small class="card-detail">${m.professor || m.docente ? `Prof. ${m.professor || m.docente} · ` : ''}Semestre: ${m.semestre}</small>`,
      meta: `Estado: ${m.status.toUpperCase()}`,
      actions,
      borderState: m.color
    });
  };

  const activeHtml = activeMaterias.length > 0 
    ? activeMaterias.map(renderMateriaCard).join('')
    : '<p class="caption-meta empty-copy">Aquí aparecerán tus materias activas. Crea la primera para comenzar.</p>';

  const archivedHtml = archivedMaterias.length > 0
    ? `<section class="archived-section">
        <span class="label-caps">Materias Archivadas</span>
        <div class="card-list archived-list">
          ${archivedMaterias.map(renderMateriaCard).join('')}
        </div>
       </section>`
    : '';

  return `
    <div class="page-shell">
      
      <header class="page-header">
        <div>
          <span class="label-caps">Plan de Continuidad</span>
          <h1 class="display-lg">Materias</h1>
        </div>
        <button type="button" class="btn btn-primary" onclick="openMateriaForm()">Nueva materia</button>
      </header>

      <div class="card-list">
        ${activeHtml}
        ${archivedHtml}
      </div>

    </div>
  `;
}
