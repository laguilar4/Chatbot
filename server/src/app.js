import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { env } from './config/env.js';
import { publicQuestionRouter, adminQuestionRouter } from './routes/question.routes.js';
import { adminSectionRouter, adminSubsectionRouter } from './routes/section.routes.js';
import { publicClickRouter, chatRouter, adminAnalyticsRouter } from './routes/click.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';

export const app = express();

app.disable('x-powered-by');
// En producción la API va detrás de Nginx: sin esto, el rate limit vería a todos los usuarios como una sola IP.
if (env.isProduction) app.set('trust proxy', 1);
app.use(helmet());
app.use(cors({ origin: env.corsOrigins }));
app.use(express.json({ limit: '100kb' }));
app.use(
  '/api',
  rateLimit({ windowMs: 60_000, limit: 120, standardHeaders: 'draft-8', legacyHeaders: false }),
);

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/questions', publicQuestionRouter);
app.use('/api/chat', chatRouter);
app.use('/api/admin', authRouter); // /login, /logout, /me y /audit
app.use('/api/admin/questions', adminQuestionRouter);
app.use('/api/admin/sections', adminSectionRouter);
app.use('/api/admin/subsections', adminSubsectionRouter);
app.use('/api/clicks', publicClickRouter);
app.use('/api/admin/analytics', adminAnalyticsRouter);

app.use(notFoundHandler);
app.use(errorHandler);
