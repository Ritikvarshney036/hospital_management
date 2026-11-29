// Sales & purchase reports grouped by day / week / month / year.
//
// GET /api/admin/reports/sales?period=day&from=2026-11-01&to=2026-11-30
// GET /api/admin/reports/purchases?period=month&from=…&to=…&stockist_id=3
//
// Weeks start on Monday and are keyed by their Monday date.
import { HttpError, date, id, json, round2 } from '../http.js';

const PERIODS = ['day', 'week', 'month', 'year'];
const MAX_BUCKETS = 400;

// SQL expression that turns a 'YYYY-MM-DD' column into the bucket key
const keyExpr = (period, col) =>
  ({
    day: col,
    week: `date(${col}, 'weekday 0', '-6 days')`,
    month: `substr(${col}, 1, 7)`,
    year: `substr(${col}, 1, 4)`,
  })[period];

const iso = (d) => d.toISOString().slice(0, 10);

// Every bucket key between from and to, so empty periods show as zero
function bucketKeys(period, from, to) {
  const keys = [];
  const end = new Date(`${to}T00:00:00Z`);
  let d = new Date(`${from}T00:00:00Z`);
  if (period === 'week') d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7)); // back to Monday
  if (period === 'month') d.setUTCDate(1);
  if (period === 'year') d = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  while (d <= end && keys.length <= MAX_BUCKETS) {
    keys.push(period === 'month' ? iso(d).slice(0, 7) : period === 'year' ? iso(d).slice(0, 4) : iso(d));
    if (period === 'day') d.setUTCDate(d.getUTCDate() + 1);
    else if (period === 'week') d.setUTCDate(d.getUTCDate() + 7);
    else if (period === 'month') d.setUTCMonth(d.getUTCMonth() + 1);
    else d.setUTCFullYear(d.getUTCFullYear() + 1);
  }
  if (keys.length > MAX_BUCKETS) {
    throw new HttpError(400, `Too many ${period}s in this date range. Choose a shorter range or a bigger period.`);
  }
  return keys;
}

function parseRange(url) {
  const period = PERIODS.includes(url.searchParams.get('period')) ? url.searchParams.get('period') : 'day';
  const from = date(url.searchParams.get('from'), 'From date');
  const to = date(url.searchParams.get('to'), 'To date');
  if (from > to) throw new HttpError(400, 'From date must be before To date');
  return { period, from, to, keys: bucketKeys(period, from, to) };
}

const r2 = (n) => round2(n || 0);

