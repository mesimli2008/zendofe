const configuredApiUrl = process.env.REACT_APP_API_URL?.trim().replace(/\/$/, '');

export const API_BASE_URL = configuredApiUrl
  || (process.env.NODE_ENV === 'production'
    ? 'https://railway.app/api'
    : 'http://127.0.0.1:8000/api');
