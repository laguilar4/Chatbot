import { clickService } from '../services/click.service.js';

const today = () => new Date().toISOString().slice(0, 10);

// Express 5 propaga automáticamente los errores de funciones async al errorHandler.
// req.ip es la IP real del visitante porque en producción Express confía en Nginx (trust proxy).
// La IP solo se usa en memoria para obtener la ciudad aproximada: no se guarda.
export const clickController = {
  async record(req, res) {
    await clickService.record(req.validated.body.questionId, req.ip);
    res.status(204).end();
  },

  async startSession(req, res) {
    res.status(201).json({ sessionId: await clickService.startSession(req.validated.body.origen) });
  },

  async rateSession(req, res) {
    await clickService.rateSession(req.validated.params.id, req.validated.body.satisfaction);
    res.status(204).end();
  },

  async recordConsulta(req, res) {
    res.status(201).json({ id: await clickService.recordConsulta(req.validated.body, req.ip) });
  },

  async updateConsulta(req, res) {
    await clickService.updateConsulta(req.validated.params.id, req.validated.body);
    res.status(204).end();
  },

  async recordDerivation(req, res) {
    res.status(201).json({ id: await clickService.recordDerivation(req.validated.body, req.ip) });
  },

  async stats(req, res) {
    res.json(await clickService.stats(req.validated.query.days));
  },

  async exportCsv(req, res) {
    const csv = await clickService.exportCsv(req.validated.query.days);
    res.type('text/csv; charset=utf-8').attachment(`consultas-chatbot-${today()}.csv`).send(csv);
  },

  async exportSessionsCsv(req, res) {
    const csv = await clickService.exportSessionsCsv(req.validated.query.days);
    res.type('text/csv; charset=utf-8').attachment(`sesiones-chatbot-${today()}.csv`).send(csv);
  },
};
