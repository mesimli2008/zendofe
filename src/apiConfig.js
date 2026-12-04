export function getApiBaseUrl(hostname) {
  const apiOrigin = hostname === 'localhost' || hostname === '127.0.0.1'
    ? 'http://127.0.0.1:8000'
    : 'https://laravel-production-dcb79538.up.railway.app';

  return `${apiOrigin}/api`;
}

export const API_BASE_URL = getApiBaseUrl(window.location.hostname);
