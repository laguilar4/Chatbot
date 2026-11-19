import { Router } from 'express';
import { sectionController as ctrl } from '../controllers/section.controller.js';
import { validate } from '../middlewares/validate.js';
import { requireAdmin } from '../middlewares/requireAdmin.js';
import { idParamSchema } from '../validators/question.schema.js';
import { sectionBodySchema, subsectionBodySchema } from '../validators/section.schema.js';

const byId = validate(idParamSchema, 'params');

// Administración de secciones: protegido con el header x-api-key
export const adminSectionRouter = Router();
adminSectionRouter.use(requireAdmin);
adminSectionRouter.get('/', ctrl.list);
adminSectionRouter.post('/', validate(sectionBodySchema), ctrl.createSection);
adminSectionRouter.put('/:id', byId, validate(sectionBodySchema), ctrl.updateSection);
adminSectionRouter.delete('/:id', byId, ctrl.removeSection);

// Administración de subsecciones
export const adminSubsectionRouter = Router();
adminSubsectionRouter.use(requireAdmin);
adminSubsectionRouter.post('/', validate(subsectionBodySchema), ctrl.createSubsection);
adminSubsectionRouter.put('/:id', byId, validate(subsectionBodySchema), ctrl.updateSubsection);
adminSubsectionRouter.delete('/:id', byId, ctrl.removeSubsection);
