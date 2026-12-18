import { MEDICINE_TYPES, GST_RATES } from '../../src/medicineTypes.js';
import { HttpError, id, istMonth, json, num, readJson, str } from '../http.js';

function parseMedicine(body) {
  const name = str(body.name, 120);
  if (!name) throw new HttpError(400, 'Medicine name is required');
  const gst = Number(body.gst_rate ?? 12);
  if (!GST_RATES.includes(gst)) throw new HttpError(400, `GST must be one of ${GST_RATES.join(', ')}`);
  return {
    name,
    type: MEDICINE_TYPES.includes(body.type) ? body.type : 'Other',
    details: str(body.details, 200),
    manufacturer: str(body.manufacturer, 100),
    hsn: str(body.hsn, 20),
    gst_rate: gst,
    rx: body.rx ? 1 : 0,
    on_website: body.on_website === false ? 0 : 1,
    min_stock: num(body.min_stock ?? 10, 'Low-stock alert level', { int: true, max: 100000 }),
    // Default packing, e.g. Strip of 10 Tablet (each batch can override it)
    pack_unit: str(body.pack_unit, 20) || 'Pack',
    unit_name: str(body.unit_name, 20) || 'Unit',
    pack_size: num(body.pack_size ?? 1, 'Units per pack', { int: true, min: 1, max: 10000 }),
    // Prices per pack (optional)
    mrp: num(body.mrp, 'MRP', { optional: true }),
    retail_price: num(body.retail_price, 'Retail price', { optional: true }),
    wholesale_price: num(body.wholesale_price, 'Wholesale price', { optional: true }),
  };
}

const toClient = (m) => ({ ...m, rx: !!m.rx, on_website: !!m.on_website });

// Medicine list with live stock figures (expired batches are not counted as stock).
export const ADMIN_MEDICINES_SQL = `
  SELECT m.*,
    COALESCE(SUM(CASE WHEN b.expiry >= ?1 THEN b.qty_left END), 0) AS stock,
    COALESCE(SUM(CASE WHEN b.expiry <  ?1 THEN b.qty_left END), 0) AS expired_stock,
    MIN(CASE WHEN b.qty_left > 0 AND b.expiry >= ?1 THEN b.expiry END) AS next_expiry,
    COUNT(b.id) AS batch_count
  FROM medicines m
  LEFT JOIN batches b ON b.medicine_id = m.id
  GROUP BY m.id
  ORDER BY m.name COLLATE NOCASE`;

// ---------- public (website) ----------
export async function publicList({ env }) {
  const { results } = await env.DB.prepare(
    `SELECT m.id, m.name, m.type, m.details, m.manufacturer, m.rx,
       m.retail_price, m.wholesale_price, m.pack_unit,
       EXISTS (SELECT 1 FROM batches b
               WHERE b.medicine_id = m.id AND b.qty_left > 0 AND b.expiry >= ?1) AS in_stock,
       (SELECT b.mrp FROM batches b
        WHERE b.medicine_id = m.id AND b.qty_left > 0 AND b.expiry >= ?1
        ORDER BY b.expiry, b.id LIMIT 1) AS price,
       (SELECT b.pack_unit FROM batches b
        WHERE b.medicine_id = m.id AND b.qty_left > 0 AND b.expiry >= ?1
        ORDER BY b.expiry, b.id LIMIT 1) AS price_unit
     FROM medicines m
     WHERE m.on_website = 1
     ORDER BY m.name COLLATE NOCASE`
  )
    .bind(istMonth())
    .all();
  return json(results.map((m) => ({ ...m, rx: !!m.rx, in_stock: !!m.in_stock })));
}

// ---------- admin ----------
export async function list({ env }) {
  const { results } = await env.DB.prepare(ADMIN_MEDICINES_SQL).bind(istMonth()).all();
  return json(results.map(toClient));
}

