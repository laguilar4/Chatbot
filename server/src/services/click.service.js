import { clickRepository } from '../repositories/click.repository.js';
import { questionRepository } from '../repositories/question.repository.js';
import { lookupLocation } from './geo.service.js';
import { env } from '../config/env.js';
import { HttpError } from '../utils/HttpError.js';

const CSV_COLUMNS = [
  'id', 'fecha_hora', 'seccion', 'subseccion', 'numero_pregunta', 'pregunta', 'codigo_pais', 'pais', 'region', 'ciudad',
];

/** Escapa un valor para CSV y evita que Excel lo interprete como fórmula. */
function csvValue(value) {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export const clickService = {
  /** Registra el clic de una pregunta visible, con su sección, subsección y ubicación aproximada. */
  async record(questionId, ip) {
    const question = await questionRepository.findById(questionId);
    if (!question || !question.isActive) throw HttpError.notFound('Pregunta no encontrada');
    await clickRepository.insert(question, lookupLocation(ip));
  },

  stats: (days) => clickRepository.stats(days, env.STATS_TZ),

  async exportCsv(days) {
    const rows = await clickRepository.exportRows(days, env.STATS_TZ);
    const lines = [CSV_COLUMNS.join(','), ...rows.map((row) => CSV_COLUMNS.map((col) => csvValue(row[col])).join(','))];
    // BOM para que Excel reconozca UTF-8 (tildes y ñ)
    return `﻿${lines.join('\r\n')}\r\n`;
  },
};
