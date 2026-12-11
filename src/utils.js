export function cx(...values) {
  return values.filter(Boolean).join(' ');
}

export function money(value, { currency = 'TK', sign = false } = {}) {
  const number = Number(value || 0);
  const formatted = Math.abs(number).toLocaleString('en-US', { maximumFractionDigits: 0 });
  const prefix = number < 0 ? '−' : sign && number > 0 ? '+' : '';
  return `${prefix}${currency} ${formatted}`;
}

export function compactMoney(value) {
  const number = Number(value || 0);
  if (Math.abs(number) >= 1000000) return `TK ${(number / 1000000).toFixed(1)}M`;
  if (Math.abs(number) >= 1000) return `TK ${(number / 1000).toFixed(number >= 10000 ? 0 : 1)}k`;
  return `TK ${number.toLocaleString('en-US')}`;
}

export function number(value) {
  return Number(value || 0).toLocaleString('en-US');
}

/** Mask an e-mail for display: rezwanulh02@gmail.com -> r•••••••••2@gmail.com */
export function maskEmail(value = '') {
  const email = String(value ?? '').trim();
  const at = email.indexOf('@');
  if (at <= 0) return email ? '•••' : '';
  const local = email.slice(0, at);
  const domain = email.slice(at);
  if (local.length <= 2) return `${local[0] || '•'}•••${domain}`;
  return `${local[0]}${'•'.repeat(Math.max(3, local.length - 2))}${local.slice(-1)}${domain}`;
}

export function maskCard(card = '') {
  const digits = String(card);
  if (digits.length < 8) return digits;
  return `${digits.slice(0, 4)} •••• •••• ${digits.slice(-4)}`;
}

export function formatCardInput(value = '') {
  return String(value)
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(.{4})/g, '$1 ')
    .trim();
}

/**
 * Normalise a Bangladeshi mobile number to the local 11-digit form.
 * Accepts 01XXXXXXXXX, 8801XXXXXXXXX and +8801XXXXXXXXX, plus spaces,
 * dashes or brackets used for readability.
 */
export function normaliseMobile(value = '') {
  let digits = String(value ?? '').trim().replace(/[\s()\-]/g, '');
  if (digits.startsWith('+880')) digits = `0${digits.slice(4)}`;
  else if (digits.startsWith('880')) digits = `0${digits.slice(3)}`;
  else if (digits.startsWith('+88')) digits = digits.slice(3);
  else if (digits.startsWith('88') && digits.length === 13) digits = digits.slice(2);
  return digits;
}

export function isValidBdMobile(value = '') {
  return /^01[3-9]\d{8}$/.test(String(value ?? '').trim());
}

export const PAYMENT_METHODS = ['bKash', 'Nagad', 'Rocket'];

export function prettyDate(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value || '—');
  return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function prettyDateTime(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return String(value || '—');
  return parsed.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function shortDate(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '—';
  return parsed.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
}

export function timeOnly(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return parsed.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}

export function relativeTime(value) {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  const diff = parsed.getTime() - Date.now();
  const abs = Math.abs(diff);
  const units = [
    ['year', 365 * 24 * 60 * 60 * 1000],
    ['month', 30 * 24 * 60 * 60 * 1000],
    ['day', 24 * 60 * 60 * 1000],
    ['hour', 60 * 60 * 1000],
    ['minute', 60 * 1000],
  ];
  for (const [unit, ms] of units) {
    if (abs >= ms) {
      const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
      return rtf.format(Math.round(diff / ms), unit);
    }
  }
  return 'just now';
}

export function initials(name = '') {
  return String(name)
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('') || 'FR';
}

export function toDateTimeLocal(date) {
  const d = new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function todayInput() {
  return new Date().toISOString().slice(0, 10);
}

export function titleCase(value = '') {
  return String(value)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function downloadText(filename, text, type = 'text/csv;charset=utf-8') {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
