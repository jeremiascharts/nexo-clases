export const DEFAULT_GRADE_SCALE = Object.freeze({ min: 1, max: 7, passing: 4 });

const numberOrNull = value => {
  if (value === '' || value === null || value === undefined) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

export function isValidGrade(value, scale = DEFAULT_GRADE_SCALE) {
  const grade = numberOrNull(value);
  return grade !== null && grade >= scale.min && grade <= scale.max;
}

export function summarizeGrades(evaluations = [], simulations = {}, scale = DEFAULT_GRADE_SCALE) {
  let totalWeight = 0;
  let evaluatedWeight = 0;
  let realPoints = 0;
  let simulatedWeight = 0;
  let simulatedPoints = 0;

  evaluations.forEach(evaluation => {
    const weight = Math.max(0, numberOrNull(evaluation.weight) || 0);
    totalWeight += weight;
    if (isValidGrade(evaluation.grade, scale)) {
      evaluatedWeight += weight;
      realPoints += Number(evaluation.grade) * weight / 100;
      return;
    }
    if (isValidGrade(simulations[evaluation.id], scale)) {
      simulatedWeight += weight;
      simulatedPoints += Number(simulations[evaluation.id]) * weight / 100;
    }
  });

  const averageEvaluated = evaluatedWeight ? realPoints * 100 / evaluatedWeight : null;
  const remainingWeight = Math.max(0, totalWeight - evaluatedWeight);
  return {
    totalWeight,
    evaluatedWeight,
    remainingWeight,
    realPoints,
    simulatedWeight,
    simulatedPoints,
    averageEvaluated,
    projectedFinal: realPoints + simulatedPoints,
    pendingCount: evaluations.filter(item => !isValidGrade(item.grade, scale)).length,
    completeWeights: Math.abs(totalWeight - 100) < 0.001
  };
}

export function calculateRequiredAverage(evaluations = [], target = DEFAULT_GRADE_SCALE.passing, simulations = {}, scale = DEFAULT_GRADE_SCALE) {
  const summary = summarizeGrades(evaluations, simulations, scale);
  const objective = Number(target);
  const unknownWeight = Math.max(0, summary.totalWeight - summary.evaluatedWeight - summary.simulatedWeight);
  const knownPoints = summary.realPoints + summary.simulatedPoints;
  const minimumFinal = knownPoints + scale.min * unknownWeight / 100;
  const maximumFinal = knownPoints + scale.max * unknownWeight / 100;

  if (!evaluations.length) return { status: 'no-evaluations', required: null, ...summary };
  if (!Number.isFinite(objective)) return { status: 'invalid-target', required: null, ...summary };
  if (unknownWeight === 0) {
    return { status: knownPoints >= objective ? 'reached' : 'impossible', required: null, unknownWeight, minimumFinal, maximumFinal, ...summary };
  }

  const required = (objective - knownPoints) * 100 / unknownWeight;
  let status = 'possible';
  if (minimumFinal >= objective) status = 'secured';
  else if (maximumFinal < objective || required > scale.max) status = 'impossible';
  else if (required < scale.min) status = 'reached';

  return { status, required, unknownWeight, minimumFinal, maximumFinal, ...summary };
}

export function roundGrade(value, decimals = 2) {
  if (!Number.isFinite(value)) return null;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}
