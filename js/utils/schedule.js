import { toLocalDateKey } from './engine.js';

export const SEMESTER_START = '2026-08-10';
export const WEEKDAYS = Object.freeze([
  { value: 1, label: 'Lunes', short: 'Lun' },
  { value: 2, label: 'Martes', short: 'Mar' },
  { value: 3, label: 'Miércoles', short: 'Mié' },
  { value: 4, label: 'Jueves', short: 'Jue' },
  { value: 5, label: 'Viernes', short: 'Vie' },
  { value: 6, label: 'Sábado', short: 'Sáb' },
  { value: 7, label: 'Domingo', short: 'Dom' }
]);

export const DEFAULT_SEMESTER = Object.freeze({
  id: 'semester-current',
  kind: 'semester-config',
  startDate: SEMESTER_START,
  endDate: '',
  gradeScale: { min: 1, max: 7, passing: 4 }
});

export const EMPTY_CLASS_CONTENT = '<p>Comienza a escribir apuntes de esta sesión...</p>';

const idPart = value => String(value || '').trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || 'sin-dato';

export function classSlotKey({ materiaId = '', date = '', startTime = '', endTime = '' } = {}) {
  if (!materiaId || !date || !startTime) return '';
  return [materiaId, date, startTime, endTime].join('|');
}

export function deterministicClassId(classData) {
  if (!classSlotKey(classData)) return '';
  return `clase-${idPart(classData.materiaId)}-${idPart(classData.date)}-${idPart(classData.startTime)}-${idPart(classData.endTime)}`;
}

export function deterministicScheduleId({ materiaId = '', day = '', startTime = '', endTime = '' } = {}) {
  if (!materiaId || !day || !startTime || !endTime) return '';
  return `schedule-${idPart(materiaId)}-${idPart(day)}-${idPart(startTime)}-${idPart(endTime)}`;
}

export function findClassForSlot(classes = [], classData = {}) {
  const key = classSlotKey(classData);
  return key ? classes.find(item => classSlotKey(item) === key) : undefined;
}

export function reconcileClassOccurrences(actualClasses = [], scheduledClasses = []) {
  const consumedActualIds = new Set();
  const normalizedActual = actualClasses.map(item => {
    if (item.startTime || consumedActualIds.has(item.id)) return item;
    const timed = actualClasses.filter(candidate => candidate.id !== item.id && candidate.materiaId === item.materiaId && candidate.date === item.date && candidate.startTime);
    if (timed.length !== 1) return item;
    const timedClass = timed[0];
    const legacyHasData = hasClassNotes(item.content) || Boolean(item.observations?.trim());
    const timedHasData = hasClassNotes(timedClass.content) || Boolean(timedClass.observations?.trim());
    if (legacyHasData && timedHasData) return item;
    consumedActualIds.add(legacyHasData ? timedClass.id : item.id);
    return legacyHasData
      ? { ...timedClass, ...item, scheduleId: timedClass.scheduleId, startTime: timedClass.startTime, endTime: timedClass.endTime }
      : item;
  }).filter(item => !consumedActualIds.has(item.id));

  const actualSlots = new Set(normalizedActual.map(classSlotKey).filter(Boolean));
  const remainingScheduled = scheduledClasses.filter(item => !actualSlots.has(classSlotKey(item)));
  const legacyByMateria = new Map();
  const scheduledByMateria = new Map();

  normalizedActual.filter(item => !item.startTime).forEach(item => {
    const matches = legacyByMateria.get(item.materiaId) || [];
    matches.push(item);
    legacyByMateria.set(item.materiaId, matches);
  });
  remainingScheduled.forEach(item => {
    const matches = scheduledByMateria.get(item.materiaId) || [];
    matches.push(item);
    scheduledByMateria.set(item.materiaId, matches);
  });

  const consumedScheduleIds = new Set();
  const actual = normalizedActual.map(item => {
    const legacyMatches = legacyByMateria.get(item.materiaId) || [];
    const scheduledMatches = scheduledByMateria.get(item.materiaId) || [];
    if (item.startTime || legacyMatches.length !== 1 || scheduledMatches.length !== 1) return item;
    const occurrence = scheduledMatches[0];
    consumedScheduleIds.add(occurrence.id);
    return { ...occurrence, ...item, scheduleId: occurrence.scheduleId, startTime: occurrence.startTime, endTime: occurrence.endTime, isScheduled: false };
  });

  return [...actual, ...remainingScheduled.filter(item => !consumedScheduleIds.has(item.id))];
}

