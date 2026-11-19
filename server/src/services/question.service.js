import { questionRepository } from '../repositories/question.repository.js';
import { HttpError } from '../utils/HttpError.js';
import { withDbErrors } from '../utils/dbErrors.js';

const questionErrors = (data) => ({
  duplicate: `Ya existe una pregunta con el número ${data.optionNumber}`,
  missingParent: { field: 'subsectionId', message: 'La subsección elegida no existe' },
});

export const questionService = {
  listPublic: () => questionRepository.findActive(),

  listAll: () => questionRepository.findAll(),

  async getById(id) {
    const question = await questionRepository.findById(id);
    if (!question) throw HttpError.notFound('Pregunta no encontrada');
    return question;
  },

  async create(data) {
    const id = await withDbErrors(() => questionRepository.create(data), questionErrors(data));
    return questionRepository.findById(id);
  },

  async update(id, data) {
    const updated = await withDbErrors(() => questionRepository.update(id, data), questionErrors(data));
    if (!updated) throw HttpError.notFound('Pregunta no encontrada');
    return questionRepository.findById(id);
  },

  async remove(id) {
    const removed = await questionRepository.remove(id);
    if (!removed) throw HttpError.notFound('Pregunta no encontrada');
  },
};
