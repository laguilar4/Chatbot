import { request } from './httpClient';

// Las rutas de administración usan la cookie de sesión (no hace falta enviar claves).
export const sectionsApi = {
  list: (signal) => request('/admin/sections', { signal }),

  createSection: (data) => request('/admin/sections', { method: 'POST', body: data }),
  updateSection: (id, data) => request(`/admin/sections/${id}`, { method: 'PUT', body: data }),
  removeSection: (id) => request(`/admin/sections/${id}`, { method: 'DELETE' }),

  createSubsection: (data) => request('/admin/subsections', { method: 'POST', body: data }),
  updateSubsection: (id, data) => request(`/admin/subsections/${id}`, { method: 'PUT', body: data }),
  removeSubsection: (id) => request(`/admin/subsections/${id}`, { method: 'DELETE' }),
};
