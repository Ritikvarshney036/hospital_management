import { useEffect, useState } from 'react';
import { store } from '../storeData.js';
import { checkSession, login, logout as apiLogout, setUnauthorizedHandler } from '../api.js';
import { ToastProvider } from './ui.jsx';
import Dashboard from './pages/Dashboard.jsx';
import NewBill from './pages/NewBill.jsx';
import Bills from './pages/Bills.jsx';
import Medicines from './pages/Medicines.jsx';
import StockIn from './pages/StockIn.jsx';
import Stockists from './pages/Stockists.jsx';
import Prices from './pages/Prices.jsx';
import Reports from './pages/Reports.jsx';
import Security from './pages/Security.jsx';
import { alertText, usePriceData } from './priceAlerts.js';
import './admin.css';

const TABS = [
  { id: 'dashboard', label: 'Dashboard', icon: '📊', Page: Dashboard },
  { id: 'billing', label: 'New Bill', icon: '🧾', Page: NewBill },
  { id: 'bills', label: 'Bills', icon: '📚', Page: Bills },
  { id: 'reports', label: 'Reports', icon: '📈', Page: Reports },
  { id: 'medicines', label: 'Medicines', icon: '💊', Page: Medicines },
  { id: 'stock', label: 'Stock In', icon: '📦', Page: StockIn },
  { id: 'stockists', label: 'Stockists', icon: '🚚', Page: Stockists },
  { id: 'prices', label: 'Prices', icon: '⚖️', Page: Prices },
  { id: 'security', label: 'Security', icon: '🔒', Page: Security },
];

/* ---------------- Login ---------------- */
function Login({ onSuccess }) {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await login(password); // the server sets the HttpOnly session cookie
      setPassword('');
      onSuccess();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="admin-login">
      <form className="login-card" onSubmit={submit}>
        <span className="brand-icon big">✚</span>
        <h1>Admin login</h1>
        <p className="muted small">{store.name}: stock &amp; billing</p>
        <input
          type="password"
          autoComplete="current-password"
          maxLength={256}
          placeholder="Admin password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoFocus
          required
        />
        {error && <p className="form-error">{error}</p>}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Checking password securely…' : 'Log in'}
        </button>
        <a href="/" className="muted small back-link">← Back to website</a>
      </form>
    </div>
  );
}

/* ---------------- Shell ---------------- */
const tabFromHash = () => {
  const id = window.location.hash.slice(1);
  return TABS.some((t) => t.id === id) ? id : 'dashboard';
};

function Shell({ onLogout, theme, onToggleTheme }) {
  // `params` lets one page open another with data, e.g. Medicines -> Stock In for a medicine.
  const [route, setRoute] = useState({ tab: tabFromHash(), params: {}, key: 0 });

  useEffect(() => {
    const onHash = () => setRoute((r) => (r.tab === tabFromHash() ? r : { tab: tabFromHash(), params: {}, key: r.key + 1 }));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // On phones, tables are shown as cards (see admin.css). Each cell gets its column
  // title as data-label so the card can show "MRP  ₹33.50" etc. Runs for every table.
  useEffect(() => {
    const main = document.querySelector('.admin-main');
    if (!main) return undefined;
    const label = () => {
      main.querySelectorAll('table.data-table').forEach((table) => {
        const heads = [...table.querySelectorAll(':scope > thead th')].map((th) => th.textContent.trim());
        table.querySelectorAll(':scope > tbody > tr').forEach((tr) => {
          [...tr.children].forEach((td, i) => {
            const text = td.colSpan > 1 ? '' : heads[i] ?? '';
            if (td.getAttribute('data-label') !== text) td.setAttribute('data-label', text);
          });
        });
      });
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(main, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  // Phones: keep the open section visible in the swipeable bottom bar
  useEffect(() => {
    document.querySelector('.admin-nav button.active')?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, [route.tab]);

  const go = (tab, params = {}) => {
    setRoute((r) => ({ tab, params, key: r.key + 1 }));
    if (window.location.hash !== `#${tab}`) window.history.pushState(null, '', `#${tab}`);
    window.scrollTo({ top: 0 });
  };

  const current = TABS.find((t) => t.id === route.tab);
  const { Page } = current;
  const { alerts } = usePriceData();

  return (
    <div className="admin">
      <header className="admin-bar no-print">
        <div className="admin-bar-inner">
          <div className="brand">
            <span className="brand-icon">✚</span>
            <span className="brand-text">{store.name}</span>
          </div>
          <div className="nav-actions">
            <a className="btn ghost sm hide-sm" href="/" target="_blank" rel="noreferrer">Website ↗</a>
            <button className="icon-btn" onClick={onToggleTheme} aria-label="Toggle dark mode">
              {theme === 'dark' ? '☀️' : '🌙'}
            </button>
            <button className="btn ghost sm" onClick={onLogout}>Log out</button>
          </div>
        </div>
      </header>

      {/* Price alert banner at the top of every admin page */}
      {alerts.length > 0 && route.tab !== 'prices' && (
        <button className="price-banner no-print" onClick={() => go('prices')}>
          <span className="pb-icon">⚠️</span>
          <span className="pb-text">
            <strong>{alerts.length} price alert{alerts.length > 1 ? 's' : ''}</strong>
            <span className="pb-detail">
              {alerts[0].medicine_name}: {alertText(alerts[0])} ({alerts[0].type === 'rise' ? '+' : ''}
              {alerts[0].pct.toFixed(1)}%)
            </span>
          </span>
          <span className="pb-go">Compare →</span>
        </button>
      )}

      <div className="admin-layout">
        <nav className="admin-nav no-print">
          {TABS.map((t) => (
            <button key={t.id} className={t.id === route.tab ? 'active' : ''} onClick={() => go(t.id)}>
              <span className="nav-icon">
                {t.icon}
                {t.id === 'prices' && alerts.length > 0 && <span className="nav-badge">{alerts.length}</span>}
              </span>
              <span>{t.label}</span>
            </button>
          ))}
        </nav>
        <main className="admin-main">
          <h1 className="page-title no-print">
            {current.icon} {current.label}
          </h1>
          <Page key={route.key} params={route.params} go={go} />
        </main>
      </div>
    </div>
  );
}

export default function Admin({ theme, onToggleTheme }) {
  // null = still checking the session cookie with the server
  const [loggedIn, setLoggedIn] = useState(null);

  const logout = () => {
    apiLogout().catch(() => {});
    setLoggedIn(false);
  };

  useEffect(() => {
    document.title = `Admin · ${store.name}`;
    // A 401 from any admin request means the session ended: show the login screen.
    setUnauthorizedHandler(() => setLoggedIn(false));
    checkSession()
      .then(() => setLoggedIn(true))
      .catch(() => setLoggedIn(false));
    return () => setUnauthorizedHandler(null);
  }, []);

  if (loggedIn === null) return <div className="admin-login"><p className="muted">Checking session…</p></div>;

  return (
    <ToastProvider>
      {loggedIn ? (
        <Shell onLogout={logout} theme={theme} onToggleTheme={onToggleTheme} />
      ) : (
        <Login onSuccess={() => setLoggedIn(true)} />
      )}
    </ToastProvider>
  );
}
