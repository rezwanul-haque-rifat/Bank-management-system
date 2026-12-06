import { lazy, Suspense } from 'react';
import { Navigate, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import AppShell, { PageLoader } from './components/AppShell.jsx';
import { Spinner } from './components/UI.jsx';
import Login from './pages/Login.jsx';
import Signup from './pages/Signup.jsx';
import NotFound from './pages/NotFound.jsx';

const Dashboard = lazy(() => import('./pages/Dashboard.jsx'));
const Transactions = lazy(() => import('./pages/Transactions.jsx'));
const Transfer = lazy(() => import('./pages/Transfer.jsx'));
const Deposit = lazy(() => import('./pages/Deposit.jsx'));
const Withdraw = lazy(() => import('./pages/Withdraw.jsx'));
const FastCash = lazy(() => import('./pages/FastCash.jsx'));
const Bills = lazy(() => import('./pages/Bills.jsx'));
const Beneficiaries = lazy(() => import('./pages/Beneficiaries.jsx'));
const Scheduled = lazy(() => import('./pages/Scheduled.jsx'));
const Cards = lazy(() => import('./pages/Cards.jsx'));
const Analytics = lazy(() => import('./pages/Analytics.jsx'));
const Notifications = lazy(() => import('./pages/Notifications.jsx'));
const Settings = lazy(() => import('./pages/Settings.jsx'));
const Support = lazy(() => import('./pages/Support.jsx'));

function RouteLoader() {
  return (
    <div className="route-loader">
      <Spinner label="Loading page" />
    </div>
  );
}

function ProtectedLayout() {
  const { account, loading } = useAuth();

  if (loading) return <PageLoader />;
  if (!account) return <Navigate to="/" replace />;

  return (
    <AppShell>
      <Suspense fallback={<RouteLoader />}>
        <Outlet />
      </Suspense>
    </AppShell>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Login />} />
      <Route path="/signup" element={<Signup />} />

      <Route element={<ProtectedLayout />}>
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/transactions" element={<Transactions />} />
        <Route path="/transfer" element={<Transfer />} />
        <Route path="/deposit" element={<Deposit />} />
        <Route path="/withdraw" element={<Withdraw />} />
        <Route path="/fastcash" element={<FastCash />} />
        <Route path="/bills" element={<Bills />} />
        <Route path="/beneficiaries" element={<Beneficiaries />} />
        <Route path="/scheduled" element={<Scheduled />} />
        <Route path="/cards" element={<Cards />} />
        <Route path="/analytics" element={<Analytics />} />
        <Route path="/notifications" element={<Notifications />} />
        <Route path="/settings" element={<Settings />} />
        <Route path="/support" element={<Support />} />

        <Route path="/statement" element={<Navigate to="/transactions" replace />} />
        <Route path="/balance" element={<Navigate to="/dashboard" replace />} />
        <Route path="/pin" element={<Navigate to="/settings?tab=security" replace />} />
      </Route>

      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
