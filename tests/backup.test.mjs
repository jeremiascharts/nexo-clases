import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackup, mergeBackup, validateBackup } from '../js/utils/backup.js';

const state = {
  semester: { id: 'semester-current', startDate: '2026-08-10' },
  materias: [{ id: 'mat-1', nombre: 'Procesos', _remoteId: 'remote-1' }],
  clases: [], conceptos: [], hilos: [], tareas: [], bitacora: [], evaluations: [], schedule: []
};

test('createBackup produces a portable versioned backup without remote metadata', () => {
  const backup = createBackup(state, new Date('2026-08-10T12:00:00.000Z'));
  assert.equal(backup.format, 'nexo-backup');
  assert.equal(backup.version, 1);
  assert.equal(backup.materias[0]._remoteId, undefined);
  assert.equal(validateBackup(backup).valid, true);
});

test('validateBackup rejects malformed or incomplete structures', () => {
  const result = validateBackup({ format: 'nexo-backup', version: 1, semester: {}, materias: 'bad' });
  assert.equal(result.valid, false);
  assert.ok(result.errors.length > 0);
  const invalidSchedule = createBackup(state);
  invalidSchedule.schedule = [{ id: 'block-1', materiaId: 'mat-1', day: 1, startTime: '' }];
  assert.equal(validateBackup(invalidSchedule).valid, false);
});

test('mergeBackup updates matching ids, adds new records and preserves unrelated data', () => {
  const backup = createBackup({ ...state, materias: [{ id: 'mat-1', nombre: 'Procesos Industriales' }, { id: 'mat-2', nombre: 'Inglés' }] });
  const merged = mergeBackup({ ...state, tareas: [{ id: 'task-existing', title: 'Conservar' }] }, backup);
  assert.equal(merged.materias.length, 2);
  assert.equal(merged.materias[0].nombre, 'Procesos Industriales');
  assert.equal(merged.materias[0]._remoteId, 'remote-1');
  assert.equal(merged.tareas[0].id, 'task-existing');
});
