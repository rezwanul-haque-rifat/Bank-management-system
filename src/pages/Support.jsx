import { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  HelpCircle,
  LifeBuoy,
  Mail,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  Clock3,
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
  Textarea,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { prettyDateTime } from '../utils.js';

const FAQS = [
  {
    question: 'How do I change my PIN?',
    answer: 'Open Settings → Security and choose “Change PIN”. Your new PIN must be exactly four digits and different from the current one.',
  },
  {
    question: 'Why was my transfer declined?',
    answer: 'The most common reasons are insufficient balance, a frozen card, or exceeding your daily card limit. Check Cards → Spending limits and try again.',
  },
  {
    question: 'How do I freeze my card?',
    answer: 'Go to Cards and select “Freeze card”. All payments and withdrawals stop immediately. Deposits into your account are not affected.',
  },
  {
    question: 'Are transfers instant?',
    answer: 'Yes. Transfers between FRL Bank accounts settle immediately, and both sender and receiver receive a notification.',
  },
  {
    question: 'How do I schedule a future transfer?',
    answer: 'Open Scheduled from the sidebar, choose “Schedule transfer”, then select the receiver, amount and date. We will send it automatically.',
  },
  {
    question: 'Is my money safe?',
    answer: 'Sessions expire automatically, PIN changes revoke older sessions, and every transaction is recorded in an immutable ledger with a reference number.',
  },
];

const CATEGORIES = ['General', 'Cards', 'Transfers', 'Bills', 'Security', 'Account access'];

export default function Support() {
  const toast = useToast();
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ subject: '', category: 'General', message: '' });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await api('/support');
      setTickets(data.tickets || []);
    } catch (error) {
      toast.error('Could not load support requests', error.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function submit(event) {
    event.preventDefault();
    if (form.subject.trim().length < 5) {
      toast.error('Add a subject', 'Please describe your issue in at least 5 characters.');
      return;
    }
    if (form.message.trim().length < 10) {
      toast.error('Add more detail', 'Tell us what happened in at least 10 characters.');
      return;
    }
    setBusy(true);
    try {
      await api('/support', { method: 'POST', body: JSON.stringify(form) });
      toast.success('Request submitted', 'Our team will review it and get back to you.');
      setForm({ subject: '', category: 'General', message: '' });
      load({ silent: true });
    } catch (error) {
      toast.error('Could not submit request', error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Account"
        title="Help & support"
        subtitle="Answers to common questions, plus a direct line to our team."
        actions={<Button as="a" href="mailto:support@frlbank.example" variant="outline" icon={Mail}>Email support</Button>}
      />

      <div className="grid grid-form">
        <div className="stack">
          <Card>
            <CardHeader
              title="Frequently asked questions"
              subtitle="Quick answers to the things customers ask most."
              icon={HelpCircle}
            />
            <div className="faq-list">
              {FAQS.map((item) => (
                <details key={item.question} className="faq-item">
                  <summary>
                    <span>{item.question}</span>
                    <ChevronDown size={17} />
                  </summary>
                  <p>{item.answer}</p>
                </details>
              ))}
            </div>
          </Card>

          <Card>
            <CardHeader
              title="Send us a message"
              subtitle="Tell us what happened and we will investigate."
              icon={MessageSquarePlus}
            />
            <form className="form" onSubmit={submit}>
              <div className="grid grid-2">
                <Field label="Subject" htmlFor="ticketSubject" required>
                  <Input
                    id="ticketSubject"
                    placeholder="Short summary of the issue"
                    value={form.subject}
                    onChange={(event) => setForm((current) => ({ ...current, subject: event.target.value }))}
                    maxLength={150}
                    required
                  />
                </Field>
                <Field label="Category" htmlFor="ticketCategory">
                  <Select
                    id="ticketCategory"
                    value={form.category}
                    onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                  >
                    {CATEGORIES.map((category) => <option key={category}>{category}</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Message" htmlFor="ticketMessage" hint="Include dates, amounts or reference numbers if relevant." required>
                <Textarea
                  id="ticketMessage"
                  rows={5}
                  maxLength={2000}
                  placeholder="Describe the issue…"
                  value={form.message}
                  onChange={(event) => setForm((current) => ({ ...current, message: event.target.value }))}
                  required
                />
              </Field>
              <Button type="submit" icon={Send} loading={busy}>Submit request</Button>
            </form>
          </Card>
        </div>

        <div className="stack">
          <Card>
            <CardHeader
              title="Your requests"
              subtitle="Track the status of your support tickets."
              icon={LifeBuoy}
              action={<Badge tone="neutral">{tickets.length}</Badge>}
            />
            {loading ? (
              <div className="skeleton-stack">
                {[0, 1].map((key) => <Skeleton key={key} className="skeleton-row" />)}
              </div>
            ) : tickets.length ? (
              <ul className="ticket-list">
                {tickets.map((ticket) => (
                  <li key={ticket.id}>
                    <div className="ticket-head">
                      <strong>{ticket.subject}</strong>
                      <Badge tone={ticket.status === 'open' ? 'warning' : 'success'}>{ticket.status}</Badge>
                    </div>
                    <p>{ticket.message}</p>
                    <span className="ticket-meta">
                      <Clock3 size={13} /> {prettyDateTime(ticket.createdAt)} · {ticket.category}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState
                icon={LifeBuoy}
                title="No support requests"
                description="If you need help, send us a message and we will respond."
              />
            )}
          </Card>

          <Card className="info-card">
            <span className="info-icon"><ShieldCheck size={18} /></span>
            <div>
              <strong>Security first</strong>
              <p>We will never ask for your full PIN or card number in support messages.</p>
            </div>
          </Card>

          <Card className="info-card">
            <span className="info-icon"><Mail size={18} /></span>
            <div>
              <strong>Other ways to reach us</strong>
              <p>Email: support@frlbank.example</p>
              <p>Phone: +880 9600 000 000 (9am–9pm)</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
