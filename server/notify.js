import { pool } from './db.js';

/**
 * Create a notification for an account. Notifications are intentionally
 * best-effort: a failure here must never roll back a financial transaction.
 */
export async function notify(cardNum, { title, body, kind = 'info' }, runner = pool) {
  if (!cardNum) return null;
  try {
    const { rows } = await runner.query(
      `insert into notifications (card_num, title, body, kind)
       values ($1, $2, $3, $4)
       returning id, card_num, title, body, kind, read, created_at`,
      [String(cardNum), String(title).slice(0, 120), String(body).slice(0, 500), kind]
    );
    return rows[0];
  } catch (error) {
    console.error('Notification failed:', error.message);
    return null;
  }
}

export function formatMoney(amount) {
  return `TK ${Number(amount || 0).toLocaleString('en-US')}`;
}
