import { request } from './httpClient';

// Las rutas de administración usan la cookie de sesión (no hace falta enviar claves).
export const questionsApi = {
  // Público (chatbot)
  listPublic: (signal) => request('/questions', { signal }),

  // Administración
  listAll: (signal) => request('/admin/questions', { signal }),
  create: (data) => request('/admin/questions', { method: 'POST', body: data }),
  update: (id, data) => request(`/admin/questions/${id}`, { method: 'PUT', body: data }),
  remove: (id) => request(`/admin/questions/${id}`, { method: 'DELETE' }),
};
