import { pool } from '../config/db.js';

const toUser = (row) => row && { id: row.id, username: row.username, passwordHash: row.password_hash, isActive: Boolean(row.is_active) };

// Usuarios, sesiones y auditoría del panel. Todas las consultas son preparadas.
export const adminRepository = {
  async countUsers() {
    const [[row]] = await pool.execute('SELECT COUNT(*) AS n FROM admin_users');
    return Number(row.n);
  },

  async findUserByUsername(username) {
    const [rows] = await pool.execute('SELECT * FROM admin_users WHERE username = ?', [username]);
    return toUser(rows[0]);
  },

  async createUser(username, passwordHash) {
    const [res] = await pool.execute('INSERT INTO admin_users (username, password_hash) VALUES (?, ?)', [username, passwordHash]);
    return res.insertId;
  },

  async updatePassword(userId, passwordHash) {
    await pool.execute('UPDATE admin_users SET password_hash = ?, is_active = 1 WHERE id = ?', [passwordHash, userId]);
  },

  async touchLogin(userId) {
    await pool.execute('UPDATE admin_users SET last_login_at = UTC_TIMESTAMP() WHERE id = ?', [userId]);
  },

  async createSession(tokenHash, userId, hours) {
    await pool.execute(
      'INSERT INTO admin_sessions (token_hash, user_id, expires_at) VALUES (?, ?, UTC_TIMESTAMP() + INTERVAL ? HOUR)',
      [tokenHash, userId, hours],
    );
  },

  async findSessionUser(tokenHash) {
    const [rows] = await pool.execute(
      `SELECT u.id, u.username
       FROM admin_sessions s
       JOIN admin_users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP() AND u.is_active = 1`,
      [tokenHash],
    );
    return rows[0] ? { id: rows[0].id, username: rows[0].username } : null;
  },

  async deleteSession(tokenHash) {
    await pool.execute('DELETE FROM admin_sessions WHERE token_hash = ?', [tokenHash]);
  },

  async deleteExpiredSessions() {
    await pool.execute('DELETE FROM admin_sessions WHERE expires_at <= UTC_TIMESTAMP()');
  },

  async insertAudit({ userId, username, action, entity, entityId, summary }) {
    await pool.execute(
      'INSERT INTO admin_audit (user_id, username, action, entity, entity_id, summary, created_at) VALUES (?, ?, ?, ?, ?, ?, UTC_TIMESTAMP())',
      [userId ?? null, username.slice(0, 60), action, entity ?? null, entityId ?? null, summary ? summary.slice(0, 255) : null],
    );
  },

  async listAudit(limit, tz) {
    const [rows] = await pool.execute(
      `SELECT id, username, action, entity, entity_id AS entityId, summary,
              DATE_FORMAT(CONVERT_TZ(created_at, '+00:00', ?), '%Y-%m-%d %H:%i:%s') AS createdAt
       FROM admin_audit
       ORDER BY id DESC
       LIMIT ${Number(limit)}`,
      [tz],
    );
    return rows;
  },
};
