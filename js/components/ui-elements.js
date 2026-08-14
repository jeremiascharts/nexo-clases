/**
   NEXO UI Elements Library
   Defines atomic components returning HTML strings, compatible with Apple Design.
 */

const iconPaths = {
  spark: '<path d="M12 2l1.65 6.35L20 10l-6.35 1.65L12 18l-1.65-6.35L4 10l6.35-1.65L12 2Z"/>',
  today: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18"/><circle cx="12" cy="15" r="2.5"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4M16 3v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
  knowledge: '<path d="M4 5.5A3.5 3.5 0 0 1 7.5 2H11v18H7.5A3.5 3.5 0 0 0 4 23V5.5ZM20 5.5A3.5 3.5 0 0 0 16.5 2H13v18h3.5a3.5 3.5 0 0 1 3.5 3V5.5Z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.83 2.83-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1.03 1.56V21h-4v-.08A1.7 1.7 0 0 0 9 19.37a1.7 1.7 0 0 0-1.88.34l-.06.06-2.83-2.83.06-.06A1.7 1.7 0 0 0 4.63 15 1.7 1.7 0 0 0 3.08 14H3v-4h.08A1.7 1.7 0 0 0 4.63 9a1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.83-2.83.06.06A1.7 1.7 0 0 0 9 4.63 1.7 1.7 0 0 0 10 3.08V3h4v.08A1.7 1.7 0 0 0 15 4.63a1.7 1.7 0 0 0 1.88-.34l.06-.06 2.83 2.83-.06.06A1.7 1.7 0 0 0 19.37 9 1.7 1.7 0 0 0 20.92 10H21v4h-.08A1.7 1.7 0 0 0 19.4 15Z"/>',
  semesters: '<path d="M3 21h18M5 18h14M6 9v9M10 9v9M14 9v9M18 9v9M4 9h16L12 3 4 9Z"/>',
  class: '<rect x="3" y="4" width="18" height="14" rx="3"/><path d="M8 22h8M12 18v4M8 9h8M8 13h5"/>',
  notes: '<path d="M6 2h9l4 4v16H6V2Z"/><path d="M14 2v5h5M9 12h6M9 16h6"/>',
  log: '<path d="M5 3h14v18H5zM8 7h8M8 11h8M8 15h5"/>',
  threads: '<path d="M10 13a5 5 0 0 0 7.54.54l2-2a5 5 0 0 0-7.07-7.07l-1.15 1.15M14 11a5 5 0 0 0-7.54-.54l-2 2a5 5 0 0 0 7.07 7.07l1.15-1.15"/>',
  tasks: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="m8 12 2.5 2.5L16 9"/>',
  sidebar: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M9 4v16M6 8h.01M6 12h.01M6 16h.01"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  moon: '<path d="M20.5 15.3A9 9 0 0 1 8.7 3.5 9 9 0 1 0 20.5 15.3Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/>',
  lock: '<rect x="4" y="10" width="16" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3"/>'
};

export function Icon(name) {
  return `<svg class="icon icon-${name}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${iconPaths[name] || iconPaths.spark}</svg>`;
}

// Button Component
export function Button({ text, variant = 'secondary', id = '', onClick = '', disabled = false, fullWidth = false }) {
  const widthClass = fullWidth ? ' btn-block' : '';
  const idAttr = id ? `id="${id}"` : '';
  const clickAttr = onClick ? `onclick="${onClick}"` : '';
  const disabledAttr = disabled ? 'disabled' : '';
  
  return `
    <button type="button" ${idAttr} ${clickAttr} class="btn btn-${variant}${widthClass}" ${disabledAttr}>
      ${text}
    </button>
  `;
}

// Card Component
export function Card({ title, content, meta = '', actions = '', glass = false, borderState = '' }) {
  const panelClass = glass ? 'glass-panel' : 'surface-card';
  const stateClass = borderState ? ` card-state card-state-${borderState}` : '';
  
  return `
    <article class="${panelClass}${stateClass}">
      ${title ? `<h3 class="title-3 card-title">${title}</h3>` : ''}
      <div class="body-standard card-content">${content}</div>
      <footer class="card-footer">
        ${meta ? `<span class="caption-meta">${meta}</span>` : '<span></span>'}
        ${actions ? `<div class="card-actions">${actions}</div>` : ''}
      </footer>
    </article>
  `;
}

// Input Component
export function Input({ label, type = 'text', id, placeholder = '', value = '', required = false }) {
  return `
    <div class="form-group">
      ${label ? `<label class="form-label" for="${id}">${label}</label>` : ''}
      <input type="${type}" id="${id}" class="input-field" placeholder="${placeholder}" value="${value}" ${required ? 'required' : ''}>
    </div>
  `;
}

// Select Component
export function Select({ label, id, options = [], value = '' }) {
  const optsHtml = options.map(opt => {
    const selected = opt.value === value ? 'selected' : '';
    return `<option value="${opt.value}" ${selected}>${opt.label}</option>`;
  }).join('');
  
  return `
    <div class="form-group">
      ${label ? `<label class="form-label" for="${id}">${label}</label>` : ''}
      <select id="${id}" class="select-field">
        ${optsHtml}
      </select>
    </div>
  `;
}

// Modal/Dialog window renderer helper (injects into document body)
export function showDialog({ title, content, confirmText = 'Aceptar', cancelText = 'Cancelar', onConfirm = null }) {
  const dialogId = 'nexo-dynamic-dialog';
  let dialogEl = document.getElementById(dialogId);
  if (!dialogEl) {
    dialogEl = document.createElement('div');
    dialogEl.id = dialogId;
    dialogEl.className = 'modal-overlay';
    document.body.appendChild(dialogEl);
  }
  
  dialogEl.innerHTML = `
    <div class="modal-window glass-elevated" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      <div class="bottom-sheet-drag-handle"></div>
      <div class="modal-header">
        <h3 class="title-3" id="dialog-title">${title}</h3>
        <button type="button" class="btn btn-icon btn-ghost" id="dialog-close-btn" aria-label="Cerrar diálogo">✕</button>
      </div>
      <div class="modal-body">
        ${content}
      </div>
      <div class="modal-footer">
        <button type="button" class="btn btn-secondary" id="dialog-cancel-btn">${cancelText}</button>
        <button type="button" class="btn btn-primary" id="dialog-confirm-btn">${confirmText}</button>
      </div>
    </div>
  `;
  
  dialogEl.style.display = 'flex';
  setTimeout(() => dialogEl.classList.add('active'), 10);
  
  const previouslyFocused = document.activeElement;
  const close = () => {
    dialogEl.classList.remove('active');
    setTimeout(() => {
      dialogEl.style.display = 'none';
      previouslyFocused?.focus?.();
    }, 250);
  };
  
  dialogEl.querySelector('#dialog-close-btn').onclick = close;
  dialogEl.querySelector('#dialog-cancel-btn').onclick = close;
  dialogEl.querySelector('#dialog-confirm-btn').onclick = () => {
    if (onConfirm && onConfirm() === false) return;
    close();
  };
  dialogEl.onkeydown = (event) => {
    if (event.key === 'Escape') close();
    if (event.key !== 'Tab') return;
    const focusable = [...dialogEl.querySelectorAll('button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])')]
      .filter(element => element.offsetParent !== null);
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };
  dialogEl.querySelector('#dialog-confirm-btn').focus();
}
