import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock3,
  Plus,
  Send,
  XCircle,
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
  Modal,
  PageHeader,
  Skeleton,
  Textarea,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { formatCardInput, maskCard, money, prettyDateTime, relativeTime, toDateTimeLocal } from '../utils.js';

const STATUS_TONE = {
  scheduled: 'info',
  completed: 'success',
  failed: 'danger',
  cancelled: 'neutral',
};

const STATUS_ICON = {
  scheduled: Clock3,
  completed: CheckCircle2,
  failed: XCircle,
  cancelled: Ban,
};

function tomorrow() {
  return toDateTimeLocal(new Date(Date.now() + 24 * 60 * 60 * 1000));
}

export default function Scheduled() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ receiverCard: '', amount: '', note: '', runAt: tomorrow() });
  const [busy, setBusy] = useState(false);
  const [cancelling, setCancelling] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await api('/scheduled');
      setItems(data.scheduled || []);
    } catch (error) {
      toast.error('Could not load scheduled transfers', error.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (form.receiverCard.length !== 16) {
      toast.error('Invalid account number', 'Enter the full 16-digit receiver account number.');
      return;
    }
    if (!form.amount) {
      toast.error('Enter an amount', 'The transfer amount is required.');
      return;
    }
    setBusy(true);
    try {
      await api('/scheduled', {
        method: 'POST',
        body: JSON.stringify({
          receiverCard: form.receiverCard,
          amount: form.amount,
          note: form.note,
          runAt: new Date(form.runAt).toISOString(),
        }),
      });
      toast.success('Transfer scheduled', 'We will send it automatically at the chosen time.');
      setModalOpen(false);
      setForm({ receiverCard: '', amount: '', note: '', runAt: tomorrow() });
      load({ silent: true });
    } catch (error) {
      toast.error('Could not schedule transfer', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleCancel() {
    if (!cancelling) return;
    try {
      await api(`/scheduled/${cancelling.id}`, { method: 'DELETE' });
      toast.success('Scheduled transfer cancelled');
      setCancelling(null);
      load({ silent: true });
    } catch (error) {
      toast.error('Could not cancel transfer', error.message);
    }
  }

  const upcoming = items.filter((item) => item.status === 'scheduled');
  const history = items.filter((item) => item.status !== 'scheduled');

  function renderRow(item) {
    const Icon = STATUS_ICON[item.status] || Clock3;
    return (
      <li key={item.id} className="scheduled-item">
        <span className={`scheduled-icon scheduled-icon-${item.status}`}>
          <Icon size={17} />
        </span>
        <div className="scheduled-copy">
          <strong>{item.receiverName || 'FRL Bank customer'}</strong>
          <span>{maskCard(item.receiverCard)}</span>
          <small>
            {item.status === 'scheduled'
              ? `Sends ${relativeTime(item.runAt)} · ${prettyDateTime(item.runAt)}`
              : `${prettyDateTime(item.executedAt || item.runAt)}${item.transactionId ? ` · ${item.transactionId}` : ''}`}
          </small>
          {item.note && <small className="scheduled-note">“{item.note}”</small>}
          {item.error && <small className="scheduled-error">{item.error}</small>}
        </div>
        <div className="scheduled-value">
          <strong>{money(item.amount)}</strong>
          <Badge tone={STATUS_TONE[item.status] || 'neutral'}>{item.status}</Badge>
          {item.status === 'scheduled' && (
            <Button size="sm" variant="ghost" icon={Ban} onClick={() => setCancelling(item)}>Cancel</Button>
          )}
        </div>
      </li>
    );
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Manage"
        title="Scheduled transfers"
        subtitle="Plan transfers ahead of time and let FRL Bank send them automatically."
        actions={<Button icon={Plus} onClick={() => setModalOpen(true)}>Schedule transfer</Button>}
      />

      <div className="grid grid-form">
        <div className="stack">
          <Card>
            <CardHeader
              title="Upcoming"
              subtitle="Transfers waiting to be sent."
              icon={CalendarClock}
              action={<Badge tone="info">{upcoming.length}</Badge>}
            />
            {loading ? (
              <div className="skeleton-stack">
                {[0, 1].map((key) => <Skeleton key={key} className="skeleton-row" />)}
              </div>
            ) : upcoming.length ? (
              <ul className="scheduled-list">{upcoming.map(renderRow)}</ul>
            ) : (
              <EmptyState
                icon={CalendarClock}
                title="Nothing scheduled"
                description="Schedule a transfer for rent, salary or a future payment."
                action={<Button icon={Plus} onClick={() => setModalOpen(true)}>Schedule a transfer</Button>}
              />
            )}
          </Card>

          <Card>
            <CardHeader title="History" subtitle="Completed, failed and cancelled transfers." icon={Send} />
            {history.length ? (
              <ul className="scheduled-list">{history.map(renderRow)}</ul>
            ) : (
              <p className="muted-note">Past scheduled transfers will appear here.</p>
            )}
          </Card>
        </div>

        <Card className="info-card info-card-tall">
          <span className="info-icon"><Clock3 size={18} /></span>
          <div>
            <strong>How scheduling works</strong>
            <p>Scheduled transfers run automatically every 30 seconds after their due time.</p>
            <p>The amount is checked against your balance and card limits at the moment of sending.</p>
            <p>If a transfer cannot be sent, it is marked as failed and you are notified.</p>
          </div>
        </Card>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => !busy && setModalOpen(false)}
        title="Schedule a transfer"
        subtitle="Choose who to pay and when to send it."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={busy}>Cancel</Button>
            <Button icon={CalendarClock} loading={busy} onClick={handleSubmit}>Schedule transfer</Button>
          </>
        }
      >
        <form className="form" onSubmit={handleSubmit}>
          <Field label="Receiver account number" htmlFor="schedCard" required>
            <Input
              id="schedCard"
              inputMode="numeric"
              maxLength={19}
              placeholder="1409 9630 0000 0000"
              value={formatCardInput(form.receiverCard)}
              onChange={(event) => setForm((current) => ({ ...current, receiverCard: event.target.value.replace(/\D/g, '').slice(0, 16) }))}
              required
            />
          </Field>
          <div className="grid grid-2">
            <Field label="Amount (TK)" htmlFor="schedAmount" required>
              <Input
                id="schedAmount"
                inputMode="numeric"
                placeholder="0"
                value={form.amount}
                onChange={(event) => setForm((current) => ({ ...current, amount: event.target.value.replace(/\D/g, '') }))}
                required
              />
            </Field>
            <Field label="Send on" htmlFor="schedDate" required>
              <Input
                id="schedDate"
                type="datetime-local"
                min={toDateTimeLocal(new Date(Date.now() + 60 * 1000))}
                value={form.runAt}
                onChange={(event) => setForm((current) => ({ ...current, runAt: event.target.value }))}
                required
              />
            </Field>
          </div>
          <Field label="Note (optional)" htmlFor="schedNote">
            <Textarea
              id="schedNote"
              rows={2}
              maxLength={200}
              placeholder="e.g. Monthly rent"
              value={form.note}
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(cancelling)}
        onClose={() => setCancelling(null)}
        title="Cancel scheduled transfer?"
        subtitle="The transfer will not be sent."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCancelling(null)}>Keep it</Button>
            <Button variant="danger" icon={Ban} onClick={handleCancel}>Cancel transfer</Button>
          </>
        }
      >
        {cancelling && (
          <div className="confirm-panel">
            <div className="confirm-person">
              <span className="scheduled-icon scheduled-icon-scheduled"><CalendarClock size={18} /></span>
              <div>
                <strong>{cancelling.receiverName || 'Beneficiary'}</strong>
                <span>{money(cancelling.amount)} · {prettyDateTime(cancelling.runAt)}</span>
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
