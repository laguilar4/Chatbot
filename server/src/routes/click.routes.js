import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { clickController as ctrl } from '../controllers/click.controller.js';
import { validate } from '../middlewares/validate.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';
import { idParamSchema } from '../validators/question.schema.js';
import {
  clickBodySchema,
  consultaBodySchema,
  consultaPatchSchema,
  derivationBodySchema,
  ratingBodySchema,
  sessionBodySchema,
  statsQuerySchema,
  uuidParamSchema,
} from '../validators/click.schema.js';

const limiter = (limit) => rateLimit({ windowMs: 60_000, limit, standardHeaders: 'draft-8', legacyHeaders: false });
// Límite propio para que no se inflen las cifras: 30 consultas por minuto por IP.
const countLimiter = limiter(30);
const sessionLimiter = limiter(20);
const updateLimiter = limiter(60);

// Compatibilidad: POST /api/clicks (versiones anteriores del chat)
export const publicClickRouter = Router();
publicClickRouter.post('/', countLimiter, validate(clickBodySchema), ctrl.record);

// Público: registro del chat (sesiones, consultas, confirmación, derivación y valoración)
export const chatRouter = Router();
chatRouter.post('/sessions', sessionLimiter, validate(sessionBodySchema), ctrl.startSession);
chatRouter.patch('/sessions/:id', updateLimiter, validate(uuidParamSchema, 'params'), validate(ratingBodySchema), ctrl.rateSession);
chatRouter.post('/consultas', countLimiter, validate(consultaBodySchema), ctrl.recordConsulta);
chatRouter.patch('/consultas/:id', updateLimiter, validate(idParamSchema, 'params'), validate(consultaPatchSchema), ctrl.updateConsulta);
chatRouter.post('/derivations', countLimiter, validate(derivationBodySchema), ctrl.recordDerivation);

// Administración: estadísticas para las gráficas y exportación CSV (Power BI / Excel)
export const adminAnalyticsRouter = Router();
adminAnalyticsRouter.use(requireAdmin);
adminAnalyticsRouter.get('/', validate(statsQuerySchema, 'query'), ctrl.stats);
adminAnalyticsRouter.get('/export', validate(statsQuerySchema, 'query'), ctrl.exportCsv);
adminAnalyticsRouter.get('/export-sesiones', validate(statsQuerySchema, 'query'), ctrl.exportSessionsCsv);
