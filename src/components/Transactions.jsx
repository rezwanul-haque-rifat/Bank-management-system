import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Clock3,
  Download,
  ReceiptText,
  Send,
  Wallet,
} from 'lucide-react';
import { Badge, Button, EmptyState, Modal } from './UI.jsx';
import { cx, maskCard, money, prettyDate, prettyDateTime, titleCase } from '../utils.js';

export function transactionMeta(transaction) {
  if (transaction.isTransfer) {
    return transaction.direction === 'credit'
      ? { icon: ArrowDownLeft, tone: 'credit', title: transaction.counterpartyName || 'Money received' }
      : { icon: Send, tone: 'debit', title: transaction.counterpartyName || 'Money sent' };
  }
  if ((transaction.category || '').startsWith('Bill')) {
    return { icon: ReceiptText, tone: 'debit', title: transaction.note || 'Bill payment' };
  }
  if (transaction.type === 'Deposit') {
    return { icon: ArrowDownLeft, tone: 'credit', title: transaction.note || 'Deposit' };
  }
  if (transaction.type === 'Withdrawal') {
    return { icon: Banknote, tone: 'debit', title: transaction.note || 'Cash withdrawal' };
  }
  return { icon: Wallet, tone: transaction.direction, title: transaction.note || transaction.type };
}

function Amount({ transaction, className }) {
  return (
    <span className={cx('tx-amount', transaction.direction === 'credit' ? 'is-credit' : 'is-debit', className)}>
      {transaction.direction === 'credit' ? '+' : '−'} {money(transaction.amount)}
    </span>
  );
}

