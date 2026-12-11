import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Copy,
  FileText,
  Landmark,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  Badge,
  Button,
  Field,
  Input,
  Select,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { cx } from '../utils.js';

const STEPS = [
  { label: 'Personal details', icon: UserRound },
  { label: 'Additional details', icon: FileText },
  { label: 'Account setup', icon: Landmark },
];

const initialPersonal = {
  name: '',
  fatherName: '',
  dob: '',
  gender: 'Male',
  email: '',
  maritalStatus: 'Unmarried',
  address: '',
  city: '',
  pincode: '',
  state: '',
};

const initialAdditional = {
  religion: 'Muslim',
  category: 'General',
  income: '<150000',
  education: 'SSC',
  occupation: 'Student',
  nid: '',
  phone: '',
  bangladeshi: 'Yes',
  existingAccount: 'No',
};

const SERVICES = ['ATM CARD', 'Internet Banking', 'Mobile Banking', "Email Alert's", 'Cheque Book', 'E-Statement'];
const ACCOUNT_TYPES = ['Saving account', 'Fixed Deposit', 'Current Account', 'Recurring Account'];
const GENDERS = ['Male', 'Female'];

export default function Signup() {
  const { account } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [formNo, setFormNo] = useState('');
  const [personal, setPersonal] = useState(initialPersonal);
  const [additional, setAdditional] = useState(initialAdditional);
  const [accountType, setAccountType] = useState('Saving account');
  const [facilities, setFacilities] = useState(['ATM CARD', 'E-Statement']);
  const [declared, setDeclared] = useState(true);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (account) return <Navigate to="/dashboard" replace />;

  const setField = (setter) => (event) => {
    const { name, value } = event.target;
    setter((current) => ({ ...current, [name]: value }));
  };

  function toggleService(service) {
    setFacilities((current) =>
      current.includes(service) ? current.filter((item) => item !== service) : [...current, service]
    );
  }

  async function submitPersonal(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api('/signup/personal', { method: 'POST', body: JSON.stringify(personal) });
      setFormNo(data.formNo);
      setStep(2);
      toast.success('Personal details saved', `Application number ${data.formNo}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitAdditional(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/signup/additional', { method: 'POST', body: JSON.stringify({ ...additional, formNo }) });
      setStep(3);
      toast.success('Details saved', 'Almost there — choose your account type.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submitAccount(event) {
    event.preventDefault();
    if (!declared) {
      setError('Please accept the declaration to continue.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const data = await api('/signup/account', {
        method: 'POST',
        body: JSON.stringify({ formNo, accountType, facilities }),
      });
      setResult(data);
      setStep(4);
      toast.success('Account created', 'Your card number and PIN are ready.');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyCredentials() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(`FRL Bank card number: ${result.cardNum}\nPIN: ${result.pin}`);
      toast.success('Credentials copied', 'Store them somewhere safe.');
    } catch {
      toast.error('Could not copy', 'Please copy the details manually.');
    }
  }

  return (
    <div className="signup-page">
      <header className="signup-header">
        <Link to="/" className="brand">
          <span className="brand-mark"><img src="/icon/bank.png" alt="" /></span>
          <span className="brand-text">
            <strong>FRL Bank</strong>
            <small>New account application</small>
          </span>
        </Link>
        <div className="signup-header-actions">
          {formNo && step < 4 && <Badge tone="info">Application {formNo}</Badge>}
          <Link to="/" className="text-link">Already a customer? <strong>Sign in</strong></Link>
        </div>
      </header>

      <div className="signup-shell">
        <aside className="signup-aside">
          <div className="signup-aside-inner">
            <p className="eyebrow"><Sparkles size={14} /> Join FRL Bank</p>
            <h1>Open your account in three simple steps.</h1>
            <p>No paperwork. No branch visit. Just a few details and your digital account is ready.</p>

            <ol className="signup-progress">
              {STEPS.map((item, index) => {
                const number = index + 1;
                const Icon = item.icon;
                const state = step > number || step === 4 ? 'is-done' : step === number ? 'is-active' : '';
                return (
                  <li key={item.label} className={state}>
                    <span className="signup-progress-icon">
                      {step > number || step === 4 ? <CheckCircle2 size={17} /> : <Icon size={17} />}
                    </span>
                    <div>
                      <strong>{item.label}</strong>
                      <span>
                        {number === 1 && 'Name, contact and address'}
                        {number === 2 && 'Identity and background'}
                        {number === 3 && 'Account type and services'}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>

            <div className="signup-trust">
              <ShieldCheck size={17} />
              <span>Your application is encrypted and reviewed securely.</span>
            </div>
          </div>
        </aside>

        <main className="signup-main">
          {step < 4 && (
            <div className="signup-card">
              <div className="signup-step-head">
                <Badge tone="info">Step {step} of 3</Badge>
                <span>Fields marked * are required</span>
              </div>

              {step === 1 && (
                <form className="form" onSubmit={submitPersonal}>
                  <h2>Personal details</h2>
                  <p className="muted-note">Tell us about yourself so we can set up your profile.</p>

                  <div className="grid grid-2">
                    <Field label="Full name" htmlFor="name" required>
                      <Input id="name" name="name" value={personal.name} onChange={setField(setPersonal)} required />
                    </Field>
                    <Field label="Father's name" htmlFor="fatherName" required>
                      <Input id="fatherName" name="fatherName" value={personal.fatherName} onChange={setField(setPersonal)} required />
                    </Field>
                    <Field label="Date of birth" htmlFor="dob">
                      <Input id="dob" type="date" name="dob" value={personal.dob} onChange={setField(setPersonal)} />
                    </Field>
                    <Field label="Email address" htmlFor="email" required>
                      <Input id="email" type="email" name="email" value={personal.email} onChange={setField(setPersonal)} required />
                    </Field>
                  </div>

                  <Field label="Present address" htmlFor="address" required>
                    <Input id="address" name="address" value={personal.address} onChange={setField(setPersonal)} required />
                  </Field>

                  <div className="grid grid-3">
                    <Field label="City" htmlFor="city">
                      <Input id="city" name="city" value={personal.city} onChange={setField(setPersonal)} />
                    </Field>
                    <Field label="Post code" htmlFor="pincode">
                      <Input id="pincode" name="pincode" value={personal.pincode} onChange={setField(setPersonal)} />
                    </Field>
                    <Field label="State" htmlFor="state">
                      <Input id="state" name="state" value={personal.state} onChange={setField(setPersonal)} />
                    </Field>
                  </div>

                  <div className="grid grid-2">
                    <Field label="Gender">
                      <div className="radio-pills">
                        {GENDERS.map((value) => (
                          <label key={value} className={cx('radio-pill', personal.gender === value && 'is-active')}>
                            <input
                              type="radio"
                              name="gender"
                              value={value}
                              checked={personal.gender === value}
                              onChange={setField(setPersonal)}
                            />
                            {value}
                          </label>
                        ))}
                      </div>
                    </Field>
                    <Field label="Marital status" htmlFor="maritalStatus">
                      <Select id="maritalStatus" name="maritalStatus" value={personal.maritalStatus} onChange={setField(setPersonal)}>
                        <option>Unmarried</option>
                        <option>Married</option>
                      </Select>
                    </Field>
                  </div>

                  {error && <div className="notice notice-error">{error}</div>}

                  <Button type="submit" size="lg" iconRight={ArrowRight} loading={busy} className="btn-block">
                    Continue to additional details
                  </Button>
                </form>
              )}

              {step === 2 && (
                <form className="form" onSubmit={submitAdditional}>
                  <h2>Additional details</h2>
                  <p className="muted-note">A few more details so we can complete your application.</p>

                  <div className="grid grid-2">
                    <Field label="Religion" htmlFor="religion">
                      <Select id="religion" name="religion" value={additional.religion} onChange={setField(setAdditional)}>
                        {['Muslim', 'Hindu', 'Sikh', 'Christian', 'Other'].map((value) => <option key={value}>{value}</option>)}
                      </Select>
                    </Field>
                    <Field label="Category" htmlFor="category">
                      <Select id="category" name="category" value={additional.category} onChange={setField(setAdditional)}>
                        {['General', 'OBC', 'BC', 'ST', 'Other'].map((value) => <option key={value}>{value}</option>)}
                      </Select>
                    </Field>
                    <Field label="Annual income" htmlFor="income">
                      <Select id="income" name="income" value={additional.income} onChange={setField(setAdditional)}>
                        {['<150000', '<250000', '500000', 'Upto 1000000'].map((value) => <option key={value}>{value}</option>)}
                      </Select>
                    </Field>
                    <Field label="Education" htmlFor="education">
                      <Select id="education" name="education" value={additional.education} onChange={setField(setAdditional)}>
                        {['JSC', 'SSC', 'HSC', 'B.SC/BA/B.COM', 'M.SC/MA/MBA', 'Others'].map((value) => <option key={value}>{value}</option>)}
                      </Select>
                    </Field>
                    <Field label="Occupation" htmlFor="occupation">
                      <Select id="occupation" name="occupation" value={additional.occupation} onChange={setField(setAdditional)}>
                        {['Job', 'Business', 'Student', 'Retired', 'Housewife', 'Other'].map((value) => <option key={value}>{value}</option>)}
                      </Select>
                    </Field>
                    <Field label="NID number" htmlFor="nid" required>
                      <Input id="nid" name="nid" value={additional.nid} onChange={setField(setAdditional)} required />
                    </Field>
                    <Field label="Phone number" htmlFor="phone" required>
                      <Input id="phone" name="phone" inputMode="tel" value={additional.phone} onChange={setField(setAdditional)} required />
                    </Field>
                  </div>

                  <div className="grid grid-2">
                    <Field label="Are you a Bangladeshi citizen?">
                      <div className="radio-pills">
                        {['Yes', 'No'].map((value) => (
                          <label key={value} className={cx('radio-pill', additional.bangladeshi === value && 'is-active')}>
                            <input type="radio" name="bangladeshi" value={value} checked={additional.bangladeshi === value} onChange={setField(setAdditional)} />
                            {value}
                          </label>
                        ))}
                      </div>
                    </Field>
                    <Field label="Existing account with FRL Bank?">
                      <div className="radio-pills">
                        {['Yes', 'No'].map((value) => (
                          <label key={value} className={cx('radio-pill', additional.existingAccount === value && 'is-active')}>
                            <input type="radio" name="existingAccount" value={value} checked={additional.existingAccount === value} onChange={setField(setAdditional)} />
                            {value}
                          </label>
                        ))}
                      </div>
                    </Field>
                  </div>

                  {error && <div className="notice notice-error">{error}</div>}

                  <div className="form-actions">
                    <Button type="button" variant="ghost" icon={ArrowLeft} onClick={() => setStep(1)}>Back</Button>
                    <Button type="submit" iconRight={ArrowRight} loading={busy}>Continue to account setup</Button>
                  </div>
                </form>
              )}

              {step === 3 && (
                <form className="form" onSubmit={submitAccount}>
                  <h2>Account setup</h2>
                  <p className="muted-note">Choose the account that fits you and select the services you need.</p>

                  <Field label="Account type">
                    <div className="option-grid">
                      {ACCOUNT_TYPES.map((type) => (
                        <label key={type} className={cx('option-card', accountType === type && 'is-active')}>
                          <input
                            type="radio"
                            name="accountType"
                            value={type}
                            checked={accountType === type}
                            onChange={() => setAccountType(type)}
                          />
                          <Landmark size={18} />
                          <strong>{type}</strong>
                        </label>
                      ))}
                    </div>
                  </Field>

                  <Field label="Services required">
                    <div className="option-grid option-grid-3">
                      {SERVICES.map((service) => (
                        <label key={service} className={cx('option-card option-card-sm', facilities.includes(service) && 'is-active')}>
                          <input
                            type="checkbox"
                            value={service}
                            checked={facilities.includes(service)}
                            onChange={() => toggleService(service)}
                          />
                          {service}
                        </label>
                      ))}
                    </div>
                  </Field>

                  <label className="checkbox-row">
                    <input type="checkbox" checked={declared} onChange={(event) => setDeclared(event.target.checked)} />
                    <span>
                      I declare that the details entered are correct to the best of my knowledge.
                      <small>I understand my account may be reviewed before activation.</small>
                    </span>
                  </label>

                  {error && <div className="notice notice-error">{error}</div>}

                  <div className="form-actions">
                    <Button type="button" variant="ghost" icon={ArrowLeft} onClick={() => setStep(2)}>Back</Button>
                    <Button type="submit" iconRight={ArrowRight} loading={busy}>Create my account</Button>
                  </div>
                </form>
              )}
            </div>
          )}

          {step === 4 && result && (
            <div className="signup-card success-card">
              <span className="success-orb success-orb-lg"><CheckCircle2 size={34} /></span>
              <Badge tone="success">Account created</Badge>
              <h2>Welcome to FRL Bank</h2>
              <p className="muted-note">
                Save these credentials carefully. You will need them every time you sign in.
              </p>

              <div className="credential-card">
                <div>
                  <span>Card number</span>
                  <strong>{result.cardNum}</strong>
                </div>
                <div>
                  <span>PIN</span>
                  <strong>{result.pin}</strong>
                </div>
                <div>
                  <span>Account type</span>
                  <strong>{result.accountType}</strong>
                </div>
              </div>

              <div className="notice notice-warning">
                <strong>Keep these details private</strong>
                <span>This is the only time the PIN will be shown. Store it somewhere safe.</span>
              </div>

              <div className="success-actions">
                <Button variant="outline" icon={Copy} onClick={copyCredentials}>Copy credentials</Button>
                <Button icon={ArrowRight} onClick={() => navigate('/')}>Continue to sign in</Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
