import test from 'node:test';
import assert from 'node:assert/strict';
import { AUTHORIZED_EMAILS, isAuthorizedGoogleUser, shouldUseRedirect } from '../js/utils/auth-policy.js';

const googleUser = email => ({ email, providerData: [{ providerId: 'google.com' }] });

test('only the two configured Google accounts pass the frontend policy', () => {
  assert.deepEqual(AUTHORIZED_EMAILS, ['jeremiascharts@gmail.com', 'aronjeremias0109@gmail.com']);
  assert.equal(isAuthorizedGoogleUser(googleUser('jeremiascharts@gmail.com')), true);
  assert.equal(isAuthorizedGoogleUser(googleUser(' ARONJEREMIAS0109@GMAIL.COM ')), true);
  assert.equal(isAuthorizedGoogleUser(googleUser('otra@gmail.com')), false);
  assert.equal(isAuthorizedGoogleUser({ email: AUTHORIZED_EMAILS[0], providerData: [{ providerId: 'password' }] }), false);
});

test('Safari, iPhone and installed PWA use redirect while Chrome desktop uses popup', () => {
  assert.equal(shouldUseRedirect({ userAgent: 'Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36' }), false);
  assert.equal(shouldUseRedirect({ userAgent: 'Mozilla/5.0 (Macintosh) Version/18.6 Safari/605.1.15' }), true);
  assert.equal(shouldUseRedirect({ userAgent: 'Mozilla/5.0 (iPhone) CriOS/140.0 Mobile/15E148 Safari/604.1' }), true);
  assert.equal(shouldUseRedirect({ userAgent: 'Mozilla/5.0 Chrome/140.0.0.0 Safari/537.36', displayModeStandalone: true }), true);
});
