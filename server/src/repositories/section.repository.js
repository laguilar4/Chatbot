import { pool } from '../config/db.js';

const toSection = (row) => ({
  id: row.id,
  name: row.name,
  sortOrder: row.sort_order,
  isActive: Boolean(row.is_active),
});

const toSubsection = (row) => ({
  id: row.id,
  sectionId: row.section_id,
  name: row.name,
  sortOrder: row.sort_order,
  isActive: Boolean(row.is_active),
  ...(row.question_count !== undefined && { questionCount: Number(row.question_count) }),
});

// Todas las consultas usan sentencias preparadas (pool.execute + ?) para evitar SQL Injection.
export const sectionRepository = {
  /** Secciones con sus subsecciones y el número de preguntas de cada una (panel de administración). */
  async findAllWithSubsections() {
    const [sections] = await pool.execute(
      'SELECT id, name, sort_order, is_active FROM sections ORDER BY sort_order ASC, name ASC',
    );
    const [subsections] = await pool.execute(
      `SELECT ss.id, ss.section_id, ss.name, ss.sort_order, ss.is_active, COUNT(q.id) AS question_count
       FROM subsections ss
       LEFT JOIN questions q ON q.subsection_id = ss.id
       GROUP BY ss.id
       ORDER BY ss.sort_order ASC, ss.name ASC`,
    );
    return sections.map((section) => ({
      ...toSection(section),
      subsections: subsections.filter((sub) => sub.section_id === section.id).map(toSubsection),
    }));
  },

  async findSectionById(id) {
    const [rows] = await pool.execute('SELECT id, name, sort_order, is_active FROM sections WHERE id = ?', [id]);
    return rows[0] ? toSection(rows[0]) : null;
  },

  async createSection({ name, sortOrder, isActive }) {
    const [result] = await pool.execute(
      'INSERT INTO sections (name, sort_order, is_active) VALUES (?, ?, ?)',
      [name, sortOrder, isActive ? 1 : 0],
    );
    return result.insertId;
  },

  async updateSection(id, { name, sortOrder, isActive }) {
    const [result] = await pool.execute(
      'UPDATE sections SET name = ?, sort_order = ?, is_active = ? WHERE id = ?',
      [name, sortOrder, isActive ? 1 : 0, id],
    );
    return result.affectedRows > 0;
  },

  async removeSection(id) {
    const [result] = await pool.execute('DELETE FROM sections WHERE id = ?', [id]);
    return result.affectedRows > 0;
  },

  async findSubsectionById(id) {
    const [rows] = await pool.execute(
      'SELECT id, section_id, name, sort_order, is_active FROM subsections WHERE id = ?',
      [id],
    );
    return rows[0] ? toSubsection(rows[0]) : null;
  },

  async createSubsection({ sectionId, name, sortOrder, isActive }) {
    const [result] = await pool.execute(
      'INSERT INTO subsections (section_id, name, sort_order, is_active) VALUES (?, ?, ?, ?)',
      [sectionId, name, sortOrder, isActive ? 1 : 0],
    );
    return result.insertId;
  },

  async updateSubsection(id, { sectionId, name, sortOrder, isActive }) {
    const [result] = await pool.execute(
      'UPDATE subsections SET section_id = ?, name = ?, sort_order = ?, is_active = ? WHERE id = ?',
      [sectionId, name, sortOrder, isActive ? 1 : 0, id],
    );
    return result.affectedRows > 0;
  },

  async removeSubsection(id) {
    const [result] = await pool.execute('DELETE FROM subsections WHERE id = ?', [id]);
    return result.affectedRows > 0;
  },
};