export async function sales({ env, url }) {
  const { period, from, to, keys } = parseRange(url);
  const k = keyExpr(period, 'b.bill_date');
  const RANGE = `b.status = 'active' AND b.bill_date BETWEEN ?1 AND ?2`;

  const [billsRes, costRes, topRes, payRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT ${k} AS k, COUNT(*) AS bills, SUM(b.total) AS amount, SUM(b.gst_total) AS gst, SUM(b.discount) AS discount
       FROM bills b WHERE ${RANGE} GROUP BY k`
    ).bind(from, to),
    // Gross profit = sale amount − purchase cost, for lines whose batch has a purchase rate
    env.DB.prepare(
      `SELECT ${k} AS k,
         SUM(CASE WHEN bt.purchase_rate IS NOT NULL THEN i.amount - i.qty * bt.purchase_rate / bt.pack_size END) AS profit,
         SUM(CASE WHEN bt.purchase_rate IS NOT NULL THEN i.amount END) AS costed_amount,
         SUM(i.amount) AS item_amount
       FROM bill_items i JOIN bills b ON b.id = i.bill_id JOIN batches bt ON bt.id = i.batch_id
       WHERE ${RANGE} GROUP BY k`
    ).bind(from, to),
    env.DB.prepare(
      `SELECT i.medicine_id, MAX(i.name) AS name, SUM(i.qty) AS units, SUM(i.amount) AS amount, COUNT(DISTINCT b.id) AS bills,
         m.pack_size, m.pack_unit, m.unit_name
       FROM bill_items i JOIN bills b ON b.id = i.bill_id LEFT JOIN medicines m ON m.id = i.medicine_id
       WHERE ${RANGE} GROUP BY i.medicine_id ORDER BY amount DESC LIMIT 15`
    ).bind(from, to),
    env.DB.prepare(
      `SELECT b.payment_mode AS mode, COUNT(*) AS bills, SUM(b.total) AS amount
       FROM bills b WHERE ${RANGE} GROUP BY b.payment_mode ORDER BY amount DESC`
    ).bind(from, to),
  ]);

  const billsBy = new Map(billsRes.results.map((r) => [r.k, r]));
  const costBy = new Map(costRes.results.map((r) => [r.k, r]));
  const buckets = keys.map((key) => {
    const b = billsBy.get(key) || {};
    const c = costBy.get(key) || {};
    return {
      key,
      bills: b.bills || 0,
      amount: r2(b.amount),
      gst: r2(b.gst),
      discount: r2(b.discount),
      profit: r2(c.profit),
      costed_amount: r2(c.costed_amount),
    };
  });

  const sum = (f) => r2(buckets.reduce((s, b) => s + b[f], 0));
  const itemAmount = costRes.results.reduce((s, r) => s + (r.item_amount || 0), 0);
  const costed = sum('costed_amount');
  const totals = {
    bills: buckets.reduce((s, b) => s + b.bills, 0),
    amount: sum('amount'),
    gst: sum('gst'),
    discount: sum('discount'),
    profit: sum('profit'),
    // share of sales whose cost is known (batches entered with a purchase rate)
    profit_coverage_pct: itemAmount > 0 ? r2((costed / itemAmount) * 100) : 0,
    margin_pct: costed > 0 ? r2((sum('profit') / costed) * 100) : null,
  };
  totals.avg_bill = totals.bills ? r2(totals.amount / totals.bills) : 0;

  return json({
    period, from, to, buckets, totals,
    top_medicines: topRes.results.map((t) => ({ ...t, amount: r2(t.amount) })),
    by_payment: payRes.results.map((p) => ({ ...p, amount: r2(p.amount) })),
  });
}

export async function purchases({ env, url }) {
  const { period, from, to, keys } = parseRange(url);
  const stockistParam = url.searchParams.get('stockist_id');
  // '' = all, 'none' = entries without a stockist, number = that stockist
  let stockistSql = '';
  const binds = [from, to];
  if (stockistParam === 'none') stockistSql = 'AND b.stockist_id IS NULL';
  else if (stockistParam) {
    stockistSql = 'AND b.stockist_id = ?3';
    binds.push(id(stockistParam, 'Stockist'));
  }
  const RANGE = `b.purchase_date BETWEEN ?1 AND ?2 ${stockistSql}`;
  // The page shows the latest 300 entries; the Excel download asks for up to 10,000.
  const registerLimit = Math.min(10000, Math.max(1, Number(url.searchParams.get('register_limit')) || 300));
  const COST = 'b.purchase_rate * b.qty / b.pack_size';
  const MRPV = 'b.mrp * b.qty / b.pack_size';

  const [bucketRes, stockistRes, entriesRes] = await env.DB.batch([
    env.DB.prepare(
      `SELECT ${keyExpr(period, 'b.purchase_date')} AS k, COUNT(*) AS entries, SUM(${COST}) AS cost, SUM(${MRPV}) AS mrp_value,
         SUM(CASE WHEN b.purchase_rate IS NULL THEN 1 ELSE 0 END) AS no_rate
       FROM batches b WHERE ${RANGE} GROUP BY k`
    ).bind(...binds),
    env.DB.prepare(
      `SELECT b.stockist_id, COALESCE(s.name, 'No stockist') AS name, COUNT(*) AS entries,
         COUNT(DISTINCT b.medicine_id) AS medicines, COUNT(DISTINCT NULLIF(b.invoice_no, '')) AS invoices,
         SUM(${COST}) AS cost, SUM(${MRPV}) AS mrp_value, MAX(b.purchase_date) AS last_date
       FROM batches b LEFT JOIN stockists s ON s.id = b.stockist_id
       WHERE ${RANGE} GROUP BY b.stockist_id ORDER BY cost DESC`
    ).bind(...binds),
    env.DB.prepare(
      `SELECT b.id, b.purchase_date, b.invoice_no, b.batch_no, b.expiry, b.qty, b.pack_size, b.pack_unit, b.unit_name,
         b.purchase_rate, b.mrp, ${COST} AS cost, m.name AS medicine_name, COALESCE(s.name, '') AS stockist_name
       FROM batches b JOIN medicines m ON m.id = b.medicine_id LEFT JOIN stockists s ON s.id = b.stockist_id
       WHERE ${RANGE} ORDER BY b.purchase_date DESC, b.id DESC LIMIT ${registerLimit}`
    ).bind(...binds),
  ]);

  const by = new Map(bucketRes.results.map((r) => [r.k, r]));
  const buckets = keys.map((key) => {
    const r = by.get(key) || {};
    return { key, entries: r.entries || 0, cost: r2(r.cost), mrp_value: r2(r.mrp_value), no_rate: r.no_rate || 0 };
  });
  const sum = (f) => r2(buckets.reduce((s, b) => s + b[f], 0));
  const totals = {
    entries: buckets.reduce((s, b) => s + b.entries, 0),
    cost: sum('cost'),
    mrp_value: sum('mrp_value'),
    no_rate: buckets.reduce((s, b) => s + b.no_rate, 0),
    stockists: stockistRes.results.length,
  };

  return json({
    period, from, to, buckets, totals,
    by_stockist: stockistRes.results.map((s) => ({ ...s, cost: r2(s.cost), mrp_value: r2(s.mrp_value) })),
    entries: entriesRes.results.map((e) => ({ ...e, cost: e.cost == null ? null : r2(e.cost) })),
  });
}
