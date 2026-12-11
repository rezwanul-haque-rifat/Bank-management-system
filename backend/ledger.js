import { createHash, timingSafeEqual } from 'node:crypto';
import { pool } from './db.js';
import {
  HttpError,
  clean,
  parseAmount,
  nextStamp,
  newReference,
  newTransactionId,
  startOfDay,
  parseDate,
  monthKey,
  monthLabel,
  maskCard,
  DEFAULT_OTP_EMAIL,
  isProduction,
} from './helpers.js';
import { notify, formatMoney } from './notify.js';

/* ------------------------------------------------------------------ */
/* Accounts & profile                                                  */
/* ------------------------------------------------------------------ */

export async function getBalance(pin, runner = pool) {
  const { rows } = await runner.query('select type, amount from bank where pin = $1', [pin]);
  let balance = 0;
  for (const row of rows) {
    const amount = Number.parseInt(row.amount, 10);
    if (Number.isNaN(amount)) continue;
    balance += row.type === 'Deposit' ? amount : -amount;
  }
  return balance;
}

export async function getAccount(cardNum, runner = pool) {
  const { rows } = await runner.query(
    `select l.from_no, l.card_num, s.name,
            coalesce(nullif(o.email, ''), s.email) as email,
            st.account_type, st.facility,
            t.phone_no
       from login l
       left join signup s on s.from_no = l.from_no
       left join signupthree st on st.from_no = l.from_no
       left join signuptwo t on t.from_no = l.from_no
       left join profile_overrides o on o.card_num = l.card_num
      where l.card_num = $1
      limit 1`,
    [cardNum]
  );
  const row = rows[0] || {};
  return {
    cardNum: row.card_num || cardNum,
    name: row.name || 'Valued Customer',
    accountType: row.account_type || 'Saving account',
    fromNo: row.from_no || '',
    email: row.email || '',
    phone: row.phone_no || '',
    facility: row.facility || '',
  };
}

export async function getProfile(cardNum, runner = pool) {
  const { rows } = await runner.query(
    `select l.from_no, l.card_num,
            s.name, s.father_name, s.dob, s.gender, s.email, s.marital_status,
            s.address, s.city, s.pincode, s.state,
            st.account_type, st.card_number, st.facility,
            t.religion, t.catagory, t.income, t.education, t.occupation,
            t.nid_no, t.phone_no, t.bangladeshi, t.existing_account,
            o.email as o_email, o.phone as o_phone, o.address as o_address,
            o.city as o_city, o.pincode as o_pincode, o.state as o_state
       from login l
       left join signup s on s.from_no = l.from_no
       left join signupthree st on st.from_no = l.from_no
       left join signuptwo t on t.from_no = l.from_no
       left join profile_overrides o on o.card_num = l.card_num
      where l.card_num = $1
      limit 1`,
    [cardNum]
  );
  const row = rows[0] || {};
  return {
    cardNum: row.card_num || cardNum,
    maskedCard: maskCard(row.card_num || cardNum),
    fromNo: row.from_no || '',
    name: row.name || 'Valued Customer',
    fatherName: row.father_name || '',
    dob: row.dob || '',
    gender: row.gender || '',
    email: row.o_email || row.email || '',
    maritalStatus: row.marital_status || '',
    address: row.o_address || row.address || '',
    city: row.o_city || row.city || '',
    pincode: row.o_pincode || row.pincode || '',
    state: row.o_state || row.state || '',
    accountType: row.account_type || 'Saving account',
    facility: row.facility || '',
    religion: row.religion || '',
    category: row.catagory || '',
    income: row.income || '',
    education: row.education || '',
    occupation: row.occupation || '',
    nid: row.nid_no || '',
    phone: row.o_phone || row.phone_no || '',
    bangladeshi: row.bangladeshi || '',
    existingAccount: row.existing_account || '',
  };
}

export async function findReceiver(cardNum, runner = pool) {
  const { rows } = await runner.query(
    `select l.card_num, l.pin, s.name
       from login l
       left join signup s on s.from_no = l.from_no
      where l.card_num = $1
      limit 1`,
    [cardNum]
  );
  return rows[0] || null;
}

