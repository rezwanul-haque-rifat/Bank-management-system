import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  getAccount,
  getProfile,
  ensureCardRow,
  publicCard,
} from '../ledger.js';
import { notify } from '../notify.js';
import { clean, wrap, firstTooLong } from '../helpers.js';

const router = Router();

/* ------------------------------------------------------------------ */
/* Account & profile                                                   */
/* ------------------------------------------------------------------ */

router.get('/account', requireAuth, wrap(async (req, res) => {
  const [account, card] = await Promise.all([
    getAccount(req.user.cardNum),
    ensureCardRow(req.user.cardNum).then((row) => publicCard(row, req.user.cardNum)),
  ]);
  res.json({ account: { ...account, card } });
}));

router.get('/profile', requireAuth, wrap(async (req, res) => {
  res.json({ profile: await getProfile(req.user.cardNum) });
}));

router.patch('/profile', requireAuth, wrap(async (req, res) => {
  const current = await getProfile(req.user.cardNum);
  const updates = {
    email: req.body.email !== undefined ? clean(req.body.email) : current.email,
    phone: req.body.phone !== undefined ? clean(req.body.phone) : current.phone,
    address: req.body.address !== undefined ? clean(req.body.address) : current.address,
    city: req.body.city !== undefined ? clean(req.body.city) : current.city,
    pincode: req.body.pincode !== undefined ? clean(req.body.pincode) : current.pincode,
    state: req.body.state !== undefined ? clean(req.body.state) : current.state,
  };

  if (!updates.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(updates.email)) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }

  const tooLong = firstTooLong([
    ['Email', updates.email, 60],
    ['Phone number', updates.phone, 30],
    ['Address', updates.address, 60],
    ['City', updates.city, 30],
    ['Post code', updates.pincode, 30],
    ['State', updates.state, 50],
  ]);
  if (tooLong) return res.status(400).json({ error: tooLong });

  await pool.query(
    `insert into profile_overrides (card_num, email, phone, address, city, pincode, state)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (card_num) do update set
       email = excluded.email,
       phone = excluded.phone,
       address = excluded.address,
       city = excluded.city,
       pincode = excluded.pincode,
       state = excluded.state,
       updated_at = now()`,
    [
      req.user.cardNum, updates.email, updates.phone, updates.address,
      updates.city, updates.pincode, updates.state,
    ]
  );

  const { rows } = await pool.query('select from_no from login where card_num = $1 limit 1', [req.user.cardNum]);
  const fromNo = rows[0]?.from_no;
  if (fromNo) {
    await pool.query(
      `update signup set email = $1, address = $2, city = $3, pincode = $4, state = $5
        where from_no = $6`,
      [updates.email, updates.address, updates.city, updates.pincode, updates.state, fromNo]
    );
    await pool.query('update signuptwo set phone_no = $1 where from_no = $2', [updates.phone, fromNo]);
  }

  res.json({ profile: await getProfile(req.user.cardNum), message: 'Profile updated successfully' });
}));

/* ------------------------------------------------------------------ */
/* Card controls                                                       */
/* ------------------------------------------------------------------ */

router.get('/cards', requireAuth, wrap(async (req, res) => {
  const row = await ensureCardRow(req.user.cardNum);
  res.json({ card: publicCard(row, req.user.cardNum) });
}));

router.post('/cards/status', requireAuth, wrap(async (req, res) => {
  const frozen = Boolean(req.body.frozen);
  const status = frozen ? 'frozen' : 'active';
  await ensureCardRow(req.user.cardNum);
  await pool.query(
    'update account_cards set status = $1, updated_at = now() where card_num = $2',
    [status, req.user.cardNum]
  );
  await notify(req.user.cardNum, {
    title: frozen ? 'Card frozen' : 'Card unfrozen',
    body: frozen
      ? 'All payments and withdrawals are now blocked. You can unfreeze the card at any time.'
      : 'Your card is active again. Payments and withdrawals are enabled.',
    kind: frozen ? 'warning' : 'success',
  });
  const row = await ensureCardRow(req.user.cardNum);
  res.json({ card: publicCard(row, req.user.cardNum), message: frozen ? 'Card frozen' : 'Card unfrozen' });
}));

router.post('/cards/limits', requireAuth, wrap(async (req, res) => {
  const dailyLimit = Number.parseInt(req.body.dailyLimit, 10);
  const monthlyLimit = Number.parseInt(req.body.monthlyLimit, 10);

  if (!Number.isFinite(dailyLimit) || dailyLimit < 100 || dailyLimit > 1000000) {
    return res.status(400).json({ error: 'Daily limit must be between TK 100 and TK 1,000,000' });
  }
  if (!Number.isFinite(monthlyLimit) || monthlyLimit < dailyLimit || monthlyLimit > 5000000) {
    return res.status(400).json({ error: 'Monthly limit must be at least the daily limit and at most TK 5,000,000' });
  }

  await ensureCardRow(req.user.cardNum);
  await pool.query(
    `update account_cards set daily_limit = $1, monthly_limit = $2, updated_at = now()
      where card_num = $3`,
    [dailyLimit, monthlyLimit, req.user.cardNum]
  );
  await notify(req.user.cardNum, {
    title: 'Card limits updated',
    body: `Daily limit is now TK ${dailyLimit.toLocaleString('en-US')} and monthly limit TK ${monthlyLimit.toLocaleString('en-US')}.`,
    kind: 'info',
  });
  const row = await ensureCardRow(req.user.cardNum);
  res.json({ card: publicCard(row, req.user.cardNum), message: 'Card limits updated' });
}));

