import assert from 'node:assert/strict';
import { calculateRequiredAverage, isValidGrade, roundGrade, summarizeGrades } from '../js/utils/grades.js';

const evaluations = [
  { id: 'p1', weight: 30, grade: 5 },
  { id: 'p2', weight: 30, grade: 4 },
  { id: 'exam', weight: 40, grade: '' }
];

const summary = summarizeGrades(evaluations);
assert.equal(roundGrade(summary.averageEvaluated, 1), 4.5, 'weighted average normalizes over evaluated weight');
assert.equal(summary.evaluatedWeight, 60);
assert.equal(summary.remainingWeight, 40);
assert.equal(roundGrade(summary.realPoints, 1), 2.7);

const required = calculateRequiredAverage(evaluations, 4);
assert.equal(required.status, 'possible');
assert.equal(roundGrade(required.required, 2), 3.25, 'required grade uses actual weights');

const multiple = calculateRequiredAverage([
  { id: 'p1', weight: 20, grade: 5 },
  { id: 'p2', weight: 30, grade: '' },
  { id: 'exam', weight: 50, grade: '' }
], 4);
assert.equal(roundGrade(multiple.required, 2), 3.75, 'multiple pending evaluations return the required remaining average');

const simulated = calculateRequiredAverage(evaluations, 4, { exam: 4.5 });
assert.equal(simulated.status, 'reached');
assert.equal(simulated.unknownWeight, 0);
assert.equal(roundGrade(simulated.projectedFinal, 1), 4.5, 'simulation updates projection without modifying real grades');
assert.equal(evaluations[2].grade, '');

const impossible = calculateRequiredAverage([
  { id: 'done', weight: 80, grade: 1 },
  { id: 'pending', weight: 20, grade: '' }
], 4);
assert.equal(impossible.status, 'impossible');
assert.ok(impossible.required > 7);

const secured = calculateRequiredAverage([
  { id: 'done', weight: 90, grade: 5 },
  { id: 'pending', weight: 10, grade: '' }
], 4);
assert.equal(secured.status, 'secured');

const incomplete = summarizeGrades([{ id: 'only', weight: 60, grade: 5 }]);
assert.equal(incomplete.completeWeights, false);
assert.equal(incomplete.totalWeight, 60);

assert.equal(isValidGrade(1), true);
assert.equal(isValidGrade(7), true);
assert.equal(isValidGrade(0.9), false);
assert.equal(isValidGrade(7.1), false);
assert.equal(isValidGrade(4.55), true, 'decimal grades are accepted');

console.log('grades.test.mjs: deterministic grade calculations passed');
