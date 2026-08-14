/**
   NEXO Page - Notas & Conceptos (Knowledge Concepts Library)
 */

import { store } from '../store/store.js';
import { Card, Input, Select, showDialog } from '../components/ui-elements.js';
import { calculateNextReview } from '../utils/engine.js';

export function openConceptForm(conceptId = '', defaultMateriaId = '', defaultClaseId = '', defaultNombre = '') {
  const state = store.getState();
  const concept = state.conceptos.find(c => c.id === conceptId) || {
    nombre: defaultNombre || '',
    explicacion: '',
    materia: defaultMateriaId || state.activeMateriaId || (state.materias[0]?.id || ''),
    clase: defaultClaseId || state.activeClaseId || '',
    estado: 'descubierto',
    tags: [],
    observaciones: defaultNombre ? 'Registrado desde clase' : ''
  };

  const isEdit = !!conceptId;
  const title = isEdit ? 'Editar Concepto' : 'Nuevo Concepto de Conocimiento';

  const subjectOpts = state.materias.map(m => ({ value: m.id, label: m.nombre }));

  const getClassOpts = (materiaId) => {
    const classes = state.clases.filter(c => c.materiaId === materiaId);
    return [
      { value: '', label: 'Ninguna (General / Sin clase)' },
      ...classes.map(c => ({ value: c.id, label: c.title || `Clase del ${c.date}` }))
    ];
  };

  const classOpts = getClassOpts(concept.materia);

  const content = `
    <div class="dialog-form">
      ${Input({ label: 'Nombre del Concepto', id: 'form-con-nombre', value: concept.nombre, required: true })}
      ${Select({ label: 'Materia Asociada', id: 'form-con-materia', options: subjectOpts, value: concept.materia })}
      ${Select({ label: 'Clase Asociada (Opcional)', id: 'form-con-clase', options: classOpts, value: concept.clase })}
      <div class="form-group">
        <label class="form-label" for="form-con-explicacion">Explicación del Concepto</label>
        <textarea id="form-con-explicacion" class="input-field textarea-tall">${concept.explicacion}</textarea>
      </div>
      ${Select({
        label: 'Estado de Dominio',
        id: 'form-con-estado',
        options: [
          { value: 'descubierto', label: 'Descubierto (Solo visto)' },
          { value: 'comprendido', label: 'Comprendido (Entendimiento inicial)' },
          { value: 'practicado', label: 'Practicado (Con ejercicios)' },
          { value: 'aplicado', label: 'Aplicado (En proyectos/lab)' },
          { value: 'dominado', label: 'Dominado (Dominio total)' }
        ],
        value: concept.estado
      })}
      ${Input({ label: 'Etiquetas (separadas por coma)', id: 'form-con-tags', value: concept.tags.join(', ') })}
      <div class="form-group">
        <label class="form-label" for="form-con-obs">Observaciones y Evidencias</label>
        <textarea id="form-con-obs" class="input-field">${concept.observaciones}</textarea>
      </div>
    </div>
  `;

  showDialog({
    title,
    content,
    confirmText: isEdit ? 'Guardar' : 'Registrar',
    onConfirm: () => {
      const nombre = document.getElementById('form-con-nombre').value.trim();
      const materiaId = document.getElementById('form-con-materia').value;
      const claseId = document.getElementById('form-con-clase').value;
      const explicacion = document.getElementById('form-con-explicacion').value.trim();
      const estado = document.getElementById('form-con-estado').value;
      const tagsRaw = document.getElementById('form-con-tags').value.trim();
      const observaciones = document.getElementById('form-con-obs').value.trim();

      if (nombre) {
        const tags = tagsRaw ? tagsRaw.split(',').map(t => t.trim()) : [];
        store.saveConcepto({
          ...concept,
          nombre,
          materia: materiaId,
          clase: claseId,
          explicacion,
          estado,
          tags,
          observaciones,
          nextReviewDate: calculateNextReview(estado)
        });
        store.addToast(isEdit ? 'Concepto actualizado' : 'Concepto registrado', 'success');
        if (state.activePage === 'notas') store.setPage('notas');
        else if (state.activePage === 'clase') store.setPage('clase');
      } else {
        store.addToast('El nombre del concepto es obligatorio', 'danger');
        return false;
      }
    }
  });

  requestAnimationFrame(() => {
    const matSelect = document.getElementById('form-con-materia');
    const claseSelect = document.getElementById('form-con-clase');
    if (matSelect && claseSelect) {
      matSelect.addEventListener('change', () => {
        const selectedMat = matSelect.value;
        const newOpts = getClassOpts(selectedMat);
        claseSelect.innerHTML = newOpts.map(o => `<option value="${o.value}">${o.label}</option>`).join('');
      });
    }
  });
}

window.openConceptForm = openConceptForm;

export function render() {
  const state = store.getState();

  window.deleteConceptConfirm = (id) => {
    showDialog({
      title: '¿Eliminar Concepto?',
      content: '<p class="body-standard">Esta acción borrará el concepto de tu biblioteca.</p>',
      confirmText: 'Eliminar',
      onConfirm: () => {
        store.deleteConcepto(id);
        store.addToast('Concepto eliminado', 'info');
        store.setPage('notas');
      }
    });
  };

  const stateColorMap = {
    descubierto: 'indigo',
    comprendido: 'cyan',
    practicado: 'warning',
    aplicado: 'purple',
    dominado: 'success'
  };

  const renderConceptCard = (c) => {
    const matName = state.materias.find(m => m.id === c.materia)?.nombre || 'General';
    const claseObj = state.clases.find(cl => cl.id === c.clase);
    const claseName = claseObj ? claseObj.title : '';
    const tagBadges = c.tags.map(t => `<span class="tag">#${t}</span>`).join('');
    
    const actions = `
      <button type="button" class="btn btn-ghost btn-small" onclick="openConceptForm('${c.id}')">Editar</button>
      <button type="button" class="btn btn-ghost btn-small btn-danger-ghost" onclick="deleteConceptConfirm('${c.id}')">Eliminar</button>
    `;

    const metaText = `Materia: ${matName}${claseName ? ` · Clase: ${claseName}` : ''} · Dominio: ${c.estado.toUpperCase()}`;

    return Card({
      title: c.nombre,
      content: `
        <p>${c.explicacion}</p>
        <div class="tag-list">${tagBadges}</div>
        <small class="evidence-note">Evidencia/Nota: ${c.observaciones || 'Ninguna registrada.'}</small>
      `,
      meta: metaText,
      actions,
      borderState: stateColorMap[c.estado] || 'accent'
    });
  };

  const conceptsHtml = state.conceptos.length > 0
    ? state.conceptos.map(renderConceptCard).join('')
    : '<p class="caption-meta empty-copy">Aquí vivirán los conceptos que conectes con clases, prácticas y evidencias.</p>';

  return `
    <div class="page-shell">
      
      <header class="page-header">
        <div>
          <span class="label-caps">Biblioteca Académica</span>
          <h1 class="display-lg">Conceptos Clave</h1>
        </div>
        ${state.materias.length > 0 ? `<button type="button" class="btn btn-primary" onclick="openConceptForm()">Registrar concepto</button>` : ''}
      </header>

      <div class="card-list">
        ${conceptsHtml}
      </div>

    </div>
  `;
}
