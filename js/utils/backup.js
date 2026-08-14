const ARRAY_KEYS = ['materias', 'clases', 'conceptos', 'hilos', 'tareas', 'bitacora', 'evaluations', 'schedule'];

function clean(value) {
  return JSON.parse(JSON.stringify(value, (key, item) => key === '_remoteId' ? undefined : item));
}

export function createBackup(state, now = new Date()) {
  return clean({
    format: 'nexo-backup',
    version: 1,
    exportedAt: now.toISOString(),
    semester: state.semester || {},
    ...Object.fromEntries(ARRAY_KEYS.map(key => [key, Array.isArray(state[key]) ? state[key] : []]))
  });
}

export function validateBackup(value) {
  const errors = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) errors.push('El archivo no contiene un objeto válido.');
  if (value?.format !== 'nexo-backup' || value?.version !== 1) errors.push('El formato o la versión del backup no es compatible.');
  if (!value?.semester || typeof value.semester !== 'object' || Array.isArray(value.semester)) errors.push('Falta la configuración del semestre.');
  ARRAY_KEYS.forEach(key => {
    if (!Array.isArray(value?.[key])) {
      errors.push(`La sección ${key} no es válida.`);
      return;
    }
    if (key !== 'schedule' && value[key].some(item => !item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id)) {
      errors.push(`La sección ${key} contiene registros sin identificador.`);
    }
    if (key === 'schedule' && value[key].some(item =>
      !item || typeof item !== 'object' || !item.id || !item.materiaId ||
      !Number.isInteger(Number(item.day)) || !item.startTime || !item.endTime
    )) errors.push('El horario contiene bloques incompletos.');
  });
  return {
    valid: errors.length === 0,
    errors,
    summary: Object.fromEntries(ARRAY_KEYS.map(key => [key, Array.isArray(value?.[key]) ? value[key].length : 0]))
  };
}

export function mergeBackup(current, backup) {
  const result = { semester: { ...(current.semester || {}), ...(backup.semester || {}) } };
  ARRAY_KEYS.forEach(key => {
    if (key === 'schedule') {
      result.schedule = clean(backup.schedule);
      return;
    }
    const records = new Map((current[key] || []).map(item => [item.id, item]));
    backup[key].forEach(item => {
      const previous = records.get(item.id);
      records.set(item.id, { ...(previous?._remoteId ? { _remoteId: previous._remoteId } : {}), ...clean(item) });
    });
    result[key] = [...records.values()];
  });
  return result;
}

export { ARRAY_KEYS as BACKUP_ARRAY_KEYS };
