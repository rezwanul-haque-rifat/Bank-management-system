import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  Banknote,
  BarChart3,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  PlusCircle,
  ReceiptText,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Sun,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../auth.jsx';
import { useTheme } from '../theme.jsx';
import { useToast } from './Toast.jsx';
import { Avatar } from './UI.jsx';
import { api } from '../api.js';
import { cx, initials, maskCard, relativeTime } from '../utils.js';

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    label: 'Move money',
    items: [
      { to: '/transfer', label: 'Transfer', icon: Send },
      { to: '/deposit', label: 'Deposit', icon: PlusCircle },
      { to: '/withdraw', label: 'Withdraw', icon: Banknote },
      { to: '/fastcash', label: 'Fast cash', icon: Zap },
      { to: '/bills', label: 'Pay bills', icon: ReceiptText },
    ],
  },
  {
    label: 'Manage',
    items: [
      { to: '/beneficiaries', label: 'Beneficiaries', icon: Users },
      { to: '/scheduled', label: 'Scheduled', icon: CalendarClock },
      { to: '/cards', label: 'Cards', icon: CreditCard },
    ],
  },
  {
    label: 'Account',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell },
      { to: '/settings', label: 'Settings', icon: Settings },
      { to: '/support', label: 'Support', icon: LifeBuoy },
    ],
  },
];

