/** Escape user-authored text before interpolating it into UI templates. */
export const escapeHtml = value => String(value || '').replace(/[&<>'"]/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
}[character]));
