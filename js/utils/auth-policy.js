export const AUTHORIZED_EMAILS = Object.freeze([
  'jeremiascharts@gmail.com',
  'aronjeremias0109@gmail.com'
]);

export function isAuthorizedGoogleUser(user) {
  const email = String(user?.email || '').trim().toLowerCase();
  const usesGoogle = user?.providerData?.some(provider => provider.providerId === 'google.com');
  return Boolean(usesGoogle && AUTHORIZED_EMAILS.includes(email));
}

export function shouldUseRedirect({
  userAgent = globalThis.navigator?.userAgent || '',
  standalone = Boolean(globalThis.navigator?.standalone),
  displayModeStandalone = globalThis.matchMedia?.('(display-mode: standalone)').matches || false
} = {}) {
  const appleMobile = /iPhone|iPad|iPod/i.test(userAgent);
  const safari = /Safari/i.test(userAgent) && !/(Chrome|CriOS|Chromium|Edg|EdgiOS|FxiOS|OPR)/i.test(userAgent);
  return standalone || displayModeStandalone || appleMobile || safari;
}
