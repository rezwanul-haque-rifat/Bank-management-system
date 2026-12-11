import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Info,
  Inbox,
  Trash2,
} from 'lucide-react';
import { useToast } from '../components/Toast.jsx';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Skeleton,
  Tabs,
} from '../components/UI.jsx';
import { api } from '../api.js';
import { relativeTime } from '../utils.js';

const KIND_ICON = {
  success: CheckCircle2,
  warning: AlertTriangle,
  alert: AlertTriangle,
  info: Info,
};

export default function Notifications() {
  const toast = useToast();
  const [notifications, setNotifications] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const data = await api('/notifications?limit=100');
      setNotifications(data.notifications || []);
      setUnread(data.unread || 0);
    } catch (error) {
      toast.error('Could not load notifications', error.message);
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  async function markAll() {
    setBusy(true);
    try {
      await api('/notifications/read-all', { method: 'POST' });
      setNotifications((current) => current.map((item) => ({ ...item, read: true })));
      setUnread(0);
      toast.success('All notifications marked as read');
    } catch (error) {
      toast.error('Could not update notifications', error.message);
    } finally {
      setBusy(false);
    }
  }

  async function markOne(item) {
    if (item.read) return;
    setNotifications((current) => current.map((entry) => (entry.id === item.id ? { ...entry, read: true } : entry)));
    setUnread((value) => Math.max(0, value - 1));
    try {
      await api(`/notifications/${item.id}/read`, { method: 'POST' });
    } catch {
      load({ silent: true });
    }
  }

  async function remove(item) {
    setNotifications((current) => current.filter((entry) => entry.id !== item.id));
    if (!item.read) setUnread((value) => Math.max(0, value - 1));
    try {
      await api(`/notifications/${item.id}`, { method: 'DELETE' });
      toast.success('Notification removed');
    } catch (error) {
      toast.error('Could not remove notification', error.message);
      load({ silent: true });
    }
  }

  const visible = tab === 'unread' ? notifications.filter((item) => !item.read) : notifications;

  return (
    <div className="page">
      <PageHeader
        eyebrow="Account"
        title="Notifications"
        subtitle="Security alerts, payment receipts and account updates."
        actions={
          unread > 0 && (
            <Button variant="outline" icon={CheckCheck} loading={busy} onClick={markAll}>
              Mark all read
            </Button>
          )
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { value: 'all', label: 'All', icon: Bell, count: notifications.length },
          { value: 'unread', label: 'Unread', icon: Inbox, count: unread },
        ]}
      />

      <Card>
        <CardHeader
          title={tab === 'unread' ? 'Unread notifications' : 'All notifications'}
          subtitle={visible.length ? `${visible.length} notification(s)` : 'You are all caught up.'}
          icon={Bell}
          action={<Badge tone="neutral">{visible.length}</Badge>}
        />

        {loading ? (
          <div className="skeleton-stack">
            {[0, 1, 2, 3].map((key) => <Skeleton key={key} className="skeleton-row" />)}
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={Bell}
            title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            description="We will let you know about transfers, bill payments and security events here."
          />
        ) : (
          <ul className="notification-list">
            {visible.map((item) => {
              const Icon = KIND_ICON[item.kind] || Info;
              return (
                <li key={item.id} className={`notification-item${item.read ? '' : ' is-unread'}`}>
                  <span className={`notification-icon notification-icon-${item.kind}`}>
                    <Icon size={18} />
                  </span>
                  <button type="button" className="notification-copy" onClick={() => markOne(item)}>
                    <div className="notification-title">
                      <strong>{item.title}</strong>
                      {!item.read && <span className="unread-pill">New</span>}
                    </div>
                    <p>{item.body}</p>
                    <span className="notification-time">{relativeTime(item.createdAt)}</span>
                  </button>
                  <button
                    type="button"
                    className="btn-icon btn-icon-ghost btn-icon-sm"
                    onClick={() => remove(item)}
                    aria-label="Delete notification"
                    title="Delete notification"
                  >
                    <Trash2 size={16} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
