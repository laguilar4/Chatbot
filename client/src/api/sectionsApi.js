import { request } from './httpClient';

const adminHeaders = (apiKey) => ({ 'x-api-key': apiKey });

export const sectionsApi = {
  list: (apiKey, signal) => request('/admin/sections', { headers: adminHeaders(apiKey), signal }),

  createSection: (apiKey, data) =>
    request('/admin/sections', { method: 'POST', body: data, headers: adminHeaders(apiKey) }),
  updateSection: (apiKey, id, data) =>
    request(`/admin/sections/${id}`, { method: 'PUT', body: data, headers: adminHeaders(apiKey) }),
  removeSection: (apiKey, id) =>
    request(`/admin/sections/${id}`, { method: 'DELETE', headers: adminHeaders(apiKey) }),

  createSubsection: (apiKey, data) =>
    request('/admin/subsections', { method: 'POST', body: data, headers: adminHeaders(apiKey) }),
  updateSubsection: (apiKey, id, data) =>
    request(`/admin/subsections/${id}`, { method: 'PUT', body: data, headers: adminHeaders(apiKey) }),
  removeSubsection: (apiKey, id) =>
    request(`/admin/subsections/${id}`, { method: 'DELETE', headers: adminHeaders(apiKey) }),
};
