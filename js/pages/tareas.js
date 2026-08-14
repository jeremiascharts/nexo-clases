/**
   NEXO Page - Tareas (Tasks CRUD Panel)
 */

import { store } from '../store/store.js';
import { Input, Select, showDialog } from '../components/ui-elements.js';
import { toLocalDateKey } from '../utils/engine.js';

export function render() {
  const state = store.getState();
  const activeTasks = state.tareas.filter(t => !t.completed);
  const completedTasks = state.tareas.filter(t => t.completed);

  // Helper: Open task form
  window.openTaskForm = (taskId = '') => {
    const task = state.tareas.find(t => t.id === taskId) || {
      title: '',
      materia: state.activeMateriaId || (state.materias[0]?.id || ''),
      priority: 'media',
      date: toLocalDateKey(),
      completed: false
    };

    const isEdit = !!taskId;
    const title = isEdit ? 'Editar Tarea' : 'Nueva Tarea Académica';

    // Generate subject options
    const subjectOpts = [{ value: '', label: 'General / Sin Materia' }, ...state.materias.map(m => ({ value: m.id, label: m.nombre }))];

    const content = `
      <div class="dialog-form">
        ${Input({ label: 'Título de la Tarea', id: 'form-task-title', value: task.title, placeholder: 'Qué acción puntual debes realizar', required: true })}
        ${Select({ label: 'Materia Relacionada', id: 'form-task-materia', options: subjectOpts, value: task.materia })}
        ${Select({
          label: 'Prioridad',
          id: 'form-task-priority',
          options: [
            { value: 'baja', label: 'Baja' },
            { value: 'media', label: 'Media' },
            { value: 'alta', label: 'Alta' }
          ],
          value: task.priority
        })}
        ${Input({ label: 'Fecha límite', type: 'date', id: 'form-task-date', value: task.date })}
      </div>
    `;

    showDialog({
      title,
      content,
      confirmText: 'Registrar',
      onConfirm: () => {
        const titleVal = document.getElementById('form-task-title').value.trim();
        const materiaId = document.getElementById('form-task-materia').value;
        const priority = document.getElementById('form-task-priority').value;
        const date = document.getElementById('form-task-date').value;

        if (titleVal) {
          store.saveTarea({
            ...task,
            title: titleVal,
            materia: materiaId,
            priority,
            date
          });
          store.addToast(isEdit ? 'Tarea actualizada' : 'Tarea creada', 'success');
          store.setPage('tareas');
        } else {
          store.addToast('El título es obligatorio', 'danger');
        }
      }
    });
  };

  window.toggleTaskCompleted = (id) => {
    const task = state.tareas.find(t => t.id === id);
    if (task) {
      task.completed = !task.completed;
      store.saveTarea(task);
      store.addToast(task.completed ? 'Tarea completada' : 'Tarea reactivada', 'success');
      store.setPage('tareas');
    }
  };

  window.deleteTaskConfirm = (id) => {
    showDialog({
      title: '¿Eliminar Tarea?',
      content: '<p class="body-standard">Esta acción borrará definitivamente la tarea.</p>',
      confirmText: 'Eliminar',
      onConfirm: () => {
        store.deleteTarea(id);
        store.addToast('Tarea eliminada', 'info');
        store.setPage('tareas');
      }
    });
  };

  const renderTaskItem = (t) => {
    const matName = state.materias.find(m => m.id === t.materia)?.nombre || 'General';
    const checked = t.completed ? 'checked' : '';
    
    return `
      <div class="surface-card task-row ${t.completed ? 'task-completed' : ''}">
        <label class="task-check-control">
          <input type="checkbox" ${checked} onchange="toggleTaskCompleted('${t.id}')" aria-label="Marcar ${t.title} como ${t.completed ? 'pendiente' : 'completada'}">
        </label>
        <button type="button" class="task-content" onclick="openTaskForm('${t.id}')">
          <h4 class="title-3 task-title">${t.title}</h4>
          <span class="caption-meta">${matName} · Límite: ${t.date}</span>
        </button>
        <div class="task-actions">
          <span class="label-caps priority-${t.priority}">${t.priority.toUpperCase()}</span>
          <button type="button" class="btn btn-ghost btn-small btn-danger-ghost" onclick="deleteTaskConfirm('${t.id}')">Eliminar</button>
        </div>
      </div>
    `;
  };

  const activeHtml = activeTasks.length > 0
    ? activeTasks.map(renderTaskItem).join('')
    : '<p class="caption-meta empty-copy">No hay tareas pendientes. La próxima acción seguirá priorizando aprendizaje y continuidad.</p>';

  const completedHtml = completedTasks.length > 0
    ? `<section class="archived-section">
        <span class="label-caps">Tareas Completadas</span>
        <div class="card-list archived-list">
          ${completedTasks.map(renderTaskItem).join('')}
        </div>
       </section>`
    : '';

  return `
    <div class="page-shell">
      
      <header class="page-header">
        <div>
          <span class="label-caps">Lista de Actividades</span>
          <h1 class="display-lg">Tareas</h1>
        </div>
        <button type="button" class="btn btn-primary" onclick="openTaskForm()">Nueva tarea</button>
      </header>

      <div class="card-list">
        ${activeHtml}
        ${completedHtml}
      </div>

    </div>
  `;
}
