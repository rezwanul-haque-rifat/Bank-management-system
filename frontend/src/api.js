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
//
// For the split Vercel deployment set VITE_API_URL to the API deployment URL,
// e.g. https://your-api.vercel.app/api (must end with /api).
function resolveApiBase(rawValue) {
  const value = String(rawValue || '').trim().replace(/\/+$/, '');
  if (!value) return { base: '/api' };

  if (!/^https?:\/\//i.test(value)) {
    return { base: /\/api$/i.test(value) ? value : `${value}/api` };
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    return {
      base: value,
      warning: `VITE_API_URL is not a valid URL ("${value}"). Set it to the API deployment URL ending in /api.`,
    };
  }

  // A common mistake is copying the project page from the Vercel dashboard
  // (https://vercel.com/team/project) instead of the deployment domain.
  if (/(^|\.)vercel\.com$/i.test(url.hostname)) {
    return {
      base: value,
      warning:
        'VITE_API_URL points to your Vercel dashboard, not the API deployment. Set it to the API address ending in /api (for example https://your-api-project.vercel.app/api), then redeploy the frontend.',
    };
  }

  return { base: /\/api$/i.test(url.pathname) ? value : `${value}/api` };
}

const resolvedBase = resolveApiBase(import.meta.env.VITE_API_URL);
const API_BASE = resolvedBase.base;

if (resolvedBase.warning) console.error(`[FRL Bank] ${resolvedBase.warning}`);

const OFFLINE_MESSAGE =
  resolvedBase.warning ||
  `Cannot reach the API at ${API_BASE}. Start the backend with "npm run dev" (or "npm run dev:server") in the project root.`;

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
          ? `The API was not found at ${base} (HTTP 404). Locally, start the backend with "npm run dev"; on Vercel, make sure VITE_API_URL ends with /api.`
          : `Request failed (${response.status}) at ${base}. ${OFFLINE_MESSAGE}`
      );
      continue;
    }

    const data = isJson ? await response.json().catch(() => ({})) : {};

    if (!response.ok) {
      if (response.status === 401) expireSession();
      const message =
        (typeof data.error === 'string' && data.error.trim()) ||
        (typeof data.message === 'string' && data.message.trim()) ||
        (response.status === 429
          ? 'Too many requests. Please wait a moment and try again.'
          : `Request failed (${response.status})`);
      throw new ApiError(message, response.status);
    }

    return data;
  }

  throw lastError;
}

/**
 * Request a Deposit/Withdraw verification code.
 *
 * The API expects `{ purpose, amount, paymentMethod?, mobileNumber? }`.
 * Normalising here (and accepting the snake_case aliases used by older
 * callers) keeps the request body stable for both purposes.
 */
export function sendBankingOtp(payload = {}) {
  const body = {
    purpose: String(payload.purpose || '').toUpperCase(),
    amount: String(payload.amount ?? ''),
  };

  const paymentMethod = payload.paymentMethod ?? payload.payment_method;
  if (paymentMethod) body.paymentMethod = paymentMethod;

  const mobileNumber = payload.mobileNumber ?? payload.mobile_number;
  if (mobileNumber) body.mobileNumber = mobileNumber;

  const transactionId = payload.transactionId ?? payload.transaction_id;
  if (transactionId) body.transactionId = transactionId;

  return api('/banking/send-otp', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

/**
 * Complete a withdrawal. `payload` carries amount, payment method, mobile
 * number, note and the 6-digit `otp` returned by the verification e-mail.
 */
export function withdraw(payload) {
  return api('/banking/withdraw', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/** Complete a deposit using the same payload shape as `withdraw`. */
export function deposit(payload) {
  return api('/banking/deposit', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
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