/* ------------------------------------------------------------------ */
/* Card controls                                                       */
/* ------------------------------------------------------------------ */

export async function ensureCardRow(cardNum, runner = pool) {
  await runner.query(
    'insert into account_cards (card_num) values ($1) on conflict (card_num) do nothing',
    [cardNum]
  );
  const { rows } = await runner.query('select * from account_cards where card_num = $1', [cardNum]);
  return rows[0];
}

export function publicCard(row, fallbackCard) {
  const cardNum = row?.card_num || fallbackCard;
  const created = row?.updated_at ? new Date(row.updated_at) : new Date();
  const expiry = new Date(created);
  expiry.setFullYear(expiry.getFullYear() + 4);
  return {
    maskedNumber: maskCard(cardNum),
    last4: String(cardNum).slice(-4),
    status: row?.status || 'active',
    frozen: row?.status === 'frozen',
    dailyLimit: row?.daily_limit ?? 50000,
    monthlyLimit: row?.monthly_limit ?? 200000,
    contactless: row?.contactless ?? true,
    onlinePayments: row?.online_payments ?? true,
    expiry: `${String(expiry.getMonth() + 1).padStart(2, '0')}/${String(expiry.getFullYear()).slice(-2)}`,
    updatedAt: row?.updated_at || null,
  };
}

export async function assertCardActive(cardNum, runner = pool) {
  const card = await ensureCardRow(cardNum, runner);
  if (card.status === 'frozen') {
    throw new HttpError(403, 'Your card is frozen. Unfreeze it from the Cards page before making payments.');
  }
  return card;
}

async function periodSpent(pin, since, runner = pool) {
  const { rows } = await runner.query(
    `select type, amount, date from bank
      where pin = $1 and type in ('withdrawl', 'Transfer Out')`,
    [pin]
  );
  let total = 0;
  for (const row of rows) {
    const date = parseDate(row.date);
    if (!date || date < since) continue;
    total += Number.parseInt(row.amount, 10) || 0;
  }
  return total;
}

async function lowBalanceWarning(cardNum, previousBalance, remaining, runner = pool) {
  if (remaining >= previousBalance) return;
  try {
    const { rows } = await runner.query(
      'select low_balance_alert, low_balance_threshold from user_preferences where card_num = $1',
      [cardNum]
    );
    const preferences = rows[0];
    if (!preferences?.low_balance_alert) return;
    const threshold = Number(preferences.low_balance_threshold) || 0;
    if (threshold <= 0) return;
    if (previousBalance >= threshold && remaining < threshold) {
      await notify(
        cardNum,
        {
          title: 'Low balance alert',
          body: `Your balance is now ${formatMoney(remaining)}, below your ${formatMoney(threshold)} alert threshold.`,
          kind: 'warning',
        },
        runner
      );
    }
  } catch (error) {
    console.error('Low balance check failed:', error.message);
  }
}

async function assertWithinLimits(cardNum, pin, amount, runner) {
  const card = await assertCardActive(cardNum, runner);
  const dailyLimit = Number(card.daily_limit) || 0;
  if (dailyLimit > 0) {
    const spent = await periodSpent(pin, startOfDay(), runner);
    if (spent + amount > dailyLimit) {
      throw new HttpError(
        400,
        `This payment exceeds your daily card limit of ${formatMoney(dailyLimit)}. ${formatMoney(
          Math.max(0, dailyLimit - spent)
        )} remaining today.`
      );
    }
  }

  const monthlyLimit = Number(card.monthly_limit) || 0;
  if (monthlyLimit > 0) {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const spent = await periodSpent(pin, monthStart, runner);
    if (spent + amount > monthlyLimit) {
      throw new HttpError(
        400,
        `This payment exceeds your monthly card limit of ${formatMoney(monthlyLimit)}. ${formatMoney(
          Math.max(0, monthlyLimit - spent)
        )} remaining this month.`
      );
    }
  }

  return card;
}

/* ------------------------------------------------------------------ */
/* Ledger writes                                                       */
/* ------------------------------------------------------------------ */

