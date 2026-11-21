import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { clickController as ctrl } from '../controllers/click.controller.js';
import { validate } from '../middlewares/validate.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';
import { clickBodySchema, statsQuerySchema } from '../validators/click.schema.js';

// Público: el chat registra cada pregunta consultada. Límite propio para que no se inflen las cifras.
export const publicClickRouter = Router();
publicClickRouter.post(
  '/',
  rateLimit({ windowMs: 60_000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }),
  validate(clickBodySchema),
  ctrl.record,
);

// Administración: estadísticas para las gráficas y exportación CSV (Power BI / Excel)
export const adminAnalyticsRouter = Router();
adminAnalyticsRouter.use(requireAdmin);
adminAnalyticsRouter.get('/', validate(statsQuerySchema, 'query'), ctrl.stats);
adminAnalyticsRouter.get('/export', validate(statsQuerySchema, 'query'), ctrl.exportCsv);
