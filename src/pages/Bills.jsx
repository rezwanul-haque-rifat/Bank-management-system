import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Droplets,
  Flame,
  GraduationCap,
  ReceiptText,
  ShieldCheck,
  Smartphone,
  Tv,
  Wifi,
  Zap,
} from 'lucide-react';
import { useToast } from '../components/Toast.jsx';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  PageHeader,
  Select,
  Skeleton,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { money, prettyDateTime } from '../utils.js';

const CATEGORY_ICONS = {
  electricity: Zap,
  water: Droplets,
  gas: Flame,
  internet: Wifi,
  mobile: Smartphone,
  tv: Tv,
  education: GraduationCap,
  insurance: ShieldCheck,
  creditcard: CreditCard,
};

export default function Bills() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [categoryId, setCategoryId] = useState('');
  const [biller, setBiller] = useState('');
  const [consumerNo, setConsumerNo] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);

  async function loadBills({ silent = false } = {}) {
    if (!silent) setLoading(true);
    try {
      const result = await api('/bills');
      setData(result);
      if (!categoryId && result.categories?.length) {
        const first = result.categories[0];
        setCategoryId(first.id);
        setBiller(first.billers?.[0] || '');
      }
    } catch (error) {
      toast.error('Could not load bills', error.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadBills();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const categories = data?.categories || [];
  const category = categories.find((item) => item.id === categoryId);

  function chooseCategory(next) {
    setCategoryId(next.id);
    setBiller(next.billers?.[0] || '');
    setReceipt(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!category) {
      toast.error('Choose a category', 'Select the type of bill you want to pay.');
      return;
    }
    if (!biller) {
      toast.error('Choose a biller', 'Select the company or institution.');
      return;
    }
    const value = Number.parseInt(amount, 10);
    if (!value) {
      toast.error('Invalid amount', 'Enter the bill amount.');
      return;
    }
    setBusy(true);
    try {
      const result = await api('/bills/pay', {
        method: 'POST',
        body: JSON.stringify({ category: category.id, biller, consumerNo, amount: String(value) }),
      });
      setReceipt(result);
      setAmount('');
      setConsumerNo('');
      toast.success('Bill paid', `${money(result.amount)} paid to ${result.biller}.`);
      loadBills({ silent: true });
    } catch (error) {
      toast.error('Payment failed', error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Move money"
        title="Pay bills"
        subtitle="Settle utilities, top up mobile, and pay institutions — all in one place."
        actions={<Button as={Link} to="/transactions" variant="outline" icon={ReceiptText}>Payment history</Button>}
      />

      <div className="category-grid">
        {loading && !data
          ? [0, 1, 2, 3, 4, 5].map((key) => <Skeleton key={key} className="skeleton-category" />)
          : categories.map((item) => {
            const Icon = CATEGORY_ICONS[item.id] || ReceiptText;
            return (
              <button
                key={item.id}
                type="button"
                className={`category-card${categoryId === item.id ? ' is-active' : ''}`}
                onClick={() => chooseCategory(item)}
              >
                <span className="category-icon"><Icon size={20} /></span>
                <strong>{item.name}</strong>
                <span>{item.billers.length} billers</span>
              </button>
            );
          })}
      </div>

      <div className="grid grid-form">
        <Card>
          <CardHeader
            title={receipt ? 'Payment successful' : 'Payment details'}
            subtitle={receipt ? 'Your bill payment has been posted.' : 'Enter the biller and consumer details.'}
            icon={ReceiptText}
          />

          {receipt ? (
            <div className="success-panel success-panel-inline">
              <span className="success-orb"><CheckCircle2 size={28} /></span>
              <span className="success-label">{receipt.category}</span>
              <strong className="success-amount">{money(receipt.amount)}</strong>
              <p className="success-copy">Paid to {receipt.biller}</p>
              <dl className="detail-list">
                <div><dt>Reference</dt><dd className="mono">{receipt.reference}</dd></div>
                <div><dt>Date</dt><dd>{prettyDateTime(receipt.date)}</dd></div>
                <div><dt>New balance</dt><dd>{money(receipt.balance)}</dd></div>
              </dl>
              <div className="inline-actions">
                <Button variant="outline" onClick={() => setReceipt(null)}>Pay another bill</Button>
                <Button as={Link} to="/transactions">View statement</Button>
              </div>
            </div>
          ) : (
            <form className="form" onSubmit={handleSubmit}>
              <Field label="Bill category" htmlFor="category" required>
                <Select id="category" value={categoryId} onChange={(event) => chooseCategory(categories.find((item) => item.id === event.target.value))}>
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </Select>
              </Field>

              <div className="grid grid-2">
                <Field label="Biller" htmlFor="biller" required>
                  <Select id="biller" value={biller} onChange={(event) => setBiller(event.target.value)}>
                    {(category?.billers || []).map((item) => (
                      <option key={item} value={item}>{item}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Amount (TK)" htmlFor="billAmount" required>
                  <Input
                    id="billAmount"
                    inputMode="numeric"
                    placeholder="0"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value.replace(/\D/g, ''))}
                    required
                  />
                </Field>
              </div>

              <Field
                label="Consumer / account number"
                htmlFor="consumerNo"
                hint="Found on your bill or biller app."
                required
              >
                <Input
                  id="consumerNo"
                  placeholder="e.g. 100245789"
                  value={consumerNo}
                  onChange={(event) => setConsumerNo(event.target.value)}
                  maxLength={60}
                  required
                />
              </Field>

              <div className="quick-amounts">
                {[500, 1000, 2000, 5000].map((value) => (
                  <button
                    key={value}
                    type="button"
                    className={`quick-amount${Number(amount) === value ? ' is-active' : ''}`}
                    onClick={() => setAmount(String(value))}
                  >
                    {money(value)}
                  </button>
                ))}
              </div>

              <Button type="submit" size="lg" iconRight={ArrowRight} loading={busy} className="btn-block">
                Pay {category?.name || 'bill'}
              </Button>
            </form>
          )}
        </Card>

        <Card>
          <CardHeader
            title="Recent bill payments"
            subtitle="Your latest settled bills."
            icon={ReceiptText}
            action={<Badge tone="neutral">{data?.payments?.length || 0}</Badge>}
          />
          {loading && !data ? (
            <div className="skeleton-stack">
              {[0, 1, 2].map((key) => <Skeleton key={key} className="skeleton-row" />)}
            </div>
          ) : data?.payments?.length ? (
            <ul className="bill-list">
              {data.payments.map((payment) => (
                <li key={payment.id}>
                  <span className="bill-icon"><ReceiptText size={16} /></span>
                  <div>
                    <strong>{payment.biller}</strong>
                    <span>{payment.category} · {payment.consumerNo}</span>
                    <small>{prettyDateTime(payment.paidAt)}</small>
                  </div>
                  <span className="bill-amount">{money(payment.amount)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={ReceiptText}
              title="No bills paid yet"
              description="Your first bill payment will appear here with a reference number."
            />
          )}
        </Card>
      </div>
    </div>
  );
}