router.patch('/cards/channels', requireAuth, wrap(async (req, res) => {
  await ensureCardRow(req.user.cardNum);
  const contactless = req.body.contactless !== undefined ? Boolean(req.body.contactless) : undefined;
  const onlinePayments = req.body.onlinePayments !== undefined ? Boolean(req.body.onlinePayments) : undefined;

  await pool.query(
    `update account_cards set
       contactless = coalesce($1, contactless),
       online_payments = coalesce($2, online_payments),
       updated_at = now()
     where card_num = $3`,
    [contactless ?? null, onlinePayments ?? null, req.user.cardNum]
  );

  const row = await ensureCardRow(req.user.cardNum);
  res.json({ card: publicCard(row, req.user.cardNum), message: 'Card preferences updated' });
}));

/* ------------------------------------------------------------------ */
/* Preferences                                                         */
/* ------------------------------------------------------------------ */

async function ensurePreferences(cardNum) {
  await pool.query(
    'insert into user_preferences (card_num) values ($1) on conflict (card_num) do nothing',
    [cardNum]
  );
  const { rows } = await pool.query('select * from user_preferences where card_num = $1', [cardNum]);
  const row = rows[0] || {};
  return {
    theme: row.theme || 'dark',
    emailAlerts: row.email_alerts ?? true,
    pushAlerts: row.push_alerts ?? true,
    lowBalanceAlert: row.low_balance_alert ?? true,
    lowBalanceThreshold: row.low_balance_threshold ?? 1000,
  };
}

router.get('/preferences', requireAuth, wrap(async (req, res) => {
  res.json({ preferences: await ensurePreferences(req.user.cardNum) });
}));

router.patch('/preferences', requireAuth, wrap(async (req, res) => {
  const current = await ensurePreferences(req.user.cardNum);

  const theme = req.body.theme !== undefined ? clean(req.body.theme) : current.theme;
  if (!['dark', 'light'].includes(theme)) {
    return res.status(400).json({ error: 'Theme must be dark or light' });
  }

  const threshold = req.body.lowBalanceThreshold !== undefined
    ? Number.parseInt(req.body.lowBalanceThreshold, 10)
    : current.lowBalanceThreshold;
  if (!Number.isFinite(threshold) || threshold < 0 || threshold > 10000000) {
    return res.status(400).json({ error: 'Low balance threshold is invalid' });
  }

  await pool.query(
    `update user_preferences set
       theme = $1,
       email_alerts = $2,
       push_alerts = $3,
       low_balance_alert = $4,
       low_balance_threshold = $5,
       updated_at = now()
     where card_num = $6`,
    [
      theme,
      req.body.emailAlerts !== undefined ? Boolean(req.body.emailAlerts) : current.emailAlerts,
      req.body.pushAlerts !== undefined ? Boolean(req.body.pushAlerts) : current.pushAlerts,
      req.body.lowBalanceAlert !== undefined ? Boolean(req.body.lowBalanceAlert) : current.lowBalanceAlert,
      threshold,
      req.user.cardNum,
    ]
  );

  res.json({ preferences: await ensurePreferences(req.user.cardNum), message: 'Preferences saved' });
}));

/* ------------------------------------------------------------------ */
/* Sign-in history                                                     */
/* ------------------------------------------------------------------ */

router.get('/security/events', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query(
    `select id, ip, user_agent, success, created_at
       from login_events
      where card_num = $1
      order by created_at desc
      limit 20`,
    [req.user.cardNum]
  );
  res.json({
    events: rows.map((row) => ({
      id: row.id,
      ip: row.ip,
      userAgent: row.user_agent,
      success: row.success,
      createdAt: row.created_at,
    })),
  });
}));

/* ------------------------------------------------------------------ */
/* Support tickets                                                     */
/* ------------------------------------------------------------------ */

router.get('/support', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query(
    `select id, subject, category, message, status, created_at
       from support_tickets
      where card_num = $1
      order by created_at desc
      limit 25`,
    [req.user.cardNum]
  );
  res.json({
    tickets: rows.map((row) => ({
      id: row.id,
      subject: row.subject,
      category: row.category,
      message: row.message,
      status: row.status,
      createdAt: row.created_at,
    })),
  });
}));

router.post('/support', requireAuth, wrap(async (req, res) => {
  const subject = clean(req.body.subject);
  const category = clean(req.body.category) || 'General';
  const message = clean(req.body.message);

  if (subject.length < 5 || subject.length > 150) {
    return res.status(400).json({ error: 'Subject must be between 5 and 150 characters' });
  }
  if (message.length < 10 || message.length > 2000) {
    return res.status(400).json({ error: 'Message must be between 10 and 2000 characters' });
  }

  const { rows } = await pool.query(
    `insert into support_tickets (card_num, subject, category, message)
     values ($1, $2, $3, $4)
     returning id, subject, category, message, status, created_at`,
    [req.user.cardNum, subject, category.slice(0, 60), message]
  );

  res.status(201).json({
    ticket: {
      id: rows[0].id,
      subject: rows[0].subject,
      category: rows[0].category,
      message: rows[0].message,
      status: rows[0].status,
      createdAt: rows[0].created_at,
    },
    message: 'Support request submitted',
  });
}));

export default router;
