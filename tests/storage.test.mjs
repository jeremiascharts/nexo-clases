import test from 'node:test';
import assert from 'node:assert/strict';
import { parseStoredJson } from '../js/utils/storage.js';

test('corrupt local JSON falls back without throwing', () => {
  const fallback = [];
  assert.equal(parseStoredJson('{broken', fallback), fallback);
  assert.deepEqual(parseStoredJson('[{"id":"ok"}]', fallback), [{ id: 'ok' }]);
});
