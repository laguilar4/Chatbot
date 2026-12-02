import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { env } from '../config/env.js';
import { adminRepository as repo } from '../repositories/admin.repository.js';
import { HttpError } from '../utils/HttpError.js';

const BCRYPT_ROUNDS = 12;
// Se compara contra este hash cuando el usuario no existe, para que la respuesta tarde lo mismo
// y no revele qué usuarios existen.
const DUMMY_HASH = bcrypt.hashSync('usuario-inexistente', BCRYPT_ROUNDS);

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

export const hashPassword = (password) => bcrypt.hash(password, BCRYPT_ROUNDS);

export const authService = {
  /**
   * Crea el primer administrador ("admin") con ADMIN_API_KEY como contraseña si no existe ninguno.
   * Permite migrar las instalaciones que usaban la clave única sin perder el acceso.
   */
  async ensureInitialAdmin() {
    if ((await repo.countUsers()) > 0) return;
    if (!env.ADMIN_API_KEY) {
      console.warn('⚠️  No hay administradores. Crea uno con: node scripts/create-admin.js <usuario>');
      return;
    }
    await repo.createUser('admin', await hashPassword(env.ADMIN_API_KEY));
    console.log('👤 Administrador inicial "admin" creado con la clave de ADMIN_API_KEY');
  },

  /** Valida usuario y contraseña. Devuelve el token de sesión (solo se guarda su hash). */
  async login(username, password) {
    const user = await repo.findUserByUsername(username);
    const valid = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !user.isActive || !valid) {
      await repo.insertAudit({ userId: user?.id, username, action: 'ingreso_fallido' });
      throw HttpError.unauthorized('Usuario o contraseña incorrectos');
    }

    await repo.deleteExpiredSessions();
    const token = crypto.randomBytes(32).toString('base64url');
    await repo.createSession(sha256(token), user.id, env.ADMIN_SESSION_HOURS);
    await repo.touchLogin(user.id);
    await repo.insertAudit({ userId: user.id, username: user.username, action: 'ingreso' });
    return { token, user: { id: user.id, username: user.username } };
  },

  async logout(token, admin) {
    if (token) await repo.deleteSession(sha256(token));
    if (admin) await repo.insertAudit({ userId: admin.id, username: admin.username, action: 'salida' });
  },

  /** Usuario de una sesión vigente, o null. */
  authenticate: (token) => (token ? repo.findSessionUser(sha256(token)) : null),
};

/** Registra un cambio hecho desde el panel. Un fallo al auditar no deshace el cambio, pero queda en el log. */
export async function audit(admin, action, entity, entityId, summary) {
  try {
    await repo.insertAudit({ userId: admin.id, username: admin.username, action, entity, entityId, summary });
  } catch (err) {
    console.error('No se pudo registrar la auditoría:', err.message);
  }
}
