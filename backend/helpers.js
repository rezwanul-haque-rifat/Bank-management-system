import { randomUUID } from 'node:crypto';

/* ------------------------------------------------------------------ */
/* Environment                                                         */
/* ------------------------------------------------------------------ */

/**
 * True on Vercel and wherever NODE_ENV=production. Used to disable the local
 * OTP/console fallbacks so a misconfigured deployment can never leak a code or
 * mail it to the bank's own inbox.
 */
export function isProduction() {
  return (
    Boolean(process.env.VERCEL) ||
    String(process.env.NODE_ENV || '').toLowerCase() === 'production'
  );
}

/* ------------------------------------------------------------------ */
/* Validation & formatting helpers                                     */
/* ------------------------------------------------------------------ */

export const clean = (value) => (value == null ? '' : String(value).trim());

export const parseAmount = (value) => {
  const text = clean(value);
  if (!/^\d+$/.test(text)) return null;
  const amount = Number.parseInt(text, 10);
  return Number.isSafeInteger(amount) && amount > 0 ? amount : null;
};

export const isCardNumber = (value) => /^\d{16}$/.test(clean(value));

export const PAYMENT_METHODS = ['bKash', 'Nagad', 'Rocket'];

export const DEFAULT_OTP_EMAIL = 'rezwanulh02@gmail.com';
export const OTP_PURPOSES = ['DEPOSIT', 'WITHDRAW'];

export const isValidEmail = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(value));

/** Hide most of an e-mail address for display: rezwanulh02@gmail.com -> r••••••••2@gmail.com */
export function maskEmail(value) {
  const email = clean(value);
  const at = email.indexOf('@');
  if (at <= 0) return email ? '•••' : '';
  const local = email.slice(0, at);
  const domain = email.slice(at);
  if (local.length <= 2) return `${local[0] || '•'}•••${domain}`;
  return `${local[0]}${'•'.repeat(Math.max(3, local.length - 2))}${local.slice(-1)}${domain}`;
}


/**
 * Normalise a Bangladeshi mobile number to the local 11-digit form.
 * Accepts 01XXXXXXXXX, 8801XXXXXXXXX and +8801XXXXXXXXX (with optional
 * spaces, dashes or brackets).
 */
export function normaliseMobile(value) {
  let digits = clean(value).replace(/[\s()\-]/g, '');
  if (digits.startsWith('+880')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('880')) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('+88')) digits = digits.slice(3);
  else if (digits.startsWith('88') && digits.length === 13) digits = digits.slice(2);
  return digits;
}

export const isValidMobile = (value) => /^01[3-9]\d{8}$/.test(clean(value));

export function firstTooLong(fields) {
  for (const [label, value, max] of fields) {
    if (clean(value).length > max) {
      return `${label} must be ${max} characters or fewer`;
    }
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Business rules                                                      */
/* ------------------------------------------------------------------ */

export const ACCOUNT_TYPES = ['Saving account', 'Fixed Deposit', 'Current Account', 'Recurring Account'];
export const FAST_CASH_AMOUNTS = [500, 1000, 2000, 5000, 10000, 20000];
export const MAX_WITHDRAW = 20000;
export const BILL_CATEGORIES = [
  { id: 'electricity', name: 'Electricity', icon: 'zap', billers: ['DPDC', 'DESCO', 'BREB', 'West Zone Power'] },
  { id: 'water', name: 'Water', icon: 'droplets', billers: ['WASA Dhaka', 'WASA Chittagong'] },
  { id: 'gas', name: 'Gas', icon: 'flame', billers: ['Titas Gas', 'Bakhrabad Gas', 'Jalalabad Gas'] },
  { id: 'internet', name: 'Internet', icon: 'wifi', billers: ['Link3', 'Amber IT', 'Carnival', 'BTCL'] },
  { id: 'mobile', name: 'Mobile Top-up', icon: 'smartphone', billers: ['Grameenphone', 'Robi', 'Banglalink', 'Airtel', 'Teletalk'] },
  { id: 'tv', name: 'Cable TV', icon: 'tv', billers: ['Akash', 'Rangs Cable', 'Sony Cable'] },
  { id: 'education', name: 'Education', icon: 'graduation-cap', billers: ['School fees', 'College fees', 'University fees'] },
  { id: 'insurance', name: 'Insurance', icon: 'shield-check', billers: ['Life Insurance Corp', 'Delta Life', 'MetLife'] },
  { id: 'creditcard', name: 'Credit Card', icon: 'credit-card', billers: ['FRL Visa', 'FRL Mastercard'] },
];

export const TRANSFER_TYPES = new Set(['Transfer Out', 'Transfer In']);

/* ------------------------------------------------------------------ */
/* IDs & timestamps                                                    */
/* ------------------------------------------------------------------ */

// The legacy `bank` table has no primary key and used second-precision
// timestamps, so two rapid transactions could collide. A monotonic stamp gives
// every web-created ledger entry a unique, sortable timestamp.
let lastStamp = 0;
export function nextStamp() {
  const now = Date.now();
  lastStamp = now > lastStamp ? now : lastStamp + 1;
  return new Date(lastStamp).toISOString();
}

export const newTransactionId = () =>
  `TRX-${randomUUID().replace(/-/g, '').slice(0, 20).toUpperCase()}`;

export const newReference = (prefix = 'REF') =>
  `${prefix}-${randomUUID().replace(/-/g, '').slice(0, 16).toUpperCase()}`;

export const maskCard = (card = '') => {
  const digits = String(card);
  if (digits.length < 8) return digits;
  return `${digits.slice(0, 4)} •••• •••• ${digits.slice(-4)}`;
};

/* ------------------------------------------------------------------ */
/* Express helpers                                                     */
/* ------------------------------------------------------------------ */

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const wrap = (handler) => (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);

export function clientIp(req) {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length) return forwarded.split(',')[0].trim().slice(0, 80);
  return (req.socket?.remoteAddress || '').slice(0, 80);
}

/* ------------------------------------------------------------------ */
/* Date helpers                                                        */
/* ------------------------------------------------------------------ */

export const startOfDay = (date = new Date()) => {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
};

export const parseDate = (value) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export const monthKey = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export const monthLabel = (date) =>
  date.toLocaleString('en-US', { month: 'short', year: '2-digit' });
