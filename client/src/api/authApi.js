import { request } from './httpClient';

// Sesión del panel: el servidor responde con una cookie HttpOnly que el navegador envía sola.
export const authApi = {
  login: (username, password) => request('/admin/login', { method: 'POST', body: { username, password } }),
  logout: () => request('/admin/logout', { method: 'POST' }),
  me: (signal) => request('/admin/me', { signal }),
  audit: (signal) => request('/admin/audit', { signal }),
};
