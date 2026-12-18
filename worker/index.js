// Cloudflare Worker: pharmacy API backed by D1. Everything that is not /api/* is
// the built React site in ./dist (its security headers are in public/_headers).
//
// Public
//   GET  /api/medicines                 medicines for the website (no stock numbers or costs)
//   GET  /api/login-params              salt + Argon2id settings for the browser
//   POST /api/login                     Argon2id key (made in the browser) -> HttpOnly session cookie
//   POST /api/logout                    ends the current session
//   GET  /api/session                   is this browser logged in?
//
// Admin (needs the session cookie). All changes are written to the activity log.
//   dashboard, medicines, stockists, batches, bills, units, prices, reports, security
//
// Security measures in this file:
//   - session cookie checked against the sessions table on every admin request
//   - CSRF: every non-GET request must come from this site (Origin / Sec-Fetch-Site)
//   - JSON-only bodies with a size limit (see http.js), security headers on all responses
//   - unexpected errors return a generic message (details only in the Worker log)
//
// Secrets (see .env.example): ADMIN_PASSWORD_HASH, SESSION_SECRET

import {
  LOCK_MINUTES,
  SESSION_HOURS,
  clearFailedLogins,
  createSession,
  deleteSession,
  getSession,
  isLockedOut,
  loginParams,
  parsePasswordSecret,
  readSessionCookie,
  recordFailedLogin,
  sessionCookie,
  verifyLoginKey,
} from './auth.js';
import { HttpError, json, readJson } from './http.js';
import * as medicines from './routes/medicines.js';
import * as stockists from './routes/stockists.js';
import * as batches from './routes/batches.js';
import * as bills from './routes/bills.js';
import * as dashboard from './routes/dashboard.js';
import * as units from './routes/units.js';
import * as prices from './routes/prices.js';
import * as reports from './routes/reports.js';
import * as security from './routes/security.js';

const clientIp = (request) => request.headers.get('cf-connecting-ip') || 'unknown';
const userAgent = (request) => request.headers.get('user-agent') || '';

/* ---------------- login / logout / session ---------------- */
function passwordSecret(env) {
  const parsed = parsePasswordSecret(env.ADMIN_PASSWORD_HASH);
  if (!parsed || !env.SESSION_SECRET) {
    console.error('ADMIN_PASSWORD_HASH missing or in the old format: run `npm run hash-password`');
    throw new HttpError(500, 'Admin login is not configured on the server');
  }
  return parsed;
}

// Salt + Argon2id settings the browser needs to derive the login key (not secret)
async function getLoginParams({ env }) {
  return json(loginParams(passwordSecret(env)));
}

async function login({ request, env, url, ip }) {
  const parsed = passwordSecret(env);
  // Checked before running Argon2, so blocked attempts cost almost nothing.
  if (await isLockedOut(env.DB, ip)) {
    await security.audit(env, { action: 'login_blocked', detail: 'Too many wrong passwords', ip, userAgent: userAgent(request) });
    throw new HttpError(429, `Too many wrong attempts. Try again in ${LOCK_MINUTES} minutes.`);
  }

  const body = await readJson(request);
  if (!(await verifyLoginKey(body.key, parsed))) {
    await recordFailedLogin(env.DB, ip);
    await security.audit(env, { action: 'login_failed', detail: 'Wrong password', ip, userAgent: userAgent(request) });
    throw new HttpError(401, 'Wrong password');
  }

  await clearFailedLogins(env.DB, ip);
  const s = await createSession(env, { ip, userAgent: userAgent(request) });
  await security.audit(env, { action: 'login', detail: 'Logged in', ip, userAgent: userAgent(request), session: s.id });
  return json({ ok: true, expiresAt: s.expiresAt }, 200, { 'set-cookie': sessionCookie(url, s.token, SESSION_HOURS * 3600) });
}

async function logout({ request, env, url, ip }) {
  const s = await getSession(env, readSessionCookie(request, url));
  if (s) {
    await deleteSession(env, s.id);
    await security.audit(env, { action: 'logout', detail: 'Logged out', ip, userAgent: userAgent(request), session: s.id });
  }
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(url, '', 0) });
}

async function sessionInfo({ request, env, url }) {
  const s = await getSession(env, readSessionCookie(request, url));
  if (!s) throw new HttpError(401, 'Not logged in');
  return json({ ok: true, expiresAt: s.expires_at, since: s.created_at });
}

/* ---------------- routes ---------------- */
const N = '(\\d+)';
const UUID = '([0-9a-f-]{36})';

