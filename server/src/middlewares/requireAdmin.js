import { env } from '../config/env.js';
import { authService } from '../services/auth.service.js';
import { HttpError } from '../utils/HttpError.js';

export const ADMIN_COOKIE = 'cb_admin';

/** Lee una cookie del encabezado sin dependencias extra. */
export function readCookie(req, name) {
  const header = req.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) {
      try {
        return decodeURIComponent(part.slice(index + 1).trim());
      } catch {
        return null;
      }
    }
  }
  return null;
}

// HttpOnly: el JavaScript de la página no puede leerla. SameSite=Strict: no viaja en peticiones
// iniciadas desde otros sitios (protege contra CSRF). Secure: solo por HTTPS (COOKIE_SECURE=true).
export const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: env.COOKIE_SECURE,
  path: '/api/admin',
  maxAge: env.ADMIN_SESSION_HOURS * 60 * 60 * 1000,
});

/** Exige una sesión de administrador vigente; deja el usuario en req.admin. */
export async function requireAdmin(req, _res, next) {
  const admin = await authService.authenticate(readCookie(req, ADMIN_COOKIE));
  if (!admin) return next(HttpError.unauthorized('Sesión vencida o inválida. Ingresa de nuevo.'));
  req.admin = admin;
  next();
}
