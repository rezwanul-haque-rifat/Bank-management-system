import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { pool } from '../db.js';
import { signToken } from '../auth.js';
import { getAccount, ensureCardRow, publicCard } from '../ledger.js';
import { notify } from '../notify.js';
import {
  clean,
  firstTooLong,
  wrap,
  clientIp,
  ACCOUNT_TYPES,
  isCardNumber,
} from '../helpers.js';

const router = Router();

const authLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 25,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' },
});

const signupLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many applications from this device. Please try again later.' },
});

async function recordLogin(req, cardNum, success) {
  try {
    await pool.query(
      `insert into login_events (card_num, ip, user_agent, success)
       values ($1, $2, $3, $4)`,
      [cardNum ? String(cardNum).slice(0, 50) : null, clientIp(req), clean(req.headers['user-agent']).slice(0, 300), success]
    );
  } catch (error) {
    console.error('Could not record login event:', error.message);
  }
}

/* ------------------------------------------------------------------ */
/* Login                                                               */
/* ------------------------------------------------------------------ */

router.post('/auth/login', authLimiter, wrap(async (req, res) => {
  const cardNum = clean(req.body.cardNum);
  const pin = clean(req.body.pin);

  if (!cardNum || !pin) {
    return res.status(400).json({ error: 'Enter your card number and PIN' });
  }

  const { rows } = await pool.query(
    'select card_num from login where card_num = $1 and pin = $2',
    [cardNum, pin]
  );

  if (rows.length === 0) {
    await recordLogin(req, cardNum, false);
    return res.status(401).json({ error: 'Incorrect Card Number or PIN' });
  }

  await recordLogin(req, cardNum, true);
  const cardRow = await ensureCardRow(cardNum);

  const account = await getAccount(cardNum);
  res.json({
    token: signToken({ cardNum, pin }),
    account: { ...account, card: publicCard(cardRow, cardNum) },
  });
}));

/* ------------------------------------------------------------------ */
/* Application helpers                                                 */
/* ------------------------------------------------------------------ */

async function generateFormNumber() {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const formNo = String(1000 + Math.floor(Math.random() * 9000));
    const { rowCount } = await pool.query('select 1 from signup where from_no = $1', [formNo]);
    if (rowCount === 0) return formNo;
  }
  return String(Date.now()).slice(-6);
}

async function generateCardNumber() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const card = (1409963000000000n + BigInt(Math.floor(Math.random() * 9000000))).toString();
    const { rowCount } = await pool.query('select 1 from login where card_num = $1', [card]);
    if (rowCount === 0) return card;
  }
  return `4${Date.now()}`.slice(0, 16);
}

async function generatePin() {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const pin = String(1000 + Math.floor(Math.random() * 9000));
    const { rowCount } = await pool.query('select 1 from login where pin = $1', [pin]);
    if (rowCount === 0) return pin;
  }
  return String(1000 + Math.floor(Math.random() * 9000));
}

async function applicationExists(formNo) {
  const { rowCount } = await pool.query('select 1 from signup where from_no = $1', [formNo]);
  return rowCount > 0;
}

async function applicationCompleted(formNo) {
  const { rowCount } = await pool.query('select 1 from login where from_no = $1', [formNo]);
  return rowCount > 0;
}

/* ------------------------------------------------------------------ */
/* Signup — step 1: personal details                                   */
/* ------------------------------------------------------------------ */

router.post('/signup/personal', signupLimiter, wrap(async (req, res) => {
  const {
    name, fatherName, dob, gender, email, maritalStatus, address, city, pincode, state,
  } = req.body;

  if (![name, fatherName, address, email].every((value) => clean(value))) {
    return res.status(400).json({ error: 'Please fill in all required fields' });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean(email))) {
    return res.status(400).json({ error: 'Enter a valid email address' });
  }

  const tooLong = firstTooLong([
    ['Full name', name, 30],
    ["Father's name", fatherName, 30],
    ['Date of birth', dob, 30],
    ['Gender', gender, 30],
    ['Email', email, 60],
    ['Marital status', maritalStatus, 30],
    ['Address', address, 60],
    ['City', city, 30],
    ['Post code', pincode, 30],
    ['State', state, 50],
  ]);
  if (tooLong) return res.status(400).json({ error: tooLong });

  const formNo = await generateFormNumber();

  await pool.query(
    `insert into signup
      (from_no, name, father_name, dob, gender, email, marital_status, address, city, pincode, state)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`,
    [
      formNo, clean(name), clean(fatherName), clean(dob), clean(gender), clean(email),
      clean(maritalStatus), clean(address), clean(city), clean(pincode), clean(state),
    ]
  );

  res.status(201).json({ formNo });
}));

