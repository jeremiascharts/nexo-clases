import test from 'node:test';
import assert from 'node:assert/strict';
import { DebouncedClassSave } from '../js/components/editor.js';
import {
  classSlotKey,
  deterministicClassId,
  findClassForSlot,
  reconcileClassOccurrences,
  resolveClassProfessor,
  scheduleForDate,
  updateClassContent
} from '../js/utils/schedule.js';

const slot = { materiaId: 'mat-procesos', date: '2026-08-10', startTime: '18:30', endTime: '20:00' };

test('a note session always writes to the class id it was opened with', async () => {
  let classes = [
    { id: 'clase-a', content: '' },
    { id: 'clase-b', content: '' }
  ];
  const save = (classId, content) => { classes = updateClassContent(classes, classId, content); };
  const sessionA = new DebouncedClassSave({ classId: 'clase-a', onSave: save, delay: 10 });
  const sessionB = new DebouncedClassSave({ classId: 'clase-b', onSave: save, delay: 10 });

  sessionA.schedule('<p>Solo A</p>');
  sessionB.schedule('<p>Solo B</p>');
  await new Promise(resolve => setTimeout(resolve, 30));

  assert.equal(classes.find(item => item.id === 'clase-a').content, '<p>Solo A</p>');
  assert.equal(classes.find(item => item.id === 'clase-b').content, '<p>Solo B</p>');
});

test('flushing class A during a fast switch cannot overwrite class B', async () => {
  let classes = [{ id: 'clase-a', content: '' }, { id: 'clase-b', content: '' }];
  const save = (classId, content) => { classes = updateClassContent(classes, classId, content); };
  const sessionA = new DebouncedClassSave({ classId: 'clase-a', onSave: save, delay: 20 });
  sessionA.schedule('<p>A antes de cambiar</p>');
  sessionA.flush();
  const sessionB = new DebouncedClassSave({ classId: 'clase-b', onSave: save, delay: 10 });
  sessionB.schedule('<p>B después de cambiar</p>');
  await new Promise(resolve => setTimeout(resolve, 30));

  assert.deepEqual(classes.map(item => item.content), ['<p>A antes de cambiar</p>', '<p>B después de cambiar</p>']);
});

test('the same recurring class slot has one deterministic identity', () => {
  const firstId = deterministicClassId(slot);
  const secondId = deterministicClassId({ ...slot, scheduleId: 'schedule-reconfigured' });
  assert.equal(firstId, secondId);
  assert.equal(classSlotKey(slot), classSlotKey({ ...slot, scheduleId: 'another-id' }));
  assert.equal(findClassForSlot([{ id: firstId, ...slot }], { ...slot, scheduleId: 'new-schedule' }).id, firstId);
});

test('opening the class represented in Today resolves the exact materialized id', () => {
  const materialized = { id: deterministicClassId(slot), ...slot };
  const todayOccurrence = { ...slot, id: 'scheduled-new-id', scheduleId: 'new-id', isScheduled: true };
  assert.equal(findClassForSlot([materialized], todayOccurrence).id, materialized.id);
});

test('class professor override wins and legacy classes fall back to the subject professor', () => {
  const materia = { id: 'mat-procesos', professor: 'Juan Pérez' };
  assert.equal(resolveClassProfessor({}, materia), 'Juan Pérez');
  assert.equal(resolveClassProfessor({ professor: 'Ana Soto' }, materia), 'Ana Soto');
  assert.equal(resolveClassProfessor({ professor: '' }, materia), 'Juan Pérez');
});

test('recurrence output removes duplicate blocks for the same subject, date and time', () => {
  const schedule = [
    { id: 'old-id', materiaId: slot.materiaId, day: 1, startTime: slot.startTime, endTime: slot.endTime },
    { id: 'new-id', materiaId: slot.materiaId, day: 1, startTime: slot.startTime, endTime: slot.endTime }
  ];
  const result = scheduleForDate(schedule, slot.date, { startDate: slot.date, endDate: '2026-12-20' }, [{ id: slot.materiaId, nombre: 'Procesos Industriales' }]);
  assert.equal(result.length, 1);
});

test('a single legacy class without time is reconciled with its only scheduled block', () => {
  const legacy = { id: 'clase-legacy', materiaId: slot.materiaId, date: slot.date, title: 'Procesos', content: '<p>Notas existentes</p>' };
  const scheduled = { id: 'scheduled-block', scheduleId: 'block', ...slot, isScheduled: true };
  const result = reconcileClassOccurrences([legacy], [scheduled]);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, legacy.id);
  assert.equal(result[0].startTime, slot.startTime);
  assert.equal(result[0].content, legacy.content);
  assert.equal(result[0].isScheduled, false);
});

test('a blank timed duplicate is hidden when the legacy copy contains the notes', () => {
  const legacy = { id: 'clase-notes', materiaId: slot.materiaId, date: slot.date, content: '<p>Apuntes reales</p>' };
  const duplicate = { id: 'clase-blank', scheduleId: 'block', ...slot, content: '<p>Comienza a escribir apuntes de esta sesión...</p>' };
  const result = reconcileClassOccurrences([legacy, duplicate], []);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, legacy.id);
  assert.equal(result[0].startTime, slot.startTime);
  assert.equal(result[0].content, legacy.content);
});
