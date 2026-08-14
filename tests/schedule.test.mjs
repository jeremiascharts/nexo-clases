import assert from 'node:assert/strict';
import { academicSemesterStatus, scheduleForDate, scheduleOccurrences, SEMESTER_START } from '../js/utils/schedule.js';

const config = { startDate: SEMESTER_START, endDate: '2026-12-20' };
const schedule = [{ id: 'block-1', materiaId: 'mat-1', day: 1, startTime: '10:00', endTime: '11:30' }];
const materias = [{ id: 'mat-1', nombre: 'Automatización' }];

assert.equal(academicSemesterStatus(config, new Date('2026-08-09T12:00:00')).week, 0);
assert.equal(academicSemesterStatus(config, new Date('2026-08-10T12:00:00')).week, 1);
assert.equal(academicSemesterStatus(config, new Date('2026-08-17T12:00:00')).week, 2);
const afterChileDstChange = academicSemesterStatus(config, new Date('2026-09-07T12:00:00'));
assert.equal(afterChileDstChange.elapsedDays, 28, 'calendar days do not lose an hour at Chile DST boundaries');
assert.equal(afterChileDstChange.week, 5);
assert.equal(scheduleForDate(schedule, '2026-08-03', config, materias).length, 0, 'dates before semester start are excluded');
assert.equal(scheduleForDate(schedule, '2026-08-10', config, materias)[0].title, 'Automatización');
assert.equal(scheduleForDate(schedule, '2026-08-11', config, materias).length, 0);
assert.equal(scheduleOccurrences(schedule, '2026-08-10', '2026-08-31', config, materias).length, 4, 'weekly recurrence is generated on demand');

console.log('schedule.test.mjs: semester boundary and recurrence passed');
