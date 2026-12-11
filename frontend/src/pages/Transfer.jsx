import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Send,
  ShieldCheck,
  UserPlus,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Skeleton,
  Tabs,
  Textarea,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { formatCardInput, maskCard, money, prettyDateTime } from '../utils.js';

const QUICK_AMOUNTS = [500, 1000, 5000, 10000, 20000];

export default function Transfer() {
  const { account } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [tab, setTab] = useState('send');
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [loadingBeneficiaries, setLoadingBeneficiaries] = useState(true);
  const [receiverCard, setReceiverCard] = useState('');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [saveBeneficiary, setSaveBeneficiary] = useState(false);
  const [review, setReview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);

  const loadBeneficiaries = useCallback(async () => {
    setLoadingBeneficiaries(true);
    try {
      const data = await api('/beneficiaries');
      setBeneficiaries(data.beneficiaries || []);
    } catch (error) {
      toast.error('Could not load beneficiaries', error.message);
    } finally {
      setLoadingBeneficiaries(false);
    }
  }, [toast]);

  useEffect(() => {
    loadBeneficiaries();
  }, [loadBeneficiaries]);

  useEffect(() => {
    const to = searchParams.get('to');
    if (to && /^\d{16}$/.test(to)) {
      setReceiverCard(to);
      setTab('send');
    }
  }, [searchParams]);

  function selectBeneficiary(beneficiary) {
    setReceiverCard(beneficiary.cardNum);
    setTab('send');
  }

  function handleReview(event) {
    event.preventDefault();
    if (receiverCard.length !== 16) {
      toast.error('Invalid account number', 'Enter the full 16-digit receiver account number.');
      return;
    }
    if (receiverCard === account?.cardNum) {
      toast.error('Invalid receiver', 'You cannot transfer money to your own account.');
      return;
    }
    const value = Number.parseInt(amount, 10);
    if (!value || value <= 0) {
      toast.error('Invalid amount', 'Enter an amount greater than zero.');
      return;
    }
    setReview({ receiverCard, amount: value, note });
  }

  async function confirmTransfer() {
    if (!review) return;
    setBusy(true);
    try {
      const result = await api('/transfer', {
        method: 'POST',
        body: JSON.stringify({
          receiverCard: review.receiverCard,
          amount: String(review.amount),
          note: review.note,
          saveBeneficiary,
        }),
      });
      setReceipt(result);
      setReview(null);
      setReceiverCard('');
      setAmount('');
      setNote('');
      setSaveBeneficiary(false);
      if (saveBeneficiary) loadBeneficiaries();
      toast.success('Transfer sent', `${money(result.amount)} sent to ${result.receiver?.name || 'beneficiary'}.`);
    } catch (error) {
      toast.error('Transfer failed', error.message);
    } finally {
      setBusy(false);
    }
  }

  const beneficiary = beneficiaries.find((item) => item.cardNum === receiverCard);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Move money"
        title="Send money"
        subtitle="Transfer instantly to any FRL Bank account, or save a beneficiary for next time."
        actions={
          <>
            <Button as={Link} to="/scheduled" variant="outline" icon={CalendarClock}>Schedule</Button>
            <Button as={Link} to="/beneficiaries" variant="ghost" icon={Users}>Manage beneficiaries</Button>
          </>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'send', label: 'Send money', icon: Send },
          { value: 'beneficiaries', label: 'Beneficiaries', icon: Users, count: beneficiaries.length },
        ]}
      />

      {tab === 'send' ? (
        <div className="grid grid-form">
          <Card>
            <CardHeader
              title="Transfer details"
              subtitle="Double-check the receiver before sending."
              icon={Send}
            />

            {beneficiaries.length > 0 && (
              <div className="beneficiary-strip">
                <span className="beneficiary-strip-label">Quick send</span>
                <div className="beneficiary-chips">
                  {beneficiaries.slice(0, 5).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`beneficiary-chip${receiverCard === item.cardNum ? ' is-active' : ''}`}
                      onClick={() => selectBeneficiary(item)}
                    >
                      <span>{item.name.slice(0, 1).toUpperCase()}</span>
                      {item.nickname || item.name.split(' ')[0]}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <form className="form" onSubmit={handleReview}>
              <Field
                label="Receiver account number"
                htmlFor="receiverCard"
                hint={beneficiary ? `Matched: ${beneficiary.name}` : '16-digit FRL Bank account number'}
                required
              >
                <Input
                  id="receiverCard"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={19}
                  placeholder="1409 9630 0000 0000"
                  value={formatCardInput(receiverCard)}
                  onChange={(event) => setReceiverCard(event.target.value.replace(/\D/g, '').slice(0, 16))}
                  required
                />
              </Field>

              <Field label="Amount (TK)" htmlFor="amount" required>
                <Input
                  id="amount"
                  inputMode="numeric"
                  placeholder="0"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value.replace(/\D/g, ''))}
                  required
                />
              </Field>

              <div className="quick-amounts">
                {QUICK_AMOUNTS.map((value) => (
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

              <Field label="Note (optional)" htmlFor="note" hint="Visible on both statements.">
                <Textarea
                  id="note"
                  rows={3}
                  maxLength={200}
                  placeholder="e.g. Rent for December"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                />
              </Field>

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={saveBeneficiary}
                  onChange={(event) => setSaveBeneficiary(event.target.checked)}
                />
                <span>
                  Save this receiver as a beneficiary
                  <small>You can manage saved beneficiaries at any time.</small>
                </span>
              </label>

              <Button type="submit" size="lg" iconRight={ArrowRight} className="btn-block">
                Review transfer
              </Button>
            </form>
          </Card>

          <div className="stack">
            <Card className="transfer-summary">
              <span className="summary-label">You are sending</span>
              <strong className="summary-amount">{money(amount || 0)}</strong>
              <div className="summary-rows">
                <div><span>Transfer fee</span><strong>Free</strong></div>
                <div><span>Arrival</span><strong>Instant</strong></div>
                <div><span>From</span><strong>{maskCard(account?.cardNum)}</strong></div>
                <div><span>To</span><strong>{receiverCard ? maskCard(receiverCard) : '—'}</strong></div>
              </div>
              <div className="summary-total">
                <span>Total debit</span>
                <strong>{money(amount || 0)}</strong>
              </div>
            </Card>

            <Card className="info-card">
              <span className="info-icon"><ShieldCheck size={18} /></span>
              <div>
                <strong>Safe & instant</strong>
                <p>Transfers between FRL accounts settle immediately. Completed transfers cannot be reversed.</p>
              </div>
            </Card>

            <Card className="info-card">
              <span className="info-icon"><Zap size={18} /></span>
              <div>
                <strong>Need it later?</strong>
                <p>Schedule a transfer for a future date and we will send it automatically.</p>
                <Link to="/scheduled" className="text-link">Schedule a transfer <ArrowRight size={14} /></Link>
              </div>
            </Card>
          </div>
        </div>
      ) : (
        <Card>
          <CardHeader
            title="Saved beneficiaries"
            subtitle="Your trusted payees for faster transfers."
            icon={Users}
            action={<Button as={Link} to="/beneficiaries" size="sm" variant="outline" icon={UserPlus}>Manage</Button>}
          />
          {loadingBeneficiaries ? (
            <div className="skeleton-stack">
              {[0, 1, 2].map((key) => <Skeleton key={key} className="skeleton-row" />)}
            </div>
          ) : beneficiaries.length === 0 ? (
            <EmptyState
              icon={Users}
              title="No beneficiaries yet"
              description="Save a payee during your next transfer, or add one from the beneficiaries page."
              action={<Button as={Link} to="/beneficiaries" icon={UserPlus}>Add beneficiary</Button>}
            />
          ) : (
            <ul className="beneficiary-list">
              {beneficiaries.map((item) => (
                <li key={item.id}>
                  <span className="beneficiary-avatar">{item.name.slice(0, 1).toUpperCase()}</span>
                  <div className="beneficiary-copy">
                    <strong>{item.nickname || item.name}</strong>
                    <span>{item.name} · {maskCard(item.cardNum)}</span>
                  </div>
                  <Badge tone="neutral">{item.bankName}</Badge>
                  <Button size="sm" icon={Send} onClick={() => selectBeneficiary(item)}>Send</Button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      <Modal
        open={Boolean(review)}
        onClose={() => !busy && setReview(null)}
        title="Confirm transfer"
        subtitle="Review the details before we move your money."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReview(null)} disabled={busy}>Cancel</Button>
            <Button icon={CheckCircle2} loading={busy} onClick={confirmTransfer}>Confirm & send</Button>
          </>
        }
      >
        {review && (
          <div className="confirm-panel">
            <div className="confirm-amount">
              <span>You send</span>
              <strong>{money(review.amount)}</strong>
            </div>
            <dl className="detail-list">
              <div><dt>From</dt><dd>{maskCard(account?.cardNum)}</dd></div>
              <div><dt>To</dt><dd>{beneficiary?.name || 'FRL Bank customer'}<span className="detail-sub">{maskCard(review.receiverCard)}</span></dd></div>
              <div><dt>Fee</dt><dd>Free</dd></div>
              <div><dt>Arrival</dt><dd>Instant</dd></div>
              {review.note && <div><dt>Note</dt><dd>{review.note}</dd></div>}
            </dl>
            <p className="confirm-note">
              <ShieldCheck size={14} /> Completed transfers cannot be reversed.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(receipt)}
        onClose={() => setReceipt(null)}
        title="Transfer successful"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReceipt(null)}>Close</Button>
            <Button as={Link} to="/transactions" onClick={() => setReceipt(null)}>View statement</Button>
          </>
        }
      >
        {receipt && (
          <div className="success-panel">
            <span className="success-orb"><CheckCircle2 size={30} /></span>
            <span className="success-label">Money sent</span>
            <strong className="success-amount">{money(receipt.amount)}</strong>
            <p className="success-copy">
              {receipt.receiver?.name || 'Beneficiary'} received your transfer instantly.
            </p>
            <dl className="detail-list">
              <div><dt>Transaction ID</dt><dd className="mono">{receipt.transactionId}</dd></div>
              <div><dt>Date</dt><dd>{prettyDateTime(receipt.date)}</dd></div>
              <div><dt>New balance</dt><dd>{money(receipt.balance)}</dd></div>
            </dl>
          </div>
        )}
      </Modal>
    </div>
  );
}