export function isDuplicateTransactionIdError(error) {
  return (
    error?.code === '23505' &&
    (error.constraint === 'bank_transaction_id_key' || /transaction_id/i.test(error.message || ''))
  );
}

export async function transactionIdExists(transactionId, runner = pool) {
  if (!clean(transactionId)) return false;
  const { rowCount } = await runner.query('select 1 from bank where transaction_id = $1', [
    clean(transactionId),
  ]);
  return rowCount > 0;
}

/* ------------------------------------------------------------------ */
/* OTP verification                                                    */
/* ------------------------------------------------------------------ */

export const otpHash = (otp) => createHash('sha256').update(String(otp)).digest('hex');

/**
 * Resolve the e-mail address that should receive OTP codes for an account.
 * Web-edited contact details win over the legacy signup row. Legacy test
 * accounts with no stored e-mail fall back to the configured Gmail sender,
 * then to the built-in demo address.
 */
export async function resolveOtpEmail(cardNum, runner = pool) {
  const { rows } = await runner.query(
    `select coalesce(nullif(o.email, ''), nullif(s.email, '')) as email
       from login l
       left join signup s on s.from_no = l.from_no
       left join profile_overrides o on o.card_num = l.card_num
      where l.card_num = $1
      limit 1`,
    [cardNum]
  );
  const stored = clean(rows[0]?.email);
  if (stored) return stored;

  // Never route an account's OTP to the bank's own inbox in production: an
  // account without a registered e-mail must add one from the profile first.
  if (isProduction()) return '';

  return clean(process.env.SMTP_USER) || DEFAULT_OTP_EMAIL;
}

/**
 * Verify an OTP inside an existing database transaction and mark it used.
 * Called from deposit() and performDebit() while the money movement
 * transaction is open, so a failed debit never burns the code.
 */
export async function verifyOtp(client, { cardNum, purpose, otp }) {
  const code = clean(otp);
  if (!/^\d{6}$/.test(code)) {
    throw new HttpError(400, 'Enter the 6-digit verification code from your e-mail');
  }

  // Only accept a code that was issued to the account holder's registered
  // e-mail address. Resolving it with the transaction client keeps the check
  // consistent with any profile update that happens in the same transaction.
  const email = await resolveOtpEmail(cardNum, client);
  const { rows } = await client.query(
    `select id, otp_hash
       from otp_verifications
      where card_number = $1
        and email = $2
        and purpose = $3
        and verified = false
        and expires_at > now()
      order by created_at desc
      limit 1
        for update`,
    [cardNum, email, purpose]
  );

  if (!rows.length) {
    throw new HttpError(
      400,
      'Your verification code has expired or was already used. Please request a new code.'
    );
  }

  const expected = Buffer.from(hashOtpSafe(rows[0].otp_hash));
  const provided = Buffer.from(hashOtpSafe(otpHash(code)));
  const matches = expected.length === provided.length && timingSafeEqual(expected, provided);
  if (!matches) {
    throw new HttpError(400, 'The verification code is incorrect. Please check and try again.');
  }

  await client.query('update otp_verifications set verified = true where id = $1', [rows[0].id]);
  return true;
}

function hashOtpSafe(value) {
  const hex = String(value || '');
  return /^[0-9a-f]{64}$/i.test(hex) ? hex : '';
}

