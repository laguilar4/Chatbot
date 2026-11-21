FROM node:22-alpine

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Base de ubicación por IP (DB-IP, CC BY 4.0). Si la descarga falla, la API funciona y guarda los clics sin ubicación.
# Docker reutiliza esta capa entre builds; para actualizarla cada mes: docker build --no-cache.
COPY scripts ./scripts
RUN node scripts/download-geoip.js geo/dbip-city-lite.mmdb || echo "GeoIP no disponible: los clics se guardarán sin ubicación"

COPY src ./src

USER node
EXPOSE 4000

# Se ejecuta node directamente para que reciba SIGTERM y cierre de forma ordenada.
# Las variables (DB_*, ADMIN_API_KEY, ...) se pasan al ejecutar el contenedor.
CMD ["node", "src/index.js"]
