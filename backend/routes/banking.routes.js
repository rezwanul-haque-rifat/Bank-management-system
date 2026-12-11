import { randomInt } from 'node:crypto';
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
  transactionIdExists,
  otpHash,
  resolveOtpEmail,
} from '../ledger.js';
import { sendOtpEmail } from '../mailer.js';
import {
  clean,
  parseAmount,
  wrap,
  isCardNumber,
  normaliseMobile,
  isValidMobile,
  maskEmail,
  newTransactionId,
  MAX_WITHDRAW,
  FAST_CASH_AMOUNTS,
  BILL_CATEGORIES,
  PAYMENT_METHODS,
  OTP_PURPOSES,
  DEFAULT_OTP_EMAIL,
} from '../helpers.js';

const router = Router();

const OTP_TTL_SECONDS = 300;

async function readMobilePayment(
  body,
  mobileLabel,
  { requireTransactionId = true, requireDetails = true } = {}
) {
  const paymentMethod = clean(body.paymentMethod ?? body.payment_method);
  // The send-otp step only needs an amount/purpose. Payment details are
  // validated when they are present, and remain mandatory for the final
  // deposit/withdraw request (requireDetails defaults to true there).
  if (requireDetails || paymentMethod) {
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      return { error: 'Choose a payment method: bKash, Nagad or Rocket' };
    }
  }

  const mobileNumber = normaliseMobile(body.mobileNumber ?? body.mobile_number);
  if (requireDetails || mobileNumber) {
    if (!mobileNumber) {
      return { error: `Enter the ${mobileLabel} mobile number` };
    }
    if (!isValidMobile(mobileNumber)) {
      return {
        error:
          'Enter a valid Bangladeshi mobile number, for example 01XXXXXXXXX, 8801XXXXXXXXX or +8801XXXXXXXXX',
      };
    }
  }

  const transactionId = clean(body.transactionId ?? body.transaction_id);
  if (transactionId) {
    if (transactionId.length > 60) {
      return { error: 'Transaction ID must be 60 characters or fewer' };
    }
    if (await transactionIdExists(transactionId)) {
      return {
        status: 409,
        error: 'This Transaction ID has already been used. Please enter a different Transaction ID.',
      };
    }
  } else if (requireTransactionId) {
    return { error: 'Enter the Transaction ID' };
  }

  return { paymentMethod, mobileNumber, transactionId: transactionId || null };
}

function readOtp(value) {
  const otp = clean(value);
  return /^\d{6}$/.test(otp) ? otp : null;
}

/* ------------------------------------------------------------------ */
/* Balance                                                             */
/* ------------------------------------------------------------------ */

router.get('/balance', requireAuth, wrap(async (req, res) => {
  res.json({ balance: await getBalance(req.user.pin) });
}));

/* ------------------------------------------------------------------ */
/* Deposit / withdrawal OTP                                            */
/* ------------------------------------------------------------------ */

