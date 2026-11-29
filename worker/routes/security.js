// Security page: active sessions and the activity (audit) log
import { HttpError, json, str } from '../http.js';
import { IDLE_MINUTES } from '../auth.js';

export const sessionRef = (id) => (id || '').slice(0, 10);

// Adds one activity-log row. Never throws: logging must not break the action itself.
export async function audit(env, { action, detail = '', ip = '', userAgent = '', session = '' }) {
  try {
    await env.DB.prepare('INSERT INTO audit_log (action, detail, ip, user_agent, session) VALUES (?, ?, ?, ?, ?)')
      .bind(action, String(detail).slice(0, 500), ip, String(userAgent).slice(0, 300), sessionRef(session))
      .run();
  } catch (err) {
    console.error('audit log failed', err);
  }
}

export async function listSessions({ env, session }) {
  const { results } = await env.DB.prepare(
    `SELECT id, created_at, last_seen, expires_at, ip, user_agent FROM sessions
     WHERE expires_at > datetime('now') AND last_seen > datetime('now', ?)
     ORDER BY last_seen DESC`
  )
    .bind(`-${IDLE_MINUTES} minutes`)
    .all();
  return json(
    results.map((s) => ({
      ref: sessionRef(s.id),
      created_at: s.created_at,
      last_seen: s.last_seen,
      expires_at: s.expires_at,
      ip: s.ip,
      user_agent: s.user_agent,
      current: s.id === session.id,
    }))
  );
}

// End one session (by its short reference) or all other sessions
export async function revokeSession({ env, params, session, request, ip }) {
  const ref = params[0];
  if (ref === sessionRef(session.id)) throw new HttpError(400, 'Use "Log out" to end your own session');
  const res = await env.DB.prepare('DELETE FROM sessions WHERE substr(id, 1, 10) = ?').bind(ref).run();
  if (!res.meta.changes) throw new HttpError(404, 'Session not found (it may have ended already)');
  await audit(env, { action: 'session.revoke', detail: `Ended session ${ref}`, ip, userAgent: request.headers.get('user-agent'), session: session.id });
  return json({ ok: true });
}

export async function revokeOthers({ env, session, request, ip }) {
  const res = await env.DB.prepare('DELETE FROM sessions WHERE id != ?').bind(session.id).run();
  await audit(env, { action: 'session.revoke_all', detail: `Logged out ${res.meta.changes} other session(s)`, ip, userAgent: request.headers.get('user-agent'), session: session.id });
  return json({ ok: true, ended: res.meta.changes });
}

// GET /api/admin/security/audit?q=&action=&limit=
export async function auditLog({ env, url }) {
  const where = [];
  const binds = [];
  const q = str(url.searchParams.get('q'), 60);
  const action = str(url.searchParams.get('action'), 40);
  if (q) {
    where.push('(detail LIKE ? OR ip LIKE ? OR action LIKE ?)');
    binds.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (action === 'logins') where.push(`action IN ('login', 'login_failed', 'login_blocked', 'logout')`);
  if (action === 'failed') where.push(`action IN ('login_failed', 'login_blocked')`);
  if (action === 'changes') where.push(`action NOT IN ('login', 'login_failed', 'login_blocked', 'logout')`);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 200, 1), 1000);
  const { results } = await env.DB.prepare(
    `SELECT id, at, action, detail, ip, user_agent, session FROM audit_log
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY id DESC LIMIT ${limit}`
  )
    .bind(...binds)
    .all();
  const failed24h = await env.DB.prepare(
    `SELECT COUNT(*) AS n FROM audit_log WHERE action IN ('login_failed', 'login_blocked') AND at > datetime('now', '-1 day')`
  ).first();
  return json({ entries: results, failed_logins_24h: failed24h.n });
}
