import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
import { findReceiver, resolveNames } from '../ledger.js';
import { notify } from '../notify.js';
import {
  clean,
  parseAmount,
  parseDate,
  wrap,
  isCardNumber,
} from '../helpers.js';

const router = Router();

/* ------------------------------------------------------------------ */
/* Beneficiaries                                                       */
/* ------------------------------------------------------------------ */

function mapBeneficiary(row) {
  return {
    id: row.id,
    name: row.name,
    cardNum: row.card_num,
    bankName: row.bank_name,
    nickname: row.nickname,
    createdAt: row.created_at,
  };
}

router.get('/beneficiaries', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query(
    `select id, name, card_num, bank_name, nickname, created_at
       from beneficiaries where owner_card = $1
      order by created_at desc`,
    [req.user.cardNum]
  );
  res.json({ beneficiaries: rows.map(mapBeneficiary) });
}));

router.post('/beneficiaries', requireAuth, wrap(async (req, res) => {
  const cardNum = clean(req.body.cardNum);
  const nickname = clean(req.body.nickname);
  const bankName = clean(req.body.bankName) || 'FRL Bank';

  if (!isCardNumber(cardNum)) {
    return res.status(400).json({ error: 'Enter a valid 16-digit account number' });
  }
  if (cardNum === req.user.cardNum) {
    return res.status(400).json({ error: 'You cannot add your own account as a beneficiary' });
  }
  if (nickname.length > 60) {
    return res.status(400).json({ error: 'Nickname must be 60 characters or fewer' });
  }
  if (bankName.length > 120) {
    return res.status(400).json({ error: 'Bank name must be 120 characters or fewer' });
  }

  const receiver = await findReceiver(cardNum);
  if (!receiver) {
    return res.status(404).json({ error: 'No FRL Bank account found with that number' });
  }

  const name = (clean(req.body.name) || receiver.name || 'Valued Customer').slice(0, 120);

  const { rows, rowCount } = await pool.query(
    `insert into beneficiaries (owner_card, name, card_num, bank_name, nickname)
     values ($1, $2, $3, $4, $5)
     on conflict (owner_card, card_num) do nothing
     returning id, name, card_num, bank_name, nickname, created_at`,
    [req.user.cardNum, name, cardNum, bankName, nickname || null]
  );

  if (rowCount === 0) {
    return res.status(409).json({ error: 'This beneficiary is already saved' });
  }

  res.status(201).json({
    beneficiary: mapBeneficiary(rows[0]),
    message: `${name} added to beneficiaries`,
  });
}));

router.patch('/beneficiaries/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) return res.status(400).json({ error: 'Invalid beneficiary' });

  const name = req.body.name !== undefined ? clean(req.body.name).slice(0, 120) : null;
  const nickname = req.body.nickname !== undefined ? clean(req.body.nickname).slice(0, 60) || null : undefined;
  const bankName = req.body.bankName !== undefined ? clean(req.body.bankName).slice(0, 120) || 'FRL Bank' : null;

  if (name !== null && !name) {
    return res.status(400).json({ error: 'Beneficiary name is required' });
  }

  const { rows } = await pool.query(
    `update beneficiaries set
       name = coalesce($1, name),
       nickname = coalesce($2, nickname),
       bank_name = coalesce($3, bank_name)
     where id = $4 and owner_card = $5
     returning id, name, card_num, bank_name, nickname, created_at`,
    [name, nickname, bankName, id, req.user.cardNum]
  );

  if (!rows.length) return res.status(404).json({ error: 'Beneficiary not found' });
  res.json({ beneficiary: mapBeneficiary(rows[0]), message: 'Beneficiary updated' });
}));

router.delete('/beneficiaries/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const { rowCount } = await pool.query(
    'delete from beneficiaries where id = $1 and owner_card = $2',
    [id, req.user.cardNum]
  );
  if (!rowCount) return res.status(404).json({ error: 'Beneficiary not found' });
  res.json({ removed: true, message: 'Beneficiary removed' });
}));

/* ------------------------------------------------------------------ */
/* Scheduled transfers                                                 */
/* ------------------------------------------------------------------ */

async function mapScheduled(rows) {
  const names = await resolveNames(rows.map((row) => row.receiver_card));
  return rows.map((row) => ({
    id: row.id,
    receiverCard: row.receiver_card,
    receiverName: names[row.receiver_card] || null,
    amount: Number.parseInt(row.amount, 10) || 0,
    note: row.note,
    runAt: row.run_at,
    status: row.status,
    error: row.error,
    transactionId: row.transaction_id,
    createdAt: row.created_at,
    executedAt: row.executed_at,
  }));
}

