import { sectionService } from '../services/section.service.js';

// Express 5 propaga automáticamente los errores de funciones async al errorHandler.
export const sectionController = {
  async list(_req, res) {
    res.json(await sectionService.list());
  },

  async createSection(req, res) {
    res.status(201).json(await sectionService.createSection(req.validated.body));
  },

  async updateSection(req, res) {
    res.json(await sectionService.updateSection(req.validated.params.id, req.validated.body));
  },

  async removeSection(req, res) {
    await sectionService.removeSection(req.validated.params.id);
    res.status(204).end();
  },

  async createSubsection(req, res) {
    res.status(201).json(await sectionService.createSubsection(req.validated.body));
  },

  async updateSubsection(req, res) {
    res.json(await sectionService.updateSubsection(req.validated.params.id, req.validated.body));
  },

  async removeSubsection(req, res) {
    await sectionService.removeSubsection(req.validated.params.id);
    res.status(204).end();
  },
};
