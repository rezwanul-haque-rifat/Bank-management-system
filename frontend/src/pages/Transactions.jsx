import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Download,
  FilterX,
  Search,
  Send,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useToast } from '../components/Toast.jsx';
import { TransactionDetailModal, TransactionTable } from '../components/Transactions.jsx';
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
} from '../components/UI.jsx';
import { api, downloadFile } from '../api.js';
import { money } from '../utils.js';

const TYPE_OPTIONS = [
  { value: 'all', label: 'All transactions' },
  { value: 'credit', label: 'Money in' },
  { value: 'debit', label: 'Money out' },
  { value: 'transfer', label: 'Transfers' },
  { value: 'deposit', label: 'Deposits' },
  { value: 'withdrawal', label: 'Withdrawals' },
  { value: 'bill', label: 'Bill payments' },
];

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'oldest', label: 'Oldest first' },
  { value: 'amount_desc', label: 'Highest amount' },
  { value: 'amount_asc', label: 'Lowest amount' },
];

export default function Transactions() {
  const { account } = useAuth();
  const toast = useToast();
  const [searchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [type, setType] = useState('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    const query = searchParams.get('search');
    if (query !== null) {
      setSearch(query);
      setPage(1);
    }
  }, [searchParams]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      const params = new URLSearchParams();
      if (search) params.set('search', search);
      if (type && type !== 'all') params.set('type', type);
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (sort) params.set('sort', sort);
      params.set('page', String(page));
      params.set('limit', '10');

      try {
        const result = await api(`/transactions?${params.toString()}`, { signal: controller.signal });
        setData(result);
        setError('');
      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(err.message);
          toast.error('Could not load transactions', err.message);
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [search, type, from, to, sort, page, toast]);

  function updateFilter(setter, value) {
    setter(value);
    setPage(1);
  }

  function resetFilters() {
    setSearch('');
    setType('all');
    setFrom('');
    setTo('');
    setSort('newest');
    setPage(1);
  }

  async function handleExport() {
    setExporting(true);
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (type && type !== 'all') params.set('type', type);
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (sort) params.set('sort', sort);
    try {
      await downloadFile(
        `/transactions/export?${params.toString()}`,
        `frl-statement-${new Date().toISOString().slice(0, 10)}.csv`
      );
      toast.success('Statement downloaded', 'Your CSV file is ready.');
    } catch (err) {
      toast.error('Download failed', err.message);
    } finally {
      setExporting(false);
    }
  }

  const hasFilters = search || type !== 'all' || from || to || sort !== 'newest';
  const summary = data?.summary;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Statement"
        title="Transactions"
        subtitle="Search, filter and download every entry on your account."
        actions={
          <>
            <Button variant="outline" icon={Download} onClick={handleExport} loading={exporting}>
              Export CSV
            </Button>
            <Button as={Link} to="/transfer" icon={Send}>Send money</Button>
          </>
        }
      />

      <section className="stats-grid stats-grid-3">
        <Card className="stat-card">
          <span className="stat-icon stat-icon-green"><ArrowDownLeft size={19} /></span>
          <div className="stat-body">
            <span className="stat-label">Money in</span>
            <strong className="stat-value">{money(summary?.income || 0)}</strong>
            <span className="stat-hint">Matching filters</span>
          </div>
        </Card>
        <Card className="stat-card">
          <span className="stat-icon stat-icon-rose"><ArrowUpRight size={19} /></span>
          <div className="stat-body">
            <span className="stat-label">Money out</span>
            <strong className="stat-value">{money(summary?.expense || 0)}</strong>
            <span className="stat-hint">Matching filters</span>
          </div>
        </Card>
        <Card className="stat-card">
          <span className="stat-icon stat-icon-indigo"><Wallet size={19} /></span>
          <div className="stat-body">
            <span className="stat-label">Net movement</span>
            <strong className="stat-value">{money(summary?.net || 0)}</strong>
            <span className="stat-hint">{summary?.count || 0} transactions</span>
          </div>
        </Card>
      </section>

      <Card>
        <div className="filter-bar">
          <div className="filter-search">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search type, reference, note…"
              value={search}
              onChange={(event) => updateFilter(setSearch, event.target.value)}
              aria-label="Search transactions"
            />
          </div>
          <Field className="filter-field">
            <Select value={type} onChange={(event) => updateFilter(setType, event.target.value)} aria-label="Transaction type">
              {TYPE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </Field>
          <Field className="filter-field">
            <Input type="date" value={from} onChange={(event) => updateFilter(setFrom, event.target.value)} aria-label="From date" />
          </Field>
          <Field className="filter-field">
            <Input type="date" value={to} onChange={(event) => updateFilter(setTo, event.target.value)} aria-label="To date" />
          </Field>
          <Field className="filter-field">
            <Select value={sort} onChange={(event) => updateFilter(setSort, event.target.value)} aria-label="Sort order">
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </Select>
          </Field>
          {hasFilters && (
            <Button variant="ghost" size="sm" icon={FilterX} onClick={resetFilters}>
              Reset
            </Button>
          )}
        </div>

        {error && <div className="notice notice-error">{error}</div>}

        {loading && !data ? (
          <div className="skeleton-stack">
            {[0, 1, 2, 3, 4].map((key) => <Skeleton key={key} className="skeleton-row" />)}
          </div>
        ) : data ? (
          <>
            <div className="table-meta">
              <span>
                Showing <strong>{data.transactions.length}</strong> of <strong>{data.pagination.total}</strong> transactions
              </span>
              <Badge tone="neutral">Balance {money(data.balance)}</Badge>
            </div>

            <TransactionTable items={data.transactions} onSelect={setSelected} />

            {data.pagination.total > 0 && (
              <div className="pagination">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={ChevronLeft}
                  disabled={!data.pagination.hasPrev || loading}
                  onClick={() => setPage((value) => Math.max(1, value - 1))}
                >
                  Previous
                </Button>
                <span className="pagination-info">
                  Page {data.pagination.page} of {data.pagination.totalPages}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  iconRight={ChevronRight}
                  disabled={!data.pagination.hasNext || loading}
                  onClick={() => setPage((value) => value + 1)}
                >
                  Next
                </Button>
              </div>
            )}
          </>
        ) : (
          <EmptyState icon={TrendingUp} title="Nothing to show" description="Adjust the filters to see transactions." />
        )}
      </Card>

      <TransactionDetailModal
        transaction={selected}
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        account={account}
      />
    </div>
  );
}
