import { API_URL } from '../config';
import { ApiError, request } from './httpClient';

const adminHeaders = (apiKey) => ({ 'x-api-key': apiKey });
const rangeQuery = (days) => (days ? `?days=${days}` : '');

export const statsApi = {
  /** Registra que alguien abrió una pregunta. Nunca debe interrumpir el chat, así que ignora los errores. */
  recordClick(questionId) {
    fetch(`${API_URL}/clicks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ questionId }),
      keepalive: true,
    }).catch(() => {});
  },

  get: (apiKey, days, signal) => request(`/admin/analytics${rangeQuery(days)}`, { headers: adminHeaders(apiKey), signal }),

  async exportCsv(apiKey, days) {
    const res = await fetch(`${API_URL}/admin/analytics/export${rangeQuery(days)}`, { headers: adminHeaders(apiKey) });
    if (!res.ok) {
      const data = await res.json().catch(() => null);
      throw new ApiError(res.status, data?.error ?? `Error ${res.status}`);
    }
    return res.blob();
  },
};
