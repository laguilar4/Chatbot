import { sectionService } from '../services/section.service.js';
import { sectionRepository } from '../repositories/section.repository.js';
import { audit } from '../services/auth.service.js';

// Express 5 propaga automáticamente los errores de funciones async al errorHandler.
// Cada cambio del panel queda en el registro de auditoría con el usuario que lo hizo.
export const sectionController = {
  async list(_req, res) {
    res.json(await sectionService.list());
  },

  async createSection(req, res) {
    const section = await sectionService.createSection(req.validated.body);
    await audit(req.admin, 'crear', 'seccion', section?.id, section?.name);
    res.status(201).json(section);
  },

  async updateSection(req, res) {
    const section = await sectionService.updateSection(req.validated.params.id, req.validated.body);
    await audit(req.admin, 'editar', 'seccion', section?.id, section?.name);
    res.json(section);
  },

  async removeSection(req, res) {
    const { id } = req.validated.params;
    const section = await sectionRepository.findSectionById(id);
    await sectionService.removeSection(id);
    await audit(req.admin, 'eliminar', 'seccion', id, section?.name);
    res.status(204).end();
  },

  async createSubsection(req, res) {
    const subsection = await sectionService.createSubsection(req.validated.body);
    await audit(req.admin, 'crear', 'subseccion', subsection?.id, subsection?.name);
    res.status(201).json(subsection);
  },

  async updateSubsection(req, res) {
    const subsection = await sectionService.updateSubsection(req.validated.params.id, req.validated.body);
    await audit(req.admin, 'editar', 'subseccion', subsection?.id, subsection?.name);
    res.json(subsection);
  },

  async removeSubsection(req, res) {
    const { id } = req.validated.params;
    const subsection = await sectionRepository.findSubsectionById(id);
    await sectionService.removeSubsection(id);
    await audit(req.admin, 'eliminar', 'subseccion', id, subsection?.name);
    res.status(204).end();
  },
};
