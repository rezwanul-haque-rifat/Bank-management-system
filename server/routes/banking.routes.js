import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth, signToken } from '../auth.js';
import {
  getBalance,
  getAccount,
  deposit,
  performDebit,
  executeTransfer,
  payBill,
} from '../ledger.js';
import {
  clean,
  parseAmount,
  wrap,
  isCardNumber,
  MAX_WITHDRAW,
  FAST_CASH_AMOUNTS,
  BILL_CATEGORIES,
} from '../helpers.js';

const router = Router();

/* ------------------------------------------------------------------ */
/* Balance                                                             */
/* ------------------------------------------------------------------ */

router.get('/balance', requireAuth, wrap(async (req, res) => {
  res.json({ balance: await getBalance(req.user.pin) });
}));

/* ------------------------------------------------------------------ */
/* Deposit / withdrawal                                                */
/* ------------------------------------------------------------------ */

router.post('/deposit', requireAuth, wrap(async (req, res) => {
  const amount = parseAmount(req.body.amount);
  if (amount == null) {
    return res.status(400).json({ error: 'Enter a valid deposit amount' });
  }
  if (amount > 1000000) {
    return res.status(400).json({ error: 'Maximum single deposit is TK 1,000,000' });
  }

  const result = await deposit({
    cardNum: req.user.cardNum,
    pin: req.user.pin,
    amount,
    note: clean(req.body.note) || 'Cash deposit',
    category: 'Deposit',
  });

  res.json({
    balance: result.balance,
    reference: result.reference,
    date: result.date,
    amount,
    message: `TK ${amount.toLocaleString('en-US')} deposited successfully`,
  });
}));

router.post('/withdraw', requireAuth, wrap(async (req, res) => {
  const amount = parseAmount(req.body.amount);
  if (amount == null) {
    return res.status(400).json({ error: 'Enter a valid withdrawal amount' });
  }
  if (amount > MAX_WITHDRAW) {
    return res.status(400).json({ error: `Maximum withdrawal is TK ${MAX_WITHDRAW.toLocaleString('en-US')}` });
  }

  const result = await performDebit({
    cardNum: req.user.cardNum,
    amount,
    rawType: 'withdrawl',
    category: 'Cash withdrawal',
    note: clean(req.body.note) || 'ATM / branch cash withdrawal',
  });

  res.json({
    balance: result.balance,
    reference: result.reference,
    date: result.date,
    amount,
    message: `TK ${amount.toLocaleString('en-US')} withdrawn successfully`,
  });
}));

router.post('/fastcash', requireAuth, wrap(async (req, res) => {
  const amount = parseAmount(req.body.amount);
  if (amount == null || !FAST_CASH_AMOUNTS.includes(amount)) {
    return res.status(400).json({ error: 'Please choose a valid fast cash amount' });
  }

  const result = await performDebit({
    cardNum: req.user.cardNum,
    amount,
    rawType: 'withdrawl',
    category: 'Cash withdrawal',
    note: 'Fast cash withdrawal',
  });

  res.json({
    balance: result.balance,
    reference: result.reference,
    date: result.date,
    amount,
    message: `TK ${amount.toLocaleString('en-US')} withdrawn successfully`,
  });
}));

/* ------------------------------------------------------------------ */
/* Transfer                                                            */
/* ------------------------------------------------------------------ */

router.post('/transfer', requireAuth, wrap(async (req, res) => {
  const senderCard = req.user.cardNum;
  const receiverCard = clean(req.body.receiverCard);
  const amount = parseAmount(req.body.amount);
  const note = clean(req.body.note);

  if (!isCardNumber(receiverCard)) {
    return res.status(400).json({ error: 'Enter a valid 16-digit receiver account number' });
  }
  if (amount == null) {
    return res.status(400).json({ error: 'Enter a valid transfer amount' });
  }
  if (receiverCard === senderCard) {
    return res.status(400).json({ error: 'You cannot transfer money to your own account' });
  }
  if (note.length > 200) {
    return res.status(400).json({ error: 'Note must be 200 characters or fewer' });
  }

  const result = await executeTransfer({
    senderCard,
    receiverCard,
    amount,
    note,
    source: 'web',
  });

  if (req.body.saveBeneficiary) {
    await pool.query(
      `insert into beneficiaries (owner_card, name, card_num, nickname)
       values ($1, $2, $3, $4)
       on conflict (owner_card, card_num) do nothing`,
      [senderCard, result.receiver.name.slice(0, 120), receiverCard, clean(req.body.nickname).slice(0, 60) || null]
    );
  }

  res.json({
    message: `TK ${amount.toLocaleString('en-US')} transferred successfully`,
    transactionId: result.transactionId,
    date: result.date,
    amount,
    note: result.note,
    balance: result.balance,
    receiver: result.receiver,
  });
}));

