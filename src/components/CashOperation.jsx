import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  CheckCircle2,
  Mail,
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
  Select,
  Textarea,
} from './UI.jsx';
import { api, deposit, sendBankingOtp, withdraw } from '../api.js';
import {
  isValidBdMobile,
  maskCard,
  maskEmail,
  money,
  normaliseMobile,
  prettyDateTime,
  PAYMENT_METHODS,
} from '../utils.js';

const CONFIG = {
  deposit: {
    eyebrow: 'Move money',
    title: 'Add money',
    subtitle: 'Top up your account balance instantly.',
    endpoint: '/deposit',
    purpose: 'DEPOSIT',
    icon: PlusCircle,
    tone: 'green',
    amounts: [500, 1000, 2000, 5000, 10000, 25000],
    button: 'Deposit money',
    otpButton: 'Verify & deposit',
    success: 'Deposit successful',
    summary: 'You are adding',
    manual: true,
    note: true,
    payment: true,
    walletPin: true,
    mobileLabel: 'Sender mobile number',
    mobileHint: 'The mobile wallet number that sent this deposit.',
    infoTitle: 'Two-step verification',
    infoCopy: 'A 6-digit code is e-mailed to you before the money is credited, and your wallet PIN is required.',
  },
  withdraw: {
    eyebrow: 'Move money',
    title: 'Cash withdrawal',
    subtitle: 'Withdraw cash from your account, up to TK 20,000 per transaction.',
    endpoint: '/withdraw',
    purpose: 'WITHDRAW',
    icon: Banknote,
    tone: 'rose',
    amounts: [500, 1000, 2000, 5000, 10000, 20000],
    button: 'Withdraw cash',
    otpButton: 'Verify & withdraw',
    success: 'Withdrawal successful',
    summary: 'You are withdrawing',
    manual: true,
    note: true,
    payment: true,
    walletPin: false,
    mobileLabel: 'Recipient mobile number',
    mobileHint: 'The mobile wallet number that should receive this withdrawal.',
    infoTitle: 'Code sent to your registered e-mail',
    infoCopy: 'A 6-digit verification code is e-mailed to the address registered on your account before cash is released.',
  },
  fastcash: {
    eyebrow: 'Move money',
    title: 'Fast cash',
    subtitle: 'Pick a preset amount and withdraw in one tap.',
    endpoint: '/fastcash',
    purpose: null,
    icon: Zap,
    tone: 'amber',
    amounts: [500, 1000, 2000, 5000, 10000, 20000],
    button: 'Fast cash',
    otpButton: 'Fast cash',
    success: 'Fast cash successful',
    summary: 'Selected amount',
    manual: false,
    note: false,
    payment: false,
    walletPin: false,
    infoTitle: 'One-tap withdrawal',
    infoCopy: 'Choose a preset amount below. The money is debited instantly and the receipt is saved to your statement.',
  },
};