export async function recordEntry(
  {
    pin,
    type,
    amount,
    note = null,
    category = null,
    reference = null,
    paymentMethod = null,
    mobileNumber = null,
    transactionId = null,
  },
  runner = pool
) {
  const date = nextStamp();
  const amountText = String(amount);
  const ref = reference || newReference(type === 'Deposit' ? 'DEP' : 'WDR');

  try {
    await runner.query(
      `insert into bank
        (pin, date, type, amount, payment_method, mobile_number, transaction_id)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        pin,
        date,
        type,
        amountText,
        clean(paymentMethod).slice(0, 20) || null,
        clean(mobileNumber).slice(0, 20) || null,
        clean(transactionId).slice(0, 60) || null,
      ]
    );
  } catch (error) {
    if (isDuplicateTransactionIdError(error)) {
      throw new HttpError(
        409,
        'This Transaction ID has already been used. Please enter a different Transaction ID.'
      );
    }
    throw error;
  }
  await runner.query(
    `insert into transaction_meta (pin, entry_date, type, amount, note, category, reference)
     values ($1, $2, $3, $4, $5, $6, $7)
     on conflict (pin, entry_date) do nothing`,
    [pin, date, type, amountText, clean(note).slice(0, 200) || null, clean(category).slice(0, 60) || null, ref]
  );

  return { date, reference: ref };
}

export async function performDebit({
  cardNum,
  amount,
  note = null,
  category = null,
  rawType = 'withdrawl',
  paymentMethod = null,
  mobileNumber = null,
  transactionId = null,
  otp = null,
  otpPurpose = 'WITHDRAW',
  requireOtp = false,
}) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows } = await client.query(
      'select pin from login where card_num = $1 order by pin limit 1 for update',
      [cardNum]
    );
    if (!rows.length) throw new HttpError(401, 'Your account could not be found. Please sign in again.');
    const { pin } = rows[0];

    if (requireOtp && !otp) {
      throw new HttpError(400, 'A verification code is required to complete this withdrawal');
    }
    if (otp) await verifyOtp(client, { cardNum, purpose: otpPurpose, otp });

    await assertWithinLimits(cardNum, pin, amount, client);

    const balance = await getBalance(pin, client);
    if (balance < amount) throw new HttpError(400, 'Insufficient balance');

    const entry = await recordEntry(
      {
        pin,
        type: rawType,
        amount,
        note,
        category: category || 'Cash withdrawal',
        paymentMethod,
        mobileNumber,
        transactionId,
      },
      client
    );

    const remaining = balance - amount;
    await lowBalanceWarning(cardNum, balance, remaining, client);
    await notify(
      cardNum,
      {
        title: rawType === 'withdrawl' ? 'Withdrawal completed' : 'Payment completed',
        body: `${formatMoney(amount)} was debited. New balance: ${formatMoney(remaining)}.`,
        kind: 'success',
      },
      client
    );

    await client.query('commit');
    return { balance: remaining, pin, ...entry };
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function executeTransfer({
  senderCard,
  receiverCard,
  amount,
  note = null,
  source = 'web',
  client: externalClient = null,
}) {
  const client = externalClient || (await pool.connect());
  const ownsTransaction = !externalClient;
  try {
    if (ownsTransaction) await client.query('begin');

    // Lock both rows in a stable order so concurrent A->B and B->A transfers
    // cannot deadlock, and same-sender transfers are serialised.
    const { rows } = await client.query(
      `select card_num, pin
         from login
        where card_num = any($1::text[])
        order by card_num
          for update`,
      [[senderCard, receiverCard]]
    );

    const sender = rows.find((row) => row.card_num === senderCard);
    const receiver = rows.find((row) => row.card_num === receiverCard);

    if (!sender) {
      throw new HttpError(401, 'Your account could not be found. Please sign in again.');
    }
    if (!receiver || receiver.pin === sender.pin) {
      throw new HttpError(404, 'Receiver account not found. Check the account number.');
    }

    await assertWithinLimits(senderCard, sender.pin, amount, client);

    const balance = await getBalance(sender.pin, client);
    if (balance < amount) throw new HttpError(400, 'Insufficient balance');

    const receiverAccount = await findReceiver(receiverCard, client);
    const receiverName = receiverAccount?.name || 'Valued Customer';

    const transactionId = newTransactionId();
    const date = nextStamp();
    const amountText = String(amount);
    const noteText = clean(note).slice(0, 200) || 'Money transfer';

    await client.query(
      `insert into bank (pin, date, type, amount) values ($1, $2, 'Transfer Out', $3)`,
      [sender.pin, date, amountText]
    );
    await client.query(
      `insert into bank (pin, date, type, amount) values ($1, $2, 'Deposit', $3)`,
      [receiver.pin, date, amountText]
    );

    await client.query(
      `insert into transfers (transaction_id, sender_card, receiver_card, amount, date)
       values ($1, $2, $3, $4, $5)`,
      [transactionId, senderCard, receiverCard, amountText, date]
    );

    await client.query(
      `insert into transaction_meta (pin, entry_date, type, amount, note, category, reference)
       values ($1, $2, 'Transfer Out', $3, $4, 'Transfer', $5),
              ($6, $2, 'Deposit', $3, $4, 'Transfer', $5)
       on conflict (pin, entry_date) do nothing`,
      [sender.pin, date, amountText, noteText, transactionId, receiver.pin]
    );

    const remaining = balance - amount;

    await lowBalanceWarning(senderCard, balance, remaining, client);

    await notify(
      senderCard,
      {
        title: 'Transfer successful',
        body: `${formatMoney(amount)} sent to ${receiverName} (${maskCard(receiverCard)}). New balance: ${formatMoney(remaining)}.`,
        kind: 'success',
      },
      client
    );
    await notify(
      receiverCard,
      {
        title: 'Money received',
        body: `${formatMoney(amount)} received from ${maskCard(senderCard)}.`,
        kind: 'success',
      },
      client
    );

    // Only end the transaction when this function opened it. The scheduler
    // passes its own client so the transfer, the scheduled-row update and the
    // batch commit all share one transaction; committing here would silently
    // end that transaction in the middle of the batch.
    if (ownsTransaction) await client.query('commit');

    return {
      transactionId,
      date,
      amount,
      balance: remaining,
      note: noteText,
      source,
      receiver: { cardNum: receiverCard, name: receiverName },
      sender: { cardNum: senderCard },
    };
  } catch (error) {
    if (ownsTransaction) await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    if (ownsTransaction) client.release();
  }
}

export async function deposit({
  cardNum,
  pin,
  amount,
  note,
  category,
  paymentMethod = null,
  mobileNumber = null,
  transactionId = null,
  otp = null,
}) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    if (!otp) {
      throw new HttpError(400, 'A verification code is required to complete this deposit');
    }
    await verifyOtp(client, { cardNum, purpose: 'DEPOSIT', otp });
    const entry = await recordEntry(
      {
        pin,
        type: 'Deposit',
        amount,
        note,
        category: category || 'Deposit',
        paymentMethod,
        mobileNumber,
        transactionId,
      },
      client
    );
    const balance = await getBalance(pin, client);
    await notify(
      cardNum,
      {
        title: 'Deposit received',
        body: `${formatMoney(amount)} was credited to your account. New balance: ${formatMoney(balance)}.`,
        kind: 'success',
      },
      client
    );
    await client.query('commit');
    return { balance, ...entry };
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function payBill({ cardNum, amount, category, biller, consumerNo }) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const { rows } = await client.query(
      'select pin from login where card_num = $1 order by pin limit 1 for update',
      [cardNum]
    );
    if (!rows.length) throw new HttpError(401, 'Your account could not be found. Please sign in again.');
    const { pin } = rows[0];

    await assertWithinLimits(cardNum, pin, amount, client);
    const balance = await getBalance(pin, client);
    if (balance < amount) throw new HttpError(400, 'Insufficient balance');

    const reference = newReference('BILL');
    const entry = await recordEntry(
      {
        pin,
        type: 'withdrawl',
        amount,
        note: `${biller} · ${consumerNo}`,
        category: `Bill · ${category}`,
        reference,
      },
      client
    );

    await client.query(
      `insert into bill_payments (owner_card, category, biller, consumer_no, amount, reference)
       values ($1, $2, $3, $4, $5, $6)`,
      [cardNum, category, biller, consumerNo, String(amount), reference]
    );

    const remaining = balance - amount;
    await lowBalanceWarning(cardNum, balance, remaining, client);
    await notify(
      cardNum,
      {
        title: 'Bill paid',
        body: `${formatMoney(amount)} paid to ${biller}. New balance: ${formatMoney(remaining)}.`,
        kind: 'success',
      },
      client
    );

    await client.query('commit');
    return { balance: remaining, reference, date: entry.date, amount };
  } catch (error) {
    await client.query('rollback').catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/* ------------------------------------------------------------------ */
/* Ledger reads                                                        */
/* ------------------------------------------------------------------ */

export async function fetchLedger(pin, runner = pool) {
  const { rows } = await runner.query(
    `select b.date, b.type, b.amount,
            b.payment_method, b.mobile_number,
            b.transaction_id as customer_transaction_id,
            t.transaction_id, t.sender_card, t.receiver_card,
            m.note, m.category, m.reference
       from bank b
       left join transfers t
         on t.date = b.date
        and b.type in ('Transfer Out', 'Deposit')
       left join transaction_meta m
         on m.pin = b.pin
        and m.entry_date = b.date
      where b.pin = $1
      order by b.ctid desc`,
    [pin]
  );
  return rows;
}

export function mapTransaction(row) {
  const transfer = Boolean(row.transaction_id);
  const rawType = row.type;
  const amount = Number.parseInt(row.amount, 10) || 0;
  const customerTransactionId = row.customer_transaction_id || null;

  let type = rawType === 'withdrawl' ? 'Withdrawal' : rawType;
  let direction = rawType === 'Deposit' ? 'credit' : 'debit';
  let counterparty = null;

  if (transfer) {
    if (rawType === 'Transfer Out') {
      type = 'Transfer Out';
      direction = 'debit';
      counterparty = row.receiver_card;
    } else {
      type = 'Transfer In';
      direction = 'credit';
      counterparty = row.sender_card;
    }
  }

  const reference = row.transaction_id || row.reference || null;

  return {
    id: reference || `${row.date}-${rawType}`,
    date: row.date,
    type,
    rawType,
    direction,
    amount,
    signedAmount: direction === 'credit' ? amount : -amount,
    reference,
    transactionId: transfer ? row.transaction_id : customerTransactionId,
    customerTransactionId,
    paymentMethod: row.payment_method || null,
    mobileNumber: row.mobile_number || null,
    counterparty,
    note: row.note || null,
    category:
      row.category ||
      (transfer ? 'Transfer' : rawType === 'Deposit' ? 'Deposit' : 'Cash withdrawal'),
    isTransfer: transfer,
  };
}

export function summarise(entries) {
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  let income = 0;
  let expense = 0;
  let monthIncome = 0;
  let monthExpense = 0;

  for (const entry of entries) {
    const amount = Number.parseInt(entry.amount, 10) || 0;
    const credit = entry.type === 'Deposit';
    if (credit) income += amount;
    else expense += amount;

    const date = parseDate(entry.date);
    if (date && date >= monthStart) {
      if (credit) monthIncome += amount;
      else monthExpense += amount;
    }
  }

  return {
    income,
    expense,
    net: income - expense,
    monthIncome,
    monthExpense,
    monthNet: monthIncome - monthExpense,
  };
}

export function monthlySeries(entries, months = 6) {
  const buckets = new Map();
  const now = new Date();
  for (let index = months - 1; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth() - index, 1);
    buckets.set(monthKey(date), { key: monthKey(date), label: monthLabel(date), income: 0, expense: 0 });
  }
  for (const entry of entries) {
    const date = parseDate(entry.date);
    if (!date) continue;
    const bucket = buckets.get(monthKey(date));
    if (!bucket) continue;
    const amount = Number.parseInt(entry.amount, 10) || 0;
    if (entry.type === 'Deposit') bucket.income += amount;
    else bucket.expense += amount;
  }
  return [...buckets.values()];
}

export function categorySeries(entries) {
  const totals = new Map();
  for (const entry of entries) {
    if (entry.type === 'Deposit') continue;
    const amount = Number.parseInt(entry.amount, 10) || 0;
    if (!amount) continue;
    const name =
      entry.category ||
      (entry.type === 'Transfer Out'
        ? 'Transfer'
        : entry.type === 'withdrawl'
          ? 'Cash withdrawal'
          : entry.type);
    totals.set(name, (totals.get(name) || 0) + amount);
  }
  return [...totals.entries()]
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value);
}

export async function resolveNames(cards, runner = pool) {
  const unique = [...new Set(cards.filter(Boolean))];
  if (!unique.length) return {};
  const { rows } = await runner.query(
    `select l.card_num, s.name
       from login l
       left join signup s on s.from_no = l.from_no
      where l.card_num = any($1::text[])`,
    [unique]
  );
  return Object.fromEntries(rows.map((row) => [row.card_num, row.name || 'Valued Customer']));
}
