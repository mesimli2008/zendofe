export function getApiBaseUrl(hostname) {
  const isVercelHost = hostname === 'vercel.app' || hostname.endsWith('.vercel.app');
  const apiOrigin = isVercelHost
    ? 'https://laravel-production-dcb79538.up.railway.app'
    : 'http://127.0.0.1:8000';

  return `${apiOrigin}/api`;
}

export const API_BASE_URL = getApiBaseUrl(window.location.hostname);
