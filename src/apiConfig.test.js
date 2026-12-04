import { getApiBaseUrl } from './apiConfig';

test.each(['localhost', '127.0.0.1'])('uses the local API for %s', (hostname) => {
  expect(getApiBaseUrl(hostname)).toBe('http://127.0.0.1:8000/api');
});

test('uses the Railway API for deployed hostnames', () => {
  expect(getApiBaseUrl('zendofe.vercel.app')).toBe('https://laravel-production-dcb79538.up.railway.app/api');
});
