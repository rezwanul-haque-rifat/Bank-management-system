import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  PlusCircle,
  ShieldCheck,
  Wallet,
  Zap,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  PageHeader,
  Textarea,
} from './UI.jsx';
import { api } from '../api.js';
import { maskCard, money, prettyDateTime } from '../utils.js';

const CONFIG = {
  deposit: {
    eyebrow: 'Move money',
    title: 'Add money',
    subtitle: 'Top up your account balance instantly.',
    endpoint: '/deposit',
    icon: PlusCircle,
    tone: 'green',
    amounts: [500, 1000, 2000, 5000, 10000, 25000],
    button: 'Deposit money',
    success: 'Deposit successful',
    summary: 'You are adding',
    manual: true,
    note: true,
    infoTitle: 'Instant credit',
    infoCopy: 'Deposits are added to your available balance immediately. The reference number is saved on your statement.',
  },
  withdraw: {
    eyebrow: 'Move money',
    title: 'Cash withdrawal',
    subtitle: 'Withdraw cash from your account, up to TK 20,000 per transaction.',
    endpoint: '/withdraw',
    icon: Banknote,
    tone: 'rose',
    amounts: [500, 1000, 2000, 5000, 10000, 20000],
    button: 'Withdraw cash',
    success: 'Withdrawal successful',
    summary: 'You are withdrawing',
    manual: true,
    note: true,
    infoTitle: 'Daily card limits apply',
    infoCopy: 'Withdrawals count towards your daily card limit. You can change limits from the Cards page.',
  },
  fastcash: {
    eyebrow: 'Move money',
    title: 'Fast cash',
    subtitle: 'Pick a preset amount and withdraw in one tap.',
    endpoint: '/fastcash',
    icon: Zap,
    tone: 'amber',
    amounts: [500, 1000, 2000, 5000, 10000, 20000],
    button: 'Fast cash',
    success: 'Fast cash successful',
    summary: 'Selected amount',
    manual: false,
    note: false,
    infoTitle: 'One-tap withdrawal',
    infoCopy: 'Choose a preset amount below. The money is debited instantly and the receipt is saved to your statement.',
  },
};

export default function CashOperation({ mode }) {
  const config = CONFIG[mode] || CONFIG.deposit;
  const { account } = useAuth();
  const toast = useToast();
  const Icon = config.icon;

  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [balance, setBalance] = useState(null);

  useEffect(() => {
    api('/balance')
      .then((data) => setBalance(data.balance))
      .catch(() => {});
  }, []);

  async function perform(value) {
    const parsed = Number.parseInt(value ?? amount, 10);
    if (!parsed || parsed <= 0) {
      toast.error('Enter an amount', 'The amount must be greater than zero.');
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const data = await api(config.endpoint, {
        method: 'POST',
        body: JSON.stringify({ amount: String(parsed), note: note.trim() || undefined }),
      });
      setResult(data);
      setBalance(data.balance);
      setAmount('');
      setNote('');
      toast.success(config.success, `${money(data.amount || parsed)} processed successfully.`);
    } catch (error) {
      toast.error('Transaction failed', error.message);
    } finally {
      setBusy(false);
    }
  }

  function handleSubmit(event) {
    event.preventDefault();
    perform(amount);
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow={config.eyebrow}
        title={config.title}
        subtitle={config.subtitle}
        actions={<Button as={Link} to="/transactions" variant="outline" icon={Wallet}>View statement</Button>}
      />

      <div className="grid grid-form">
        <Card>
          <CardHeader
            title={mode === 'fastcash' ? 'Choose an amount' : 'Transaction details'}
            subtitle={mode === 'fastcash' ? 'Your withdrawal is processed immediately.' : 'Enter the amount you want to move.'}
            icon={Icon}
          />

          {mode === 'fastcash' ? (
            <div className="fastcash-grid">
              {config.amounts.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="fastcash-btn"
                  disabled={busy}
                  onClick={() => perform(value)}
                >
                  <Zap size={16} />
                  {money(value)}
                </button>
              ))}
            </div>
          ) : (
            <form className="form" onSubmit={handleSubmit}>
              <Field label="Amount (TK)" htmlFor={`${mode}-amount`} required>
                <div className="amount-input">
                  <span className="amount-prefix">TK</span>
                  <Input
                    id={`${mode}-amount`}
                    inputMode="numeric"
                    placeholder="0"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value.replace(/\D/g, ''))}
                    required
                  />
                </div>
              </Field>

              <div className="quick-amounts">
                {config.amounts.map((value) => (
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

              {config.note && (
                <Field label="Note (optional)" htmlFor={`${mode}-note`} hint="Saved on your statement for your records.">
                  <Textarea
                    id={`${mode}-note`}
                    rows={3}
                    maxLength={200}
                    placeholder={mode === 'deposit' ? 'e.g. Salary savings' : 'e.g. Weekend cash'}
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                  />
                </Field>
              )}

              <Button type="submit" size="lg" iconRight={ArrowRight} loading={busy} className="btn-block">
                {config.button}
              </Button>
            </form>
          )}

          {result && (
            <div className="inline-success">
              <span className="success-orb success-orb-sm"><CheckCircle2 size={20} /></span>
              <div>
                <strong>{config.success}</strong>
                <p>
                  {money(result.amount)} · New balance {money(result.balance)}
                  {result.reference ? ` · Ref ${result.reference}` : ''}
                </p>
                <span className="inline-success-date">{prettyDateTime(result.date)}</span>
              </div>
            </div>
          )}
        </Card>

        <div className="stack">
          <Card className="transfer-summary">
            <span className="summary-label">Available balance</span>
            <strong className="summary-amount">{balance == null ? '—' : money(balance)}</strong>
            <div className="summary-rows">
              <div><span>{config.summary}</span><strong>{money(amount || result?.amount || 0)}</strong></div>
              <div><span>Account</span><strong>{maskCard(account?.cardNum)}</strong></div>
              <div><span>Fee</span><strong>Free</strong></div>
            </div>
            <div className="summary-total">
              <span>{mode === 'deposit' ? 'New balance after deposit' : 'Balance after transaction'}</span>
              <strong>
                {mode === 'deposit'
                  ? money((balance || 0) + Number(amount || 0))
                  : money(Math.max(0, (balance || 0) - Number(amount || 0)))}
              </strong>
            </div>
          </Card>

          <Card className="info-card">
            <span className="info-icon"><ShieldCheck size={18} /></span>
            <div>
              <strong>{config.infoTitle}</strong>
              <p>{config.infoCopy}</p>
            </div>
          </Card>

          <Card className="info-card">
            <span className="info-icon"><Icon size={18} /></span>
            <div>
              <strong>Need something else?</strong>
              <p>Send money to another account or schedule a payment for later.</p>
              <Link to="/transfer" className="text-link">Send money <ArrowRight size={14} /></Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
