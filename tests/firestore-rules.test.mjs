import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { disableNetwork, doc, enableNetwork, getDoc, getDocFromServer, setDoc } from 'firebase/firestore';

test('Firestore rules allow only the two exact Google account UIDs', { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
  const rules = await readFile(new URL('../firestore.rules', import.meta.url), 'utf8');
  const environment = await initializeTestEnvironment({ projectId: 'nexo-rules-test', firestore: { rules } });
  try {
    const anonymous = environment.unauthenticatedContext().firestore();
    const ordinary = environment.authenticatedContext('ordinary-user', {
      email: 'otra-cuenta@gmail.com',
      firebase: { sign_in_provider: 'google.com' }
    }).firestore();
    const accountOne = environment.authenticatedContext('hlmuhqdtp4ZBsCc9d0adkKCuzB92', {
      email: 'jeremiascharts@gmail.com',
      firebase: { sign_in_provider: 'google.com' }
    }).firestore();
    const accountTwo = environment.authenticatedContext('rclVjht1DsSQRWAOyy2qSCwfEpz1', {
      email: 'aronjeremias0109@gmail.com',
      firebase: { sign_in_provider: 'google.com' }
    }).firestore();

    await assertFails(getDoc(doc(anonymous, 'classes', 'test')));
    await assertFails(setDoc(doc(anonymous, 'tasks', 'test'), { title: 'No' }));
    await assertFails(getDoc(doc(ordinary, 'classes', 'test')));
    await assertFails(setDoc(doc(ordinary, 'tasks', 'test'), { title: 'Tampoco' }));
    await assertSucceeds(setDoc(doc(accountOne, 'tasks', 'account-one'), { title: 'Cuenta 1' }));
    await assertSucceeds(getDoc(doc(accountOne, 'tasks', 'account-one')));
    await assertSucceeds(setDoc(doc(accountTwo, 'tasks', 'account-two'), { title: 'Cuenta 2' }));
    await assertSucceeds(getDoc(doc(accountTwo, 'tasks', 'account-two')));

    await disableNetwork(accountOne);
    let acknowledged = false;
    const pendingWrite = setDoc(doc(accountOne, 'tasks', 'offline-reconnect'), { title: 'Pendiente offline' })
      .then(() => { acknowledged = true; });
    await new Promise(resolve => setTimeout(resolve, 120));
    assert.equal(acknowledged, false, 'an offline write remains pending instead of becoming an error');
    await enableNetwork(accountOne);
    await pendingWrite;
    await assertSucceeds(getDocFromServer(doc(accountOne, 'tasks', 'offline-reconnect')));
  } finally {
    await environment.cleanup();
  }
  assert.ok(true);
});
