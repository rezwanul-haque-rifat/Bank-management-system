import 'dotenv/config';
import jwt from 'jsonwebtoken';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { pool } from './db.js';

const SECRET = process.env.JWT_SECRET;

if (!SECRET) {
  throw new Error(
    'JWT_SECRET is missing. Set a long random value in .env before starting the server.'
  );
}

/**
 * A token never contains the PIN. It carries a keyed fingerprint derived from
 * the PIN instead. The server recomputes the fingerprint from the PIN currently
 * stored in the database, so changing the PIN invalidates old tokens while a
 * stolen token cannot reveal the PIN itself.
 */
function credentialFingerprint(cardNum, pin) {
  return createHmac('sha256', SECRET).update(`${cardNum}:${pin}`).digest('hex');
}

function safeEqual(left, right) {
  const a = Buffer.from(String(left));
  const b = Buffer.from(String(right));
  return a.length === b.length && timingSafeEqual(a, b);
}

export function signToken({ cardNum, pin }) {
  return jwt.sign(
    { cardNum, cred: credentialFingerprint(cardNum, pin) },
    SECRET,
    { expiresIn: '8h' }
  );
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Please sign in to continue' });
  }

  let decoded;
  try {
    decoded = jwt.verify(header.slice(7), SECRET);
  } catch {
    return res.status(401).json({ error: 'Your session has expired. Please sign in again.' });
  }

  if (!decoded?.cardNum || !decoded?.cred) {
    return res.status(401).json({ error: 'Your session is invalid. Please sign in again.' });
  }

  try {
    const { rows } = await pool.query(
      'select pin from login where card_num = $1 limit 1',
      [decoded.cardNum]
    );
    if (!rows.length) {
      return res.status(401).json({ error: 'Your session is no longer valid. Please sign in again.' });
    }

    const expected = credentialFingerprint(decoded.cardNum, rows[0].pin);
    if (!safeEqual(decoded.cred, expected)) {
      return res.status(401).json({ error: 'Your session is no longer valid. Please sign in again.' });
    }

    req.user = { cardNum: decoded.cardNum, pin: rows[0].pin };
  } catch (error) {
    return next(error);
  }

  return next();
}