// [method, path, handler, activity-log action (for changes), public?]
const routes = [
  ['GET', '/api/medicines', medicines.publicList, null, true],
  ['GET', '/api/login-params', getLoginParams, null, true],
  ['POST', '/api/login', login, null, true],
  ['POST', '/api/logout', logout, null, true],
  ['GET', '/api/session', sessionInfo, null, true],

  ['GET', '/api/admin/dashboard', dashboard.summary],

  ['GET', '/api/admin/medicines', medicines.list],
  ['POST', '/api/admin/medicines', medicines.create, 'medicine.create'],
  ['PUT', '/api/admin/medicines/prices', medicines.updatePrices, 'medicine.prices'],
  ['PUT', `/api/admin/medicines/${N}`, medicines.update, 'medicine.update'],
  ['DELETE', `/api/admin/medicines/${N}`, medicines.remove, 'medicine.delete'],

  ['GET', '/api/admin/stockists', stockists.list],
  ['POST', '/api/admin/stockists', stockists.create, 'stockist.create'],
  ['PUT', `/api/admin/stockists/${N}`, stockists.update, 'stockist.update'],
  ['DELETE', `/api/admin/stockists/${N}`, stockists.remove, 'stockist.delete'],

  ['GET', '/api/admin/prices', prices.summary],
  ['GET', '/api/admin/reports/sales', reports.sales],
  ['GET', '/api/admin/reports/purchases', reports.purchases],

  ['GET', '/api/admin/units', units.list],
  ['POST', '/api/admin/units', units.create, 'unit.create'],
  ['DELETE', `/api/admin/units/${N}`, units.remove, 'unit.delete'],

  ['GET', '/api/admin/batches', batches.list],
  ['POST', '/api/admin/batches', batches.create, 'stock.create'],
  ['PUT', `/api/admin/batches/${N}`, batches.update, 'stock.update'],
  ['DELETE', `/api/admin/batches/${N}`, batches.remove, 'stock.delete'],

  ['GET', '/api/admin/bills', bills.list],
  ['POST', '/api/admin/bills', bills.create, 'bill.create'],
  ['GET', `/api/admin/bills/${UUID}`, bills.get],
  ['POST', `/api/admin/bills/${UUID}/cancel`, bills.cancel, 'bill.cancel'],

  ['GET', '/api/admin/security/sessions', security.listSessions],
  ['DELETE', '/api/admin/security/sessions/([A-Za-z0-9_-]{10})', security.revokeSession],
  ['POST', '/api/admin/security/logout-others', security.revokeOthers],
  ['GET', '/api/admin/security/audit', security.auditLog],
].map(([method, path, handler, action = null, isPublic = false]) => ({
  method,
  re: new RegExp(`^${path}$`),
  handler,
  action,
  isPublic,
}));

// Short human description of what changed, for the activity log
function describe(action, data, params) {
  if (!data || typeof data !== 'object') return params.length ? `id ${params[0]}` : '';
  if (action.startsWith('bill.')) return `Bill #${data.seq} · ₹${data.total}${data.customer_name ? ` · ${data.customer_name}` : ''}`;
  if (action.startsWith('stock.') && data.batch_no) {
    return `${data.medicine_name} · batch ${data.batch_no} · exp ${data.expiry} · qty ${data.qty_left}/${data.qty} · MRP ₹${data.mrp}`;
  }
  const name = data.name || data.medicine_name;
  return [name, params.length ? `id ${params[0]}` : data.id ? `id ${data.id}` : ''].filter(Boolean).join(' · ');
}

// CSRF protection: a change must come from a page on this same site.
function checkSameOrigin(request, url) {
  if (request.method === 'GET' || request.method === 'HEAD') return;
  const origin = request.headers.get('origin');
  if (origin) {
    if (origin !== url.origin) throw new HttpError(403, 'Request blocked: wrong origin');
    return;
  }
  const site = request.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') throw new HttpError(403, 'Request blocked: cross-site request');
  if (!site) throw new HttpError(403, 'Request blocked: missing origin');
}

async function handleApi(request, env, url) {
  const matches = routes.filter((r) => r.re.test(url.pathname));
  if (!matches.length) throw new HttpError(404, 'Not found');
  const route = matches.find((r) => r.method === request.method);
  if (!route) throw new HttpError(405, 'Method not allowed');

  checkSameOrigin(request, url);

  const ip = clientIp(request);
  const params = url.pathname.match(route.re).slice(1);
  const ctx = { request, env, url, params, ip };

  if (!route.isPublic) {
    ctx.session = await getSession(env, readSessionCookie(request, url));
    if (!ctx.session) throw new HttpError(401, 'Session expired, please log in again');
  }

  const res = await route.handler(ctx);

  if (route.action && res.ok) {
    let data = null;
    try {
      data = await res.clone().json();
    } catch {}
    await security.audit(env, {
      action: route.action,
      detail: describe(route.action, data, params),
      ip,
      userAgent: userAgent(request),
      session: ctx.session?.id,
    });
  }
  return res;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    try {
      return await handleApi(request, env, url);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message }, err.status);
      console.error(err);
      return json({ error: 'Server error' }, 500);
    }
  },
};
