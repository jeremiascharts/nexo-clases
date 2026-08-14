const TRANSIENT_CODES = new Set([
  'aborted',
  'cancelled',
  'deadline-exceeded',
  'internal',
  'resource-exhausted',
  'unavailable',
  'unknown'
]);

export function syncErrorCode(error) {
  return String(error?.code || '').replace(/^firestore\//, '');
}

export function isTransientSyncError(error) {
  return TRANSIENT_CODES.has(syncErrorCode(error));
}

export function syncRetryDelay(attempt) {
  return [1500, 5000, 15000][Math.min(Math.max(0, attempt), 2)];
}
