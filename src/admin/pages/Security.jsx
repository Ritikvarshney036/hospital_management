// Security page: who is logged in (with the option to end sessions) and the activity log
import { useState } from 'react';
import { api } from '../../api.js';
import { Loading, fmtDate, fmtTime, useLoad, useToast } from '../ui.jsx';

const ACTION_LABELS = {
  login: '🔓 Logged in',
  logout: '🔒 Logged out',
  login_failed: '⛔ Wrong password',
  login_blocked: '⛔ Login blocked',
  'session.revoke': '🔒 Session ended',
  'session.revoke_all': '🔒 Other sessions ended',
  'bill.create': '🧾 Bill created',
  'bill.cancel': '❌ Bill cancelled',
  'stock.create': '📦 Stock added',
  'stock.update': '✏️ Stock edited',
  'stock.delete': '🗑️ Stock deleted',
  'medicine.create': '💊 Medicine added',
  'medicine.update': '✏️ Medicine edited',
  'medicine.delete': '🗑️ Medicine deleted',
  'stockist.create': '🚚 Stockist added',
  'stockist.update': '✏️ Stockist edited',
  'stockist.delete': '🗑️ Stockist deleted',
  'unit.create': '📏 Unit added',
  'unit.delete': '🗑️ Unit removed',
};

// "Chrome on Windows" from a user-agent string
function device(ua = '') {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : '';
  return os ? `${browser} on ${os}` : browser;
}

const when = (utc) => `${fmtDate(utc)} ${fmtTime(utc)}`;

export default function Security() {
  const notify = useToast();
  const sessions = useLoad(() => api.sessions(), []);
  const [filter, setFilter] = useState({ action: '', q: '' });
  const [applied, setApplied] = useState(filter);
  const log = useLoad(() => api.auditLog({ ...applied, limit: 300 }), [applied]);

  const revoke = async (s) => {
    if (!window.confirm(`Log out ${device(s.user_agent)} (${s.ip})?`)) return;
    try {
      await api.revokeSession(s.ref);
      notify('Session ended');
      sessions.reload();
      log.reload();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const revokeOthers = async () => {
    if (!window.confirm('Log out every other browser and phone? You stay logged in here.')) return;
    try {
      const r = await api.logoutOthers();
      notify(`Logged out ${r.ended} other session(s)`);
      sessions.reload();
      log.reload();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const others = (sessions.data || []).filter((s) => !s.current).length;

  return (
    <div className="page-stack">
      {log.data?.failed_logins_24h > 0 && (
        <div className="admin-card danger-card">
          <h2>⚠️ {log.data.failed_logins_24h} failed login attempt{log.data.failed_logins_24h > 1 ? 's' : ''} in the last 24 hours</h2>
          <p className="muted small">
            If this wasn't you, change the admin password (npm run hash-password → update the ADMIN_PASSWORD_HASH secret)
            and log out all other sessions.
          </p>
        </div>
      )}

      <section className="admin-card">
        <div className="list-head">
          <h2>Logged-in devices</h2>
          <button className="btn danger sm" onClick={revokeOthers} disabled={!others}>Log out all other devices</button>
        </div>
        <p className="muted small">Sessions end after 12 hours, or after 2 hours without activity.</p>
        {sessions.loading && !sessions.data ? (
          <Loading />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Device</th>
                  <th>IP address</th>
                  <th>Logged in</th>
                  <th>Last active</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {(sessions.data || []).map((s) => (
                  <tr key={s.ref}>
                    <td>
                      <strong>{device(s.user_agent)}</strong>
                      {s.current && <span className="tag good">This device</span>}
                    </td>
                    <td className="mono small">{s.ip}</td>
                    <td className="small nowrap">{when(s.created_at)}</td>
                    <td className="small nowrap">{when(s.last_seen)}</td>
                    <td className="num">
                      {!s.current && <button className="btn danger sm" onClick={() => revoke(s)}>Log out</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <div className="list-head">
          <h2>Activity log</h2>
          <form className="list-tools" onSubmit={(e) => { e.preventDefault(); setApplied(filter); }}>
            <select value={filter.action} onChange={(e) => { const f = { ...filter, action: e.target.value }; setFilter(f); setApplied(f); }}>
              <option value="">Everything</option>
              <option value="changes">Changes only</option>
              <option value="logins">Logins & logouts</option>
              <option value="failed">Failed logins</option>
            </select>
            <div className="search">
              <span>🔍</span>
              <input type="search" placeholder="Search detail or IP…" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
            </div>
          </form>
        </div>
        <p className="muted small">Every login and every change to bills, stock, medicines, stockists and units is recorded here. Entries cannot be edited or deleted from the admin panel.</p>
        {log.loading && !log.data ? (
          <Loading />
        ) : !log.data?.entries.length ? (
          <p className="muted">No activity found.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Time</th>
                  <th>Details</th>
                  <th>IP / device</th>
                </tr>
              </thead>
              <tbody>
                {log.data.entries.map((e) => (
                  <tr key={e.id} className={e.action.startsWith('login_') ? 'row-bad' : ''}>
                    <td className="nowrap"><strong>{ACTION_LABELS[e.action] || e.action}</strong></td>
                    <td className="small nowrap">{when(e.at)}</td>
                    <td className="small">{e.detail}</td>
                    <td className="small">
                      <span className="mono">{e.ip}</span>
                      <div className="muted">{device(e.user_agent)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
