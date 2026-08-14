import assert from 'node:assert/strict';
import { generateAutoHilos, prioritizeContinuity, toLocalDateKey } from '../js/utils/engine.js';
import { escapeHtml } from '../js/utils/escape-html.js';

const state = {
  materias: [
    { id: 'mat-control', nombre: 'Automatización' },
    { id: 'mat-redes', nombre: 'Redes' }
  ],
  clases: [
    { id: 'clase-pid', materiaId: 'mat-control', title: 'Control PID', date: '2026-08-08', content: '<p>Apunte suficientemente largo para conservar la regla funcional sin crear un hilo automático de cierre de clase.</p>', observations: '' }
  ],
  conceptos: [
    { id: 'concept-pid', nombre: 'Ganancia integral', explicacion: '', materia: 'mat-control', clase: 'clase-pid', estado: 'practicado', nextReviewDate: '2026-08-08' }
  ],
  hilos: [
    { id: 'hilo-pid', title: 'Ajuste PID', reason: 'Falta validar el sobreimpulso.', materiaId: 'mat-control', claseId: 'clase-pid', status: 'abierto', priority: 'media' }
  ],
  tareas: [
    { id: 'task-pid', title: 'Informe PID', materia: 'mat-control', priority: 'alta', date: '2026-08-09', completed: false }
  ],
  evaluations: [],
  semester: { gradeScale: { min: 1, max: 7, passing: 4 } },
  bitacora: [
    { id: 'log-1', materiaId: 'mat-control', date: '2026-08-09T10:00:00.000Z', activity: 'Revisó PID' }
  ]
};

const snapshot = JSON.stringify(state);
assert.equal(escapeHtml('<script>"x"</script>'), '&lt;script&gt;&quot;x&quot;&lt;/script&gt;');
assert.equal(toLocalDateKey(new Date(2026, 7, 9, 23, 30)), '2026-08-09', 'date-only fields use the device calendar day');
const priority = prioritizeContinuity(state, new Date('2026-08-09T12:00:00.000Z'));

assert.equal(priority.primary.kind, 'tarea');
assert.match(priority.primary.title, /Informe PID/);
assert.match(priority.primary.reason, /vence hoy/);
assert.match(priority.primary.reason, /hilo abierto/);
assert.ok(priority.secondary.length <= 3);
assert.equal(JSON.stringify(state), snapshot, 'prioritization must not mutate academic state');

const evaluationState = {
  ...state,
  tareas: [],
  hilos: [],
  conceptos: [],
  evaluations: [
    { id: 'ev-1', materiaId: 'mat-control', name: 'Prueba PID', type: 'Prueba', date: '2026-08-10', weight: 40, grade: '' },
    { id: 'ev-2', materiaId: 'mat-control', name: 'Informe', type: 'Informe', date: '2026-08-01', weight: 60, grade: 5 }
  ]
};
const evaluationPriority = prioritizeContinuity(evaluationState, new Date('2026-08-09T12:00:00.000Z'));
assert.equal(evaluationPriority.primary.kind, 'evaluacion');
assert.match(evaluationPriority.primary.reason, /mañana/);
assert.match(evaluationPriority.primary.reason, /necesitas aproximadamente/);

const autoState = { ...state, tareas: [{ ...state.tareas[0], date: '2099-08-09' }] };
const autoHilos = generateAutoHilos(autoState);
assert.equal(autoHilos.some(item => item.id === 'auto-hilo-task-task-pid'), false, 'a future task is not overdue');
assert.equal(autoHilos.some(item => item.id === 'auto-hilo-class-clase-pid'), false, 'complete class notes do not create a continuity thread');

console.log('engine.test.mjs: deterministic prioritization and continuity rules passed');
