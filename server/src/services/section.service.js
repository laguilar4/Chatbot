import { sectionRepository as repo } from '../repositories/section.repository.js';
import { HttpError } from '../utils/HttpError.js';
import { withDbErrors } from '../utils/dbErrors.js';

const sectionErrors = (data) => ({ duplicate: `Ya existe una sección llamada "${data.name}"` });

const subsectionErrors = (data) => ({
  duplicate: `Ya existe una subsección llamada "${data.name}" en esa sección`,
  missingParent: { field: 'sectionId', message: 'La sección elegida no existe' },
});

export const sectionService = {
  list: () => repo.findAllWithSubsections(),

  async createSection(data) {
    const id = await withDbErrors(() => repo.createSection(data), sectionErrors(data));
    return repo.findSectionById(id);
  },

  async updateSection(id, data) {
    const updated = await withDbErrors(() => repo.updateSection(id, data), sectionErrors(data));
    if (!updated) throw HttpError.notFound('Sección no encontrada');
    return repo.findSectionById(id);
  },

  async removeSection(id) {
    const removed = await withDbErrors(() => repo.removeSection(id), {
      inUse: 'No se puede eliminar: la sección tiene subsecciones. Elimínalas o muévelas a otra sección primero.',
    });
    if (!removed) throw HttpError.notFound('Sección no encontrada');
  },

  async createSubsection(data) {
    const id = await withDbErrors(() => repo.createSubsection(data), subsectionErrors(data));
    return repo.findSubsectionById(id);
  },

  async updateSubsection(id, data) {
    const updated = await withDbErrors(() => repo.updateSubsection(id, data), subsectionErrors(data));
    if (!updated) throw HttpError.notFound('Subsección no encontrada');
    return repo.findSubsectionById(id);
  },

  async removeSubsection(id) {
    const removed = await withDbErrors(() => repo.removeSubsection(id), {
      inUse: 'No se puede eliminar: la subsección tiene preguntas. Muévelas a otra subsección o elimínalas primero.',
    });
    if (!removed) throw HttpError.notFound('Subsección no encontrada');
  },
};
