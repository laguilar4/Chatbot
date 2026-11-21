import { clickService } from '../services/click.service.js';

// Express 5 propaga automáticamente los errores de funciones async al errorHandler.
export const clickController = {
  async record(req, res) {
    // req.ip es la IP real del visitante porque en producción Express confía en Nginx (trust proxy).
    await clickService.record(req.validated.body.questionId, req.ip);
    res.status(204).end();
  },

  async stats(req, res) {
    res.json(await clickService.stats(req.validated.query.days));
  },

  async exportCsv(req, res) {
    const csv = await clickService.exportCsv(req.validated.query.days);
    res
      .type('text/csv; charset=utf-8')
      .attachment(`clics-chatbot-${new Date().toISOString().slice(0, 10)}.csv`)
      .send(csv);
  },
};
