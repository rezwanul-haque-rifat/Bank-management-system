const TOKEN_KEY = 'frl_bank_token';

export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY);
}

// Default to the same origin (`/api`), which works with:
// - `npm run dev`  (Vite proxies /api to Express)
// - `npm start`    (Express serves the built app and the API)
const API_BASE = (import.meta.env.VITE_API_URL || '/api').replace(/\/+$/, '');

const OFFLINE_MESSAGE =
  'Cannot reach the server. Start the backend with "npm run dev" inside the web folder.';

// When the built app is opened with a plain static server (VS Code Live
// Server, `python -m http.server`, etc.) there is no /api route, so requests
// return 404. In local development we transparently retry the Express server.
function localFallbackBase() {
  if (typeof window === 'undefined' || import.meta.env.VITE_API_URL) return null;
  const { protocol, hostname } = window.location;
  if (!['localhost', '127.0.0.1', '::1'].includes(hostname)) return null;
  return `${protocol}//${hostname}:5000/api`;
}

function authHeaders(options) {
  const headers = {
    ...(options.body ? { 'Content-Type': 'application/json' } : {}),
    ...options.headers,
  };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function expireSession() {
  clearToken();
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('frl:auth-expired'));
}

export async function api(path, options = {}) {
  const headers = authHeaders(options);
  const bases = [API_BASE];
  const fallback = localFallbackBase();
  if (fallback && fallback !== API_BASE) bases.push(fallback);

  let lastError = new ApiError(OFFLINE_MESSAGE);

  for (const base of bases) {
    let response;
    try {
      response = await fetch(`${base}${path}`, { ...options, headers });
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      lastError = new ApiError(OFFLINE_MESSAGE);
      continue;
    }

    const contentType = response.headers.get('content-type') || '';
    const isJson = contentType.includes('application/json');

    if (!isJson && !response.ok) {
      lastError = new ApiError(
        response.status === 404
          ? 'The API server was not reached. Run "npm run dev" (or "npm start" after a build).'
          : `Request failed (${response.status}). ${OFFLINE_MESSAGE}`
      );
      continue;
    }

    const data = isJson ? await response.json().catch(() => ({})) : {};

    if (!response.ok) {
      if (response.status === 401) expireSession();
      throw new ApiError(data.error || `Request failed (${response.status})`, response.status);
    }

    return data;
  }

  throw lastError;
}

export async function downloadFile(path, filename) {
  const token = getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    if (response.status === 401) expireSession();
    throw new ApiError('Could not generate the download. Please try again.', response.status);
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
