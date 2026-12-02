import { z } from 'zod';

const id = (msg) => z.coerce.number({ error: msg }).int(msg).positive(msg);
const sessionId = z.uuid({ error: 'Sesión inválida' });

// Compatibilidad con clientes anteriores: POST /api/clicks con solo el id de la pregunta.
export const clickBodySchema = z.object({
  questionId: id('Pregunta inválida'),
});

export const sessionBodySchema = z.object({
  origen: z.enum(['banco_prueba', 'tarea_asignada', 'prueba_tecnica']).optional(),
});

export const ratingBodySchema = z.object({
  satisfaction: z.coerce.number({ error: 'Valoración inválida' }).int().min(1, 'Valoración de 1 a 5').max(5, 'Valoración de 1 a 5'),
});

export const consultaBodySchema = z
  .object({
    sessionId: sessionId.optional(),
    origin: z.enum(['menu', 'pregunta_libre']).default('menu'),
    questionId: id('Pregunta inválida').optional(),
    queryText: z.string().trim().min(1).max(500).optional(),
  })
  .refine((d) => d.questionId || (d.origin === 'pregunta_libre' && d.queryText), {
    message: 'Indica la pregunta elegida o el texto de la pregunta libre',
  });

export const consultaPatchSchema = z
  .object({
    sessionId,
    resolved: z.boolean().optional(),
    questionId: id('Pregunta inválida').optional(),
  })
  .refine((d) => d.resolved !== undefined || d.questionId, { message: 'Nada que actualizar' });

export const derivationBodySchema = z.object({
  sessionId: sessionId.optional(),
  consultaId: id('Consulta inválida').optional(),
});

export const uuidParamSchema = z.object({ id: sessionId });

// days vacío = todo el historial
export const statsQuerySchema = z.object({
  days: z.coerce.number({ error: 'Rango inválido' }).int('Rango inválido').min(1).max(3650).optional(),
});
