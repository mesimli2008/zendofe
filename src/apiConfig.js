const configuredApiUrl = process.env.REACT_APP_API_URL?.trim().replace(/\/$/, '');

export const API_BASE_URL = configuredApiUrl || 'https://railway.app/api';
