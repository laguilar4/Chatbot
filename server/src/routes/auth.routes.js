import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env.js';
import { validate } from '../middlewares/validate.js';
import { ADMIN_COOKIE, cookieOptions, readCookie, requireAdmin } from '../middlewares/requireAdmin.js';
import { authService } from '../services/auth.service.js';
import { adminRepository } from '../repositories/admin.repository.js';

const loginSchema = z.object({
  username: z.string({ error: 'Usuario obligatorio' }).trim().min(1, 'Usuario obligatorio').max(60),
  password: z.string({ error: 'Contraseña obligatoria' }).min(1, 'Contraseña obligatoria').max(200),
});

// Límite de intentos: 5 fallidos cada 15 minutos por IP. Los ingresos correctos no cuentan.
const loginLimiter = rateLimit({
  windowMs: 15 * 60_000,
  limit: 5,
  skipSuccessfulRequests: true,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Demasiados intentos fallidos. Espera 15 minutos e inténtalo de nuevo.' },
});

export const authRouter = Router();

authRouter.post('/login', loginLimiter, validate(loginSchema), async (req, res) => {
  const { username, password } = req.validated.body;
  const { token, user } = await authService.login(username, password);
  res.cookie(ADMIN_COOKIE, token, cookieOptions()).json({ username: user.username });
});

authRouter.post('/logout', async (req, res) => {
  const token = readCookie(req, ADMIN_COOKIE);
  const admin = await authService.authenticate(token);
  await authService.logout(token, admin);
  const { maxAge, ...options } = cookieOptions(); // eslint-disable-line no-unused-vars
  res.clearCookie(ADMIN_COOKIE, options).status(204).end();
});

authRouter.get('/me', requireAdmin, (req, res) => {
  res.json({ username: req.admin.username });
});

// Registro de auditoría: últimos cambios hechos desde el panel
authRouter.get('/audit', requireAdmin, async (_req, res) => {
  res.json(await adminRepository.listAudit(200, env.STATS_TZ));
});
