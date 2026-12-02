import crypto from 'node:crypto';
import { clickRepository } from '../repositories/click.repository.js';
import { questionRepository } from '../repositories/question.repository.js';
import { lookupLocation } from './geo.service.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/HttpError.js';

const CSV_COLUMNS = [
  'id', 'id_sesion', 'id_consulta', 'fecha_hora', 'origen', 'consulta_texto', 'resultado', 'seccion', 'subseccion',
  'numero_pregunta', 'pregunta', 'resuelta', 'derivacion', 'codigo_pais', 'pais', 'region', 'ciudad',
];
const SESSION_COLUMNS = ['id_sesion', 'inicio', 'origen_sesion', 'satisfaccion', 'consultas'];

/** Escapa un valor para CSV y evita que Excel lo interprete como fórmula. */
function csvValue(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function toCsv(columns, rows) {
  const lines = [columns.join(','), ...rows.map((row) => columns.map((col) => csvValue(row[col])).join(','))];
  // BOM para que Excel reconozca UTF-8 (tildes y ñ)
  return `﻿${lines.join('\r\n')}\r\n`;
}

/**
 * Quita datos personales escritos por error en la pregunta libre (Ley 1581): correos y números
 * de 6 o más dígitos (teléfonos, documentos). Se guarda como máximo 300 caracteres.
 */
export function sanitizeQueryText(text) {
  return text
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[correo]')
    .replace(/\d[\d\s.-]{4,}\d/g, (m) => (m.replace(/\D/g, '').length >= 6 ? '[número]' : m))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
}

async function visibleQuestion(questionId) {
  const question = await questionRepository.findById(questionId);
  if (!question || !question.isActive) throw HttpError.notFound('Pregunta no encontrada');
  return question;
}

/** El origen del piloto (?origen= en la URL) tiene prioridad sobre el de la interacción. */
async function resolveOrigin(sessionId, origin) {
  if (!sessionId) return { sessionId: null, origin };
  const session = await clickRepository.findSession(sessionId);
  if (!session) return { sessionId: null, origin };
  return { sessionId, origin: session.pilotOrigin ?? origin };
}

/** La consulta debe pertenecer a la sesión de quien la modifica. */
async function ownConsulta(id, sessionId) {
  const consulta = await clickRepository.findConsulta(id);
  if (!consulta || consulta.sessionId !== sessionId) throw HttpError.notFound('Consulta no encontrada');
  return consulta;
}

export const clickService = {
  async startSession(pilotOrigin) {
    const id = crypto.randomUUID();
    await clickRepository.createSession(id, pilotOrigin);
    return id;
  },

  async rateSession(sessionId, satisfaction) {
    if (!(await clickRepository.rateSession(sessionId, satisfaction))) throw HttpError.notFound('Sesión no encontrada');
  },

  /** Registra una consulta del menú o una pregunta libre. Devuelve su id para la confirmación posterior. */
  async recordConsulta({ sessionId, origin, questionId, queryText }, ip) {
    const question = questionId ? await visibleQuestion(questionId) : null;
    const resolved = await resolveOrigin(sessionId, origin);
    return clickRepository.insert({
      ...resolved,
      queryText: origin === 'pregunta_libre' && queryText ? sanitizeQueryText(queryText) : null,
      result: question ? 'respondida' : 'sin_respuesta',
      question,
      location: lookupLocation(ip),
    });
  },

  /** Compatibilidad: POST /api/clicks con solo el id de la pregunta. */
  record(questionId, ip) {
    return this.recordConsulta({ origin: 'menu', questionId }, ip);
  },

  async updateConsulta(id, { sessionId, resolved, questionId }) {
    const consulta = await ownConsulta(id, sessionId);
    if (questionId) {
      if (consulta.origin === 'menu' || consulta.questionId) throw HttpError.conflict('La consulta ya tiene respuesta');
      await clickRepository.setAnswer(id, await visibleQuestion(questionId));
    }
    if (resolved !== undefined) await clickRepository.setResolved(id, resolved);
  },

  /** Derivación a WhatsApp: marca la última consulta o, si no hay, registra una nueva. */
  async recordDerivation({ sessionId, consultaId }, ip) {
    if (consultaId && sessionId) {
      await ownConsulta(consultaId, sessionId);
      await clickRepository.markDerived(consultaId);
      return consultaId;
    }
    const resolved = await resolveOrigin(sessionId, 'menu');
    return clickRepository.insert({ ...resolved, result: 'derivada', derivation: 'whatsapp', location: lookupLocation(ip) });
  },

  stats: (days) => clickRepository.stats(days, env.STATS_TZ),

  async exportCsv(days) {
    return toCsv(CSV_COLUMNS, await clickRepository.exportRows(days, env.STATS_TZ));
  },

  async exportSessionsCsv(days) {
    return toCsv(SESSION_COLUMNS, await clickRepository.exportSessions(days, env.STATS_TZ));
  },
};
