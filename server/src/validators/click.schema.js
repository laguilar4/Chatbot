import { z } from 'zod';

export const clickBodySchema = z.object({
  questionId: z.coerce.number({ error: 'Pregunta inválida' }).int('Pregunta inválida').positive('Pregunta inválida'),
});

// days vacío = todo el historial
export const statsQuerySchema = z.object({
  days: z.coerce.number({ error: 'Rango inválido' }).int('Rango inválido').min(1).max(3650).optional(),
});