function formatCountdown(total) {
  const seconds = Math.max(0, Number(total) || 0);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function readableError(error, fallback = 'Something went wrong. Please try again.') {
  const message = typeof error?.message === 'string' ? error.message.trim() : '';
  return message || fallback;
}

export default function CashOperation({ mode }) {
  const config = CONFIG[mode] || CONFIG.deposit;
  const { account } = useAuth();
  const toast = useToast();
  const Icon = config.icon;

  const [step, setStep] = useState('details');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(PAYMENT_METHODS[0]);
  const [mobileNumber, setMobileNumber] = useState('');
  const [otp, setOtp] = useState('');
  const [walletPin, setWalletPin] = useState('');
  const [otpInfo, setOtpInfo] = useState(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [balance, setBalance] = useState(null);

  useEffect(() => {
    api('/balance')
      .then((data) => setBalance(data.balance))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (step !== 'otp') return undefined;
    const timer = setInterval(() => {
      setSecondsLeft((current) => (current > 0 ? current - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [step]);

  function clearError(key) {
    setErrors((current) => {
      if (!current[key]) return current;
      const next = { ...current };
      delete next[key];
      return next;
    });
    setFormError('');
  }

  function validateDetails() {
    const next = {};
    const parsed = Number.parseInt(amount, 10);
    const max = mode === 'withdraw' ? 20000 : 1000000;

    if (!parsed || parsed <= 0) {
      next.amount = 'Enter an amount greater than zero.';
    } else if (parsed > max) {
      next.amount = `Maximum single ${mode === 'withdraw' ? 'withdrawal' : 'deposit'} is ${money(max)}.`;
    }

    const normalizedMobile = normaliseMobile(mobileNumber);
    if (config.payment) {
      if (!PAYMENT_METHODS.includes(paymentMethod)) {
        next.paymentMethod = 'Choose bKash, Nagad or Rocket.';
      }
      if (!normalizedMobile) {
        next.mobileNumber = `Enter the ${config.mobileLabel.toLowerCase()}.`;
      } else if (!isValidBdMobile(normalizedMobile)) {
        next.mobileNumber =
          'Enter a valid Bangladeshi mobile number (01XXXXXXXXX, 8801XXXXXXXXX or +8801XXXXXXXXX).';
      }
    }

    setErrors(next);
    if (Object.keys(next).length) {
      setFormError('Please fix the highlighted fields and try again.');
      return null;
    }

    return {
      parsed,
      payment: config.payment
        ? {
            paymentMethod,
            mobileNumber: normalizedMobile,
          }
        : null,
    };
  }

  async function requestOtp(details) {
    const payload = {
      purpose: config.purpose,
      amount: String(details.parsed),
      ...(details.payment
        ? {
            paymentMethod: details.payment.paymentMethod,
            mobileNumber: details.payment.mobileNumber,
          }
        : {}),
    };

    setSendingOtp(true);
    setFormError('');
    try {
      const data = await sendBankingOtp(payload);
      setOtpInfo(data);
      setOtp('');
      setSecondsLeft(data.expiresInSeconds || 300);
      setStep('otp');
      setErrors({});
      if (data.devOtp) {
        toast.info(
          'Development code ready',
          `E-mail delivery is unavailable right now. Use code ${data.devOtp}.`
        );
      } else {
        toast.success(
          'Verification code sent',
          `Check ${data.maskedEmail || 'your e-mail'} for the 6-digit code.`
        );
      }
    } catch (error) {
      const message = readableError(
        error,
        'Could not send the verification code. Please try again.'
      );
      setFormError(message);
      toast.error('Could not send the code', message);
    } finally {
      setSendingOtp(false);
    }
  }

  function handleDetailsSubmit(event) {
    event.preventDefault();
    const details = validateDetails();
    if (!details) return;
    requestOtp(details);
  }

  async function handleResend() {
    const details = validateDetails();
    if (!details) return;
    await requestOtp(details);
  }

  function resetFlow() {
    setStep('details');
    setAmount('');
    setNote('');
    setPaymentMethod(PAYMENT_METHODS[0]);
    setMobileNumber('');
    setOtp('');
    setWalletPin('');
    setOtpInfo(null);
    setSecondsLeft(0);
    setErrors({});
    setFormError('');
  }

  async function handleOtpSubmit(event) {
    event.preventDefault();
    const next = {};

    if (!/^\d{6}$/.test(otp.trim())) {
      next.otp = 'Enter the 6-digit verification code.';
    }
    if (config.walletPin && !/^\d{4,6}$/.test(walletPin.trim())) {
      next.walletPin = 'Enter your 4 to 6 digit wallet PIN or password.';
    }

    setErrors(next);
    if (Object.keys(next).length) {
      setFormError('Please fix the highlighted fields and try again.');
      return;
    }

    const details = validateDetails();
    if (!details) {
      setStep('details');
      return;
    }

    setBusy(true);
    setFormError('');
    try {
      const payload = {
        amount: String(details.parsed),
        note: note.trim() || undefined,
        ...(details.payment
          ? {
              paymentMethod: details.payment.paymentMethod,
              mobileNumber: details.payment.mobileNumber,
            }
          : {}),
        otp: otp.trim(),
        ...(config.walletPin ? { wallet_pin: walletPin.trim() } : {}),
      };
      const data =
        config.purpose === 'WITHDRAW'
          ? await withdraw(payload)
          : config.purpose === 'DEPOSIT'
            ? await deposit(payload)
            : await api(config.endpoint, { method: 'POST', body: JSON.stringify(payload) });
      setResult(data);
      setBalance(data.balance);
      resetFlow();
      toast.success(config.success, `${money(data.amount || details.parsed)} processed successfully.`);
    } catch (error) {
      const message = readableError(
        error,
        'The transaction could not be completed. Please try again.'
      );
      setFormError(message);
      if (/code|otp/i.test(message)) {
        setErrors((current) => ({ ...current, otp: message }));
      }
      toast.error('Transaction failed', message);
    } finally {
      setBusy(false);
    }
  }

  async function performFastCash(value) {
    const parsed = Number.parseInt(value, 10);
    if (!parsed || parsed <= 0) {
      toast.error('Enter an amount', 'The amount must be greater than zero.');
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const data = await api(config.endpoint, {
        method: 'POST',
        body: JSON.stringify({ amount: String(parsed) }),
      });
      setResult(data);
      setBalance(data.balance);
      toast.success(config.success, `${money(data.amount || parsed)} processed successfully.`);
    } catch (error) {
      toast.error(
        'Transaction failed',
        readableError(error, 'The transaction could not be completed. Please try again.')
      );
    } finally {
      setBusy(false);
    }
  }

  const formattedAmount = amount || result?.amount || 0;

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
            title={
              mode === 'fastcash'
                ? 'Choose an amount'
                : step === 'otp'
                  ? "Verify it's you"
                  : 'Transaction details'
            }
            subtitle={
              mode === 'fastcash'
                ? 'Your withdrawal is processed immediately.'
                : step === 'otp'
                  ? 'Enter the code we e-mailed you along with your wallet PIN.'
                  : 'Enter the amount and payment details, then request a verification code.'
            }
            icon={step === 'otp' ? ShieldCheck : Icon}
          />

          {mode === 'fastcash' ? (
            <div className="fastcash-grid">
              {config.amounts.map((value) => (
                <button
                  key={value}
                  type="button"
                  className="fastcash-btn"
                  disabled={busy}
                  onClick={() => performFastCash(value)}
                >
                  <Zap size={16} />
                  {money(value)}
                </button>
              ))}
            </div>
          ) : step === 'otp' ? (
            <form className="form" onSubmit={handleOtpSubmit}>
              <div className="otp-summary">
                <div>
                  <span>Amount</span>
                  <strong>{money(Number.parseInt(amount, 10) || 0)}</strong>
                </div>
                {config.payment && (
                  <>
                    <div>
                      <span>Method</span>
                      <strong>{paymentMethod}</strong>
                    </div>
                    <div>
                      <span>Mobile</span>
                      <strong>{normaliseMobile(mobileNumber) || '—'}</strong>
                    </div>
                  </>
                )}
                <div>
                  <span>Code sent to</span>
                  <strong>
                    {otpInfo?.maskedEmail ||
                      maskEmail(account?.email) ||
                      'your registered e-mail'}
                  </strong>
                </div>
              </div>

              <div className="notice notice-info">
                <strong>Registered e-mail</strong>
                The verification code was sent to the e-mail address registered on your account.
              </div>

              <Field
                label="6-digit verification code"
                htmlFor={`${mode}-otp`}
                required
                error={errors.otp}
                hint={secondsLeft > 0 ? undefined : 'This code has expired. Request a new one.'}
              >
                <Input
                  id={`${mode}-otp`}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  placeholder="••••••"
                  maxLength={6}
                  value={otp}
                  onChange={(event) => {
                    setOtp(event.target.value.replace(/\D/g, '').slice(0, 6));
                    clearError('otp');
                  }}
                  autoFocus
                  required
                />
              </Field>

              <div className="otp-meta">
                <span className={secondsLeft > 0 ? 'otp-countdown' : 'otp-countdown is-expired'}>
                  {secondsLeft > 0 ? `Expires in ${formatCountdown(secondsLeft)}` : 'Code expired'}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleResend}
                  loading={sendingOtp}
                  disabled={busy}
                >
                  Resend OTP
                </Button>
              </div>

              {config.walletPin && (
                <Field
                  label="Wallet PIN / password"
                  htmlFor={`${mode}-wallet-pin`}
                  required
                  hint="Your 4 to 6 digit mobile-wallet PIN. It is never stored."
                  error={errors.walletPin}
                >
                  <Input
                    id={`${mode}-wallet-pin`}
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="••••"
                    maxLength={6}
                    value={walletPin}
                    onChange={(event) => {
                      setWalletPin(event.target.value.replace(/\D/g, '').slice(0, 6));
                      clearError('walletPin');
                    }}
                    required
                  />
                </Field>
              )}

              {otpInfo?.devOtp && (
                <div className="notice notice-info">
                  <strong>Test mode</strong>
                  E-mail delivery is unavailable right now. Use code{' '}
                  <span className="mono">{otpInfo.devOtp}</span>.
                </div>
              )}

              {formError && (
                <div className="notice notice-error" role="alert">
                  <strong>Please check the transaction</strong>
                  {formError}
                </div>
              )}

              <div className="form-actions">
                <Button
                  type="button"
                  variant="ghost"
                  icon={ArrowLeft}
                  onClick={() => {
                    setStep('details');
                    setErrors({});
                    setFormError('');
                  }}
                  disabled={busy}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  size="lg"
                  iconRight={ArrowRight}
                  loading={busy}
                  className="btn-block"
                >
                  {config.otpButton}
                </Button>
              </div>
            </form>
          ) : (
            <form className="form" onSubmit={handleDetailsSubmit}>
              <Field
                label="Amount (TK)"
                htmlFor={`${mode}-amount`}
                required
                error={errors.amount}
              >
                <div className="amount-input">
                  <span className="amount-prefix">TK</span>
                  <Input
                    id={`${mode}-amount`}
                    inputMode="numeric"
                    placeholder="0"
                    value={amount}
                    onChange={(event) => {
                      setAmount(event.target.value.replace(/\D/g, ''));
                      clearError('amount');
                    }}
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
                    onClick={() => {
                      setAmount(String(value));
                      clearError('amount');
                    }}
                  >
                    {money(value)}
                  </button>
                ))}
              </div>

              {config.payment && (
                <>
                  <Field
                    label="Payment method"
                    htmlFor={`${mode}-payment-method`}
                    required
                    error={errors.paymentMethod}
                  >
                    <Select
                      id={`${mode}-payment-method`}
                      value={paymentMethod}
                      onChange={(event) => {
                        setPaymentMethod(event.target.value);
                        clearError('paymentMethod');
                      }}
                      required
                    >
                      {PAYMENT_METHODS.map((method) => (
                        <option key={method} value={method}>{method}</option>
                      ))}
                    </Select>
                  </Field>

                  <Field
                    label={config.mobileLabel}
                    htmlFor={`${mode}-mobile`}
                    required
                    hint={config.mobileHint}
                    error={errors.mobileNumber}
                  >
                    <Input
                      id={`${mode}-mobile`}
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel"
                      placeholder="01XXXXXXXXX"
                      maxLength={20}
                      value={mobileNumber}
                      onChange={(event) => {
                        setMobileNumber(event.target.value);
                        clearError('mobileNumber');
                      }}
                      required
                    />
                  </Field>
                </>
              )}

              <div className="notice notice-info">
                <strong>Verification e-mail</strong>
                A 6-digit code will be sent to the e-mail address registered on your account
                {maskEmail(account?.email) ? ` (${maskEmail(account?.email)})` : ''}.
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

              {formError && (
                <div className="notice notice-error" role="alert">
                  <strong>Please check the transaction</strong>
                  {formError}
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                icon={Mail}
                iconRight={ArrowRight}
                loading={sendingOtp}
                className="btn-block"
              >
                Send OTP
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
                {result.paymentMethod && (
                  <p>
                    {result.paymentMethod} · {result.mobileNumber}
                    {result.transactionId ? ` · Trx ID ${result.transactionId}` : ''}
                  </p>
                )}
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
              <div><span>{config.summary}</span><strong>{money(formattedAmount)}</strong></div>
              <div><span>Account</span><strong>{maskCard(account?.cardNum)}</strong></div>
              {config.payment && (
                <>
                  <div><span>Method</span><strong>{result?.paymentMethod || paymentMethod}</strong></div>
                  <div>
                    <span>Mobile</span>
                    <strong>{result?.mobileNumber || normaliseMobile(mobileNumber) || '—'}</strong>
                  </div>
                </>
              )}
              {step === 'otp' && (
                <div>
                  <span>Verification</span>
                  <strong>{secondsLeft > 0 ? formatCountdown(secondsLeft) : 'Expired'}</strong>
                </div>
              )}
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
