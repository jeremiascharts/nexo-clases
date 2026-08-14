import test from 'node:test';
import assert from 'node:assert/strict';
import { isTransientSyncError, syncErrorCode, syncRetryDelay } from '../js/utils/sync-policy.js';

test('transient Firestore errors recover while permission errors remain visible', () => {
  assert.equal(syncErrorCode({ code: 'firestore/unavailable' }), 'unavailable');
  assert.equal(isTransientSyncError({ code: 'unavailable' }), true);
  assert.equal(isTransientSyncError({ code: 'firestore/aborted' }), true);
  assert.equal(isTransientSyncError({ code: 'permission-denied' }), false);
  assert.deepEqual([0, 1, 2, 3].map(syncRetryDelay), [1500, 5000, 15000, 15000]);
});
