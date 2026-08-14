/** Evaluations and deterministic grade calculator for one subject. */

import { store } from '../store/store.js';
import { escapeHtml } from '../utils/escape-html.js';
import { calculateRequiredAverage, isValidGrade, roundGrade, summarizeGrades } from '../utils/grades.js';
import { showDialog } from '../components/ui-elements.js';

const formatGrade = value => value === null || !Number.isFinite(value)
  ? '—'
  : value.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 2 });

const formatWeight = value => `${Number(value || 0).toLocaleString('es-CL', { maximumFractionDigits: 2 })} %`;

export function render() {
  const state = store.getState();
  const materia = state.materias.find(item => item.id === state.activeMateriaId);
  if (!materia) {
    return `<div class="page-shell empty-state page-empty"><span class="empty-state-mark" aria-hidden="true"></span><h1 class="title-2">Elige una asignatura</h1><p class="body-standard">La estructura de evaluaciones y la calculadora pertenecen al contexto de cada asignatura.</p><button type="button" class="btn btn-primary" onclick="store.setPage('materias')">Ir a Materias</button></div>`;
  }

  const evaluations = state.evaluations.filter(item => item.materiaId === materia.id).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const scale = state.semester.gradeScale || { min: 1, max: 7, passing: 4 };
  const target = Number(materia.targetGrade ?? scale.passing);
  const summary = summarizeGrades(evaluations, {}, scale);
  const completed = evaluations.filter(item => isValidGrade(item.grade, scale));
  const upcoming = evaluations.filter(item => !isValidGrade(item.grade, scale) && item.date).slice(0, 2);

  window.openEvaluationForm = (evaluationId = '') => {
    const current = evaluations.find(item => item.id === evaluationId) || {
      name: '', type: 'Prueba', date: '', weight: '', grade: '', status: 'pendiente', notes: ''
    };
    showDialog({
      title: evaluationId ? 'Editar evaluación' : 'Nueva evaluación',
      confirmText: evaluationId ? 'Guardar cambios' : 'Crear evaluación',
      content: `<div class="dialog-form">
        <div class="form-group"><label class="form-label" for="evaluation-name">Nombre</label><input class="input-field" id="evaluation-name" value="${escapeHtml(current.name)}" placeholder="Ej. Prueba 1" required></div>
        <div class="form-group"><label class="form-label" for="evaluation-type">Tipo</label><input class="input-field" id="evaluation-type" list="evaluation-types" value="${escapeHtml(current.type || '')}" placeholder="Prueba, laboratorio, proyecto…"><datalist id="evaluation-types"><option value="Prueba"><option value="Solemne"><option value="Examen"><option value="Control"><option value="Laboratorio"><option value="Proyecto"><option value="Presentación"><option value="Informe"><option value="Otro"></datalist></div>
        <div class="evaluation-form-grid">
          <div class="form-group"><label class="form-label" for="evaluation-date">Fecha</label><input class="input-field" id="evaluation-date" type="date" value="${escapeHtml(current.date || '')}"></div>
          <div class="form-group"><label class="form-label" for="evaluation-weight">Ponderación (%)</label><input class="input-field" id="evaluation-weight" type="number" inputmode="decimal" min="0.01" max="100" step="0.01" value="${escapeHtml(String(current.weight ?? ''))}"></div>
          <div class="form-group"><label class="form-label" for="evaluation-grade">Nota real</label><input class="input-field" id="evaluation-grade" type="number" inputmode="decimal" min="${scale.min}" max="${scale.max}" step="0.01" value="${escapeHtml(String(current.grade ?? ''))}" placeholder="${scale.min},0–${scale.max},0"></div>
          <div class="form-group"><label class="form-label" for="evaluation-status">Estado</label><select class="select-field" id="evaluation-status"><option value="pendiente" ${current.status === 'pendiente' ? 'selected' : ''}>Pendiente</option><option value="programada" ${current.status === 'programada' ? 'selected' : ''}>Programada</option><option value="realizada" ${current.status === 'realizada' ? 'selected' : ''}>Realizada</option><option value="reprogramada" ${current.status === 'reprogramada' ? 'selected' : ''}>Reprogramada</option></select></div>
        </div>
        <div class="form-group"><label class="form-label" for="evaluation-notes">Observaciones <span class="caption-meta">(opcional)</span></label><textarea class="input-field" id="evaluation-notes" placeholder="Contenido, sala o indicaciones útiles">${escapeHtml(current.notes || '')}</textarea></div>
      </div>`,
      onConfirm: () => {
        const name = document.getElementById('evaluation-name').value.trim();
        const weight = Number(document.getElementById('evaluation-weight').value);
        const gradeValue = document.getElementById('evaluation-grade').value;
        if (!name || !Number.isFinite(weight) || weight <= 0 || weight > 100) {
          store.addToast('Indica un nombre y una ponderación entre 0 y 100', 'danger');
          return false;
        }
        if (gradeValue !== '' && !isValidGrade(gradeValue, scale)) {
          store.addToast(`La nota debe estar entre ${scale.min},0 y ${scale.max},0`, 'danger');
          return false;
        }
        store.saveEvaluation({
          ...current,
          materiaId: materia.id,
          name,
          type: document.getElementById('evaluation-type').value.trim() || 'Otro',
          date: document.getElementById('evaluation-date').value,
          weight,
          grade: gradeValue,
          status: gradeValue !== '' && document.getElementById('evaluation-status').value === 'pendiente' ? 'realizada' : document.getElementById('evaluation-status').value,
          notes: document.getElementById('evaluation-notes').value.trim()
        });
        store.addToast(evaluationId ? 'Evaluación actualizada' : 'Evaluación creada', 'success');
        store.setPage('evaluaciones');
      }
    });
  };

  window.deleteEvaluationConfirm = id => {
    const evaluation = evaluations.find(item => item.id === id);
    showDialog({
      title: 'Eliminar evaluación',
      content: `<p class="body-standard">Se eliminará ${escapeHtml(evaluation?.name || 'esta evaluación')}. Las demás notas no cambiarán.</p>`,
      confirmText: 'Eliminar definitivamente',
      onConfirm: () => { store.deleteEvaluation(id); store.setPage('evaluaciones'); }
    });
  };

  window.updateGradeCalculator = () => {
    const targetInput = document.getElementById('grade-target');
    const calculatorOutput = document.getElementById('grade-calculator-output');
    if (!targetInput || !calculatorOutput) return;
    const objective = Number(targetInput.value);
    const simulations = {};
    document.querySelectorAll('[data-simulation-id]').forEach(input => {
      if (input.value !== '') simulations[input.dataset.simulationId] = Number(input.value);
    });
    const result = calculateRequiredAverage(evaluations, objective, simulations, scale);
    const simulatedCount = Object.keys(simulations).length;
    const projectionLabel = result.unknownWeight === 0 ? 'Nota final proyectada' : 'Proyección parcial';
    let message = 'Agrega evaluaciones para comenzar el cálculo.';
    if (result.status === 'possible') message = `Necesitas aproximadamente un ${formatGrade(roundGrade(result.required, 2))} de promedio en el ${formatWeight(result.unknownWeight)} que aún no has simulado.`;
    if (result.status === 'secured') message = `El objetivo ${formatGrade(objective)} ya está asegurado incluso con la nota mínima en lo restante.`;
    if (result.status === 'reached') message = result.unknownWeight ? `El objetivo ${formatGrade(objective)} ya está alcanzado con los valores ingresados.` : `La simulación termina en ${formatGrade(result.projectedFinal)}.`;
    if (result.status === 'impossible') message = result.required && result.required > scale.max
      ? `Necesitarías un ${formatGrade(result.required)}; con estas ponderaciones el objetivo ya no es alcanzable.`
      : `Con las notas y ponderaciones actuales el objetivo ${formatGrade(objective)} no es alcanzable.`;
    if (result.totalWeight < 100) message = `La estructura suma ${formatWeight(result.totalWeight)}. Asigna el ${formatWeight(100 - result.totalWeight)} restante antes de evaluar el objetivo final.`;
    if (result.totalWeight > 100) message = `La estructura supera el 100 % por ${formatWeight(result.totalWeight - 100)}. Ajusta las ponderaciones para obtener una proyección final.`;
    calculatorOutput.innerHTML = `<div class="calculator-result-main"><span class="label-caps">${projectionLabel}</span><strong>${formatGrade(result.projectedFinal)}</strong><small>${simulatedCount ? `${simulatedCount} ${simulatedCount === 1 ? 'escenario activo' : 'escenarios activos'}` : 'Solo notas reales'}</small></div><p class="body-standard">${message}</p>`;
  };

  requestAnimationFrame(() => window.updateGradeCalculator());

  const weightTone = summary.totalWeight > 100 ? 'danger' : summary.totalWeight < 100 ? 'warning' : 'success';
  const weightMessage = summary.totalWeight > 100
    ? `Supera el 100 % por ${formatWeight(summary.totalWeight - 100)}. Puedes seguir editando.`
    : summary.totalWeight < 100
      ? `Falta asignar ${formatWeight(100 - summary.totalWeight)}.`
      : 'La ponderación está completa.';

  const evaluationHtml = evaluations.length ? evaluations.map(evaluation => {
    const hasGrade = isValidGrade(evaluation.grade, scale);
    return `<article class="surface-card evaluation-card">
      <div class="evaluation-card-main"><span class="search-result-type">${escapeHtml(evaluation.type || 'Evaluación')}</span><h3 class="title-3">${escapeHtml(evaluation.name)}</h3><p class="caption-meta">${evaluation.date ? new Date(`${evaluation.date}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Fecha pendiente'} · ${escapeHtml(evaluation.status || 'pendiente')}</p>${evaluation.notes ? `<p class="body-standard evaluation-notes">${escapeHtml(evaluation.notes)}</p>` : ''}</div>
      <div class="evaluation-values"><span><small>Ponderación</small><strong>${formatWeight(evaluation.weight)}</strong></span><span class="${hasGrade ? 'real-grade' : ''}"><small>${hasGrade ? 'Nota real' : 'Sin nota'}</small><strong>${hasGrade ? formatGrade(Number(evaluation.grade)) : '—'}</strong></span></div>
      <footer class="evaluation-actions"><button type="button" class="btn btn-ghost btn-small" onclick="openEvaluationForm('${evaluation.id}')">Editar</button><button type="button" class="btn btn-ghost btn-small btn-danger-ghost" onclick="deleteEvaluationConfirm('${evaluation.id}')">Eliminar</button></footer>
    </article>`;
  }).join('') : `<div class="empty-state evaluation-empty"><span class="empty-state-mark" aria-hidden="true"></span><h3 class="title-3">Define cómo se evalúa esta asignatura</h3><p class="body-standard">Agrega la primera prueba, laboratorio o proyecto. La cantidad y los tipos son independientes para cada materia.</p><button type="button" class="btn btn-primary" onclick="openEvaluationForm()">Crear primera evaluación</button></div>`;

  const scenarioHtml = evaluations.filter(item => !isValidGrade(item.grade, scale)).map(item => `<label class="simulation-row" for="simulation-${item.id}"><span><strong>${escapeHtml(item.name)}</strong><small>${formatWeight(item.weight)} · Simulación</small></span><input class="input-field simulation-input" id="simulation-${item.id}" data-simulation-id="${item.id}" type="number" inputmode="decimal" min="${scale.min}" max="${scale.max}" step="0.01" placeholder="?" oninput="updateGradeCalculator()"></label>`).join('');

  return `<div class="page-shell page-shell-workspace evaluations-page">
    <header class="page-header"><div><button type="button" class="context-back" onclick="store.setPage('materias')">← Materias</button><span class="label-caps">${escapeHtml(materia.nombre)}</span><h1 class="display-lg">Evaluaciones</h1></div><button type="button" class="btn btn-primary" onclick="openEvaluationForm()">Nueva evaluación</button></header>

    <section class="grade-overview" aria-label="Resumen de notas">
      <div><span class="label-caps">Promedio de lo evaluado</span><strong>${formatGrade(summary.averageEvaluated)}</strong><small>${formatWeight(summary.evaluatedWeight)} evaluado · ${completed.length} realizadas</small></div>
      <div><span class="label-caps">Aporte real a la nota final</span><strong>${formatGrade(summary.realPoints)}</strong><small>${formatWeight(Math.max(0, 100 - summary.evaluatedWeight))} del curso sin evaluar</small></div>
      <div class="weight-status weight-status-${weightTone}"><span class="label-caps">Ponderación total</span><strong>${formatWeight(summary.totalWeight)}</strong><small>${weightMessage}</small></div>
    </section>

    ${upcoming.length ? `<p class="caption-meta upcoming-evaluations">Próximo: ${upcoming.map(item => `${escapeHtml(item.name)} · ${new Date(`${item.date}T12:00:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })}`).join(' · ')}</p>` : ''}
    <section class="evaluation-list" aria-label="Evaluaciones de la asignatura">${evaluationHtml}</section>

    <section class="glass-panel grade-calculator" aria-labelledby="calculator-title">
      <div class="calculator-heading"><div><span class="label-caps">Simulación temporal</span><h2 class="title-2" id="calculator-title">Calculadora de notas</h2></div><label class="target-grade-field" for="grade-target"><span>Quiero terminar con</span><input class="input-field" id="grade-target" type="number" inputmode="decimal" min="${scale.min}" max="${scale.max}" step="0.1" value="${target}" oninput="updateGradeCalculator()" onchange="store.saveTargetGrade('${materia.id}', this.value)"></label></div>
      <div class="reality-key" aria-label="Diferencia entre datos reales y simulaciones"><span class="real-key">Real</span><span class="simulation-key">Simulación — no se guarda</span></div>
      <div class="simulation-list">${scenarioHtml || `<p class="caption-meta">No hay evaluaciones pendientes para simular.</p>`}</div>
      <div class="calculator-output" id="grade-calculator-output" role="status" aria-live="polite"></div>
    </section>
  </div>`;
}
