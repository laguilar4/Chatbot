# Chatbot (React + Node + MySQL)

Burbuja de chat con dos opciones:
- **Preguntas**: muestra las preguntas activas guardadas en MySQL; el usuario teclea el número (o hace clic) y el bot responde.
- **WhatsApp**: abre `https://wa.me/573014837377`.

Incluye un panel `/admin` para crear, editar, ocultar y eliminar preguntas.

## Estructura

```
database.txt          → Script SQL: base de datos, tabla y queries
server/               → API REST (Express 5 + mysql2 + zod)
  src/config          → variables de entorno validadas y pool MySQL
  src/routes          → definición de rutas
  src/controllers     → capa HTTP
  src/services        → reglas de negocio
  src/repositories    → acceso a datos (sentencias preparadas)
  src/middlewares     → validación, auth admin, manejo de errores
client/               → React 19 + Vite
  src/components/ChatBot  → burbuja y ventana del chat
  src/components/admin    → formulario, tabla y login del panel
  src/hooks               → lógica de datos reutilizable
  src/api                 → cliente HTTP
```

## Puesta en marcha

1. **Base de datos**: ejecuta `database.txt` en MySQL (MySQL Workbench o `mysql -u root -p < database.txt`).
   Cambia la contraseña de `chatbot_user` en el script.
2. **Backend**
   ```bash
   cd server
   npm install
   # edita .env (credenciales MySQL y ADMIN_API_KEY = contraseña del primer administrador "admin")
   npm run dev          # http://localhost:4000
   ```
3. **Frontend**
   ```bash
   cd client
   npm install
   npm run dev          # http://localhost:5173
   ```
4. Abre `http://localhost:5173` para ver la burbuja y `http://localhost:5173/admin` para el panel
   (usuario `admin` y la contraseña de `ADMIN_API_KEY`; más usuarios con `node --env-file=.env scripts/create-admin.js <usuario>`).

## Endpoints

| Método | Ruta                        | Auth        | Descripción                    |
|--------|-----------------------------|-------------|--------------------------------|
| GET    | `/api/health`               | —           | Estado del servidor            |
| GET    | `/api/questions`            | —           | Preguntas visibles con su sección y subsección (chatbot) |
| POST   | `/api/chat/sessions`        | —           | Inicia la sesión del chat (`{ "origen": "banco_prueba" }` opcional) |
| PATCH  | `/api/chat/sessions/:id`    | —           | Valoración de 1 a 5 (`{ "satisfaction": 4 }`) |
| POST   | `/api/chat/consultas`       | —           | Registra una consulta del menú o una pregunta libre |
| PATCH  | `/api/chat/consultas/:id`   | —           | «¿Resolvió tu duda?» o pregunta elegida tras la búsqueda |
| POST   | `/api/chat/derivations`     | —           | Registra el paso a WhatsApp |
| POST   | `/api/clicks`               | —           | Compatibilidad: registra el clic en una pregunta (`{ "questionId": 6 }`) |
| POST   | `/api/admin/login`          | —           | Inicia sesión (usuario y contraseña); responde con una cookie HttpOnly. Máximo 5 intentos fallidos cada 15 min |
| POST   | `/api/admin/logout`         | cookie      | Cierra la sesión |
| GET    | `/api/admin/me`             | cookie      | Usuario de la sesión actual |
| GET    | `/api/admin/audit`          | cookie      | Últimos 200 eventos de auditoría |
| GET    | `/api/admin/sections`       | cookie      | Secciones con subsecciones y conteo de preguntas |
| POST / PUT / DELETE | `/api/admin/sections[/:id]` | cookie | Administrar secciones |
| POST / PUT / DELETE | `/api/admin/subsections[/:id]` | cookie | Administrar subsecciones |
| GET    | `/api/admin/analytics?days=30` | cookie   | Estadísticas (sin `days` = todo) |
| GET    | `/api/admin/analytics/export?days=30` | cookie | Consultas en CSV para Power BI / Excel |
| GET    | `/api/admin/analytics/export-sesiones?days=30` | cookie | Sesiones y satisfacción en CSV |
| GET    | `/api/admin/questions`      | cookie      | Todas las preguntas            |
| GET    | `/api/admin/questions/:id`  | cookie      | Una pregunta                   |
| POST   | `/api/admin/questions`      | cookie      | Crear                          |
| PUT    | `/api/admin/questions/:id`  | cookie      | Actualizar                     |
| DELETE | `/api/admin/questions/:id`  | cookie      | Eliminar                       |

Body de POST/PUT:
```json
{ "subsectionId": 6, "optionNumber": 1, "question": "¿Horario?", "answer": "Lunes a viernes 8-6", "isActive": true }
```

## Producción
- `cd client && npm run build` genera `client/dist` (sírvelo con Nginx o similar y redirige `/api` al backend).
- Si el frontend va en otro dominio, define `VITE_API_URL` con la URL completa de la API y agrega ese dominio a `CORS_ORIGIN`.
- El panel usa usuarios con contraseña bcrypt, sesión en cookie HttpOnly (SameSite=Strict; `COOKIE_SECURE=true` con HTTPS), límite de intentos y auditoría de cada cambio.