const BOTTOM_NAV = [
  { to: '/dashboard', label: 'Home', icon: LayoutDashboard },
  { to: '/transactions', label: 'Activity', icon: ArrowLeftRight },
  { to: '/transfer', label: 'Send', icon: Send },
  { to: '/bills', label: 'Bills', icon: ReceiptText },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function useClickAway(onAway) {
  const ref = useRef(null);
  useEffect(() => {
    function handle(event) {
      if (ref.current && !ref.current.contains(event.target)) onAway();
    }
    document.addEventListener('mousedown', handle);
    document.addEventListener('touchstart', handle);
    return () => {
      document.removeEventListener('mousedown', handle);
      document.removeEventListener('touchstart', handle);
    };
  }, [onAway]);
  return ref;
}

export default function AppShell({ children }) {
  const { account, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [notifications, setNotifications] = useState({ unread: 0, items: [] });

  const closeNotifications = useCallback(() => setNotificationsOpen(false), []);
  const closeUser = useCallback(() => setUserOpen(false), []);
  const notificationsRef = useClickAway(closeNotifications);
  const userRef = useClickAway(closeUser);

  const loadNotifications = useCallback(async () => {
    try {
      const data = await api('/notifications?limit=6');
      setNotifications({ unread: data.unread || 0, items: data.notifications || [] });
    } catch {
      /* Notification polling is best-effort. */
    }
  }, []);

  useEffect(() => {
    loadNotifications();
    const timer = setInterval(loadNotifications, 60000);
    return () => clearInterval(timer);
  }, [loadNotifications]);

  useEffect(() => {
    setDrawerOpen(false);
    setNotificationsOpen(false);
    setUserOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [location.pathname]);

  function handleLogout() {
    logout();
    navigate('/');
  }

  function submitSearch(event) {
    event.preventDefault();
    const query = search.trim();
    navigate(query ? `/transactions?search=${encodeURIComponent(query)}` : '/transactions');
    setSearch('');
  }

  async function markAllRead() {
    try {
      await api('/notifications/read-all', { method: 'POST' });
      setNotifications((current) => ({
        unread: 0,
        items: current.items.map((item) => ({ ...item, read: true })),
      }));
      toast.success('All notifications marked as read');
    } catch (error) {
      toast.error('Could not update notifications', error.message);
    }
  }

  async function openNotification(item) {
    setNotificationsOpen(false);
    if (!item.read) {
      api(`/notifications/${item.id}/read`, { method: 'POST' }).catch(() => {});
      setNotifications((current) => ({
        unread: Math.max(0, current.unread - 1),
        items: current.items.map((entry) => (entry.id === item.id ? { ...entry, read: true } : entry)),
      }));
    }
    navigate('/notifications');
  }

  return (
    <div className="app-shell">
      <aside className={cx('sidebar', drawerOpen && 'is-open')} aria-label="Main navigation">
        <div className="sidebar-inner">
          <div className="sidebar-brand-row">
            <NavLink to="/dashboard" className="brand">
              <span className="brand-mark">
                <img src="/icon/bank.png" alt="" />
              </span>
              <span className="brand-text">
                <strong>FRL Bank</strong>
                <small>Digital banking</small>
              </span>
            </NavLink>
            <button
              type="button"
              className="sidebar-close"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close navigation"
            >
              <X size={19} />
            </button>
          </div>

          <nav className="sidebar-nav">
            {NAV_GROUPS.map((group) => (
              <div className="nav-group" key={group.label}>
                <p className="nav-label">{group.label}</p>
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isNotifications = item.to === '/notifications';
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      className={({ isActive }) => cx('nav-link', isActive && 'is-active')}
                    >
                      <Icon size={18} />
                      <span>{item.label}</span>
                      {isNotifications && notifications.unread > 0 && (
                        <span className="nav-badge">{notifications.unread > 9 ? '9+' : notifications.unread}</span>
                      )}
                    </NavLink>
                  );
                })}
              </div>
            ))}
          </nav>

          <div className="sidebar-foot">
            <div className="session-card">
              <ShieldCheck size={18} />
              <div>
                <strong>Secure session</strong>
                <span>256-bit encrypted</span>
              </div>
            </div>
            <button type="button" className="nav-link logout-link" onClick={handleLogout}>
              <LogOut size={18} />
              <span>Sign out</span>
            </button>
          </div>
        </div>
      </aside>

      {drawerOpen && <div className="sidebar-backdrop" onClick={() => setDrawerOpen(false)} />}

      <div className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </button>
            <form className="global-search" onSubmit={submitSearch} role="search">
              <span className="search-icon" aria-hidden="true">
                <Search size={16} />
              </span>
              <input
                type="search"
                placeholder="Search transactions, references…"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                aria-label="Search transactions"
              />
            </form>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className="btn-icon btn-icon-ghost"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            >
              {theme === 'dark' ? <Sun size={19} /> : <Moon size={19} />}
            </button>

            <div className="dropdown-wrap" ref={notificationsRef}>
              <button
                type="button"
                className={cx('btn-icon btn-icon-ghost', notificationsOpen && 'is-active')}
                onClick={() => setNotificationsOpen((value) => !value)}
                aria-label={`Notifications${notifications.unread ? `, ${notifications.unread} unread` : ''}`}
                aria-expanded={notificationsOpen}
                title="Notifications"
              >
                {notifications.unread > 0 ? <BellRing size={19} /> : <Bell size={19} />}
                {notifications.unread > 0 && <span className="notif-dot" />}
              </button>

              {notificationsOpen && (
                <div className="dropdown dropdown-notifications">
                  <div className="dropdown-head">
                    <strong>Notifications</strong>
                    <button type="button" className="text-btn" onClick={markAllRead}>
                      <CheckCheck size={14} /> Mark all read
                    </button>
                  </div>
                  <div className="dropdown-list">
                    {notifications.items.length === 0 ? (
                      <p className="dropdown-empty">You have no notifications yet.</p>
                    ) : (
                      notifications.items.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          className={cx('dropdown-item', !item.read && 'is-unread')}
                          onClick={() => openNotification(item)}
                        >
                          <span className={`notif-kind notif-kind-${item.kind}`} aria-hidden="true" />
                          <span className="dropdown-item-copy">
                            <strong>{item.title}</strong>
                            <span>{item.body}</span>
                            <small>{relativeTime(item.createdAt)}</small>
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                  <div className="dropdown-foot">
                    <button type="button" className="text-btn" onClick={() => navigate('/notifications')}>
                      View all notifications
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="dropdown-wrap" ref={userRef}>
              <button
                type="button"
                className={cx('user-chip', userOpen && 'is-active')}
                onClick={() => setUserOpen((value) => !value)}
                aria-expanded={userOpen}
              >
                <Avatar name={account?.name || initials(account?.name)} size="sm" />
                <span className="user-chip-copy">
                  <strong>{account?.name || 'Customer'}</strong>
                  <small>{maskCard(account?.cardNum)}</small>
                </span>
                <ChevronDown size={15} />
              </button>

              {userOpen && (
                <div className="dropdown dropdown-user">
                  <div className="dropdown-user-head">
                    <Avatar name={account?.name} />
                    <div>
                      <strong>{account?.name || 'Customer'}</strong>
                      <span>{account?.email || maskCard(account?.cardNum)}</span>
                    </div>
                  </div>
                  <div className="dropdown-menu">
                    <button type="button" onClick={() => navigate('/settings')}>
                      <Settings size={16} /> Account settings
                    </button>
                    <button type="button" onClick={() => navigate('/cards')}>
                      <CreditCard size={16} /> Manage card
                    </button>
                    <button type="button" onClick={() => navigate('/support')}>
                      <LifeBuoy size={16} /> Help & support
                    </button>
                  </div>
                  <button type="button" className="dropdown-logout" onClick={handleLogout}>
                    <LogOut size={16} /> Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="content">{children}</main>

        <footer className="app-footer">
          <span>© {new Date().getFullYear()} FRL Bank. All rights reserved.</span>
          <span className="footer-links">
            <a href="#security">Security</a>
            <a href="#privacy">Privacy</a>
            <a href="#terms">Terms</a>
          </span>
        </footer>
      </div>

      <nav className="bottom-nav" aria-label="Mobile navigation">
        {BOTTOM_NAV.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) => cx('bottom-nav-link', isActive && 'is-active')}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <div className="sr-only" aria-live="polite">
        {notifications.unread > 0 ? `${notifications.unread} unread notifications` : ''}
      </div>
    </div>
  );
}

export function PageLoader({ label = 'Loading your workspace…' }) {
  return (
    <div className="page-loader">
      <span className="loader-orb" aria-hidden="true">
        <Wallet size={22} />
      </span>
      <p>{label}</p>
    </div>
  );
}