router.post('/banking/send-otp', requireAuth, wrap(async (req, res) => {
  const purpose = clean(req.body.purpose).toUpperCase();
  if (!OTP_PURPOSES.includes(purpose)) {
    return res.status(400).json({ error: 'Choose a valid purpose: DEPOSIT or WITHDRAW' });
  }

  const amount = parseAmount(req.body.amount);
  if (amount == null) {
    return res.status(400).json({ error: 'Enter a valid amount before requesting a code' });
  }
  if (purpose === 'DEPOSIT' && amount > 1000000) {
    return res.status(400).json({ error: 'Maximum single deposit is TK 1,000,000' });
  }
  if (purpose === 'WITHDRAW' && amount > MAX_WITHDRAW) {
    return res.status(400).json({ error: `Maximum withdrawal is TK ${MAX_WITHDRAW.toLocaleString('en-US')}` });
  }

  const payment = await readMobilePayment(
    req.body,
    purpose === 'WITHDRAW' ? 'recipient' : 'sender',
    { requireTransactionId: false, requireDetails: false }
  );
  if (payment.error) {
    return res.status(payment.status || 400).json({ error: payment.error });
  }

  // OTP codes are always sent to the e-mail address on the account. The
  // client cannot redirect a deposit/withdrawal code to an arbitrary inbox.
  // `resolveOtpEmail` prefers a web-edited profile address, then the legacy
  // signup address, then the configured Gmail sender.
  const email = (await resolveOtpEmail(req.user.cardNum)) || DEFAULT_OTP_EMAIL;
  if (!email) {
    return res.status(400).json({
      error:
        'No registered e-mail address was found for this account. Add one from your profile and try again.',
    });
  }

  const otp = String(randomInt(0, 1000000)).padStart(6, '0');
  const expiresAt = new Date(Date.now() + OTP_TTL_SECONDS * 1000);

  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(
      `update otp_verifications
          set verified = true
        where card_number = $1 and purpose = $2 and verified = false`,
      [req.user.cardNum, purpose]
    );
    await client.query(
      `insert into otp_verifications (card_number, email, purpose, otp_hash, expires_at)
       values ($1, $2, $3, $4, $5)`,
      [req.user.cardNum, email, purpose, otpHash(otp), expiresAt]
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  const delivery = await sendOtpEmail(email, otp, purpose, amount);

  // In production a failed delivery must not look like a successful request:
  // the user has no way to read the code. Locally `devOtp` makes testing work.
  if (!delivery.sent && !delivery.devOtp) {
    console.error(`OTP e-mail could not be delivered to ${maskEmail(email)}.`);
    return res.status(502).json({
      error:
        'The verification e-mail could not be sent right now. Please try again in a moment.',
    });
  }

  return res.json({
    ok: true,
    maskedEmail: maskEmail(email),
    expiresInSeconds: OTP_TTL_SECONDS,
    sent: Boolean(delivery.sent),
    ...(delivery.devOtp ? { devOtp: delivery.devOtp } : {}),
  });
}));

/* ------------------------------------------------------------------ */
/* Deposit / withdrawal                                                */
/* ------------------------------------------------------------------ */

async function depositHandler(req, res) {
  const amount = parseAmount(req.body.amount);
  if (amount == null) {
    return res.status(400).json({ error: 'Enter a valid deposit amount' });
  }
  if (amount > 1000000) {
    return res.status(400).json({ error: 'Maximum single deposit is TK 1,000,000' });
  }

  const payment = await readMobilePayment(req.body, 'sender', { requireTransactionId: false });
  if (payment.error) {
    return res.status(payment.status || 400).json({ error: payment.error });
  }

  const otp = readOtp(req.body.otp);
  if (!otp) {
    return res.status(400).json({ error: 'Enter the 6-digit verification code sent to your e-mail' });
  }

  const walletPin = clean(req.body.wallet_pin ?? req.body.walletPin);
  if (!/^\d{4,6}$/.test(walletPin)) {
    return res.status(400).json({ error: 'Wallet PIN / password must be 4 to 6 digits' });
  }

  const transactionId = payment.transactionId || newTransactionId();

  const result = await deposit({
    cardNum: req.user.cardNum,
    pin: req.user.pin,
    amount,
    note: clean(req.body.note) || 'Cash deposit',
    category: 'Deposit',
    paymentMethod: payment.paymentMethod,
    mobileNumber: payment.mobileNumber,
    transactionId,
    otp,
  });

  res.json({
    balance: result.balance,
    reference: result.reference,
    date: result.date,
    amount,
    paymentMethod: payment.paymentMethod,
    mobileNumber: payment.mobileNumber,
    transactionId,
    message: `TK ${amount.toLocaleString('en-US')} deposited successfully`,
  });
}

async function withdrawHandler(req, res) {
  const amount = parseAmount(req.body.amount);
  if (amount == null) {
    return res.status(400).json({ error: 'Enter a valid withdrawal amount' });
  }
  if (amount > MAX_WITHDRAW) {
    return res.status(400).json({ error: `Maximum withdrawal is TK ${MAX_WITHDRAW.toLocaleString('en-US')}` });
  }

  const payment = await readMobilePayment(req.body, 'recipient', { requireTransactionId: false });
  if (payment.error) {
    return res.status(payment.status || 400).json({ error: payment.error });
  }

  const otp = readOtp(req.body.otp);
  if (!otp) {
    return res.status(400).json({ error: 'Enter the 6-digit verification code sent to your registered e-mail' });
  }

  const result = await performDebit({
    cardNum: req.user.cardNum,
    amount,
    rawType: 'withdrawl',
    category: 'Cash withdrawal',
    note: clean(req.body.note) || 'ATM / branch cash withdrawal',
    paymentMethod: payment.paymentMethod,
    mobileNumber: payment.mobileNumber,
    otp,
    otpPurpose: 'WITHDRAW',
    requireOtp: true,
  });

  res.json({
    balance: result.balance,
    reference: result.reference,
    date: result.date,
    amount,
    paymentMethod: payment.paymentMethod,
    mobileNumber: payment.mobileNumber,
    message: `TK ${amount.toLocaleString('en-US')} withdrawn successfully`,
  });
}

router.post('/deposit', requireAuth, wrap(depositHandler));
router.post('/banking/deposit', requireAuth, wrap(depositHandler));

router.post('/withdraw', requireAuth, wrap(withdrawHandler));
router.post('/banking/withdraw', requireAuth, wrap(withdrawHandler));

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
