import { API_URL } from '../config';
import { ApiError, request } from './httpClient';

const rangeQuery = (days) => (days ? `?days=${days}` : '');

async function download(path) {
  const res = await fetch(`${API_URL}${path}`, { credentials: 'same-origin' });
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(res.status, data?.error ?? `Error ${res.status}`);
  }
  return res.blob();
}

export const statsApi = {
  get: (days, signal) => request(`/admin/analytics${rangeQuery(days)}`, { signal }),
  exportCsv: (days) => download(`/admin/analytics/export${rangeQuery(days)}`),
  exportSessionsCsv: (days) => download(`/admin/analytics/export-sesiones${rangeQuery(days)}`),
};
