import { getApiBaseUrl } from './apiConfig';

test.each(['localhost', '127.0.0.1', 'preview.example.com'])('uses the local API for %s', (hostname) => {
  expect(getApiBaseUrl(hostname)).toBe('http://127.0.0.1:8000/api');
});

test.each(['zendofe.vercel.app', 'preview.zendofe.vercel.app', 'vercel.app'])('uses the Railway API for Vercel host %s', (hostname) => {
  expect(getApiBaseUrl(hostname)).toBe('https://laravel-production-dcb79538.up.railway.app/api');
});
