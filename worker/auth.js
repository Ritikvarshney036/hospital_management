// Admin authentication for the Worker
//
//  Password (built for the Cloudflare Workers FREE plan: 10 ms CPU per request)
//   - Argon2id is slow on purpose (~200 ms), so it runs in the admin's BROWSER, not here:
//       browser:  key = Argon2id(password, salt, m=19456 KiB, t=2, p=1)   -> sends key
//       server:   SHA-256(key) == stored digest ?                          -> < 1 ms CPU
//   - The secret ADMIN_PASSWORD_HASH holds only the salt, the Argon2 settings and
//     SHA-256(key):   $argon2id-sha256$v=19$m=19456,t=2,p=1$<salt>$<digest>
//     (create with: npm run hash-password). The password never leaves the browser,
//     and a leaked secret still costs a full Argon2id run per guessed password.
//   - 5 wrong passwords from one IP within 15 minutes block that IP for 15 minutes.
//
//  Sessions
//   - After a correct password the browser gets a random 256-bit token in an
//     HttpOnly + Secure + SameSite=Strict cookie (JavaScript cannot read it).
//   - The database stores only HMAC-SHA256(SESSION_SECRET, token), so a database
//     leak does not reveal usable tokens. Changing SESSION_SECRET logs everyone out.
//   - Sessions end after SESSION_HOURS, after IDLE_MINUTES without activity, on
//     logout, or when revoked from the Security page.

export const SESSION_HOURS = 12;
export const IDLE_MINUTES = 120;
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

const enc = new TextEncoder();

// ---------- base64 helpers ----------
function b64ToBytes(s) {
  const norm = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(norm + '='.repeat((4 - (norm.length % 4)) % 4));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
}
function bytesToB64url(bytes) {
  let bin = '';
  for (const b of new Uint8Array(bytes)) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// ---------- password check (Argon2id in the browser, SHA-256 here) ----------
// $argon2id-sha256$v=19$m=19456,t=2,p=1$<salt b64>$<SHA-256(Argon2id key) b64>
export function parsePasswordSecret(secret) {
  // The value never contains "\", so drop any "\$" escaping added for .env files.
  const parts = (secret || '').trim().replace(/^['"]|['"]$/g, '').replaceAll('\\$', '$').split('$');
  if (parts.length !== 6 || parts[1] !== 'argon2id-sha256' || parts[2] !== 'v=19') return null;
  const params = Object.fromEntries(parts[3].split(',').map((kv) => kv.split('=')));
  const m = Number(params.m), t = Number(params.t), p = Number(params.p);
  if (![m, t, p].every((n) => Number.isInteger(n) && n > 0) || m < 8192 || t < 1) return null;
  try {
    const salt = b64ToBytes(parts[4]);
    const digest = b64ToBytes(parts[5]);
    if (salt.length < 16 || digest.length !== 32) return null;
    return { m, t, p, salt: parts[4], digest };
  } catch {
    return null;
  }
}

// What the browser needs to derive the key (salt and settings are not secret)
export const loginParams = (parsed) => ({ algorithm: 'argon2id', m: parsed.m, t: parsed.t, p: parsed.p, dkLen: 32, salt: parsed.salt });

export async function verifyLoginKey(keyB64, parsed) {
  if (!parsed || typeof keyB64 !== 'string' || keyB64.length < 40 || keyB64.length > 64) return false;
  let key;
  try {
    key = b64ToBytes(keyB64);
  } catch {
    return false;
  }
  if (key.length !== 32) return false;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', key));
  return crypto.subtle.timingSafeEqual(digest, parsed.digest);
}

// ---------- session cookie ----------
// "__Host-" cookies must be Secure, Path=/ and have no Domain: the browser refuses
// to let any other (sub)domain or plain-http page set or overwrite them.
// Local http development can't use Secure cookies, so it uses a plain name there.
export const cookieName = (url) => (url.protocol === 'https:' ? '__Host-gh_admin' : 'gh_admin');

export function readSessionCookie(request, url) {
  const name = cookieName(url);
  for (const part of (request.headers.get('cookie') || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return '';
}

export function sessionCookie(url, token, maxAgeSeconds) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${cookieName(url)}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeSeconds}${secure}`;
}

// ---------- server-side sessions ----------
async function sessionId(secret, token) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return bytesToB64url(await crypto.subtle.sign('HMAC', key, enc.encode(token)));
}

export async function createSession(env, { ip, userAgent }) {
  const token = bytesToB64url(crypto.getRandomValues(new Uint8Array(32)));
  const id = await sessionId(env.SESSION_SECRET, token);
  const row = await env.DB.prepare(
    `INSERT INTO sessions (id, expires_at, ip, user_agent) VALUES (?, datetime('now', ?), ?, ?) RETURNING expires_at`
  )
    .bind(id, `+${SESSION_HOURS} hours`, ip, userAgent.slice(0, 300))
    .first();
  // tidy up old sessions now and then
  await env.DB.prepare(
    `DELETE FROM sessions WHERE expires_at <= datetime('now') OR last_seen <= datetime('now', ?)`
  ).bind(`-${IDLE_MINUTES} minutes`).run();
  return { token, id, expiresAt: row.expires_at };
}

// Returns the session row, or null if the token is missing, unknown, expired or idle too long.
export async function getSession(env, token) {
  if (!env.SESSION_SECRET || typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const id = await sessionId(env.SESSION_SECRET, token);
  const s = await env.DB.prepare(
    `SELECT id, created_at, last_seen, expires_at, ip, user_agent,
       (last_seen <= datetime('now', '-1 minute')) AS stale
     FROM sessions
     WHERE id = ? AND expires_at > datetime('now') AND last_seen > datetime('now', ?)`
  )
    .bind(id, `-${IDLE_MINUTES} minutes`)
    .first();
  if (!s) return null;
  // refresh "last seen" at most once a minute (keeps database writes low)
  if (s.stale) await env.DB.prepare(`UPDATE sessions SET last_seen = datetime('now') WHERE id = ?`).bind(id).run();
  return s;
}

export async function deleteSession(env, id) {
  await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(id).run();
}

// ---------- brute-force protection ----------
export async function isLockedOut(db, ip) {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ? AND at > datetime('now', ?)`)
    .bind(ip, `-${LOCK_MINUTES} minutes`)
    .first();
  return (row?.n ?? 0) >= MAX_FAILED_LOGINS;
}

export async function recordFailedLogin(db, ip) {
  await db.batch([
    db.prepare(`INSERT INTO login_attempts (ip) VALUES (?)`).bind(ip),
    db.prepare(`DELETE FROM login_attempts WHERE at < datetime('now', '-1 day')`),
  ]);
}

export async function clearFailedLogins(db, ip) {
  await db.prepare(`DELETE FROM login_attempts WHERE ip = ?`).bind(ip).run();
}
