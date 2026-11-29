// Stock entries: one row per purchased batch of a medicine.
import { HttpError, date, id, istToday, json, month, num, readJson, str } from '../http.js';

const SELECT = `
  SELECT b.*, m.name AS medicine_name, m.type AS medicine_type, s.name AS stockist_name,
    (SELECT COUNT(*) FROM bill_items i WHERE i.batch_id = b.id) AS times_sold
  FROM batches b
  JOIN medicines m ON m.id = b.medicine_id
  LEFT JOIN stockists s ON s.id = b.stockist_id`;

// Stock is stored in loose units: qty = packs bought × units per pack.
// MRP and purchase rate are per pack (as printed on the strip / bottle).
function parseBatch(body, { editing }) {
  const batch_no = str(body.batch_no, 40).toUpperCase();
  if (!batch_no) throw new HttpError(400, 'Batch number is required');
  const pack_size = num(body.pack_size ?? 1, 'Units per pack', { int: true, min: 1, max: 10000 });
  const packs = num(body.qty_packs, 'Quantity bought (packs)', { int: true, min: editing ? 0 : 1, max: 1_000_000 });
  const qty = packs * pack_size;
  return {
    pack_size,
    pack_unit: str(body.pack_unit, 20) || 'Pack',
    unit_name: str(body.unit_name, 20) || 'Unit',
    medicine_id: id(body.medicine_id, 'Medicine'),
    stockist_id: body.stockist_id ? id(body.stockist_id, 'Stockist') : null,
    batch_no,
    expiry: month(body.expiry, 'Expiry'),
    qty,
    // On create, all purchased stock is available. On edit, current stock can be corrected.
    qty_left: editing ? num(body.qty_left, 'Current stock', { int: true, max: 10_000_000 }) : qty,
    purchase_rate: num(body.purchase_rate, 'Purchase rate', { optional: true, max: 1_000_000 }),
    mrp: num(body.mrp, 'MRP', { min: 0.01, max: 1_000_000 }),
    invoice_no: str(body.invoice_no, 40),
    purchase_date: body.purchase_date ? date(body.purchase_date, 'Purchase date') : istToday(),
  };
}

async function checkRefs(env, b) {
  const med = await env.DB.prepare('SELECT id FROM medicines WHERE id = ?').bind(b.medicine_id).first();
  if (!med) throw new HttpError(400, 'Selected medicine does not exist');
  if (b.stockist_id) {
    const s = await env.DB.prepare('SELECT id FROM stockists WHERE id = ?').bind(b.stockist_id).first();
    if (!s) throw new HttpError(400, 'Selected stockist does not exist');
  }
}

async function getOne(env, bid) {
  const row = await env.DB.prepare(`${SELECT} WHERE b.id = ?`).bind(bid).first();
  if (!row) throw new HttpError(404, 'Batch not found');
  return row;
}

// GET /api/admin/batches?medicine_id=&available=1&limit=
export async function list({ env, url }) {
  const where = [];
  const binds = [];
  const medicineId = url.searchParams.get('medicine_id');
  if (medicineId) {
    where.push('b.medicine_id = ?');
    binds.push(id(medicineId, 'Medicine id'));
  }
  if (url.searchParams.get('available') === '1') where.push('b.qty_left > 0');
  const limit = Math.min(Number(url.searchParams.get('limit')) || 200, 500);
  // For one medicine: earliest expiry first (that's the order to sell in). Otherwise newest first.
  const order = medicineId ? 'b.expiry, b.id' : 'b.created_at DESC, b.id DESC';
  const { results } = await env.DB.prepare(
    `${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY ${order} LIMIT ${limit}`
  )
    .bind(...binds)
    .all();
  return json(results);
}

export async function create({ env, request }) {
  const b = parseBatch(await readJson(request), { editing: false });
  await checkRefs(env, b);
  const row = await env.DB.prepare(
    `INSERT INTO batches (medicine_id, stockist_id, batch_no, expiry, qty, qty_left, purchase_rate, mrp, invoice_no,
       purchase_date, pack_size, pack_unit, unit_name)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
  )
    .bind(b.medicine_id, b.stockist_id, b.batch_no, b.expiry, b.qty, b.qty_left, b.purchase_rate, b.mrp, b.invoice_no,
      b.purchase_date, b.pack_size, b.pack_unit, b.unit_name)
    .first();
  return json(await getOne(env, row.id), 201);
}

export async function update({ env, request, params }) {
  const bid = id(params[0], 'Batch id');
  const b = parseBatch(await readJson(request), { editing: true });
  await checkRefs(env, b);
  const res = await env.DB.prepare(
    `UPDATE batches SET medicine_id = ?, stockist_id = ?, batch_no = ?, expiry = ?, qty = ?, qty_left = ?,
       purchase_rate = ?, mrp = ?, invoice_no = ?, purchase_date = ?, pack_size = ?, pack_unit = ?, unit_name = ?,
       updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(b.medicine_id, b.stockist_id, b.batch_no, b.expiry, b.qty, b.qty_left, b.purchase_rate, b.mrp, b.invoice_no,
      b.purchase_date, b.pack_size, b.pack_unit, b.unit_name, bid)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'Batch not found');
  return json(await getOne(env, bid));
}

export async function remove({ env, params }) {
  const bid = id(params[0], 'Batch id');
  const sold = await env.DB.prepare('SELECT COUNT(*) AS n FROM bill_items WHERE batch_id = ?').bind(bid).first();
  if (sold.n > 0) {
    throw new HttpError(409, 'This batch is on saved bills, so it cannot be deleted. Edit it and set current stock to 0 instead.');
  }
  const res = await env.DB.prepare('DELETE FROM batches WHERE id = ?').bind(bid).run();
  if (!res.meta.changes) throw new HttpError(404, 'Batch not found');
  return json({ ok: true });
}
