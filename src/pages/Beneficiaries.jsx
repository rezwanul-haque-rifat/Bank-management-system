import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Building2,
  Pencil,
  Search,
  Send,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { useToast } from '../components/Toast.jsx';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  Input,
  Modal,
  PageHeader,
  Skeleton,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { formatCardInput, maskCard, prettyDate } from '../utils.js';

const EMPTY_FORM = { name: '', cardNum: '', nickname: '', bankName: 'FRL Bank' };

export default function Beneficiaries() {
  const toast = useToast();
  const navigate = useNavigate();
  const [beneficiaries, setBeneficiaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await api('/beneficiaries');
      setBeneficiaries(data.beneficiaries || []);
    } catch (error) {
      toast.error('Could not load beneficiaries', error.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  function openAdd() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(beneficiary) {
    setEditing(beneficiary);
    setForm({
      name: beneficiary.name,
      cardNum: beneficiary.cardNum,
      nickname: beneficiary.nickname || '',
      bankName: beneficiary.bankName || 'FRL Bank',
    });
    setModalOpen(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!editing && form.cardNum.length !== 16) {
      toast.error('Invalid account number', 'Enter the full 16-digit account number.');
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await api(`/beneficiaries/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: form.name, nickname: form.nickname, bankName: form.bankName }),
        });
        toast.success('Beneficiary updated');
      } else {
        await api('/beneficiaries', { method: 'POST', body: JSON.stringify(form) });
        toast.success('Beneficiary added', 'You can now send money in one tap.');
      }
      setModalOpen(false);
      load({ silent: true });
    } catch (error) {
      toast.error('Could not save beneficiary', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    try {
      await api(`/beneficiaries/${deleting.id}`, { method: 'DELETE' });
      toast.success('Beneficiary removed');
      setDeleting(null);
      load({ silent: true });
    } catch (error) {
      toast.error('Could not remove beneficiary', error.message);
    }
  }

  const query = search.trim().toLowerCase();
  const filtered = beneficiaries.filter((item) =>
    [item.name, item.nickname, item.cardNum, item.bankName]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
      .includes(query)
  );

  return (
    <div className="page">
      <PageHeader
        eyebrow="Manage"
        title="Beneficiaries"
        subtitle="Save trusted payees so you can send money in seconds."
        actions={<Button icon={UserPlus} onClick={openAdd}>Add beneficiary</Button>}
      />

      <Card className="toolbar-card">
        <div className="filter-search toolbar-search">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search by name, nickname or account number…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search beneficiaries"
          />
        </div>
        <Badge tone="neutral">{filtered.length} saved</Badge>
      </Card>

      {loading ? (
        <div className="beneficiary-grid">
          {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="skeleton-beneficiary" />)}
        </div>
      ) : filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={Users}
            title={search ? 'No beneficiaries match your search' : 'No beneficiaries yet'}
            description={search ? 'Try a different name or account number.' : 'Save a payee to make future transfers faster.'}
            action={!search && <Button icon={UserPlus} onClick={openAdd}>Add your first beneficiary</Button>}
          />
        </Card>
      ) : (
        <div className="beneficiary-grid">
          {filtered.map((item) => (
            <Card key={item.id} className="beneficiary-card">
              <div className="beneficiary-card-head">
                <span className="beneficiary-avatar beneficiary-avatar-lg">
                  {item.name.slice(0, 1).toUpperCase()}
                </span>
                <div>
                  <strong>{item.nickname || item.name}</strong>
                  <span>{item.name}</span>
                </div>
                <Badge tone="neutral">{item.bankName}</Badge>
              </div>

              <dl className="beneficiary-meta">
                <div>
                  <dt>Account number</dt>
                  <dd className="mono">{maskCard(item.cardNum)}</dd>
                </div>
                <div>
                  <dt>Added</dt>
                  <dd>{prettyDate(item.createdAt)}</dd>
                </div>
              </dl>

              <div className="beneficiary-actions">
                <Button size="sm" icon={Send} onClick={() => navigate(`/transfer?to=${item.cardNum}`)}>
                  Send money
                </Button>
                <Button size="sm" variant="ghost" icon={Pencil} onClick={() => openEdit(item)} aria-label={`Edit ${item.name}`} />
                <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setDeleting(item)} aria-label={`Remove ${item.name}`} />
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => !busy && setModalOpen(false)}
        title={editing ? 'Edit beneficiary' : 'Add beneficiary'}
        subtitle={editing ? 'Update the saved payee details.' : 'Save a trusted FRL Bank account.'}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)} disabled={busy}>Cancel</Button>
            <Button loading={busy} onClick={handleSubmit}>{editing ? 'Save changes' : 'Add beneficiary'}</Button>
          </>
        }
      >
        <form className="form" onSubmit={handleSubmit}>
          {!editing && (
            <Field label="Account number" htmlFor="benCard" hint="16-digit FRL Bank account number." required>
              <Input
                id="benCard"
                inputMode="numeric"
                maxLength={19}
                placeholder="1409 9630 0000 0000"
                value={formatCardInput(form.cardNum)}
                onChange={(event) => setForm((current) => ({ ...current, cardNum: event.target.value.replace(/\D/g, '').slice(0, 16) }))}
                required
              />
            </Field>
          )}
          <Field label="Full name" htmlFor="benName" hint="Leave blank to use the account holder's name.">
            <Input
              id="benName"
              placeholder="e.g. Ayesha Rahman"
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              maxLength={120}
            />
          </Field>
          <div className="grid grid-2">
            <Field label="Nickname" htmlFor="benNickname">
              <Input
                id="benNickname"
                placeholder="e.g. Landlord"
                value={form.nickname}
                onChange={(event) => setForm((current) => ({ ...current, nickname: event.target.value }))}
                maxLength={60}
              />
            </Field>
            <Field label="Bank" htmlFor="benBank">
              <Input
                id="benBank"
                value={form.bankName}
                onChange={(event) => setForm((current) => ({ ...current, bankName: event.target.value }))}
                maxLength={120}
              />
            </Field>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        title="Remove beneficiary?"
        subtitle="This only removes the saved payee. Past transfers are unaffected."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>Keep beneficiary</Button>
            <Button variant="danger" icon={Trash2} onClick={handleDelete}>Remove</Button>
          </>
        }
      >
        {deleting && (
          <div className="confirm-panel">
            <div className="confirm-person">
              <span className="beneficiary-avatar">{deleting.name.slice(0, 1).toUpperCase()}</span>
              <div>
                <strong>{deleting.name}</strong>
                <span>{maskCard(deleting.cardNum)}</span>
              </div>
            </div>
            <p className="muted-note">
              <Building2 size={14} /> You can add {deleting.name} again at any time.
            </p>
          </div>
        )}
      </Modal>
    </div>
  );
}
