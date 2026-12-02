import { questionService } from '../services/question.service.js';
import { audit } from '../services/auth.service.js';

const label = (q) => `#${q.optionNumber} ${q.question}`;

// Express 5 propaga automáticamente los errores de funciones async al errorHandler.
// Cada cambio del panel queda en el registro de auditoría con el usuario que lo hizo.
export const questionController = {
  async listPublic(_req, res) {
    res.json(await questionService.listPublic());
  },

  async listAll(_req, res) {
    res.json(await questionService.listAll());
  },

  async getById(req, res) {
    res.json(await questionService.getById(req.validated.params.id));
  },

  async create(req, res) {
    const question = await questionService.create(req.validated.body);
    await audit(req.admin, 'crear', 'pregunta', question.id, label(question));
    res.status(201).location(`/api/admin/questions/${question.id}`).json(question);
  },

  async update(req, res) {
    const question = await questionService.update(req.validated.params.id, req.validated.body);
    await audit(req.admin, 'editar', 'pregunta', question.id, label(question));
    res.json(question);
  },

  async remove(req, res) {
    const { id } = req.validated.params;
    const question = await questionService.getById(id);
    await questionService.remove(id);
    await audit(req.admin, 'eliminar', 'pregunta', id, label(question));
    res.status(204).end();
  },
};
