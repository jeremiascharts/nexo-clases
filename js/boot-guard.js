(function installBootGuard() {
  function showBootError(reason) {
    console.error('[NEXO Boot] La aplicación no pudo iniciar.', reason);
    const overlay = document.getElementById('auth-screen-overlay');
    if (!overlay) return;
    overlay.style.display = 'flex';
    overlay.removeAttribute('aria-hidden');
    overlay.innerHTML = '';
    const panel = document.createElement('div');
    panel.className = 'auth-container boot-error-panel';
    panel.setAttribute('role', 'alert');
    const title = document.createElement('h1');
    title.className = 'title-2';
    title.textContent = 'NEXO necesita recargarse';
    const copy = document.createElement('p');
    copy.className = 'body-standard';
    copy.textContent = 'Tus datos remotos permanecen protegidos. Revisa la conexión y vuelve a intentarlo.';
    const detail = document.createElement('code');
    detail.className = 'caption-meta boot-error-detail';
    detail.textContent = String(reason?.message || reason || 'Error de inicio');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-primary';
    button.textContent = 'Recargar NEXO';
    button.onclick = () => location.reload();
    panel.append(title, copy, detail, button);
    overlay.appendChild(panel);
  }

  window.addEventListener('error', event => showBootError(event.error || event.message), { once: true });
  window.addEventListener('unhandledrejection', event => showBootError(event.reason), { once: true });
})();