export function TransactionList({ items = [], onSelect, emptyAction, compact = false }) {
  if (!items.length) {
    return (
      <EmptyState
        icon={Wallet}
        title="No transactions yet"
        description="Your deposits, withdrawals and transfers will appear here."
        action={emptyAction}
      />
    );
  }

  return (
    <ul className={cx('tx-list', compact && 'tx-list-compact')}>
      {items.map((transaction) => {
        const { icon: Icon, tone, title } = transactionMeta(transaction);
        return (
          <li key={transaction.id}>
            <button type="button" className="tx-item" onClick={() => onSelect?.(transaction)}>
              <span className={cx('tx-icon', `tx-icon-${tone}`)} aria-hidden="true">
                <Icon size={18} />
              </span>
              <span className="tx-copy">
                <strong>{title}</strong>
                <span>
                  {transaction.counterparty ? `${maskCard(transaction.counterparty)} · ` : ''}
                  {prettyDate(transaction.date)}
                </span>
              </span>
              <span className="tx-value">
                <Amount transaction={transaction} />
                <small>{transaction.reference ? transaction.reference.slice(0, 18) : titleCase(transaction.category || '')}</small>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function TransactionTable({ items = [], onSelect }) {
  if (!items.length) {
    return (
      <EmptyState
        icon={Wallet}
        title="No matching transactions"
        description="Try changing the filters or search term."
      />
    );
  }

  return (
    <>
      <div className="table-wrap desktop-table">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th>Category</th>
              <th>Reference</th>
              <th className="align-right">Amount</th>
              <th aria-label="Open" />
            </tr>
          </thead>
          <tbody>
            {items.map((transaction) => {
              const { icon: Icon, tone, title } = transactionMeta(transaction);
              return (
                <tr
                  key={transaction.id}
                  className="clickable-row"
                  tabIndex={0}
                  onClick={() => onSelect?.(transaction)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      onSelect?.(transaction);
                    }
                  }}
                >
                  <td>
                    <span className="cell-date">{prettyDate(transaction.date)}</span>
                  </td>
                  <td>
                    <div className="cell-description">
                      <span className={cx('tx-icon tx-icon-sm', `tx-icon-${tone}`)} aria-hidden="true">
                        <Icon size={15} />
                      </span>
                      <div>
                        <strong>{title}</strong>
                        <span>
                          {transaction.counterparty ? maskCard(transaction.counterparty) : transaction.note || transaction.category || '—'}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td>
                    <Badge tone="neutral">{transaction.category || titleCase(transaction.type)}</Badge>
                  </td>
                  <td>
                    <span className="cell-ref">{transaction.reference || '—'}</span>
                  </td>
                  <td className="align-right">
                    <Amount transaction={transaction} />
                  </td>
                  <td className="align-right">
                    <span className="row-chevron">›</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ul className="tx-list mobile-tx-list">
        {items.map((transaction) => {
          const { icon: Icon, tone, title } = transactionMeta(transaction);
          return (
            <li key={transaction.id}>
              <button type="button" className="tx-item" onClick={() => onSelect?.(transaction)}>
                <span className={cx('tx-icon', `tx-icon-${tone}`)} aria-hidden="true">
                  <Icon size={18} />
                </span>
                <span className="tx-copy">
                  <strong>{title}</strong>
                  <span>
                    {prettyDate(transaction.date)}
                    {transaction.counterparty ? ` · ${maskCard(transaction.counterparty)}` : ''}
                  </span>
                </span>
                <span className="tx-value">
                  <Amount transaction={transaction} />
                  <small>{transaction.category || ''}</small>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function printReceipt(transaction, account) {
  const win = window.open('', '_blank', 'width=520,height=760');
  if (!win) return;
  const rows = [
    ['Date', prettyDateTime(transaction.date)],
    ['Type', transaction.type],
    ['Category', transaction.category || '—'],
    ['Reference', transaction.reference || '—'],
    ['Counterparty', transaction.counterparty ? maskCard(transaction.counterparty) : '—'],
  ];
  if (transaction.paymentMethod) {
    rows.push(['Payment method', transaction.paymentMethod]);
  }
  if (transaction.mobileNumber) {
    rows.push(['Mobile number', transaction.mobileNumber]);
  }
  if (transaction.transactionId) {
    rows.push(['Transaction ID', transaction.transactionId]);
  }
  rows.push(
    ['Note', transaction.note || '—'],
    ['Account', maskCard(account?.cardNum)]
  );
  win.document.write(`<!doctype html><html><head><title>FRL Bank receipt</title>
  <style>
    body{font-family:Segoe UI,Arial,sans-serif;color:#0f172a;margin:0;padding:32px;background:#f8fafc}
    .receipt{max-width:420px;margin:0 auto;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px}
    .brand{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f766e;padding-bottom:16px;margin-bottom:20px}
    .brand h1{font-size:20px;margin:0;color:#0f766e;letter-spacing:.08em}
    .brand span{font-size:11px;color:#64748b;letter-spacing:.14em;text-transform:uppercase}
    .amount{text-align:center;margin:18px 0 24px}
    .amount small{display:block;color:#64748b;font-size:11px;text-transform:uppercase;letter-spacing:.14em;margin-bottom:6px}
    .amount strong{font-size:30px;color:#0f172a}
    table{width:100%;border-collapse:collapse;font-size:13px}
    td{padding:9px 0;border-bottom:1px solid #f1f5f9;vertical-align:top}
    td:first-child{color:#64748b;width:42%}
    td:last-child{text-align:right;font-weight:600}
    .foot{margin-top:22px;text-align:center;font-size:10px;color:#94a3b8;line-height:1.6}
  </style></head><body><div class="receipt">
    <div class="brand"><h1>FRL BANK</h1><span>Transaction receipt</span></div>
    <div class="amount"><small>${transaction.direction === 'credit' ? 'Amount received' : 'Amount paid'}</small><strong>${escapeHtml(money(transaction.amount))}</strong></div>
    <table>${rows.map(([key, value]) => `<tr><td>${escapeHtml(key)}</td><td>${escapeHtml(value)}</td></tr>`).join('')}</table>
    <div class="foot">This is a computer-generated receipt and does not require a signature.<br/>FRL Bank · Secure digital banking</div>
  </div></body></html>`);
  win.document.close();
  win.focus();
  setTimeout(() => win.print(), 300);
}

export function TransactionDetailModal({ transaction, open, onClose, account }) {
  if (!transaction) return null;
  const { icon: Icon, tone, title } = transactionMeta(transaction);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Transaction details"
      subtitle="A complete record of this ledger entry."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Close</Button>
          <Button icon={Download} onClick={() => printReceipt(transaction, account)}>Print receipt</Button>
        </>
      }
    >
      <div className="receipt-hero">
        <span className={cx('receipt-icon', `tx-icon-${tone}`)} aria-hidden="true">
          <Icon size={24} />
        </span>
        <strong className={transaction.direction === 'credit' ? 'is-credit' : 'is-debit'}>
          {transaction.direction === 'credit' ? '+' : '−'} {money(transaction.amount)}
        </strong>
        <Badge tone={tone === 'credit' ? 'success' : 'danger'} dot>
          {transaction.direction === 'credit' ? 'Credit' : 'Debit'} · Completed
        </Badge>
      </div>

      <dl className="detail-list">
        <div>
          <dt>Description</dt>
          <dd>{title}</dd>
        </div>
        <div>
          <dt>Date & time</dt>
          <dd>{prettyDateTime(transaction.date)}</dd>
        </div>
        <div>
          <dt>Category</dt>
          <dd>{transaction.category || '—'}</dd>
        </div>
        <div>
          <dt>Reference</dt>
          <dd className="mono">{transaction.reference || '—'}</dd>
        </div>
        {transaction.paymentMethod && (
          <div>
            <dt>Payment method</dt>
            <dd>{transaction.paymentMethod}</dd>
          </div>
        )}
        {transaction.mobileNumber && (
          <div>
            <dt>Mobile number</dt>
            <dd className="mono">{transaction.mobileNumber}</dd>
          </div>
        )}
        {transaction.transactionId && (
          <div>
            <dt>Transaction ID</dt>
            <dd className="mono">{transaction.transactionId}</dd>
          </div>
        )}
        {transaction.counterparty && (
          <div>
            <dt>Counterparty</dt>
            <dd>
              {transaction.counterpartyName || 'FRL Bank customer'}
              <span className="detail-sub">{maskCard(transaction.counterparty)}</span>
            </dd>
          </div>
        )}
        {transaction.note && (
          <div>
            <dt>Note</dt>
            <dd>{transaction.note}</dd>
          </div>
        )}
        <div>
          <dt>Account</dt>
          <dd>{maskCard(account?.cardNum)}</dd>
        </div>
      </dl>

      <p className="detail-foot">
        <Clock3 size={13} /> Posted to your ledger automatically. Contact support if anything looks wrong.
      </p>
    </Modal>
  );
}
