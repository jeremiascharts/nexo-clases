/** NEXO settings: device security, appearance and portable backup. */

import { store } from '../store/store.js';
import { createBackup, validateBackup } from '../utils/backup.js';
import { showDialog } from '../components/ui-elements.js';

function downloadBackup() {
  const backup = createBackup(store.getState());
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `nexo-backup-${backup.exportedAt.slice(0, 10)}.json`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  store.addToast('Backup exportado', 'success');
}

async function prepareImport(file) {
  if (!file) return;
  if (file.size > 10 * 1024 * 1024) {
    store.addToast('El backup supera el límite de 10 MB', 'danger');
    return;
  }
  let backup;
  try {
    backup = JSON.parse(await file.text());
  } catch {
    store.addToast('El archivo no contiene JSON válido', 'danger');
    return;
  }
  const validation = validateBackup(backup);
  if (!validation.valid) {
    store.addToast(validation.errors[0], 'danger');
    return;
  }
  const total = Object.values(validation.summary).reduce((sum, count) => sum + count, 0);
  showDialog({
    title: 'Importar backup',
    content: `<p class="body-standard">Se combinarán <strong>${total} registros</strong> con los datos actuales.</p><p class="caption-meta">Los identificadores coincidentes se actualizarán. NEXO no borrará registros que existan únicamente en este dispositivo.</p>`,
    confirmText: 'Combinar backup',
    cancelText: 'Conservar datos actuales',
    onConfirm: () => {
      store.importBackup(backup)
        .then(() => store.addToast('Backup importado y sincronizado', 'success'))
        .catch(error => {
          console.error('[NEXO Backup] Importación fallida.', error);
          store.addToast('No fue posible completar la importación', 'danger');
        });
    }
  });
}

export function render() {
  const state = store.getState();
  setTimeout(() => {
    document.getElementById('btn-lock-nexo')?.addEventListener('click', event => {
      event.currentTarget.disabled = true;
      store.lock();
    });
    document.getElementById('btn-export-backup')?.addEventListener('click', downloadBackup);
    const input = document.getElementById('backup-file-input');
    document.getElementById('btn-import-backup')?.addEventListener('click', () => input?.click());
    input?.addEventListener('change', () => {
      prepareImport(input.files?.[0]);
      input.value = '';
    });
  }, 0);

  return `<div class="page-shell settings-page">
    <header class="page-heading">
      <span class="label-caps">Preferencias del sistema</span>
      <h1 class="display-lg">Configuración</h1>
    </header>

    <section class="surface-card settings-section">
      <div class="settings-section-heading"><div><span class="label-caps">Protección universal</span><h2 class="title-2">Dispositivo autorizado</h2></div><span class="status-chip status-chip-success">Protegido</span></div>
      <p class="body-standard">Firebase valida esta sesión y Firestore rechaza cualquier lectura o escritura no autorizada.</p>
      <div class="settings-actions"><button type="button" class="btn btn-secondary" id="btn-lock-nexo">Bloquear NEXO</button></div>
    </section>

    <section class="surface-card settings-section">
      <div class="settings-section-heading"><div><span class="label-caps">Recuperación</span><h2 class="title-2">Backup de datos</h2></div></div>
      <p class="body-standard">Exporta un archivo JSON con tu semestre, horario y contenido académico. Al importar, NEXO valida y combina; nunca reemplaza todo silenciosamente.</p>
      <div class="settings-actions">
        <button type="button" class="btn btn-primary" id="btn-export-backup">Exportar datos</button>
        <button type="button" class="btn btn-secondary" id="btn-import-backup">Importar backup</button>
        <input class="sr-only" id="backup-file-input" type="file" accept="application/json,.json">
      </div>
    </section>

    <section class="surface-card settings-section">
      <h2 class="title-2">Apariencia</h2>
      <div class="settings-row">
        <div><strong>Modo oscuro</strong><span class="caption-meta">Usa materiales y contraste específicos para cada tema.</span></div>
        <button type="button" class="btn btn-secondary" onclick="store.toggleTheme()">${state.theme === 'light' ? 'Activar' : 'Desactivar'}</button>
      </div>
    </section>
  </div>`;
}
