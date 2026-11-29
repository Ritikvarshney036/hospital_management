// Shared helpers for the Worker routes

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Security headers on every API response
export const API_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
  'cross-origin-resource-policy': 'same-origin',
  'x-robots-tag': 'noindex, nofollow',
};

export const json = (data, status = 200, extraHeaders = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...API_HEADERS, ...extraHeaders } });

const MAX_BODY_BYTES = 256 * 1024; // a 100-line bill is ~10 KB

export async function readJson(request) {
  const type = request.headers.get('content-type') || '';
  if (!type.toLowerCase().startsWith('application/json')) throw new HttpError(415, 'Data must be sent as JSON');
  if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) throw new HttpError(413, 'Request is too large');
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new HttpError(413, 'Request is too large');
  try {
    const body = JSON.parse(text);
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new Error();
    return body;
  } catch {
    throw new HttpError(400, 'Invalid data');
  }
}

export const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

// Trimmed string, cut to `max` characters ('' for anything that isn't a string).
export const str = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

// Validated number. Throws a readable 400 error naming the field.
export function num(v, field, { min = 0, max = 10_000_000, int = false, optional = false } = {}) {
  if (v === '' || v === null || v === undefined) {
    if (optional) return null;
    throw new HttpError(400, `${field} is required`);
  }
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) {
    throw new HttpError(400, `${field} must be ${int ? 'a whole number' : 'a number'} from ${min} to ${max}`);
  }
  return int ? n : round2(n);
}

export function month(v, field) {
  if (typeof v !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(v)) {
    throw new HttpError(400, `${field} must be a month like 2027-06`);
  }
  return v;
}

export function date(v, field) {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v))) {
    throw new HttpError(400, `${field} must be a date like 2026-11-29`);
  }
  return v;
}

export const id = (v, field) => num(v, field, { min: 1, max: Number.MAX_SAFE_INTEGER, int: true });

// Today's date in India, 'YYYY-MM-DD'
export const istToday = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

// Current month in India, 'YYYY-MM'. A batch with expiry < this month is expired.
export const istMonth = () => istToday().slice(0, 7);

export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + n, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}
