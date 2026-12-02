import { API_URL } from '../config';

// Registro del chat para las estadísticas y Power BI. Nunca debe interrumpir la conversación:
// todos los errores se ignoran y las funciones devuelven null si algo falla.
const SESSION_KEY = 'cb-sesion';
const PILOT_ORIGINS = ['banco_prueba', 'tarea_asignada', 'prueba_tecnica'];

async function post(path, body, method = 'POST') {
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      keepalive: true,
    });
    if (!res.ok || res.status === 204) return null;
    return await res.json();
  } catch {
    return null;
  }
}

const storage = {
  get(key) {
    try {
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      sessionStorage.setItem(key, value);
    } catch {
      /* sin almacenamiento: la sesión dura lo que dure la página */
    }
  },
};

/** Durante el piloto, ?origen=banco_prueba|tarea_asignada|prueba_tecnica marca la sesión. */
function pilotOrigin() {
  const value = new URLSearchParams(window.location.search).get('origen');
  return PILOT_ORIGINS.includes(value) ? value : undefined;
}

let sessionPromise = null;

/** Una sesión por pestaña: identificador aleatorio creado por el servidor. */
function ensureSession() {
  const saved = storage.get(SESSION_KEY);
  if (saved) return Promise.resolve(saved);
  if (!sessionPromise) {
    sessionPromise = post('/chat/sessions', { origen: pilotOrigin() }).then((data) => {
      if (data?.sessionId) storage.set(SESSION_KEY, data.sessionId);
      else sessionPromise = null; // se reintenta en la próxima consulta
      return data?.sessionId ?? null;
    });
  }
  return sessionPromise;
}

export const chatApi = {
  /** Registra una consulta del menú o una pregunta libre. Devuelve el id de la consulta. */
  async recordConsulta({ questionId, origin = 'menu', queryText }) {
    const sessionId = await ensureSession();
    const data = await post('/chat/consultas', { sessionId: sessionId ?? undefined, origin, questionId, queryText });
    return data?.id ?? null;
  },

  /** La pregunta libre encontró respuesta: asocia la pregunta elegida a la consulta. */
  async answerConsulta(consultaId, questionId) {
    const sessionId = await ensureSession();
    if (consultaId && sessionId) await post(`/chat/consultas/${consultaId}`, { sessionId, questionId }, 'PATCH');
  },

  /** «¿Esta respuesta resolvió tu duda?» */
  async sendFeedback(consultaId, resolved) {
    const sessionId = await ensureSession();
    if (consultaId && sessionId) await post(`/chat/consultas/${consultaId}`, { sessionId, resolved }, 'PATCH');
  },

  /** Paso a WhatsApp: marca la última consulta como derivada o registra una nueva. */
  async recordDerivation(consultaId) {
    const sessionId = await ensureSession();
    await post('/chat/derivations', { sessionId: sessionId ?? undefined, consultaId: consultaId ?? undefined });
  },

  /** Valoración de 1 a 5 al cerrar el chat (una por sesión). */
  async rate(satisfaction) {
    const sessionId = await ensureSession();
    if (sessionId) await post(`/chat/sessions/${sessionId}`, { satisfaction }, 'PATCH');
  },
};