router.get('/scheduled', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query(
    `select id, receiver_card, amount, note, run_at, status, error,
            transaction_id, created_at, executed_at
       from scheduled_transfers
      where owner_card = $1
      order by case when status = 'scheduled' then 0 else 1 end, run_at asc
      limit 100`,
    [req.user.cardNum]
  );
  res.json({ scheduled: await mapScheduled(rows) });
}));

router.post('/scheduled', requireAuth, wrap(async (req, res) => {
  const receiverCard = clean(req.body.receiverCard);
  const amount = parseAmount(req.body.amount);
  const note = clean(req.body.note);
  const runAt = parseDate(req.body.runAt);

  if (!isCardNumber(receiverCard)) {
    return res.status(400).json({ error: 'Enter a valid 16-digit receiver account number' });
  }
  if (receiverCard === req.user.cardNum) {
    return res.status(400).json({ error: 'You cannot schedule a transfer to your own account' });
  }
  if (amount == null) {
    return res.status(400).json({ error: 'Enter a valid transfer amount' });
  }
  if (note.length > 200) {
    return res.status(400).json({ error: 'Note must be 200 characters or fewer' });
  }
  if (!runAt || runAt.getTime() < Date.now() + 60 * 1000) {
    return res.status(400).json({ error: 'Choose a date at least one minute in the future' });
  }
  if (runAt.getTime() > Date.now() + 366 * 24 * 60 * 60 * 1000) {
    return res.status(400).json({ error: 'Scheduled transfers can be at most one year ahead' });
  }

  const receiver = await findReceiver(receiverCard);
  if (!receiver) {
    return res.status(404).json({ error: 'No FRL Bank account found with that number' });
  }

  const { rows } = await pool.query(
    `insert into scheduled_transfers (owner_card, receiver_card, amount, note, run_at)
     values ($1, $2, $3, $4, $5)
     returning id, receiver_card, amount, note, run_at, status, error,
               transaction_id, created_at, executed_at`,
    [req.user.cardNum, receiverCard, String(amount), note || null, runAt]
  );

  await notify(req.user.cardNum, {
    title: 'Transfer scheduled',
    body: `TK ${amount.toLocaleString('en-US')} to ${receiver.name || 'a beneficiary'} is scheduled for ${runAt.toLocaleString('en-GB')}.`,
    kind: 'info',
  });

  const [scheduled] = await mapScheduled(rows);
  res.status(201).json({ scheduled, message: 'Transfer scheduled successfully' });
}));

router.delete('/scheduled/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const { rowCount } = await pool.query(
    `update scheduled_transfers set status = 'cancelled'
      where id = $1 and owner_card = $2 and status = 'scheduled'`,
    [id, req.user.cardNum]
  );
  if (!rowCount) {
    return res.status(404).json({ error: 'Scheduled transfer not found or already processed' });
  }
  res.json({ cancelled: true, message: 'Scheduled transfer cancelled' });
}));

/* ------------------------------------------------------------------ */
/* Notifications                                                       */
/* ------------------------------------------------------------------ */

router.get('/notifications', requireAuth, wrap(async (req, res) => {
  const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
  const { rows } = await pool.query(
    `select id, title, body, kind, read, created_at
       from notifications where card_num = $1
      order by created_at desc limit $2`,
    [req.user.cardNum, limit]
  );
  const { rows: counts } = await pool.query(
    'select count(*) filter (where read = false)::int as unread, count(*)::int as total from notifications where card_num = $1',
    [req.user.cardNum]
  );
  res.json({
    notifications: rows.map((row) => ({
      id: row.id,
      title: row.title,
      body: row.body,
      kind: row.kind,
      read: row.read,
      createdAt: row.created_at,
    })),
    unread: counts[0]?.unread || 0,
    total: counts[0]?.total || 0,
  });
}));

router.post('/notifications/read-all', requireAuth, wrap(async (req, res) => {
  await pool.query('update notifications set read = true where card_num = $1 and read = false', [req.user.cardNum]);
  res.json({ message: 'All notifications marked as read' });
}));

router.post('/notifications/:id/read', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const { rowCount } = await pool.query(
    'update notifications set read = true where id = $1 and card_num = $2',
    [id, req.user.cardNum]
  );
  if (!rowCount) return res.status(404).json({ error: 'Notification not found' });
  res.json({ message: 'Notification marked as read' });
}));

router.delete('/notifications/:id', requireAuth, wrap(async (req, res) => {
  const id = Number.parseInt(req.params.id, 10);
  const { rowCount } = await pool.query(
    'delete from notifications where id = $1 and card_num = $2',
    [id, req.user.cardNum]
  );
  if (!rowCount) return res.status(404).json({ error: 'Notification not found' });
  res.json({ removed: true });
}));

export default router;
