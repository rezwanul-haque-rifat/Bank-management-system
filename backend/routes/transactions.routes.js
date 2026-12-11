import { Router } from 'express';
import { pool } from '../db.js';
import { requireAuth } from '../auth.js';
import {
  getBalance,
  fetchLedger,
  mapTransaction,
  summarise,
  monthlySeries,
  categorySeries,
  resolveNames,
  ensureCardRow,
  publicCard,
} from '../ledger.js';
import { clean, wrap, parseDate } from '../helpers.js';

const router = Router();

/* ------------------------------------------------------------------ */
/* Filtering helpers                                                   */
/* ------------------------------------------------------------------ */

function applyFilters(transactions, query) {
  let list = transactions;

  const search = clean(query.search).toLowerCase();
  if (search) {
    list = list.filter((item) =>
      [
        item.type,
        item.rawType,
        item.note,
        item.category,
        item.reference,
        item.counterparty,
        item.paymentMethod,
        item.mobileNumber,
        item.customerTransactionId,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(search)
    );
  }

  const type = clean(query.type).toLowerCase();
  if (type && type !== 'all') {
    if (type === 'credit') list = list.filter((item) => item.direction === 'credit');
    else if (type === 'debit') list = list.filter((item) => item.direction === 'debit');
    else if (type === 'transfer') list = list.filter((item) => item.isTransfer);
    else if (type === 'deposit') list = list.filter((item) => ['Deposit', 'Transfer In'].includes(item.type));
    else if (type === 'withdrawal') list = list.filter((item) => item.type === 'Withdrawal');
    else if (type === 'bill') list = list.filter((item) => (item.category || '').startsWith('Bill'));
    else list = list.filter((item) => item.type.toLowerCase() === type);
  }

  const from = parseDate(query.from);
  const to = parseDate(query.to);
  if (from) {
    from.setHours(0, 0, 0, 0);
    list = list.filter((item) => {
      const date = parseDate(item.date);
      return date && date >= from;
    });
  }
  if (to) {
    to.setHours(23, 59, 59, 999);
    list = list.filter((item) => {
      const date = parseDate(item.date);
      return date && date <= to;
    });
  }

  const sort = clean(query.sort) || 'newest';
  const time = (item) => parseDate(item.date)?.getTime() || 0;
  if (sort === 'oldest') list = [...list].sort((a, b) => time(a) - time(b));
  else if (sort === 'amount_desc') list = [...list].sort((a, b) => b.amount - a.amount);
  else if (sort === 'amount_asc') list = [...list].sort((a, b) => a.amount - b.amount);
  else list = [...list].sort((a, b) => time(b) - time(a));

  return list;
}

function summariseList(list) {
  let income = 0;
  let expense = 0;
  for (const item of list) {
    if (item.direction === 'credit') income += item.amount;
    else expense += item.amount;
  }
  return { income, expense, net: income - expense, count: list.length };
}

async function attachNames(list) {
  const names = await resolveNames(list.map((item) => item.counterparty));
  return list.map((item) => ({
    ...item,
    counterpartyName: item.counterparty ? names[item.counterparty] || null : null,
  }));
}

/* ------------------------------------------------------------------ */
/* Statement                                                           */
/* ------------------------------------------------------------------ */

router.get('/transactions', requireAuth, wrap(async (req, res) => {
  const all = (await fetchLedger(req.user.pin)).map(mapTransaction);
  const filtered = applyFilters(all, req.query);

  const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
  const limit = Math.min(100, Math.max(5, Number.parseInt(req.query.limit, 10) || 10));
  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const pageItems = await attachNames(filtered.slice(start, start + limit));

  res.json({
    balance: await getBalance(req.user.pin),
    transactions: pageItems,
    summary: summariseList(filtered),
    pagination: {
      page: safePage,
      limit,
      total,
      totalPages,
      hasNext: safePage < totalPages,
      hasPrev: safePage > 1,
    },
  });
}));

router.get('/transactions/export', requireAuth, wrap(async (req, res) => {
  const all = (await fetchLedger(req.user.pin)).map(mapTransaction);
  const filtered = await attachNames(applyFilters(all, req.query));

  const escape = (value) => `"${String(value ?? '').replace(/"/g, '""')}"`;
  const rows = [
    [
      'Date',
      'Type',
      'Category',
      'Direction',
      'Amount (TK)',
      'Reference',
      'Payment method',
      'Mobile number',
      'Transaction ID',
      'Counterparty',
      'Note',
    ],
    ...filtered.map((item) => [
      item.date,
      item.type,
      item.category,
      item.direction === 'credit' ? 'Credit' : 'Debit',
      item.amount,
      item.reference || '',
      item.paymentMethod || '',
      item.mobileNumber || '',
      item.customerTransactionId || '',
      item.counterparty || '',
      item.note || '',
    ]),
  ];

  const csv = rows.map((row) => row.map(escape).join(',')).join('\r\n');
  const filename = `frl-statement-${new Date().toISOString().slice(0, 10)}.csv`;

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}));

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

router.get('/dashboard', requireAuth, wrap(async (req, res) => {
  const raw = await fetchLedger(req.user.pin);
  const mapped = raw.map(mapTransaction);
  const stats = summarise(raw);

  const recent = await attachNames(mapped.slice(0, 6));

  const [cardRow, unreadResult, notificationResult, scheduledResult, billsResult, beneficiaryResult] =
    await Promise.all([
      ensureCardRow(req.user.cardNum),
      pool.query(
        'select count(*)::int as count from notifications where card_num = $1 and read = false',
        [req.user.cardNum]
      ),
      pool.query(
        `select id, title, body, kind, read, created_at
           from notifications where card_num = $1
          order by created_at desc limit 4`,
        [req.user.cardNum]
      ),
      pool.query(
        `select id, receiver_card, amount, note, run_at, status
           from scheduled_transfers
          where owner_card = $1 and status = 'scheduled'
          order by run_at asc limit 3`,
        [req.user.cardNum]
      ),
      pool.query(
        `select id, category, biller, amount, reference, paid_at
           from bill_payments where owner_card = $1
          order by paid_at desc limit 3`,
        [req.user.cardNum]
      ),
      pool.query('select count(*)::int as count from beneficiaries where owner_card = $1', [req.user.cardNum]),
    ]);

  const names = await resolveNames(scheduledResult.rows.map((row) => row.receiver_card));

  res.json({
    balance: stats.net,
    stats,
    recent,
    monthly: monthlySeries(raw, 6),
    spending: categorySeries(raw).slice(0, 6),
    card: publicCard(cardRow, req.user.cardNum),
    notifications: {
      unread: unreadResult.rows[0]?.count || 0,
      items: notificationResult.rows.map((row) => ({
        id: row.id,
        title: row.title,
        body: row.body,
        kind: row.kind,
        read: row.read,
        createdAt: row.created_at,
      })),
    },
    scheduled: scheduledResult.rows.map((row) => ({
      id: row.id,
      receiverCard: row.receiver_card,
      receiverName: names[row.receiver_card] || null,
      amount: Number.parseInt(row.amount, 10) || 0,
      note: row.note,
      runAt: row.run_at,
      status: row.status,
    })),
    bills: billsResult.rows.map((row) => ({
      id: row.id,
      category: row.category,
      biller: row.biller,
      amount: Number.parseInt(row.amount, 10) || 0,
      reference: row.reference,
      paidAt: row.paid_at,
    })),
    beneficiaries: beneficiaryResult.rows[0]?.count || 0,
  });
}));

/* ------------------------------------------------------------------ */
/* Analytics                                                           */
/* ------------------------------------------------------------------ */

router.get('/analytics', requireAuth, wrap(async (req, res) => {
  const raw = await fetchLedger(req.user.pin);
  const mapped = raw.map(mapTransaction);
  const months = Math.min(12, Math.max(3, Number.parseInt(req.query.months, 10) || 6));
  const now = new Date();
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

  const categories = categorySeries(raw);
  const debits = mapped.filter((item) => item.direction === 'debit');

  const topCounterparties = new Map();
  for (const item of mapped) {
    if (!item.counterparty) continue;
    const entry = topCounterparties.get(item.counterparty) || { cardNum: item.counterparty, total: 0, count: 0 };
    entry.total += item.amount;
    entry.count += 1;
    topCounterparties.set(item.counterparty, entry);
  }
  const names = await resolveNames([...topCounterparties.keys()]);

  const days = [];
  for (let index = 29; index >= 0; index -= 1) {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - index);
    days.push({ key: date.toISOString().slice(0, 10), label: `${date.getDate()}/${date.getMonth() + 1}`, income: 0, expense: 0 });
  }
  const dayMap = new Map(days.map((day) => [day.key, day]));
  for (const item of mapped) {
    const date = parseDate(item.date);
    if (!date) continue;
    const bucket = dayMap.get(date.toISOString().slice(0, 10));
    if (!bucket) continue;
    if (item.direction === 'credit') bucket.income += item.amount;
    else bucket.expense += item.amount;
  }

  const thisMonth = mapped.filter((item) => {
    const date = parseDate(item.date);
    return date && date >= monthStart;
  });

  res.json({
    stats: summarise(raw),
    monthly: monthlySeries(raw, months),
    categories,
    daily: days,
    topCounterparties: [...topCounterparties.values()]
      .map((entry) => ({ ...entry, name: names[entry.cardNum] || null }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 5),
    largest: debits.sort((a, b) => b.amount - a.amount).slice(0, 5),
    thisMonth: {
      count: thisMonth.length,
      income: thisMonth.filter((item) => item.direction === 'credit').reduce((sum, item) => sum + item.amount, 0),
      expense: thisMonth.filter((item) => item.direction === 'debit').reduce((sum, item) => sum + item.amount, 0),
      topCategory: categorySeries(thisMonth.map((item) => ({ type: item.direction === 'credit' ? 'Deposit' : 'withdrawl', amount: item.amount, category: item.category })))[0] || null,
    },
  });
}));

export default router;
