/**
   NEXO Knowledge & Intelligence Engine
   Pure local, deterministic rules for mapping, tracking, and prioritizing.
 */

import { calculateRequiredAverage, isValidGrade, roundGrade } from './grades.js';

// Stop words to filter out during text scanning
const SPANISH_STOP_WORDS = new Set([
  'el', 'la', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'o', 'u', 'e', 
  'de', 'del', 'al', 'con', 'para', 'por', 'sin', 'sobre', 'en', 'entre', 
  'hacia', 'hasta', 'desde', 'durante', 'mediante', 'que', 'como', 'cuando', 
  'donde', 'quien', 'cual', 'cuyo', 'este', 'esta', 'estos', 'estas', 'ese', 
  'esa', 'esos', 'esas', 'aquel', 'aquella', 'se', 'lo', 'le', 'les', 'me', 
  'te', 'nos', 'os', 'su', 'sus', 'mi', 'tu', 'es', 'son', 'era', 'ser', 
  'estar', 'haber', 'hacer', 'tener', 'poder', 'pero', 'mas', 'mas', 'muy', 
  'solo', 'tambien', 'así', 'cada', 'todo', 'todos', 'sobre', 'entre'
]);

export function toLocalDateKey(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
   Helper: Extract keywords from a text string
 */
function extractKeywords(text = '') {
  if (!text) return [];
  // Strip HTML
  const cleanText = text.replace(/<[^>]*>/g, ' ');
  const words = cleanText.toLowerCase()
    .replace(/[.,\/#!$%\^&\*;:{}=\-_`~()?"'“]/g, '')
    .split(/\s+/);
    
  return words.filter(word => 
    word.length > 3 && 
    !SPANISH_STOP_WORDS.has(word) && 
    !/^\d+$/.test(word)
  );
}

/**
   Knowledge Engine - Auto-Relation suggester
 */
export function suggestRelations(concept, state) {
  const suggestions = [];
  const conceptKeywords = new Set(extractKeywords(concept.nombre + ' ' + concept.explicacion));
  
  if (conceptKeywords.size === 0) return suggestions;

  // Check other concepts
  state.conceptos.forEach(other => {
    if (other.id === concept.id) return;
    const otherKeywords = extractKeywords(other.nombre + ' ' + other.explicacion);
    const overlap = otherKeywords.filter(word => conceptKeywords.has(word));
    
    // Shared tags also count
    const sharedTags = other.tags.filter(t => concept.tags.includes(t));
    
    if (overlap.length >= 2 || sharedTags.length >= 1) {
      suggestions.push({
        id: other.id,
        type: 'Concepto',
        title: other.nombre,
        reason: overlap.length >= 2 
          ? `Coincidencia de términos: ${overlap.slice(0, 2).join(', ')}`
          : `Etiqueta compartida: #${sharedTags[0]}`
      });
    }
  });

  // Check classes
  state.clases.forEach(clase => {
    const classKeywords = extractKeywords(clase.title + ' ' + clase.content + ' ' + clase.observations);
    const overlap = classKeywords.filter(word => conceptKeywords.has(word));
    
    if (overlap.length >= 2) {
      suggestions.push({
        id: clase.id,
        type: 'Clase',
        title: clase.title,
        reason: `Menciones en apuntes: ${overlap.slice(0, 2).join(', ')}`
      });
    }
  });

  return suggestions;
}

/**
   Hilos Automáticos Generator
   Identifies potential gaps and suggest hilos without creating duplicates
 */
export function generateAutoHilos(state) {
  const autoHilos = [];
  const todayStr = toLocalDateKey();
  const hiloTitles = state.hilos.map(h => h.title || '').join('\n');
  const hiloClaseIds = new Set(state.hilos.map(h => h.claseId).filter(Boolean));

  // 1. Check overdue tasks
  state.tareas.forEach(t => {
    if (!t.completed && t.date < todayStr) {
      const exists = hiloTitles.includes(t.title);
      if (!exists) {
        autoHilos.push({
          id: `auto-hilo-task-${t.id}`,
          title: `Tarea Atrasada: ${t.title}`,
          reason: `La tarea relacionada con la materia no ha sido completada y superó su fecha límite (${t.date}).`,
          materiaId: t.materia,
          status: 'abierto',
          priority: t.priority,
          isAuto: true
        });
      }
    }
  });

  // 2. Check classes without summary or empty notes
  state.clases.forEach(c => {
    const cleanContent = (c.content || '').replace(/<[^>]*>/g, '').trim();
    if (!cleanContent || cleanContent.includes('Comienza a escribir apuntes') || cleanContent.length < 50) {
      const exists = hiloTitles.includes(c.title) || hiloClaseIds.has(c.id);
      if (!exists) {
        autoHilos.push({
          id: `auto-hilo-class-${c.id}`,
          title: `Completar Apuntes: ${c.title}`,
          reason: `Esta sesión de clase quedó registrada pero sus apuntes están vacíos o incompletos.`,
          materiaId: c.materiaId,
          claseId: c.id,
          status: 'abierto',
          priority: 'media',
          isAuto: true
        });
      }
    }
  });

  // 3. Concepts not reviewed or not fully understood
  state.conceptos.forEach(con => {
    if (con.estado === 'descubierto' || con.estado === 'comprendido') {
      const exists = hiloTitles.includes(con.nombre);
      if (!exists) {
        autoHilos.push({
          id: `auto-hilo-concept-${con.id}`,
          title: `Estudiar Concepto: ${con.nombre}`,
          reason: `Este concepto clave fue registrado pero requiere práctica para consolidarse.`,
          materiaId: con.materia,
          status: 'abierto',
          priority: 'baja',
          isAuto: true
        });
      }
    }
  });

  return autoHilos;
}

/**
   Deterministic priority snapshot for Estado Actual.
   It ranks existing academic objects without changing their state.
 */
export function prioritizeContinuity(state, now = new Date()) {
  const today = toLocalDateKey(now);
  const todayMs = Date.parse(`${today}T00:00:00Z`);
  const materiasById = new Map(state.materias.map(m => [m.id, m]));
  const activeHilos = state.hilos.filter(h => h.status !== 'resuelto' && h.status !== 'consolidado');
  const candidates = [];

  const materiaName = id => materiasById.get(id)?.nombre || 'General';
  const daysUntil = date => {
    const value = Date.parse(`${date}T00:00:00Z`);
    return Number.isFinite(value) ? Math.round((value - todayMs) / 86400000) : 30;
  };
  const priorityScore = priority => ({ alta: 4, media: 2, baja: 0 }[priority] || 0);
  const add = candidate => candidates.push(candidate);

  state.tareas.filter(t => !t.completed).forEach(task => {
    const days = daysUntil(task.date);
    const relatedHilo = activeHilos.find(h => h.materiaId && h.materiaId === task.materia && !h.isAuto);
    const isEvaluation = task.type === 'evaluacion' || /evaluaci[oó]n|prueba|examen/i.test(task.title || '');
    let urgency = days < 0 ? 6 : days === 0 ? 5 : days <= 3 ? 4 : days <= 7 ? 2 : 1;
    if (isEvaluation) urgency += 3;
    const reasons = [];
    if (days < 0) reasons.push('superó su fecha');
    else if (days === 0) reasons.push('vence hoy');
    else if (days <= 3) reasons.push(`vence en ${days} días`);
    else reasons.push('tiene una fecha definida');
    if (relatedHilo) reasons.push('hay un hilo abierto en la misma materia');
    if (isEvaluation) reasons.push('corresponde a una evaluación');
    add({
      kind: isEvaluation ? 'evaluacion' : 'tarea',
      title: isEvaluation ? `Preparar ${task.title}` : task.title,
      reason: `Conviene hacerlo ahora porque ${reasons.join(' y ')}.`,
      context: materiaName(task.materia),
      page: 'tareas',
      score: 5 + urgency + priorityScore(task.priority) + (relatedHilo ? 2 : 0),
      due: task.date || '9999-12-31'
    });
  });

  (state.evaluations || []).filter(evaluation => !isValidGrade(evaluation.grade, state.semester?.gradeScale) && evaluation.date).forEach(evaluation => {
    const days = daysUntil(evaluation.date);
    if (days > 14) return;
    const subjectEvaluations = state.evaluations.filter(item => item.materiaId === evaluation.materiaId);
    const materia = materiasById.get(evaluation.materiaId);
    const target = Number(materia?.targetGrade ?? state.semester?.gradeScale?.passing ?? 4);
    const requirement = calculateRequiredAverage(subjectEvaluations, target, {}, state.semester?.gradeScale);
    const timing = days < 0 ? 'está atrasada' : days === 0 ? 'es hoy' : days === 1 ? 'es mañana' : `es en ${days} días`;
    const gradeReason = requirement.status === 'possible'
      ? ` Para alcanzar un ${target.toLocaleString('es-CL')}, necesitas aproximadamente un ${roundGrade(requirement.required, 1).toLocaleString('es-CL')} de promedio en lo pendiente.`
      : '';
    add({
      kind: 'evaluacion',
      title: `Preparar ${evaluation.name}`,
      reason: `${evaluation.type || 'La evaluación'} ${timing}.${gradeReason}`,
      context: materiaName(evaluation.materiaId),
      page: 'evaluaciones',
      materiaId: evaluation.materiaId,
      score: 8 + (days <= 0 ? 6 : days <= 3 ? 4 : days <= 7 ? 2 : 0),
      due: evaluation.date
    });
  });

  activeHilos.forEach(hilo => {
    if (hilo.isAuto && /^auto-hilo-task-/.test(hilo.id || '')) return;
    if (hilo.isAuto && /^auto-hilo-class-/.test(hilo.id || '')) return;
    const linkedClass = hilo.claseId && state.clases.some(c => c.id === hilo.claseId);
    add({
      kind: 'hilo',
      title: `Resolver ${hilo.title}`,
      reason: `Este hilo mantiene un asunto inconcluso${linkedClass ? ' dentro de una clase' : ''}${hilo.reason ? `: ${hilo.reason}` : '.'}`,
      context: materiaName(hilo.materiaId),
      page: 'hilos',
      score: 5 + priorityScore(hilo.priority) + (linkedClass ? 2 : 0),
      due: '9999-12-31'
    });
  });

  state.conceptos.filter(c => c.nextReviewDate && c.nextReviewDate <= today).forEach(concept => {
    const overdueDays = Math.max(0, -daysUntil(concept.nextReviewDate));
    const relatedHilo = activeHilos.some(h => h.materiaId === concept.materia || (h.title || '').includes(concept.nombre));
    add({
      kind: 'revision',
      title: `Repasar ${concept.nombre}`,
      reason: `Tiene una revisión pendiente${relatedHilo ? ' y un hilo abierto relacionado' : ''}.`,
      context: materiaName(concept.materia),
      page: 'notas',
      score: 7 + Math.min(3, overdueDays) + (relatedHilo ? 2 : 0),
      due: concept.nextReviewDate
    });
  });

  state.clases.forEach(clase => {
    const content = (clase.content || '').replace(/<[^>]*>/g, '').trim();
    const days = daysUntil(clase.date);
    if (days <= 0 && (content.length < 50 || content.includes('Comienza a escribir'))) {
      add({
        kind: 'clase',
        title: `Cerrar ${clase.title}`,
        reason: 'La sesión ya ocurrió y todavía necesita un cierre breve para conservar continuidad.',
        context: materiaName(clase.materiaId),
        page: 'clase',
        materiaId: clase.materiaId,
        claseId: clase.id,
        score: 6 + (days === 0 ? 3 : 1),
        due: clase.date || '9999-12-31'
      });
    }
  });

  if (state.materias.length > 0) {
    const lastActivity = new Map(state.materias.map(m => [m.id, 0]));
    state.bitacora.forEach(log => {
      if (log.materiaId && lastActivity.has(log.materiaId)) {
        lastActivity.set(log.materiaId, Math.max(lastActivity.get(log.materiaId), Date.parse(log.date) || 0));
      }
    });
    const abandoned = [...lastActivity.entries()].sort((a, b) => a[1] - b[1])[0];
    if (abandoned) add({
      kind: 'continuidad',
      title: `Retomar ${materiaName(abandoned[0])}`,
      reason: 'Es la materia con menos actividad reciente; una revisión breve evita perder el hilo.',
      context: materiaName(abandoned[0]),
      page: 'materias',
      materiaId: abandoned[0],
      score: 2,
      due: '9999-12-31'
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.due.localeCompare(b.due) || a.title.localeCompare(b.title));
  return {
    primary: candidates[0] || {
      kind: 'inicio',
      title: 'Elegir una materia para continuar',
      reason: 'No hay asuntos urgentes. Puedes retomar el contexto que más valor aporte hoy.',
      context: 'Semestre al día',
      page: 'materias',
      score: 0,
      due: '9999-12-31'
    },
    secondary: candidates.slice(1, 4)
  };
}

/**
   Spaced Repetition Scheduler
 */
export function calculateNextReview(estado, lastReviewDate = new Date()) {
  const intervals = {
    nuevo: 1,       // 1 day
    comprendido: 3, // 3 days
    practicado: 7,  // 7 days
    aplicado: 14,   // 14 days
    dominado: 30    // 30 days
  };

  const days = intervals[estado] || 1;
  const nextDate = new Date(lastReviewDate);
  nextDate.setDate(nextDate.getDate() + days);
  return toLocalDateKey(nextDate);
}

/**
   Semester Health Score
 */
export function calculateSemesterHealth(state) {
  const activeHilos = state.hilos.filter(h => h.status === 'abierto');
  const pendingTasks = state.tareas.filter(t => !t.completed);
  const todayStr = toLocalDateKey();
  const overdueTasks = pendingTasks.filter(t => t.date < todayStr);

  let score = 100;
  
  // Deduct for active threads
  score -= activeHilos.length * 5;
  // Deduct heavily for overdue tasks
  score -= overdueTasks.length * 15;
  // Deduct for pending tasks
  score -= (pendingTasks.length - overdueTasks.length) * 2;

  score = Math.max(0, Math.min(100, score));

  let label = 'Estable & Calmo';
  let stateColor = 'success';
  
  if (score < 50) {
    label = 'Alerta: Acumulación de pendientes';
    stateColor = 'danger';
  } else if (score < 80) {
    label = 'Requiere Atención Moderada';
    stateColor = 'warning';
  }

  return { score, label, color: stateColor };
}

/**
   Academic Stats Solver
 */
export function calculateAcademicStats(state) {
  // 1. Streak days calculation
  let streak = 0;
  if (state.bitacora.length > 0) {
    const dates = [...new Set(state.bitacora.map(log => log.date.split('T')[0]))].sort();
    
    // Check backwards from today
    const today = new Date();
    let current = new Date(`${toLocalDateKey(today)}T12:00:00`);
    
    while (true) {
      const currentStr = toLocalDateKey(current);
      if (dates.includes(currentStr)) {
        streak++;
        current.setDate(current.getDate() - 1);
      } else {
        break;
      }
    }
  }

  // 2. Materia most worked / Materia most abandoned
  const materiaCounts = {};
  const lastActiveMap = {};
  
  // Initialize
  state.materias.forEach(m => {
    materiaCounts[m.id] = 0;
    lastActiveMap[m.id] = '1970-01-01T00:00:00.000Z';
  });

  state.bitacora.forEach(log => {
    if (log.materiaId && log.materiaId in materiaCounts) {
      materiaCounts[log.materiaId]++;
      if (new Date(log.date) > new Date(lastActiveMap[log.materiaId])) {
        lastActiveMap[log.materiaId] = log.date;
      }
    }
  });

  let mostWorkedMateria = '';
  let maxCount = -1;
  let mostAbandonedMateria = '';
  let oldestDate = new Date();

  state.materias.forEach(m => {
    if (materiaCounts[m.id] > maxCount) {
      maxCount = materiaCounts[m.id];
      mostWorkedMateria = m.nombre;
    }
    
    const lastActive = new Date(lastActiveMap[m.id]);
    if (lastActive < oldestDate) {
      oldestDate = lastActive;
      mostAbandonedMateria = m.nombre;
    }
  });

  return {
    streak,
    mostWorked: maxCount > 0 ? mostWorkedMateria : 'Ninguna registrada',
    mostAbandoned: state.materias.length > 0 ? mostAbandonedMateria : 'Ninguna registrada',
    hilosAbiertos: state.hilos.filter(h => h.status === 'abierto').length,
    hilosCerrados: state.hilos.filter(h => h.status === 'resuelto').length,
    conceptosDominados: state.conceptos.filter(c => c.estado === 'dominado').length,
    conceptosTotal: state.conceptos.length
  };
}
