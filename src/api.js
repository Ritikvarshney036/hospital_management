// Small client for the /api endpoints in worker/index.js
//
// Admin login uses an HttpOnly session cookie set by the server. JavaScript never
// sees the token, so a malicious script cannot steal it. The browser sends the
// cookie automatically with same-site requests.

// Called when an admin request comes back 401 (session expired).
let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

async function request(path, { method = 'GET', body, auth = false } = {}) {
  const headers = {};
  if (body !== undefined) headers['content-type'] = 'application/json';

  const res = await fetch(path, {
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store',
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    if (res.status === 401 && auth && onUnauthorized) onUnauthorized();
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

const qs = (params = {}) => {
  const s = new URLSearchParams(
    Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '')
  ).toString();
  return s ? `?${s}` : '';
};

const admin = (path, opts = {}) => request(`/api/admin${path}`, { ...opts, auth: true });
const save = (base, item) =>
  item.id != null ? admin(`${base}/${item.id}`, { method: 'PUT', body: item }) : admin(base, { method: 'POST', body: item });

// Public
export const fetchMedicines = () => request('/api/medicines');
// Login: get salt/settings, derive the Argon2id key in the browser, send only the key.
export async function login(password) {
  const params = await request('/api/login-params');
  const { deriveLoginKey } = await import('./admin/loginKey.js');
  const key = await deriveLoginKey(password, params);
  return request('/api/login', { method: 'POST', body: { key } });
}
export const logout = () => request('/api/logout', { method: 'POST', body: {} });
export const checkSession = () => request('/api/session');

// Admin
export const api = {
  dashboard: () => admin('/dashboard'),

  medicines: () => admin('/medicines'),
  saveMedicine: (m) => save('/medicines', m),
  deleteMedicine: (id) => admin(`/medicines/${id}`, { method: 'DELETE' }),
  saveMedicinePrices: (items) => admin('/medicines/prices', { method: 'PUT', body: { items } }),

  stockists: () => admin('/stockists'),
  saveStockist: (s) => save('/stockists', s),
  deleteStockist: (id) => admin(`/stockists/${id}`, { method: 'DELETE' }),

  sessions: () => admin('/security/sessions'),
  revokeSession: (ref) => admin(`/security/sessions/${ref}`, { method: 'DELETE' }),
  logoutOthers: () => admin('/security/logout-others', { method: 'POST', body: {} }),
  auditLog: (params) => admin(`/security/audit${qs(params)}`),

  salesReport: (params) => admin(`/reports/sales${qs(params)}`),
  purchaseReport: (params) => admin(`/reports/purchases${qs(params)}`),

  prices: (threshold) => admin(`/prices${qs({ threshold })}`),

  units: () => admin('/units'),
  addUnit: (u) => admin('/units', { method: 'POST', body: u }),
  deleteUnit: (id) => admin(`/units/${id}`, { method: 'DELETE' }),

  batches: (params) => admin(`/batches${qs(params)}`),
  saveBatch: (b) => save('/batches', b),
  deleteBatch: (id) => admin(`/batches/${id}`, { method: 'DELETE' }),

  bills: (params) => admin(`/bills${qs(params)}`),
  bill: (id) => admin(`/bills/${id}`),
  createBill: (b) => admin('/bills', { method: 'POST', body: b }),
  cancelBill: (id) => admin(`/bills/${id}/cancel`, { method: 'POST' }),
};
