import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  Bell,
  CalendarClock,
  CircleDollarSign,
  PlusCircle,
  ReceiptText,
  Send,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import { TransactionList } from '../components/Transactions.jsx';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Skeleton,
} from '../components/UI.jsx';
import { api } from '../api.js';
import {
  compactMoney,
  greeting,
  money,
  relativeTime,
  shortDate,
} from '../utils.js';

const CHART_COLORS = ['#34d399', '#22d3ee', '#818cf8', '#fbbf24', '#fb7185', '#a78bfa'];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((entry) => (
        <span key={entry.dataKey} style={{ color: entry.color }}>
          <span className="tooltip-dot" style={{ background: entry.color }} />
          {entry.name}: {money(entry.value)}
        </span>
      ))}
    </div>
  );
}

function Stat({ label, value, hint, icon: Icon, tone = 'teal' }) {
  return (
    <Card className="stat-card">
      <span className={`stat-icon stat-icon-${tone}`} aria-hidden="true">
        <Icon size={19} />
      </span>
      <div className="stat-body">
        <span className="stat-label">{label}</span>
        <strong className="stat-value">{value}</strong>
        {hint && <span className="stat-hint">{hint}</span>}
      </div>
    </Card>
  );
}

export default function Dashboard() {
  const { account } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api('/dashboard')
      .then((result) => {
        if (!active) return;
        setData(result);
        setError('');
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message);
        toast.error('Could not load your dashboard', err.message);
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [toast]);

  if (loading && !data) {
    return (
      <div className="page">
        <PageHeader
          eyebrow="Overview"
          title={`${greeting()}, ${account?.name?.split(' ')[0] || 'there'}`}
          subtitle="Loading your financial snapshot…"
        />
        <div className="hero-grid">
          <Skeleton className="skeleton-hero" />
          <Skeleton className="skeleton-hero" />
        </div>
        <div className="stats-grid">
          {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="skeleton-stat" />)}
        </div>
        <Skeleton className="skeleton-chart" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="page">
        <PageHeader eyebrow="Overview" title="Dashboard unavailable" subtitle={error} />
        <Card className="pad">
          <div className="notice notice-error">{error}</div>
          <Button className="mt-16" onClick={() => window.location.reload()}>Try again</Button>
        </Card>
      </div>
    );
  }

  const stats = data.stats;
  const savingsRate = stats.monthIncome > 0
    ? Math.round(((stats.monthIncome - stats.monthExpense) / stats.monthIncome) * 100)
    : 0;
  const hasSpending = data.spending?.length > 0;

  return (
    <div className="page">
      <PageHeader
        eyebrow={new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}
        title={`${greeting()}, ${account?.name?.split(' ')[0] || 'there'} 👋`}
        subtitle="Here is what is happening with your money today."
        actions={
          <>
            <Button as={Link} to="/transfer" icon={Send}>Send money</Button>
            <Button as={Link} to="/deposit" variant="outline" icon={PlusCircle}>Add money</Button>
          </>
        }
      />

      <section className="hero-grid">
        <Card className="balance-hero">
          <div className="balance-glow" aria-hidden="true" />
          <div className="balance-main">
            <span className="balance-label">Available balance</span>
            <h2 className="balance-amount">{money(data.balance)}</h2>
            <div className="balance-meta">
              <span className="balance-trend is-in">
                <ArrowDownLeft size={15} />
                In this month <strong>{money(stats.monthIncome)}</strong>
              </span>
              <span className="balance-trend is-out">
                <ArrowUpRight size={15} />
                Out this month <strong>{money(stats.monthExpense)}</strong>
              </span>
            </div>

            <div className="quick-actions">
              <Link to="/transfer" className="quick-action">
                <span><Send size={17} /></span> Transfer
              </Link>
              <Link to="/deposit" className="quick-action">
                <span><PlusCircle size={17} /></span> Deposit
              </Link>
              <Link to="/bills" className="quick-action">
                <span><ReceiptText size={17} /></span> Pay bill
              </Link>
              <Link to="/transactions" className="quick-action">
                <span><ArrowLeftRight size={17} /></span> Statement
              </Link>
            </div>
          </div>
        </Card>

        <Card className="card-preview-card">
          <div className={`vcard ${data.card?.frozen ? 'is-frozen' : ''}`}>
            <div className="vcard-top">
              <span className="vcard-brand">FRL BANK</span>
              <span className="vcard-chip" />
            </div>
            <div className="vcard-number">{data.card?.maskedNumber || '•••• •••• •••• ••••'}</div>
            <div className="vcard-bottom">
              <div>
                <span className="vcard-label">Card holder</span>
                <strong>{account?.name || 'Valued Customer'}</strong>
              </div>
              <div className="vcard-expiry">
                <span className="vcard-label">Expires</span>
                <strong>{data.card?.expiry || '—'}</strong>
              </div>
            </div>
            {data.card?.frozen && <span className="vcard-frozen">Frozen</span>}
          </div>
          <div className="card-preview-foot">
            <Badge tone={data.card?.frozen ? 'warning' : 'success'} dot>
              {data.card?.frozen ? 'Card frozen' : 'Card active'}
            </Badge>
            <Link to="/cards" className="text-link">
              Manage card <ArrowRight size={14} />
            </Link>
          </div>
        </Card>
      </section>

      <section className="stats-grid">
        <Stat
          label="Total money in"
          value={money(stats.income)}
          hint="All deposits and incoming transfers"
          icon={TrendingUp}
          tone="green"
        />
        <Stat
          label="Total money out"
          value={money(stats.expense)}
          hint="Withdrawals, bills and transfers"
          icon={TrendingDown}
          tone="rose"
        />
        <Stat
          label="Savings rate"
          value={`${Math.max(0, Math.min(100, savingsRate))}%`}
          hint="Share of this month's income kept"
          icon={Sparkles}
          tone="indigo"
        />
        <Stat
          label="Saved beneficiaries"
          value={data.beneficiaries ?? 0}
          hint={`${data.scheduled?.length || 0} upcoming scheduled transfer(s)`}
          icon={Users}
          tone="amber"
        />
      </section>

      <section className="grid grid-main">
        <Card className="span-2">
          <CardHeader
            title="Cash flow"
            subtitle="Income and spending over the last 6 months"
            icon={CircleDollarSign}
            action={<Badge tone="neutral">Last 6 months</Badge>}
          />
          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={data.monthly} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                <defs>
                  <linearGradient id="gradientIncome" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#34d399" stopOpacity={0.42} />
                    <stop offset="100%" stopColor="#34d399" stopOpacity={0.02} />
                  </linearGradient>
                  <linearGradient id="gradientExpense" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#fb7185" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#fb7185" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="4 6" vertical={false} className="chart-grid" />
                <XAxis dataKey="label" tickLine={false} axisLine={false} className="chart-axis" />
                <YAxis tickFormatter={compactMoney} tickLine={false} axisLine={false} width={74} className="chart-axis" />
                <Tooltip content={<ChartTooltip />} />
                <Area
                  type="monotone"
                  dataKey="income"
                  name="Income"
                  stroke="#34d399"
                  strokeWidth={2.4}
                  fill="url(#gradientIncome)"
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  name="Expense"
                  stroke="#fb7185"
                  strokeWidth={2.4}
                  fill="url(#gradientExpense)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="chart-legend">
            <span><i className="legend-dot" style={{ background: '#34d399' }} /> Income</span>
            <span><i className="legend-dot" style={{ background: '#fb7185' }} /> Expense</span>
          </div>
        </Card>

        <Card>
          <CardHeader
            title="Spending breakdown"
            subtitle="Where your money went"
            icon={Wallet}
          />
          {hasSpending ? (
            <>
              <div className="donut-wrap">
                <ResponsiveContainer width="100%" height={210}>
                  <PieChart>
                    <Pie
                      data={data.spending}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={58}
                      outerRadius={84}
                      paddingAngle={3}
                      strokeWidth={0}
                    >
                      {data.spending.map((entry, index) => (
                        <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => money(value)} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="donut-center">
                  <span>Total spent</span>
                  <strong>{compactMoney(stats.expense)}</strong>
                </div>
              </div>
              <ul className="legend-list">
                {data.spending.map((entry, index) => (
                  <li key={entry.name}>
                    <span className="legend-dot" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                    <span className="legend-name">{entry.name}</span>
                    <strong>{money(entry.value)}</strong>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <EmptyState
              icon={Wallet}
              title="No spending yet"
              description="Once you make a payment, the category breakdown will show here."
            />
          )}
        </Card>
      </section>

      <section className="grid grid-main">
        <Card className="span-2">
          <CardHeader
            title="Recent activity"
            subtitle="Your latest ledger entries"
            icon={ArrowLeftRight}
            action={<Link to="/transactions" className="text-link">View all <ArrowRight size={14} /></Link>}
          />
          <TransactionList items={data.recent} compact />
        </Card>

        <div className="stack">
          <Card>
            <CardHeader
              title="Upcoming transfers"
              subtitle="Scheduled for later"
              icon={CalendarClock}
              action={<Link to="/scheduled" className="text-link">Manage</Link>}
            />
            {data.scheduled?.length ? (
              <ul className="mini-list">
                {data.scheduled.map((item) => (
                  <li key={item.id}>
                    <span className="mini-avatar"><Send size={15} /></span>
                    <div>
                      <strong>{item.receiverName || 'Beneficiary'}</strong>
                      <span>{relativeTime(item.runAt)} · {money(item.amount)}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-note">No scheduled transfers. Plan one from the Scheduled page.</p>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Notifications"
              subtitle={data.notifications.unread ? `${data.notifications.unread} unread` : 'You are all caught up'}
              icon={Bell}
              action={<Link to="/notifications" className="text-link">View all</Link>}
            />
            {data.notifications.items.length ? (
              <ul className="mini-list">
                {data.notifications.items.slice(0, 3).map((item) => (
                  <li key={item.id}>
                    <span className={`notif-kind notif-kind-${item.kind}`} />
                    <div>
                      <strong>{item.title}</strong>
                      <span>{item.body}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted-note">No notifications right now.</p>
            )}
          </Card>

          <Card className="tip-card">
            <span className="tip-icon"><Sparkles size={18} /></span>
            <div>
              <strong>Security tip</strong>
              <p>Freeze your card the moment you notice anything unusual. It takes one tap.</p>
              <Link to="/cards" className="text-link">Open card controls <ArrowRight size={14} /></Link>
            </div>
          </Card>
        </div>
      </section>
    </div>
  );
}