/* ------------------------------------------------------------------ */
/* Signup — step 2: additional details                                 */
/* ------------------------------------------------------------------ */

router.post('/signup/additional', signupLimiter, wrap(async (req, res) => {
  const {
    formNo, religion, category, income, education, occupation, nid, phone, bangladeshi, existingAccount,
  } = req.body;

  if (!clean(formNo)) {
    return res.status(400).json({ error: 'Your application number is missing. Start again.' });
  }
  if (!clean(nid) || !clean(phone)) {
    return res.status(400).json({ error: 'Please fill in NID and phone number' });
  }
  if (!/^[0-9+\-\s]{6,30}$/.test(clean(phone))) {
    return res.status(400).json({ error: 'Enter a valid phone number' });
  }

  const tooLong = firstTooLong([
    ['Religion', religion, 30],
    ['Category', category, 30],
    ['Annual income', income, 30],
    ['Education', education, 30],
    ['Occupation', occupation, 30],
    ['NID number', nid, 30],
    ['Phone number', phone, 30],
  ]);
  if (tooLong) return res.status(400).json({ error: tooLong });

  const applicationNo = clean(formNo);
  if (!(await applicationExists(applicationNo))) {
    return res.status(404).json({ error: 'Application not found. Please start the signup again.' });
  }

  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('delete from signuptwo where from_no = $1', [applicationNo]);
    await client.query(
      `insert into signuptwo
        (from_no, religion, catagory, income, education, occupation, nid_no, phone_no, bangladeshi, existing_account)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
      [
        applicationNo, clean(religion), clean(category), clean(income), clean(education),
        clean(occupation), clean(nid), clean(phone), clean(bangladeshi), clean(existingAccount),
      ]
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }

  res.status(201).json({ formNo: applicationNo });
}));

/* ------------------------------------------------------------------ */
/* Signup — step 3: account setup                                      */
/* ------------------------------------------------------------------ */

router.post('/signup/account', signupLimiter, wrap(async (req, res) => {
  const { formNo, accountType, facilities } = req.body;

  if (!clean(formNo)) {
    return res.status(400).json({ error: 'Your application number is missing. Start again.' });
  }
  if (!ACCOUNT_TYPES.includes(accountType)) {
    return res.status(400).json({ error: 'Please select an account type' });
  }

  const applicationNo = clean(formNo);
  if (!(await applicationExists(applicationNo))) {
    return res.status(404).json({ error: 'Application not found. Please start the signup again.' });
  }
  if (await applicationCompleted(applicationNo)) {
    return res.status(409).json({ error: 'This application is already complete. Please sign in instead.' });
  }

  const { rowCount: additionalRows } = await pool.query(
    'select 1 from signuptwo where from_no = $1',
    [applicationNo]
  );
  if (additionalRows === 0) {
    return res.status(400).json({ error: 'Please complete the additional details step first.' });
  }

  const facilityList = Array.isArray(facilities)
    ? facilities.map(clean).filter(Boolean).join(', ')
    : clean(facilities);

  const cardNum = await generateCardNumber();
  const pin = await generatePin();

  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(
      `insert into signupthree (from_no, account_type, card_number, pin, facility)
       values ($1,$2,$3,$4,$5)`,
      [applicationNo, accountType, cardNum, pin, facilityList]
    );
    await client.query(
      'insert into login (from_no, card_num, pin) values ($1,$2,$3)',
      [applicationNo, cardNum, pin]
    );
    await client.query(
      'insert into account_cards (card_num) values ($1) on conflict (card_num) do nothing',
      [cardNum]
    );
    await client.query('commit');

    await notify(cardNum, {
      title: 'Welcome to FRL Bank',
      body: 'Your account is ready. Explore cards, bill payments, analytics and scheduled transfers from your dashboard.',
      kind: 'success',
    });

    res.status(201).json({ cardNum, pin, accountType });
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}));

export default router;