export function hasClassNotes(content = '') {
  const plainText = String(content).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  return Boolean(plainText && !plainText.includes('Comienza a escribir apuntes'));
}

export function resolveClassProfessor(clase = {}, materia = {}) {
  return String(clase.professor || materia.professor || materia.docente || '').trim();
}

export function updateClassContent(classes = [], classId, content) {
  return classes.map(clase => clase.id === classId ? { ...clase, content } : clase);
}

export function parseLocalDate(dateKey) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey || '')) return null;
  const date = new Date(`${dateKey}T12:00:00`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function calendarDayNumber(date) {
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

export function academicSemesterStatus(config = DEFAULT_SEMESTER, now = new Date()) {
  const today = parseLocalDate(toLocalDateKey(now));
  const start = parseLocalDate(config.startDate || SEMESTER_START);
  const end = parseLocalDate(config.endDate);
  if (!today || !start) return { week: 0, elapsedDays: 0, progress: null, started: false, finished: false };

  const elapsedDays = Math.max(0, calendarDayNumber(today) - calendarDayNumber(start));
  const started = today >= start;
  const finished = Boolean(end && today > end);
  const totalDays = end && end >= start ? calendarDayNumber(end) - calendarDayNumber(start) + 1 : null;
  const progress = totalDays ? Math.max(0, Math.min(100, ((elapsedDays + (started ? 1 : 0)) / totalDays) * 100)) : null;
  return { week: started ? Math.floor(elapsedDays / 7) + 1 : 0, elapsedDays, progress, totalDays, started, finished };
}

export function scheduleForDate(schedule = [], dateKey, config = DEFAULT_SEMESTER, materias = []) {
  const date = parseLocalDate(dateKey);
  const start = parseLocalDate(config.startDate || SEMESTER_START);
  const end = parseLocalDate(config.endDate);
  if (!date || !start || date < start || (end && date > end)) return [];
  const weekday = date.getDay() || 7;
  const materiaById = new Map(materias.map(item => [item.id, item]));
  const occurrences = schedule
    .filter(block => Number(block.day) === weekday)
    .map(block => ({
      ...block,
      id: `scheduled-${block.id}-${dateKey}`,
      scheduleId: block.id,
      materiaId: block.materiaId,
      title: materiaById.get(block.materiaId)?.nombre || block.subjectName || 'Clase',
      date: dateKey,
      isScheduled: true
    }));
  return [...new Map(occurrences.map(item => [classSlotKey(item) || item.id, item])).values()]
    .sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
}

export function scheduleOccurrences(schedule = [], fromDate, toDate, config = DEFAULT_SEMESTER, materias = []) {
  const from = parseLocalDate(fromDate);
  const to = parseLocalDate(toDate);
  if (!from || !to || from > to) return [];
  const result = [];
  const cursor = new Date(from);
  while (cursor <= to) {
    result.push(...scheduleForDate(schedule, toLocalDateKey(cursor), config, materias));
    cursor.setDate(cursor.getDate() + 1);
  }
  return result;
}

export function weekDateKeys(anchor = new Date(), count = 7) {
  const cursor = parseLocalDate(toLocalDateKey(anchor));
  return Array.from({ length: count }, () => {
    const key = toLocalDateKey(cursor);
    cursor.setDate(cursor.getDate() + 1);
    return key;
  });
}
