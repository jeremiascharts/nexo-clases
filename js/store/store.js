/**
   NEXO Central State Store & CRUD Operations
 */

import { dbOperations } from '../firebase/db.js';
import { clearFirestoreCache } from '../firebase/config.js';
import { lockNexo } from '../firebase/auth.js';
import { generateAutoHilos } from '../utils/engine.js';
import {
  DEFAULT_SEMESTER,
  EMPTY_CLASS_CONTENT,
  SEMESTER_START,
  deterministicClassId,
  deterministicScheduleId,
  findClassForSlot,
  hasClassNotes,
  scheduleForDate,
  updateClassContent
} from '../utils/schedule.js';
import { mergeBackup } from '../utils/backup.js';
import { parseStoredJson } from '../utils/storage.js';
import { isTransientSyncError, syncRetryDelay } from '../utils/sync-policy.js';

const ACADEMIC_STORAGE_KEYS = ['materias', 'clases', 'conceptos', 'hilos', 'tareas', 'bitacora', 'evaluations', 'semester', 'schedule'];
const ARRAY_DATA_KEYS = ['materias', 'clases', 'conceptos', 'hilos', 'tareas', 'bitacora', 'evaluations', 'schedule'];

function safeStoredJson(key, fallback) {
  const raw = localStorage.getItem(`nexo_${key}`);
  const value = parseStoredJson(raw, fallback);
  if (raw != null && value === fallback) {
    console.warn(`[NEXO Recovery] Se ignoró almacenamiento local inválido: ${key}`);
  }
  return value;
}

async function removeRemoteDuplicates(collectionName, items) {
  const byId = new Map();
  const duplicates = [];
  items.forEach(item => {
    const current = byId.get(item.id);
    if (!current) {
      byId.set(item.id, item);
      return;
    }
    const keepCurrent = current._remoteId === current.id || item._remoteId !== item.id;
    duplicates.push(keepCurrent ? item : current);
    byId.set(item.id, keepCurrent ? current : item);
  });
  if (duplicates.length && navigator.onLine) {
    const results = await Promise.allSettled(duplicates.map(item =>
      dbOperations.delete(collectionName, item.id, item._remoteId)
    ));
    const failed = results.filter(result => result.status === 'rejected').length;
    if (failed) console.warn(`[NEXO Recovery] No se pudieron consolidar ${failed} duplicados en ${collectionName}.`);
  }
  return [...byId.values()];
}

class Store {
  constructor() {
    this.state = {
      activePage: localStorage.getItem('nexo_active_page') || 'estado-actual',
      theme: localStorage.getItem('nexo_theme') || 'light',
      authReady: false,
      isAuthenticated: false,
      toastQueue: [],
      syncStatus: navigator.onLine ? 'syncing' : 'offline',
      
      // Data models
      materias: [],
      clases: [],
      conceptos: [],
      hilos: [],
      tareas: [],
      bitacora: [],
      evaluations: [],
      semester: { ...DEFAULT_SEMESTER },
      schedule: [],
      
      // UI state
      searchOpen: false,
      activeMateriaId: localStorage.getItem('nexo_active_materia_id') || '',
      activeClaseId: ''
    };
    
    this.listeners = [];
    this.remoteTimers = new Map();
    this.remoteRetryTimers = new Map();
    this.remotePending = 0;
    this.remoteSequence = 0;
    this.authEpoch = 0;
    this.authUid = '';
    this.syncInFlightEpoch = null;
    this.syncRetryAttempt = 0;
    this.syncRetryTimer = null;
    this.legacyMigrationPending = false;
    this.applyTheme(this.state.theme);

    window.addEventListener('nexo:device-lock', () => {
      this.clearSensitiveState();
      this.setAuthState({ authorized: false });
    });
    window.addEventListener('offline', () => {
      clearTimeout(this.syncRetryTimer);
      this.syncRetryTimer = null;
      this.setSyncStatus('offline');
    });
    window.addEventListener('online', () => {
      clearTimeout(this.syncRetryTimer);
      this.syncRetryTimer = null;
      this.syncRetryAttempt = 0;
      this.setSyncStatus('syncing');
      if (this.state.isAuthenticated) this.syncWithRemote();
    });
  }

  getState() {
    return this.state;
  }

