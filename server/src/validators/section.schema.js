import { z } from 'zod';

const name = z
  .string({ error: 'El nombre es obligatorio' })
  .trim()
  .min(2, 'Mínimo 2 caracteres')
  .max(120, 'Máximo 120 caracteres');

const sortOrder = z.coerce
  .number({ error: 'El orden debe ser un número' })
  .int('Debe ser un número entero')
  .min(0, 'No puede ser negativo')
  .max(65535, 'Número demasiado grande')
  .default(0);

const isActive = z.boolean().default(true);

export const sectionBodySchema = z.object({ name, sortOrder, isActive });

export const subsectionBodySchema = z.object({
  sectionId: z.coerce.number({ error: 'Elige una sección' }).int('Elige una sección').positive('Elige una sección'),
  name,
  sortOrder,
  isActive,
});
