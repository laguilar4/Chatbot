import { pool } from '../config/db.js';

const SELECT_WITH_PATH = `
  SELECT q.id, q.option_number, q.question, q.answer, q.is_active, q.created_at, q.updated_at,
         ss.id AS subsection_id, ss.name AS subsection_name,
         s.id AS section_id, s.name AS section_name
  FROM questions q
  JOIN subsections ss ON ss.id = q.subsection_id
  JOIN sections s ON s.id = ss.section_id`;

// Orden del chat: sección, subsección y número de pregunta.
const ORDER_BY_PATH = 'ORDER BY s.sort_order ASC, s.name ASC, ss.sort_order ASC, ss.name ASC, q.option_number ASC';

/** Convierte una fila snake_case de MySQL a un objeto camelCase para la API. */
const toEntity = (row, { admin = true } = {}) => ({
  id: row.id,
  optionNumber: row.option_number,
  question: row.question,
  answer: row.answer,
  sectionId: row.section_id,
  sectionName: row.section_name,
  subsectionId: row.subsection_id,
  subsectionName: row.subsection_name,
  ...(admin && {
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }),
});

// Todas las consultas usan sentencias preparadas (pool.execute + ?) para evitar SQL Injection.
export const questionRepository = {
  /** Preguntas visibles en el chat: la pregunta, su subsección y su sección deben estar activas. */
  async findActive() {
    const [rows] = await pool.execute(
      `${SELECT_WITH_PATH}
       WHERE q.is_active = 1 AND ss.is_active = 1 AND s.is_active = 1
       ${ORDER_BY_PATH}`,
    );
    return rows.map((row) => toEntity(row, { admin: false }));
  },

  async findAll() {
    const [rows] = await pool.execute(`${SELECT_WITH_PATH} ${ORDER_BY_PATH}`);
    return rows.map((row) => toEntity(row));
  },

  async findById(id) {
    const [rows] = await pool.execute(`${SELECT_WITH_PATH} WHERE q.id = ?`, [id]);
    return rows[0] ? toEntity(rows[0]) : null;
  },

  async create({ subsectionId, optionNumber, question, answer, isActive }) {
    const [result] = await pool.execute(
      'INSERT INTO questions (subsection_id, option_number, question, answer, is_active) VALUES (?, ?, ?, ?, ?)',
      [subsectionId, optionNumber, question, answer, isActive ? 1 : 0],
    );
    return result.insertId;
  },

  async update(id, { subsectionId, optionNumber, question, answer, isActive }) {
    const [result] = await pool.execute(
      'UPDATE questions SET subsection_id = ?, option_number = ?, question = ?, answer = ?, is_active = ? WHERE id = ?',
      [subsectionId, optionNumber, question, answer, isActive ? 1 : 0, id],
    );
    return result.affectedRows > 0;
  },

  async remove(id) {
    const [result] = await pool.execute('DELETE FROM questions WHERE id = ?', [id]);
    return result.affectedRows > 0;
  },
};
