import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CreditCard,
  Eye,
  EyeOff,
  Lock,
  PieChart,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import { Button, Field, Input } from '../components/UI.jsx';
import { cx, formatCardInput } from '../utils.js';

const FEATURES = [
  { icon: Zap, title: 'Instant transfers', copy: 'Send money to any FRL account in seconds.' },
  { icon: PieChart, title: 'Smart insights', copy: 'See where your money goes with live analytics.' },
  { icon: ShieldCheck, title: 'Card controls', copy: 'Freeze your card and set limits instantly.' },
];

export default function Login() {
  const { account, login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [cardNum, setCardNum] = useState('');
  const [pin, setPin] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (account) return <Navigate to="/dashboard" replace />;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await login(cardNum.trim(), pin.trim());
      toast.success('Welcome back', `Signed in as ${data.account?.name || 'your account'}.`);
      navigate('/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function fillDemo() {
    setCardNum('1409962997389380');
    setPin('6');
    setError('');
    toast.info('Demo details filled', 'Press “Sign in securely” to continue.');
  }

  return (
    <div className="auth-layout">
      <aside className="auth-aside">
        <Link to="/" className="brand auth-brand">
          <span className="brand-mark">
            <img src="/icon/bank.png" alt="" />
          </span>
          <span className="brand-text">
            <strong>FRL Bank</strong>
            <small>Digital banking</small>
          </span>
        </Link>

        <div className="auth-aside-copy">
          <p className="eyebrow"><Sparkles size={14} /> Welcome back</p>
          <h1>Banking that moves at the speed of your life.</h1>
          <p className="auth-lead">
            One secure place to move money, pay bills, track spending and stay in control of
            every taka.
          </p>

          <ul className="auth-features">
            {FEATURES.map((feature) => {
              const Icon = feature.icon;
              return (
                <li key={feature.title}>
                  <span className="auth-feature-icon"><Icon size={17} /></span>
                  <div>
                    <strong>{feature.title}</strong>
                    <span>{feature.copy}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="auth-card-preview" aria-hidden="true">
          <div className="vcard vcard-mini">
            <div className="vcard-top">
              <span className="vcard-brand">FRL BANK</span>
              <span className="vcard-chip" />
            </div>
            <div className="vcard-number">1409 •••• •••• 9380</div>
            <div className="vcard-bottom">
              <div>
                <span className="vcard-label">Card holder</span>
                <strong>Valued Customer</strong>
              </div>
              <div className="vcard-expiry">
                <span className="vcard-label">Expires</span>
                <strong>09/30</strong>
              </div>
            </div>
          </div>
        </div>

        <p className="auth-aside-foot">
          <ShieldCheck size={14} /> Protected by 256-bit encryption and real-time monitoring.
        </p>
      </aside>

      <main className="auth-main">
        <div className="auth-form-card">
          <div className="auth-form-head">
            <span className="auth-form-icon"><Lock size={20} /></span>
            <h2>Sign in to your account</h2>
            <p>Enter the card number and PIN generated during signup.</p>
          </div>

          <form onSubmit={handleSubmit} className="auth-form">
            <Field label="Card number" htmlFor="cardNum" required>
              <div className="input-with-icon">
                <CreditCard size={18} />
                <Input
                  id="cardNum"
                  inputMode="numeric"
                  autoComplete="username"
                  maxLength={19}
                  placeholder="1409 9630 0000 0000"
                  value={formatCardInput(cardNum)}
                  onChange={(event) => setCardNum(event.target.value.replace(/\D/g, '').slice(0, 16))}
                  required
                />
              </div>
            </Field>

            <Field label="PIN" htmlFor="pin" required>
              <div className="input-with-icon">
                <Lock size={18} />
                <Input
                  id="pin"
                  type={showPin ? 'text' : 'password'}
                  inputMode="numeric"
                  autoComplete="current-password"
                  maxLength={8}
                  placeholder="••••"
                  value={pin}
                  onChange={(event) => setPin(event.target.value.replace(/\D/g, ''))}
                  required
                />
                <button
                  type="button"
                  className="input-adornment"
                  onClick={() => setShowPin((value) => !value)}
                  aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                >
                  {showPin ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </Field>

            {error && <div className="notice notice-error">{error}</div>}

            <Button type="submit" size="lg" loading={busy} iconRight={ArrowRight} className="btn-block">
              {busy ? 'Signing in…' : 'Sign in securely'}
            </Button>
          </form>

          <button type="button" className="demo-pill" onClick={fillDemo}>
            <span className="demo-dot" />
            <span>
              <strong>Try the demo account</strong>
              <small>Card 1409962997389380 · PIN 6</small>
            </span>
            <ArrowRight size={15} />
          </button>

          <p className="switch-link">
            New to FRL Bank? <Link to="/signup">Open an account</Link>
          </p>

          <div className="auth-security-note">
            <ShieldCheck size={15} />
            <span>We never ask for your PIN by email, SMS or phone.</span>
          </div>
        </div>

        <p className="auth-foot">
          © {new Date().getFullYear()} FRL Bank · <a href="#privacy">Privacy</a> · <a href="#terms">Terms</a>
        </p>
      </main>
    </div>
  );
}