async function getOne(env, medId) {
  const row = await env.DB.prepare(
    ADMIN_MEDICINES_SQL.replace('GROUP BY m.id', 'WHERE m.id = ?2 GROUP BY m.id')
  )
    .bind(istMonth(), medId)
    .first();
  if (!row) throw new HttpError(404, 'Medicine not found');
  return toClient(row);
}

export async function create({ env, request }) {
  const m = parseMedicine(await readJson(request));
  const row = await env.DB.prepare(
    `INSERT INTO medicines (name, type, details, manufacturer, hsn, gst_rate, rx, on_website, min_stock,
       pack_unit, unit_name, pack_size, mrp, retail_price, wholesale_price)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
  )
    .bind(m.name, m.type, m.details, m.manufacturer, m.hsn, m.gst_rate, m.rx, m.on_website, m.min_stock,
      m.pack_unit, m.unit_name, m.pack_size, m.mrp, m.retail_price, m.wholesale_price)
    .first();
  return json(await getOne(env, row.id), 201);
}

export async function update({ env, request, params }) {
  const medId = id(params[0], 'Medicine id');
  const m = parseMedicine(await readJson(request));
  const res = await env.DB.prepare(
    `UPDATE medicines SET name = ?, type = ?, details = ?, manufacturer = ?, hsn = ?, gst_rate = ?,
       rx = ?, on_website = ?, min_stock = ?, pack_unit = ?, unit_name = ?, pack_size = ?,
       mrp = ?, retail_price = ?, wholesale_price = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(m.name, m.type, m.details, m.manufacturer, m.hsn, m.gst_rate, m.rx, m.on_website, m.min_stock,
      m.pack_unit, m.unit_name, m.pack_size, m.mrp, m.retail_price, m.wholesale_price, medId)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'Medicine not found');
  return json(await getOne(env, medId));
}

export async function remove({ env, params }) {
  const medId = id(params[0], 'Medicine id');
  // Bills keep a link to the medicine and batch they sold, so a sold medicine must stay.
  const sold = await env.DB.prepare('SELECT COUNT(*) AS n FROM bill_items WHERE medicine_id = ?').bind(medId).first();
  if (sold.n > 0) {
    throw new HttpError(
      409,
      'This medicine is on saved bills, so it cannot be deleted. Untick "Show on website" to hide it instead.'
    );
  }
  // Never sold: delete its stock batches and the medicine together.
  const [batchRes, medRes] = await env.DB.batch([
    env.DB.prepare('DELETE FROM batches WHERE medicine_id = ?').bind(medId),
    env.DB.prepare('DELETE FROM medicines WHERE id = ?').bind(medId),
  ]);
  if (!medRes.meta.changes) throw new HttpError(404, 'Medicine not found');
  return json({ ok: true, batches_deleted: batchRes.meta.changes || 0 });
}

// Bulk price update: PUT /api/admin/medicines/prices
//   body: { items: [{ id, mrp, retail_price, wholesale_price }, …] }  (empty price = clear it)
const MAX_BULK = 500;
export async function updatePrices({ env, request }) {
  const body = await readJson(request);
  const items = Array.isArray(body.items) ? body.items : [];
  if (!items.length) throw new HttpError(400, 'No prices to save');
  if (items.length > MAX_BULK) throw new HttpError(400, `Save at most ${MAX_BULK} medicines at a time`);
  const rows = items.map((it) => ({
    id: id(it?.id, 'Medicine id'),
    mrp: num(it?.mrp, 'MRP', { optional: true }),
    retail_price: num(it?.retail_price, 'Retail price', { optional: true }),
    wholesale_price: num(it?.wholesale_price, 'Wholesale price', { optional: true }),
  }));
  const stmt = env.DB.prepare(
    `UPDATE medicines SET mrp = ?, retail_price = ?, wholesale_price = ?, updated_at = datetime('now') WHERE id = ?`
  );
  const results = await env.DB.batch(rows.map((r) => stmt.bind(r.mrp, r.retail_price, r.wholesale_price, r.id)));
  const updated = results.reduce((n, r) => n + (r.meta?.changes || 0), 0);
  return json({ updated, name: `Bulk price update (${updated} medicines)` });
}
