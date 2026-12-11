import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Monitor,
  Moon,
  Palette,
  Save,
  ShieldCheck,
  Smartphone,
  Sun,
  User,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useTheme } from '../theme.jsx';
import { useToast } from '../components/Toast.jsx';
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  PageHeader,
  Skeleton,
  Tabs,
  Toggle,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { maskCard, money, prettyDateTime, titleCase } from '../utils.js';

export default function Settings() {
  const { account, updateToken } = useAuth();
  const { theme, setTheme } = useTheme();
  const toast = useToast();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(searchParams.get('tab') || 'profile');

  const [profile, setProfile] = useState(null);
  const [profileForm, setProfileForm] = useState(null);
  const [preferences, setPreferences] = useState(null);
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPreferences, setSavingPreferences] = useState(false);
  const [savingPin, setSavingPin] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [showPin, setShowPin] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      api('/profile'),
      api('/preferences'),
      api('/security/events'),
    ])
      .then(([profileData, preferencesData, eventsData]) => {
        if (!active) return;
        setProfile(profileData.profile);
        setProfileForm({
          email: profileData.profile.email || '',
          phone: profileData.profile.phone || '',
          address: profileData.profile.address || '',
          city: profileData.profile.city || '',
          pincode: profileData.profile.pincode || '',
          state: profileData.profile.state || '',
        });
        setPreferences(preferencesData.preferences);
        setEvents(eventsData.events || []);
      })
      .catch((error) => {
        if (active) toast.error('Could not load settings', error.message);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [toast]);

  function updateProfile(key, value) {
    setProfileForm((current) => ({ ...current, [key]: value }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    setSavingProfile(true);
    try {
      const data = await api('/profile', { method: 'PATCH', body: JSON.stringify(profileForm) });
      setProfile(data.profile);
      setProfileForm({
        email: data.profile.email || '',
        phone: data.profile.phone || '',
        address: data.profile.address || '',
        city: data.profile.city || '',
        pincode: data.profile.pincode || '',
        state: data.profile.state || '',
      });
      toast.success('Profile updated', 'Your contact details are now up to date.');
    } catch (error) {
      toast.error('Could not update profile', error.message);
    } finally {
      setSavingProfile(false);
    }
  }

  async function savePreferences(event) {
    event?.preventDefault();
    if (!preferences) return;
    setSavingPreferences(true);
    try {
      const data = await api('/preferences', {
        method: 'PATCH',
        body: JSON.stringify({ ...preferences, theme }),
      });
      setPreferences(data.preferences);
      toast.success('Preferences saved');
    } catch (error) {
      toast.error('Could not save preferences', error.message);
    } finally {
      setSavingPreferences(false);
    }
  }

  function updatePreference(key, value) {
    setPreferences((current) => ({ ...current, [key]: value }));
  }

  async function changePin(event) {
    event.preventDefault();
    if (!/^\d{4}$/.test(newPin)) {
      toast.error('Invalid PIN', 'Your new PIN must be exactly 4 digits.');
      return;
    }
    if (newPin !== confirmPin) {
      toast.error('PINs do not match', 'Re-enter the same 4-digit PIN.');
      return;
    }
    setSavingPin(true);
    try {
      const data = await api('/pin', { method: 'POST', body: JSON.stringify({ newPin }) });
      updateToken(data.token);
      setNewPin('');
      setConfirmPin('');
      toast.success('PIN changed', 'Use your new PIN the next time you sign in.');
    } catch (error) {
      toast.error('Could not change PIN', error.message);
    } finally {
      setSavingPin(false);
    }
  }

  const tabs = [
    { value: 'profile', label: 'Profile', icon: User },
    { value: 'security', label: 'Security', icon: ShieldCheck },
    { value: 'preferences', label: 'Preferences', icon: Palette },
  ];

  return (
    <div className="page">
      <PageHeader
        eyebrow="Account"
        title="Settings"
        subtitle="Manage your profile, security and notification preferences."
      />

      <Tabs value={tab} onChange={setTab} tabs={tabs} />

      {loading ? (
        <div className="grid grid-form">
          <Skeleton className="skeleton-card" />
          <Skeleton className="skeleton-card" />
        </div>
      ) : (
        <>
          {tab === 'profile' && profileForm && (
            <div className="grid grid-form">
              <Card>
                <CardHeader
                  title="Contact details"
                  subtitle="Keep your contact information current."
                  icon={User}
                />
                <form className="form" onSubmit={saveProfile}>
                  <div className="grid grid-2">
                    <Field label="Email address" htmlFor="profileEmail" required>
                      <Input
                        id="profileEmail"
                        type="email"
                        value={profileForm.email}
                        onChange={(event) => updateProfile('email', event.target.value)}
                        required
                      />
                    </Field>
                    <Field label="Phone number" htmlFor="profilePhone" required>
                      <Input
                        id="profilePhone"
                        value={profileForm.phone}
                        onChange={(event) => updateProfile('phone', event.target.value)}
                        required
                      />
                    </Field>
                  </div>
                  <Field label="Address" htmlFor="profileAddress">
                    <Input
                      id="profileAddress"
                      value={profileForm.address}
                      onChange={(event) => updateProfile('address', event.target.value)}
                      maxLength={60}
                    />
                  </Field>
                  <div className="grid grid-3">
                    <Field label="City" htmlFor="profileCity">
                      <Input
                        id="profileCity"
                        value={profileForm.city}
                        onChange={(event) => updateProfile('city', event.target.value)}
                        maxLength={30}
                      />
                    </Field>
                    <Field label="Post code" htmlFor="profilePincode">
                      <Input
                        id="profilePincode"
                        value={profileForm.pincode}
                        onChange={(event) => updateProfile('pincode', event.target.value)}
                        maxLength={30}
                      />
                    </Field>
                    <Field label="State" htmlFor="profileState">
                      <Input
                        id="profileState"
                        value={profileForm.state}
                        onChange={(event) => updateProfile('state', event.target.value)}
                        maxLength={50}
                      />
                    </Field>
                  </div>
                  <Button type="submit" icon={Save} loading={savingProfile}>Save changes</Button>
                </form>
              </Card>

              <div className="stack">
                <Card className="profile-card">
                  <Avatar name={profile?.name} size="lg" />
                  <h2>{profile?.name || 'Valued Customer'}</h2>
                  <p>{profile?.email || 'No email on file'}</p>
                  <Badge tone="success" dot>{profile?.accountType}</Badge>
                  <dl className="detail-list">
                    <div><dt>Card number</dt><dd className="mono">{profile?.maskedCard}</dd></div>
                    <div><dt>Application no</dt><dd className="mono">{profile?.fromNo || '—'}</dd></div>
                    <div><dt>Date of birth</dt><dd>{profile?.dob || '—'}</dd></div>
                    <div><dt>NID</dt><dd>{profile?.nid || '—'}</dd></div>
                    <div><dt>Occupation</dt><dd>{titleCase(profile?.occupation) || '—'}</dd></div>
                    <div><dt>Phone</dt><dd>{profile?.phone || '—'}</dd></div>
                  </dl>
                </Card>
                <Card className="info-card">
                  <span className="info-icon"><ShieldCheck size={18} /></span>
                  <div>
                    <strong>Your data is protected</strong>
                    <p>We only use your contact details for account alerts and security notices.</p>
                  </div>
                </Card>
              </div>
            </div>
          )}

          {tab === 'security' && (
            <div className="grid grid-form">
              <div className="stack">
                <Card>
                  <CardHeader
                    title="Change PIN"
                    subtitle="Choose a new 4-digit PIN for card and app access."
                    icon={KeyRound}
                  />
                  <form className="form" onSubmit={changePin}>
                    <div className="grid grid-2">
                      <Field label="New PIN" htmlFor="newPin" hint="Exactly 4 digits." required>
                        <div className="input-with-button">
                          <Input
                            id="newPin"
                            type={showPin ? 'text' : 'password'}
                            inputMode="numeric"
                            maxLength={4}
                            value={newPin}
                            onChange={(event) => setNewPin(event.target.value.replace(/\D/g, ''))}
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
                      <Field label="Confirm new PIN" htmlFor="confirmPin" required>
                        <Input
                          id="confirmPin"
                          type={showPin ? 'text' : 'password'}
                          inputMode="numeric"
                          maxLength={4}
                          value={confirmPin}
                          onChange={(event) => setConfirmPin(event.target.value.replace(/\D/g, ''))}
                          required
                        />
                      </Field>
                    </div>
                    <div className="notice notice-info">
                      <strong>Keep it secret</strong>
                      <span>Never share your PIN. FRL Bank will never ask for it by phone or email.</span>
                    </div>
                    <Button type="submit" icon={Lock} loading={savingPin}>Update PIN</Button>
                  </form>
                </Card>

                <Card>
                  <CardHeader
                    title="Recent sign-ins"
                    subtitle="Review activity on your account."
                    icon={ShieldCheck}
                    action={<Badge tone="neutral">{events.length}</Badge>}
                  />
                  {events.length ? (
                    <ul className="event-list">
                      {events.map((event) => (
                        <li key={event.id}>
                          <span className={`event-icon ${event.success ? 'is-success' : 'is-failure'}`}>
                            {event.success ? <CheckCircle2 size={16} /> : <XCircle size={16} />}
                          </span>
                          <div className="event-copy">
                            <strong>{event.success ? 'Successful sign-in' : 'Failed sign-in attempt'}</strong>
                            <span>{event.ip || 'Unknown IP'} · {event.userAgent ? event.userAgent.slice(0, 42) : 'Unknown device'}</span>
                          </div>
                          <span className="event-date">{prettyDateTime(event.createdAt)}</span>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted-note">No sign-in history yet.</p>
                  )}
                </Card>
              </div>

              <div className="stack">
                <Card className="info-card">
                  <span className="info-icon"><Smartphone size={18} /></span>
                  <div>
                    <strong>Session security</strong>
                    <p>Changing your PIN immediately signs out every other device using the old PIN.</p>
                  </div>
                </Card>
                <Card className="info-card">
                  <span className="info-icon"><Monitor size={18} /></span>
                  <div>
                    <strong>Current session</strong>
                    <p>You are signed in as {account?.name || 'a customer'} on this device.</p>
                    <p className="mono">{maskCard(account?.cardNum)}</p>
                  </div>
                </Card>
                <Card className="info-card">
                  <span className="info-icon"><AlertTriangle size={18} /></span>
                  <div>
                    <strong>See something unusual?</strong>
                    <p>Freeze your card right away and contact our support team.</p>
                    <a href="/support" className="text-link">Contact support</a>
                  </div>
                </Card>
              </div>
            </div>
          )}

          {tab === 'preferences' && preferences && (
            <div className="grid grid-form">
              <div className="stack">
                <Card>
                  <CardHeader
                    title="Appearance"
                    subtitle="Choose how FRL Bank looks on this device."
                    icon={Palette}
                  />
                  <div className="theme-choice">
                    <button
                      type="button"
                      className={`theme-option${theme === 'dark' ? ' is-active' : ''}`}
                      onClick={() => {
                        setTheme('dark');
                        updatePreference('theme', 'dark');
                      }}
                    >
                      <Moon size={20} />
                      <strong>Dark</strong>
                      <span>Low-light friendly</span>
                    </button>
                    <button
                      type="button"
                      className={`theme-option${theme === 'light' ? ' is-active' : ''}`}
                      onClick={() => {
                        setTheme('light');
                        updatePreference('theme', 'light');
                      }}
                    >
                      <Sun size={20} />
                      <strong>Light</strong>
                      <span>Bright and clean</span>
                    </button>
                  </div>
                </Card>

                <Card>
                  <CardHeader
                    title="Alerts"
                    subtitle="Choose which updates you receive."
                    icon={Bell}
                  />
                  <div className="toggle-group">
                    <Toggle
                      checked={preferences.emailAlerts}
                      onChange={(value) => updatePreference('emailAlerts', value)}
                      label="Email alerts"
                      description="Receive receipts and security notices by email."
                    />
                    <Toggle
                      checked={preferences.pushAlerts}
                      onChange={(value) => updatePreference('pushAlerts', value)}
                      label="In-app notifications"
                      description="Show transaction and security notifications in the app."
                    />
                    <Toggle
                      checked={preferences.lowBalanceAlert}
                      onChange={(value) => updatePreference('lowBalanceAlert', value)}
                      label="Low balance alert"
                      description="Warn me when my balance drops below the threshold."
                    />
                  </div>
                  <Field
                    label="Low balance threshold (TK)"
                    htmlFor="threshold"
                    hint="You will be alerted when your balance drops below this amount."
                  >
                    <Input
                      id="threshold"
                      inputMode="numeric"
                      value={preferences.lowBalanceThreshold}
                      onChange={(event) => updatePreference('lowBalanceThreshold', Number(event.target.value.replace(/\D/g, '') || 0))}
                    />
                  </Field>
                  <p className="muted-note">Threshold: {money(preferences.lowBalanceThreshold || 0)}</p>
                </Card>
              </div>

              <div className="stack">
                <Card className="info-card">
                  <span className="info-icon"><Bell size={18} /></span>
                  <div>
                    <strong>Stay in the loop</strong>
                    <p>Notifications keep you informed about transfers, bills and card activity.</p>
                  </div>
                </Card>
                <Card className="info-card">
                  <span className="info-icon"><ShieldCheck size={18} /></span>
                  <div>
                    <strong>Security alerts are always on</strong>
                    <p>Critical sign-in and PIN-change alerts cannot be disabled for your safety.</p>
                  </div>
                </Card>
                <Button icon={Save} size="lg" loading={savingPreferences} onClick={savePreferences}>
                  Save preferences
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
