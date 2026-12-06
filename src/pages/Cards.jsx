import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CreditCard,
  Lock,
  ShieldCheck,
  Snowflake,
  SlidersHorizontal,
  Smartphone,
  Wifi,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Toggle,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { money } from '../utils.js';

export default function Cards() {
  const { account } = useAuth();
  const toast = useToast();
  const [card, setCard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState('');
  const [limits, setLimits] = useState({ dailyLimit: '', monthlyLimit: '' });
  const [channels, setChannels] = useState({ contactless: true, onlinePayments: true });

  useEffect(() => {
    let active = true;
    api('/cards')
      .then((data) => {
        if (!active) return;
        setCard(data.card);
        setLimits({ dailyLimit: data.card.dailyLimit, monthlyLimit: data.card.monthlyLimit });
        setChannels({ contactless: data.card.contactless, onlinePayments: data.card.onlinePayments });
      })
      .catch((error) => {
        if (active) toast.error('Could not load card', error.message);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [toast]);

  function applyCard(next) {
    setCard(next);
    setLimits({ dailyLimit: next.dailyLimit, monthlyLimit: next.monthlyLimit });
    setChannels({ contactless: next.contactless, onlinePayments: next.onlinePayments });
  }

  async function toggleFreeze() {
    if (!card) return;
    setBusy('status');
    try {
      const data = await api('/cards/status', {
        method: 'POST',
        body: JSON.stringify({ frozen: !card.frozen }),
      });
      applyCard(data.card);
      toast.success(data.message, data.card.frozen
        ? 'Payments and withdrawals are blocked until you unfreeze it.'
        : 'Your card can be used for payments again.');
    } catch (error) {
      toast.error('Could not update card', error.message);
    } finally {
      setBusy('');
    }
  }

  async function saveLimits(event) {
    event.preventDefault();
    setBusy('limits');
    try {
      const data = await api('/cards/limits', {
        method: 'POST',
        body: JSON.stringify({
          dailyLimit: Number(limits.dailyLimit),
          monthlyLimit: Number(limits.monthlyLimit),
        }),
      });
      applyCard(data.card);
      toast.success('Limits updated', 'New spending limits apply immediately.');
    } catch (error) {
      toast.error('Could not update limits', error.message);
    } finally {
      setBusy('');
    }
  }

  async function updateChannel(key, value) {
    const next = { ...channels, [key]: value };
    setChannels(next);
    setBusy(key);
    try {
      const data = await api('/cards/channels', {
        method: 'PATCH',
        body: JSON.stringify(next),
      });
      applyCard(data.card);
      toast.success('Card preference updated');
    } catch (error) {
      setChannels((current) => ({ ...current, [key]: !value }));
      toast.error('Could not update preference', error.message);
    } finally {
      setBusy('');
    }
  }

  if (loading && !card) {
    return (
      <div className="page">
        <PageHeader eyebrow="Manage" title="Cards" subtitle="Loading your card controls…" />
        <div className="grid grid-form">
          <Skeleton className="skeleton-card" />
          <Skeleton className="skeleton-card" />
        </div>
      </div>
    );
  }

  if (!card) {
    return (
      <div className="page">
        <PageHeader eyebrow="Manage" title="Cards" subtitle="Card details could not be loaded." />
        <Card><div className="notice notice-error">Please refresh the page to try again.</div></Card>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Manage"
        title="Cards"
        subtitle="Freeze your card instantly, set spending limits and control how it can be used."
        actions={
          <Badge tone={card.frozen ? 'warning' : 'success'} dot>
            {card.frozen ? 'Frozen' : 'Active'}
          </Badge>
        }
      />

      <div className="grid grid-form">
        <Card className="card-visual-card">
          <div className={`vcard vcard-lg ${card.frozen ? 'is-frozen' : ''}`}>
            <div className="vcard-top">
              <span className="vcard-brand">FRL BANK</span>
              <span className="vcard-chip" />
            </div>
            <div className="vcard-number">{card.maskedNumber}</div>
            <div className="vcard-bottom">
              <div>
                <span className="vcard-label">Card holder</span>
                <strong>{account?.name || 'Valued Customer'}</strong>
              </div>
              <div className="vcard-expiry">
                <span className="vcard-label">Expires</span>
                <strong>{card.expiry}</strong>
              </div>
            </div>
            <span className="vcard-network">VISA</span>
            {card.frozen && (
              <div className="vcard-frozen-overlay">
                <Snowflake size={26} />
                <strong>Card frozen</strong>
                <span>Payments are blocked</span>
              </div>
            )}
          </div>

          <div className="card-visual-actions">
            <Button
              variant={card.frozen ? 'primary' : 'danger'}
              icon={Snowflake}
              loading={busy === 'status'}
              onClick={toggleFreeze}
            >
              {card.frozen ? 'Unfreeze card' : 'Freeze card'}
            </Button>
            <Button as={Link} to="/support" variant="outline" icon={ShieldCheck}>Report a problem</Button>
          </div>
          <p className="muted-note card-visual-note">
            <Lock size={13} /> Freezing is instant and does not affect deposits into your account.
          </p>
        </Card>

        <div className="stack">
          <Card>
            <CardHeader
              title="Spending limits"
              subtitle="Control how much can leave your account each day and month."
              icon={SlidersHorizontal}
            />
            <form className="form" onSubmit={saveLimits}>
              <div className="grid grid-2">
                <Field label="Daily limit (TK)" htmlFor="dailyLimit">
                  <Input
                    id="dailyLimit"
                    inputMode="numeric"
                    value={limits.dailyLimit}
                    onChange={(event) => setLimits((current) => ({ ...current, dailyLimit: event.target.value.replace(/\D/g, '') }))}
                    required
                  />
                </Field>
                <Field label="Monthly limit (TK)" htmlFor="monthlyLimit">
                  <Input
                    id="monthlyLimit"
                    inputMode="numeric"
                    value={limits.monthlyLimit}
                    onChange={(event) => setLimits((current) => ({ ...current, monthlyLimit: event.target.value.replace(/\D/g, '') }))}
                    required
                  />
                </Field>
              </div>
              <div className="limit-preview">
                <div>
                  <span>Daily</span>
                  <strong>{money(limits.dailyLimit || 0)}</strong>
                </div>
                <div>
                  <span>Monthly</span>
                  <strong>{money(limits.monthlyLimit || 0)}</strong>
                </div>
              </div>
              <Button type="submit" icon={SlidersHorizontal} loading={busy === 'limits'} className="btn-block">
                Save limits
              </Button>
            </form>
          </Card>

          <Card>
            <CardHeader
              title="Card controls"
              subtitle="Choose which payment channels are allowed."
              icon={CreditCard}
            />
            <div className="toggle-group">
              <Toggle
                checked={channels.contactless}
                onChange={(value) => updateChannel('contactless', value)}
                label="Contactless payments"
                description="Tap to pay at supported terminals."
                disabled={busy === 'contactless'}
              />
              <Toggle
                checked={channels.onlinePayments}
                onChange={(value) => updateChannel('onlinePayments', value)}
                label="Online payments"
                description="Use the card for e-commerce checkouts."
                disabled={busy === 'onlinePayments'}
              />
            </div>
            <div className="channel-hints">
              <span><Wifi size={14} /> Contactless {channels.contactless ? 'on' : 'off'}</span>
              <span><Smartphone size={14} /> Online {channels.onlinePayments ? 'on' : 'off'}</span>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