/* ------------------------------------------------------------------ */
/* PIN change                                                          */
/* ------------------------------------------------------------------ */

router.post('/pin', requireAuth, wrap(async (req, res) => {
  const newPin = clean(req.body.newPin);
  const oldPin = req.user.pin;
  const cardNum = req.user.cardNum;

  if (!/^\d{4}$/.test(newPin)) {
    return res.status(400).json({ error: 'PIN must be exactly 4 digits' });
  }
  if (newPin === oldPin) {
    return res.status(400).json({ error: 'Please choose a PIN different from your current one' });
  }

  const { rowCount: pinTaken } = await pool.query(
    'select 1 from login where pin = $1 and card_num <> $2',
    [newPin, cardNum]
  );
  if (pinTaken > 0) {
    return res.status(409).json({ error: 'That PIN is already in use. Please choose another.' });
  }

  const client = await pool.connect();
  try {
    await client.query('begin');
    const loginUpdate = await client.query(
      'update login set pin = $1 where pin = $2 and card_num = $3',
      [newPin, oldPin, cardNum]
    );
    if (loginUpdate.rowCount === 0) {
      await client.query('rollback');
      return res.status(401).json({ error: 'Your account could not be found. Please sign in again.' });
    }
    await client.query('update signupthree set pin = $1 where card_number = $2', [newPin, cardNum]);
    await client.query('update bank set pin = $1 where pin = $2', [newPin, oldPin]);
    await client.query('update transaction_meta set pin = $1 where pin = $2', [newPin, oldPin]);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }

  res.json({
    token: signToken({ cardNum, pin: newPin }),
    message: 'PIN changed successfully. You have been signed in with your new PIN.',
    account: await getAccount(cardNum),
  });
}));

/* ------------------------------------------------------------------ */
/* Bill payments                                                       */
/* ------------------------------------------------------------------ */

router.get('/bills', requireAuth, wrap(async (req, res) => {
  const { rows } = await pool.query(
    `select id, category, biller, consumer_no, amount, reference, status, paid_at
       from bill_payments
      where owner_card = $1
      order by paid_at desc
      limit 50`,
    [req.user.cardNum]
  );
  res.json({
    categories: BILL_CATEGORIES,
    payments: rows.map((row) => ({
      id: row.id,
      category: row.category,
      biller: row.biller,
      consumerNo: row.consumer_no,
      amount: Number.parseInt(row.amount, 10) || 0,
      reference: row.reference,
      status: row.status,
      paidAt: row.paid_at,
    })),
  });
}));

router.post('/bills/pay', requireAuth, wrap(async (req, res) => {
  const categoryId = clean(req.body.category);
  const biller = clean(req.body.biller);
  const consumerNo = clean(req.body.consumerNo);
  const amount = parseAmount(req.body.amount);

  const category = BILL_CATEGORIES.find((item) => item.id === categoryId);
  if (!category) {
    return res.status(400).json({ error: 'Please choose a valid bill category' });
  }
  if (!biller || biller.length > 120) {
    return res.status(400).json({ error: 'Please choose a biller' });
  }
  if (consumerNo.length < 3 || consumerNo.length > 60) {
    return res.status(400).json({ error: 'Consumer / account number must be between 3 and 60 characters' });
  }
  if (amount == null) {
    return res.status(400).json({ error: 'Enter a valid bill amount' });
  }
  if (amount > 500000) {
    return res.status(400).json({ error: 'Maximum single bill payment is TK 500,000' });
  }

  const result = await payBill({
    cardNum: req.user.cardNum,
    amount,
    category: category.name,
    biller,
    consumerNo,
  });

  res.json({
    message: `Bill payment of TK ${amount.toLocaleString('en-US')} to ${biller} was successful`,
    balance: result.balance,
    reference: result.reference,
    date: result.date,
    amount,
    category: category.name,
    biller,
  });
}));

export default router;
