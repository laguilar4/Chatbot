import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(3306),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().min(1),
  DB_CONNECTION_LIMIT: z.coerce.number().int().positive().default(10),
  // Solo se usa para crear el primer administrador ("admin") si la tabla admin_users está vacía.
  ADMIN_API_KEY: z.string().min(8, 'ADMIN_API_KEY debe tener al menos 8 caracteres').optional(),
  // Cookie de sesión del panel: activar COOKIE_SECURE=true cuando el sitio use HTTPS.
  COOKIE_SECURE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  ADMIN_SESSION_HOURS: z.coerce.number().int().min(1).max(72).default(8),
  // Base de DB-IP para ubicar los clics por país y ciudad (se descarga con scripts/download-geoip.js)
  GEOIP_DB_PATH: z.string().default('geo/dbip-city-lite.mmdb'),
  // Zona horaria para agrupar las estadísticas por día (Colombia no usa horario de verano)
  STATS_TZ: z.string().regex(/^[+-]\d{2}:\d{2}$/, 'STATS_TZ debe tener el formato -05:00').default('-05:00'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Variables de entorno inválidas:');
  console.error(z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = {
  ...parsed.data,
  corsOrigins: parsed.data.CORS_ORIGIN.split(',').map((o) => o.trim()),
  isProduction: parsed.data.NODE_ENV === 'production',
};