  subscribe(listener) {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter(l => l !== listener);
    };
  }

  notify(change = 'state', evaluate = false) {
    if (evaluate) this.evaluateContinuousIntelligence();
    this.listeners.forEach(listener => listener(this.state, change));
  }

  setSyncStatus(status) {
    if (this.state.syncStatus === status) return;
    this.state.syncStatus = status;
    window.dispatchEvent(new CustomEvent('nexo:sync-status', { detail: status }));
  }

  evaluateContinuousIntelligence() {
    // Generate auto hilos
    const newAutoHilos = generateAutoHilos(this.state);
    let updated = false;
    
    newAutoHilos.forEach(autoHilo => {
      const exists = this.state.hilos.some(h => h.id === autoHilo.id || h.title === autoHilo.title);
      if (!exists) {
        this.state.hilos.push(autoHilo);
        updated = true;
      }
    });

    if (updated) {
      this.saveLocal('hilos', this.state.hilos);
    }
  }

  setPage(page) {
    if (this.state.activePage !== page) {
      window.dispatchEvent(new CustomEvent('nexo:before-navigation', { detail: { from: this.state.activePage, to: page } }));
    }
    this.state.activePage = page;
    localStorage.setItem('nexo_active_page', page);
    this.notify('navigation');
  }

  setActiveMateria(id) {
    this.state.activeMateriaId = id;
    localStorage.setItem('nexo_active_materia_id', id);
  }

  setActiveClase(id) {
    if (this.state.activeClaseId !== id) {
      window.dispatchEvent(new CustomEvent('nexo:before-class-change', { detail: { fromId: this.state.activeClaseId, toId: id } }));
    }
    this.state.activeClaseId = id;
    localStorage.removeItem('nexo_active_clase_id');
  }

  openClassList(materiaId) {
    this.setActiveClase('');
    this.setActiveMateria(materiaId);
    this.setPage('clase');
  }

  openClass(classId) {
    let clase = this.state.clases.find(item => item.id === classId);
    if (!clase) return false;
    if (!clase.startTime) {
      const occurrences = scheduleForDate(this.state.schedule, clase.date, this.state.semester, this.state.materias).filter(item => item.materiaId === clase.materiaId);
      if (occurrences.length === 1) {
        const occurrence = occurrences[0];
        const timedClass = findClassForSlot(this.state.clases, occurrence);
        const claseHasData = hasClassNotes(clase.content) || Boolean(clase.observations?.trim());
        const timedHasData = timedClass && (hasClassNotes(timedClass.content) || Boolean(timedClass.observations?.trim()));
        if (timedClass && timedClass.id !== clase.id && claseHasData && !timedHasData) {
          this.state.clases = this.state.clases.filter(item => item.id !== timedClass.id);
          this.saveLocal('clases', this.state.clases);
          this.runRemote(() => dbOperations.delete('classes', timedClass.id, timedClass._remoteId));
        } else if (timedClass && timedClass.id !== clase.id && (!claseHasData || timedHasData)) {
          clase = timedClass;
        }
        if (!clase.startTime) {
          clase = { ...clase, scheduleId: occurrence.scheduleId, startTime: occurrence.startTime, endTime: occurrence.endTime };
          this.saveClase(clase, { silent: true });
        }
      }
    }
    this.setActiveClase(clase.id);
    this.setActiveMateria(clase.materiaId);
    this.setPage('clase');
    return true;
  }

  setSearchOpen(isOpen) {
    this.state.searchOpen = isOpen;
    this.notify('search');
  }

  toggleTheme() {
    const newTheme = this.state.theme === 'light' ? 'dark' : 'light';
    this.state.theme = newTheme;
    localStorage.setItem('nexo_theme', newTheme);
    this.applyTheme(newTheme);
    this.notify('theme');
  }

  applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
  }

  setAuthState(session) {
    const authorized = typeof session === 'object' ? Boolean(session?.authorized) : Boolean(session);
    const uid = authorized && typeof session === 'object' ? String(session.uid || '') : '';
    const wasAuthorized = this.state.isAuthenticated;
    if (wasAuthorized !== authorized || this.authUid !== uid) this.authEpoch += 1;
    this.authUid = uid;
    this.state.authReady = true;
    this.state.isAuthenticated = authorized;
    if (!authorized) {
      this.clearSensitiveState();
      this.notify('auth');
      return;
    }
    if (!wasAuthorized) this.hydrateLegacyStorage();
    this.notify('auth');
    if (!wasAuthorized) this.syncWithRemote();
  }

  hydrateLegacyStorage() {
    this.legacyMigrationPending = ACADEMIC_STORAGE_KEYS.some(key => localStorage.getItem(`nexo_${key}`) != null);
    if (!this.legacyMigrationPending) return;
    ARRAY_DATA_KEYS.forEach(key => {
      const value = safeStoredJson(key, []);
      this.state[key] = Array.isArray(value) ? value : [];
    });
    const semester = safeStoredJson('semester', DEFAULT_SEMESTER);
    this.state.semester = semester && typeof semester === 'object' && !Array.isArray(semester)
      ? { ...DEFAULT_SEMESTER, ...semester, startDate: SEMESTER_START }
      : { ...DEFAULT_SEMESTER };
  }

  clearLegacyStorage() {
    ACADEMIC_STORAGE_KEYS.forEach(key => localStorage.removeItem(`nexo_${key}`));
    this.legacyMigrationPending = false;
  }

  clearSensitiveState() {
    ARRAY_DATA_KEYS.forEach(key => { this.state[key] = []; });
    this.state.semester = { ...DEFAULT_SEMESTER };
    this.state.activeMateriaId = '';
    this.state.activeClaseId = '';
    this.state.searchOpen = false;
    this.remoteTimers.forEach(timer => clearTimeout(timer));
    this.remoteTimers.clear();
    this.remoteRetryTimers.forEach(timer => clearTimeout(timer));
    this.remoteRetryTimers.clear();
    clearTimeout(this.syncRetryTimer);
    this.syncRetryTimer = null;
    this.syncRetryAttempt = 0;
    this.remotePending = 0;
  }

  async lock() {
    this.clearLegacyStorage();
    this.clearSensitiveState();
    this.setAuthState(false);
    await lockNexo();
    location.reload();
  }

  addToast(message, type = 'info') {
    const id = Date.now() + Math.random().toString(36).substr(2, 5);
    const toast = { id, message, type };
    this.state.toastQueue.push(toast);
    this.notify('toast');
    
    setTimeout(() => {
      this.removeToast(id);
    }, 3000);
  }

  removeToast(id) {
    this.state.toastQueue = this.state.toastQueue.filter(t => t.id !== id);
    this.notify('toast');
  }

  // ==========================================================================
  // CRUD Methods (With Auto-Save & Sync)
  // ==========================================================================

  saveLocal(key, data) {
    if (!this.legacyMigrationPending || !ACADEMIC_STORAGE_KEYS.includes(key)) return;
    const storageKey = `nexo_${key}`;
    const serialized = JSON.stringify(data);
    if (localStorage.getItem(storageKey) !== serialized) {
      localStorage.setItem(storageKey, serialized);
    }
  }

  isCurrentSession(epoch) {
    return this.state.isAuthenticated && this.authEpoch === epoch;
  }

  runRemote(operation, { retryKey = `operation:${++this.remoteSequence}`, attempt = 0, epoch = this.authEpoch } = {}) {
    if (!this.isCurrentSession(epoch)) {
      if (!this.state.isAuthenticated) this.setSyncStatus('offline');
      return Promise.resolve(null);
    }
    this.remotePending++;
    this.setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
    return Promise.resolve()
      .then(operation)
      .then(result => {
        if (this.authEpoch === epoch) this.remotePending = Math.max(0, this.remotePending - 1);
        if (this.isCurrentSession(epoch) && this.remotePending === 0 && this.remoteRetryTimers.size === 0) {
          this.setSyncStatus(navigator.onLine ? 'saved' : 'offline');
        }
        return result;
      })
      .catch(error => {
        if (this.authEpoch === epoch) this.remotePending = Math.max(0, this.remotePending - 1);
        if (!this.isCurrentSession(epoch)) return;
        if (!navigator.onLine) {
          this.setSyncStatus('offline');
        } else if (isTransientSyncError(error) && attempt < 3) {
          const timer = setTimeout(() => {
            this.remoteRetryTimers.delete(retryKey);
            this.runRemote(operation, { retryKey, attempt: attempt + 1, epoch });
          }, syncRetryDelay(attempt));
          clearTimeout(this.remoteRetryTimers.get(retryKey));
          this.remoteRetryTimers.set(retryKey, timer);
          this.setSyncStatus('syncing');
        } else {
          this.setSyncStatus('error');
        }
        console.warn('[NEXO Sync]', error.message || error);
      });
  }

  queueRemote(key, operation, delay = 900) {
    clearTimeout(this.remoteTimers.get(key));
    clearTimeout(this.remoteRetryTimers.get(key));
    this.remoteRetryTimers.delete(key);
    this.setSyncStatus(navigator.onLine ? 'saving' : 'offline');
    this.remoteTimers.set(key, setTimeout(() => {
      this.remoteTimers.delete(key);
      this.runRemote(operation, { retryKey: key });
    }, delay));
  }

  // Logging Helper
  logActivity(activity, materiaId = '', claseId = '', type = 'actividad') {
    const log = {
      id: 'log-' + Date.now(),
      date: new Date().toISOString(),
      activity,
      materiaId,
      claseId,
      type
    };
    this.state.bitacora.unshift(log);
    this.saveLocal('bitacora', this.state.bitacora);
    this.runRemote(() => dbOperations.add('bitacora', log));
    return log;
  }

  saveCaptureLog(type, text, materiaId = '', claseId = '') {
    const label = type === 'idea' ? 'Idea' : 'Nota';
    const log = this.logActivity(`${label}: ${text}`, materiaId, claseId, type);
    this.notify('data');
    return log;
  }

  // Materias
  saveMateria(materia) {
    if (materia.id) {
      this.state.materias = this.state.materias.map(m => m.id === materia.id ? materia : m);
      this.logActivity(`Modificó materia: ${materia.nombre}`, materia.id);
      this.queueRemote(`classes:${materia.id}`, () => dbOperations.update('classes', materia.id, materia));
    } else {
      materia.id = 'mat-' + Date.now();
      materia.status = materia.status || 'activa';
      this.state.materias.push(materia);
      this.logActivity(`Creó materia: ${materia.nombre}`, materia.id);
      this.runRemote(() => dbOperations.add('classes', materia));
    }
    this.saveLocal('materias', this.state.materias);
    this.notify('data');
  }

  deleteMateria(id) {
    const materia = this.state.materias.find(m => m.id === id);
    const matName = materia?.nombre || '';
    this.state.materias = this.state.materias.filter(m => m.id !== id);
    this.saveLocal('materias', this.state.materias);
    this.logActivity(`Eliminó materia: ${matName}`);
    this.runRemote(() => dbOperations.delete('classes', id, materia?._remoteId));
    this.notify('data');
  }

  // Clases
  saveClase(clase, { silent = false, debounceRemote = false } = {}) {
    const existingSlot = !clase.id ? findClassForSlot(this.state.clases, clase) : null;
    if (existingSlot) return existingSlot;

    if (clase.id && this.state.clases.some(item => item.id === clase.id)) {
      const saved = { ...clase };
      this.state.clases = this.state.clases.map(c => c.id === saved.id ? saved : c);
      const operation = () => dbOperations.update('classes', saved.id, saved);
      if (debounceRemote) this.queueRemote(`classes:${clase.id}`, operation, 1200);
      else this.runRemote(operation);
    } else {
      clase.id = clase.id || deterministicClassId(clase) || `clase-${Date.now()}`;
      clase.content = clase.content || EMPTY_CLASS_CONTENT;
      clase.observations = clase.observations || '';
      this.state.clases.push(clase);
      this.logActivity(`Creó clase: ${clase.title}`, clase.materiaId, clase.id);
      this.runRemote(() => dbOperations.add('classes', clase));
    }
    this.saveLocal('clases', this.state.clases);
    if (!silent) this.notify('data', true);
    return clase;
  }

  saveClassContent(classId, content) {
    const clase = this.state.clases.find(item => item.id === classId);
    if (!clase) return false;
    this.state.clases = updateClassContent(this.state.clases, classId, content);
    const saved = { ...this.state.clases.find(item => item.id === classId) };
    this.saveLocal('clases', this.state.clases);
    this.queueRemote(`classes:${classId}`, () => dbOperations.update('classes', classId, saved), 1200);
    return true;
  }

  saveClassObservations(classId, observations) {
    const clase = this.state.clases.find(item => item.id === classId);
    if (!clase) return false;
    const saved = { ...clase, observations };
    this.state.clases = this.state.clases.map(item => item.id === classId ? saved : item);
    this.saveLocal('clases', this.state.clases);
    this.queueRemote(`classes:${classId}`, () => dbOperations.update('classes', classId, saved), 1200);
    return true;
  }

  closeClase(classId) {
    const clase = this.state.clases.find(item => item.id === classId);
    if (!clase) return false;
    const rawContent = (clase.content || '').replace(/<[^>]*>/g, '').trim();
    if (!rawContent || rawContent === 'Comienza a escribir apuntes de esta sesión...') {
      this.saveClassContent(classId, '<p>Sesión de clase finalizada.</p>');
    }
    const mat = this.state.materias.find(m => m.id === clase.materiaId);
    this.logActivity(`Cerró clase: ${clase.title || mat?.nombre || 'Clase'}`, clase.materiaId, clase.id);
    this.openClassList(clase.materiaId);
    return true;
  }

  deleteClase(id) {
    const clase = this.state.clases.find(c => c.id === id);
    this.state.clases = this.state.clases.filter(c => c.id !== id);
    this.saveLocal('clases', this.state.clases);
    this.runRemote(() => dbOperations.delete('classes', id, clase?._remoteId));
    this.notify('data', true);
  }

  // Conceptos
  saveConcepto(concepto) {
    if (concepto.id) {
      this.state.conceptos = this.state.conceptos.map(c => c.id === concepto.id ? concepto : c);
      this.queueRemote(`concepts:${concepto.id}`, () => dbOperations.update('concepts', concepto.id, concepto));
    } else {
      concepto.id = 'concept-' + Date.now();
      this.state.conceptos.push(concepto);
      this.logActivity(`Creó concepto: ${concepto.nombre}`, concepto.materia, concepto.clase);
      this.runRemote(() => dbOperations.add('concepts', concepto));
    }
    this.saveLocal('conceptos', this.state.conceptos);
    this.notify('data', true);
  }

  deleteConcepto(id) {
    const concepto = this.state.conceptos.find(c => c.id === id);
    this.state.conceptos = this.state.conceptos.filter(c => c.id !== id);
    this.saveLocal('conceptos', this.state.conceptos);
    this.runRemote(() => dbOperations.delete('concepts', id, concepto?._remoteId));
    this.notify('data', true);
  }

  // Hilos
  saveHilo(hilo) {
    if (hilo.id) {
      const oldState = this.state.hilos.find(h => h.id === hilo.id)?.status;
      this.state.hilos = this.state.hilos.map(h => h.id === hilo.id ? hilo : h);
      if (oldState !== hilo.status) {
        this.logActivity(`Cambió hilo a ${hilo.status}: ${hilo.title}`, hilo.materiaId, hilo.claseId);
      }
      this.queueRemote(`threads:${hilo.id}`, () => dbOperations.update('threads', hilo.id, hilo));
    } else {
      hilo.id = 'hilo-' + Date.now();
      hilo.status = hilo.status || 'abierto';
      this.state.hilos.push(hilo);
      this.logActivity(`Abrió hilo: ${hilo.title}`, hilo.materiaId, hilo.claseId);
      this.runRemote(() => dbOperations.add('threads', hilo));
    }
    this.saveLocal('hilos', this.state.hilos);
    this.notify('data');
  }

  deleteHilo(id) {
    const hilo = this.state.hilos.find(h => h.id === id);
    this.state.hilos = this.state.hilos.filter(h => h.id !== id);
    this.saveLocal('hilos', this.state.hilos);
    this.runRemote(() => dbOperations.delete('threads', id, hilo?._remoteId));
    this.notify('data');
  }

  // Tareas
  saveTarea(tarea) {
    if (tarea.id) {
      this.state.tareas = this.state.tareas.map(t => t.id === tarea.id ? tarea : t);
      this.queueRemote(`tasks:${tarea.id}`, () => dbOperations.update('tasks', tarea.id, tarea));
    } else {
      tarea.id = 'task-' + Date.now();
      this.state.tareas.push(tarea);
      this.logActivity(`Creó tarea: ${tarea.title}`, tarea.materia);
      this.runRemote(() => dbOperations.add('tasks', tarea));
    }
    this.saveLocal('tareas', this.state.tareas);
    this.notify('data', true);
  }

  deleteTarea(id) {
    const tarea = this.state.tareas.find(t => t.id === id);
    this.state.tareas = this.state.tareas.filter(t => t.id !== id);
    this.saveLocal('tareas', this.state.tareas);
    this.runRemote(() => dbOperations.delete('tasks', id, tarea?._remoteId));
    this.notify('data', true);
  }

  // Semester and weekly schedule. One compact config document avoids
  // materializing every future class in Firestore.
  saveSemesterSetup(config, rows) {
    const normalize = value => (value || '').trim().toLocaleLowerCase('es-CL');
    const materiasByName = new Map(this.state.materias.map(materia => [normalize(materia.nombre), materia]));
    const createdMaterias = [];
    const schedule = rows.map((row, index) => {
      let materia = materiasByName.get(normalize(row.subjectName));
      if (!materia) {
        materia = {
          id: `mat-${Date.now()}-${index}`,
          nombre: row.subjectName.trim(),
          color: 'blue',
          icono: '',
          semestre: '2026-2',
          description: '',
          professor: '',
          status: 'activa'
        };
        materiasByName.set(normalize(materia.nombre), materia);
        this.state.materias.push(materia);
        createdMaterias.push(materia);
      }
      const previous = this.state.schedule.find(block =>
        block.materiaId === materia.id && Number(block.day) === Number(row.day) &&
        block.startTime === row.startTime && block.endTime === row.endTime
      );
      return {
        id: previous?.id || deterministicScheduleId({ materiaId: materia.id, day: row.day, startTime: row.startTime, endTime: row.endTime }),
        materiaId: materia.id,
        day: Number(row.day),
        startTime: row.startTime,
        endTime: row.endTime
      };
    });

    this.state.semester = {
      ...DEFAULT_SEMESTER,
      ...this.state.semester,
      ...config,
      id: 'semester-current',
      kind: 'semester-config',
      startDate: SEMESTER_START
    };
    this.state.schedule = [...new Map(schedule.map(block => [block.id, block])).values()];
    this.saveLocal('materias', this.state.materias);
    this.saveLocal('semester', this.state.semester);
    this.saveLocal('schedule', this.state.schedule);

    const remoteConfig = { ...this.state.semester, schedule: this.state.schedule };
    this.runRemote(() => Promise.all([
      dbOperations.add('classes', remoteConfig),
      ...createdMaterias.map(materia => dbOperations.add('classes', materia))
    ]));
    this.logActivity(`Configuró el semestre desde ${SEMESTER_START} con ${this.state.schedule.length} bloques semanales`);
    this.notify('data');
  }

  openScheduledClass(scheduleId, date) {
    const block = this.state.schedule.find(item => item.id === scheduleId);
    if (!block) return false;
    const slot = { materiaId: block.materiaId, date, startTime: block.startTime, endTime: block.endTime };
    let clase = findClassForSlot(this.state.clases, slot);
    const legacyWithData = this.state.clases.filter(item => item.materiaId === block.materiaId && item.date === date && !item.startTime && (hasClassNotes(item.content) || item.observations?.trim()));
    if (clase && legacyWithData.length === 1 && !hasClassNotes(clase.content) && !clase.observations?.trim()) {
      this.openClass(legacyWithData[0].id);
      return this.state.clases.find(item => item.id === legacyWithData[0].id) || legacyWithData[0];
    }
    if (!clase) {
      const legacy = this.state.clases.filter(item => item.materiaId === block.materiaId && item.date === date && !item.startTime);
      const occurrences = scheduleForDate(this.state.schedule, date, this.state.semester, this.state.materias).filter(item => item.materiaId === block.materiaId);
      if (legacy.length === 1 && occurrences.length === 1) {
        clase = { ...legacy[0], scheduleId, startTime: block.startTime, endTime: block.endTime };
        this.saveClase(clase, { silent: true });
      }
    }
    if (!clase) {
      const materia = this.state.materias.find(item => item.id === block.materiaId);
      clase = this.saveClase({
        id: deterministicClassId(slot),
        scheduleId,
        materiaId: block.materiaId,
        title: materia?.nombre || 'Clase programada',
        professor: block.professor || '',
        room: block.room || '',
        date,
        startTime: block.startTime,
        endTime: block.endTime,
        content: EMPTY_CLASS_CONTENT,
        observations: ''
      }, { silent: true });
      this.logActivity(`Comenzó clase: ${clase.title}`, clase.materiaId, clase.id, 'clase');
    }
    this.openClass(clase.id);
    return clase;
  }

  // Evaluations
  saveEvaluation(evaluation) {
    const isEdit = Boolean(evaluation.id);
    if (!isEdit) evaluation.id = `evaluation-${Date.now()}`;
    const normalized = {
      ...evaluation,
      weight: Number(evaluation.weight) || 0,
      grade: evaluation.grade === '' || evaluation.grade == null ? '' : Number(evaluation.grade),
      status: evaluation.status || (evaluation.grade === '' || evaluation.grade == null ? 'pendiente' : 'realizada')
    };
    if (isEdit) {
      this.state.evaluations = this.state.evaluations.map(item => item.id === normalized.id ? normalized : item);
      this.queueRemote(`evaluations:${normalized.id}`, () => dbOperations.update('evaluations', normalized.id, normalized));
    } else {
      this.state.evaluations.push(normalized);
      this.runRemote(() => dbOperations.add('evaluations', normalized));
    }
    this.saveLocal('evaluations', this.state.evaluations);
    this.logActivity(`${isEdit ? 'Actualizó' : 'Creó'} evaluación: ${normalized.name}`, normalized.materiaId, '', 'evaluacion');
    this.notify('data');
  }

  deleteEvaluation(id) {
    const evaluation = this.state.evaluations.find(item => item.id === id);
    this.state.evaluations = this.state.evaluations.filter(item => item.id !== id);
    this.saveLocal('evaluations', this.state.evaluations);
    this.runRemote(() => dbOperations.delete('evaluations', id, evaluation?._remoteId));
    this.notify('data');
  }

  saveTargetGrade(materiaId, targetGrade) {
    const materia = this.state.materias.find(item => item.id === materiaId);
    if (!materia) return;
    materia.targetGrade = Number(targetGrade);
    this.saveLocal('materias', this.state.materias);
    this.queueRemote(`classes:${materia.id}`, () => dbOperations.update('classes', materia.id, materia));
  }

  async importBackup(backup) {
    if (!this.state.isAuthenticated) throw new Error('NEXO está bloqueado');
    const merged = mergeBackup(this.state, backup);
    Object.assign(this.state, merged);
    const writes = [
      ...merged.materias.map(item => dbOperations.add('classes', item)),
      ...merged.clases.map(item => dbOperations.add('classes', item)),
      ...merged.conceptos.map(item => dbOperations.add('concepts', item)),
      ...merged.hilos.map(item => dbOperations.add('threads', item)),
      ...merged.tareas.map(item => dbOperations.add('tasks', item)),
      ...merged.bitacora.map(item => dbOperations.add('bitacora', item)),
      ...merged.evaluations.map(item => dbOperations.add('evaluations', item)),
      dbOperations.add('classes', { ...merged.semester, id: 'semester-current', kind: 'semester-config', schedule: merged.schedule })
    ];
    this.setSyncStatus('syncing');
    await Promise.all(writes);
    this.setSyncStatus('saved');
    this.notify('data', true);
  }

  // Background Sync from remote Firestore
  async syncWithRemote() {
    if (!this.state.isAuthenticated) return;
    const epoch = this.authEpoch;
    if (this.syncInFlightEpoch === epoch) return;
    this.syncInFlightEpoch = epoch;
    this.setSyncStatus(navigator.onLine ? 'syncing' : 'offline');
    try {
      const serverOnly = this.legacyMigrationPending && navigator.onLine;
      // The pre-Auth release may have left unauthenticated Firestore mutations
      // in IndexedDB. Legacy localStorage is hydrated first, then that stale
      // cache is cleared before the protected one-time migration.
      if (serverOnly) await clearFirestoreCache();
      const localBeforeMigration = this.legacyMigrationPending ? {
        materias: [...this.state.materias], clases: [...this.state.clases], conceptos: [...this.state.conceptos],
        hilos: [...this.state.hilos], tareas: [...this.state.tareas], bitacora: [...this.state.bitacora],
        evaluations: [...this.state.evaluations], semester: { ...this.state.semester }, schedule: [...this.state.schedule]
      } : null;
      const merge = (remote, local) => {
        if (!localBeforeMigration) return remote;
        const byId = new Map(remote.map(item => [item.id, item]));
        local.forEach(item => { if (item?.id) byId.set(item.id, { ...byId.get(item.id), ...item }); });
        return [...byId.values()];
      };
      let [remoteMaterias, remoteConceptos, remoteHilos, remoteTareas, remoteBitacora, remoteEvaluations] = await Promise.all([
        dbOperations.getAll('classes', { serverOnly }),
        dbOperations.getAll('concepts', { serverOnly }),
        dbOperations.getAll('threads', { serverOnly }),
        dbOperations.getAll('tasks', { serverOnly }),
        dbOperations.getAll('bitacora', { serverOnly }),
        dbOperations.getAll('evaluations', { serverOnly })
      ]);

      [remoteMaterias, remoteConceptos, remoteHilos, remoteTareas, remoteBitacora, remoteEvaluations] = await Promise.all([
        removeRemoteDuplicates('classes', remoteMaterias),
        removeRemoteDuplicates('concepts', remoteConceptos),
        removeRemoteDuplicates('threads', remoteHilos),
        removeRemoteDuplicates('tasks', remoteTareas),
        removeRemoteDuplicates('bitacora', remoteBitacora),
        removeRemoteDuplicates('evaluations', remoteEvaluations)
      ]);
      if (!this.isCurrentSession(epoch)) return;

      if (remoteMaterias && remoteMaterias.length > 0) {
        // filter out elements that are classes vs subjects
        const subjects = merge(remoteMaterias.filter(m => m.id.startsWith('mat-')), localBeforeMigration?.materias || []);
        const classes = merge(remoteMaterias.filter(m => m.id.startsWith('clase-')), localBeforeMigration?.clases || []);
        const semesterConfig = remoteMaterias.find(m => m.kind === 'semester-config' || m.id === 'semester-current');
        
        if (subjects.length > 0) {
          this.state.materias = subjects;
          this.saveLocal('materias', subjects);
        }
        if (classes.length > 0) {
          this.state.clases = classes;
          this.saveLocal('clases', classes);
        }
        if (semesterConfig) {
          const { schedule = [], ...semester } = semesterConfig;
          this.state.semester = { ...DEFAULT_SEMESTER, ...semester, startDate: SEMESTER_START };
          this.state.schedule = schedule;
          this.saveLocal('semester', this.state.semester);
          this.saveLocal('schedule', schedule);
          if (semesterConfig.startDate !== SEMESTER_START) {
            await dbOperations.update('classes', semesterConfig.id, { ...semesterConfig, startDate: SEMESTER_START });
          }
        } else {
          await dbOperations.add('classes', { ...this.state.semester, id: 'semester-current', kind: 'semester-config', startDate: SEMESTER_START, schedule: this.state.schedule });
        }
      }

      if (remoteConceptos) {
        this.state.conceptos = merge(remoteConceptos, localBeforeMigration?.conceptos || []);
        this.saveLocal('conceptos', this.state.conceptos);
      }

      if (remoteHilos) {
        this.state.hilos = merge(remoteHilos, localBeforeMigration?.hilos || []);
        this.saveLocal('hilos', this.state.hilos);
      }
      
      if (remoteTareas) {
        this.state.tareas = merge(remoteTareas, localBeforeMigration?.tareas || []);
        this.saveLocal('tareas', this.state.tareas);
      }

      if (remoteBitacora) {
        this.state.bitacora = merge(remoteBitacora, localBeforeMigration?.bitacora || []).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
        this.saveLocal('bitacora', this.state.bitacora);
      }

      if (remoteEvaluations) {
        this.state.evaluations = merge(remoteEvaluations, localBeforeMigration?.evaluations || []);
        this.saveLocal('evaluations', this.state.evaluations);
      }

      if (localBeforeMigration && navigator.onLine) {
        await Promise.all([
          ...localBeforeMigration.materias.map(item => dbOperations.add('classes', item)),
          ...localBeforeMigration.clases.map(item => dbOperations.add('classes', item)),
          ...localBeforeMigration.conceptos.map(item => dbOperations.add('concepts', item)),
          ...localBeforeMigration.hilos.map(item => dbOperations.add('threads', item)),
          ...localBeforeMigration.tareas.map(item => dbOperations.add('tasks', item)),
          ...localBeforeMigration.bitacora.map(item => dbOperations.add('bitacora', item)),
          ...localBeforeMigration.evaluations.map(item => dbOperations.add('evaluations', item)),
          dbOperations.add('classes', { ...localBeforeMigration.semester, id: 'semester-current', kind: 'semester-config', schedule: localBeforeMigration.schedule })
        ]);
        this.clearLegacyStorage();
      }

      if (!this.isCurrentSession(epoch)) return;
      this.syncRetryAttempt = 0;
      this.setSyncStatus(navigator.onLine ? 'saved' : 'offline');
      this.notify('data', true);
    } catch (e) {
      if (!this.isCurrentSession(epoch)) return;
      if (!navigator.onLine) {
        this.setSyncStatus('offline');
      } else if (isTransientSyncError(e) && this.syncRetryAttempt < 3) {
        const attempt = this.syncRetryAttempt++;
        this.setSyncStatus('syncing');
        clearTimeout(this.syncRetryTimer);
        this.syncRetryTimer = setTimeout(() => {
          this.syncRetryTimer = null;
          if (this.isCurrentSession(epoch)) this.syncWithRemote();
        }, syncRetryDelay(attempt));
      } else {
        this.setSyncStatus('error');
      }
      console.error('[NEXO Sync] La sincronización inicial falló; se conservará el estado local y se reintentará cuando corresponda.', e);
    } finally {
      if (this.syncInFlightEpoch === epoch) this.syncInFlightEpoch = null;
    }
  }
}

export const store = new Store();
export default store;
