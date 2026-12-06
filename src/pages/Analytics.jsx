import { useEffect, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  PieChart as PieChartIcon,
  PiggyBank,
  ReceiptText,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useToast } from '../components/Toast.jsx';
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
import { compactMoney, maskCard, money, prettyDate } from '../utils.js';
import { transactionMeta } from '../components/Transactions.jsx';

const CHART_COLORS = ['#34d399', '#22d3ee', '#818cf8', '#fbbf24', '#fb7185', '#a78bfa', '#2dd4bf', '#f472b6'];

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tooltip">
      <strong>{label}</strong>
      {payload.map((entry) => (
        <span key={entry.dataKey || entry.name} style={{ color: entry.color }}>
          <span className="tooltip-dot" style={{ background: entry.color }} />
          {entry.name}: {money(entry.value)}
        </span>
      ))}
    </div>
  );
}

function MiniStat({ label, value, hint, icon: Icon, tone }) {
  return (
    <Card className="stat-card">
      <span className={`stat-icon stat-icon-${tone}`}><Icon size={19} /></span>
      <div className="stat-body">
        <span className="stat-label">{label}</span>
        <strong className="stat-value">{value}</strong>
        {hint && <span className="stat-hint">{hint}</span>}
      </div>
    </Card>
  );
}

export default function Analytics() {
  const toast = useToast();
  const [months, setMonths] = useState(6);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    api(`/analytics?months=${months}`, { signal: controller.signal })
      .then((result) => setData(result))
      .catch((error) => {
        if (error.name !== 'AbortError') toast.error('Could not load analytics', error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [months, toast]);

  const stats = data?.stats;
  const income = data?.thisMonth?.income || 0;
  const expense = data?.thisMonth?.expense || 0;
  const savingsRate = income > 0 ? Math.max(0, Math.round(((income - expense) / income) * 100)) : 0;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Insights"
        title="Analytics"
        subtitle="Understand your cash flow, spending habits and top payment destinations."
        actions={
          <div className="segmented" role="group" aria-label="Analysis period">
            {[3, 6, 12].map((value) => (
              <button
                key={value}
                type="button"
                className={`segmented-btn${months === value ? ' is-active' : ''}`}
                onClick={() => setMonths(value)}
              >
                {value}M
              </button>
            ))}
          </div>
        }
      />

      {loading && !data ? (
        <>
          <div className="stats-grid">
            {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="skeleton-stat" />)}
          </div>
          <Skeleton className="skeleton-chart" />
        </>
      ) : data ? (
        <>
          <section className="stats-grid">
            <MiniStat label="Income this month" value={money(income)} hint="Deposits and incoming transfers" icon={ArrowDownLeft} tone="green" />
            <MiniStat label="Spending this month" value={money(expense)} hint={data.thisMonth?.topCategory ? `Top: ${data.thisMonth.topCategory.name}` : 'No spending yet'} icon={ArrowUpRight} tone="rose" />
            <MiniStat label="Savings rate" value={`${savingsRate}%`} hint="Income kept this month" icon={PiggyBank} tone="indigo" />
            <MiniStat label="Transactions" value={data.thisMonth?.count || 0} hint="Posted this month" icon={ReceiptText} tone="amber" />
          </section>

          <section className="grid grid-main">
            <Card className="span-2">
              <CardHeader
                title="Income vs expense"
                subtitle={`Monthly cash flow over the last ${months} months`}
                icon={BarChart3}
              />
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={data.monthly} margin={{ top: 8, right: 8, left: -12, bottom: 0 }} barGap={6}>
                    <CartesianGrid strokeDasharray="4 6" vertical={false} className="chart-grid" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} className="chart-axis" />
                    <YAxis tickFormatter={compactMoney} tickLine={false} axisLine={false} width={74} className="chart-axis" />
                    <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(148, 197, 255, 0.06)' }} />
                    <Legend iconType="circle" iconSize={8} />
                    <Bar dataKey="income" name="Income" fill="#34d399" radius={[6, 6, 0, 0]} maxBarSize={34} />
                    <Bar dataKey="expense" name="Expense" fill="#fb7185" radius={[6, 6, 0, 0]} maxBarSize={34} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card>
              <CardHeader title="Spending by category" subtitle="All-time expense mix" icon={PieChartIcon} />
              {data.categories.length ? (
                <>
                  <div className="donut-wrap">
                    <ResponsiveContainer width="100%" height={220}>
                      <PieChart>
                        <Pie
                          data={data.categories.slice(0, 8)}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={54}
                          outerRadius={82}
                          paddingAngle={3}
                          strokeWidth={0}
                        >
                          {data.categories.slice(0, 8).map((entry, index) => (
                            <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip formatter={(value) => money(value)} />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="donut-center">
                      <span>Total out</span>
                      <strong>{compactMoney(stats.expense)}</strong>
                    </div>
                  </div>
                  <ul className="legend-list">
                    {data.categories.slice(0, 5).map((entry, index) => (
                      <li key={entry.name}>
                        <span className="legend-dot" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                        <span className="legend-name">{entry.name}</span>
                        <strong>{money(entry.value)}</strong>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <EmptyState icon={Wallet} title="No spending data" description="Make a payment to see the category breakdown." />
              )}
            </Card>
          </section>

          <section className="grid grid-main">
            <Card className="span-2">
              <CardHeader title="Daily activity" subtitle="Last 30 days of money in and out" icon={BarChart3} />
              <div className="chart-wrap">
                <ResponsiveContainer width="100%" height={250}>
                  <AreaChart data={data.daily} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                    <defs>
                      <linearGradient id="analyticsIn" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="#22d3ee" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="analyticsOut" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#fbbf24" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="#fbbf24" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="4 6" vertical={false} className="chart-grid" />
                    <XAxis dataKey="label" tickLine={false} axisLine={false} interval={4} className="chart-axis" />
                    <YAxis tickFormatter={compactMoney} tickLine={false} axisLine={false} width={74} className="chart-axis" />
                    <Tooltip content={<ChartTooltip />} />
                    <Area type="monotone" dataKey="income" name="In" stroke="#22d3ee" strokeWidth={2.2} fill="url(#analyticsIn)" />
                    <Area type="monotone" dataKey="expense" name="Out" stroke="#fbbf24" strokeWidth={2.2} fill="url(#analyticsOut)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <div className="stack">
              <Card>
                <CardHeader title="Top counterparties" subtitle="Who you pay most often" icon={Users} />
                {data.topCounterparties.length ? (
                  <ul className="mini-list">
                    {data.topCounterparties.map((item) => (
                      <li key={item.cardNum}>
                        <span className="mini-avatar">{item.name ? item.name.slice(0, 1).toUpperCase() : 'F'}</span>
                        <div>
                          <strong>{item.name || 'FRL customer'}</strong>
                          <span>{maskCard(item.cardNum)} · {item.count} transaction(s)</span>
                        </div>
                        <span className="mini-amount">{money(item.total)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted-note">No transfer counterparties yet.</p>
                )}
              </Card>

              <Card>
                <CardHeader title="Largest payments" subtitle="Biggest debits on your account" icon={ReceiptText} />
                {data.largest.length ? (
                  <ul className="mini-list">
                    {data.largest.map((item) => {
                      const meta = transactionMeta(item);
                      const Icon = meta.icon;
                      return (
                        <li key={item.id}>
                          <span className={`tx-icon tx-icon-sm tx-icon-${meta.tone}`}><Icon size={15} /></span>
                          <div>
                            <strong>{meta.title}</strong>
                            <span>{prettyDate(item.date)} · {item.category}</span>
                          </div>
                          <span className="mini-amount is-debit">− {money(item.amount)}</span>
                        </li>
                      );
                    })}
                  </ul>
                ) : (
                  <p className="muted-note">No debits recorded yet.</p>
                )}
              </Card>
            </div>
          </section>
        </>
      ) : (
        <Card><EmptyState icon={BarChart3} title="Analytics unavailable" description="Refresh the page to try again." /></Card>
      )}
    </div>
  );
}
