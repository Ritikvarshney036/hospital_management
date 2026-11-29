// Sales bills. Prices, GST and totals are always worked out here from the
// batch MRP, never taken from the browser.
import { PAYMENT_MODES } from '../../src/medicineTypes.js';
import { HttpError, date, istMonth, istToday, json, num, readJson, round2, str } from '../http.js';

const MAX_ITEMS = 100;

function parseBill(body) {
  if (!Array.isArray(body.items) || body.items.length === 0) throw new HttpError(400, 'Add at least one medicine to the bill');
  if (body.items.length > MAX_ITEMS) throw new HttpError(400, `A bill can have at most ${MAX_ITEMS} lines`);

  // Each line sells either whole packs (unit = 'pack') or loose units (unit = 'loose').
  // Repeated lines of the same batch + unit are merged.
  const lines = new Map();
  for (const it of body.items) {
    const batchId = num(it?.batch_id, 'Batch', { int: true, min: 1, max: Number.MAX_SAFE_INTEGER });
    const qty = num(it?.qty, 'Quantity', { int: true, min: 1, max: 100000 });
    const unit = it?.unit === 'loose' ? 'loose' : 'pack';
    const key = `${batchId}:${unit}`;
    const prev = lines.get(key);
    lines.set(key, { batchId, unit, qty: (prev?.qty || 0) + qty });
  }

  return {
    customer_name: str(body.customer_name, 100),
    customer_phone: str(body.customer_phone, 20),
    doctor_name: str(body.doctor_name, 100),
    payment_mode: PAYMENT_MODES.includes(body.payment_mode) ? body.payment_mode : 'Cash',
    discount_pct: num(body.discount_pct ?? 0, 'Discount %', { max: 100 }),
    lines: [...lines.values()],
  };
}

// Work out one bill line. MRP is per pack and already includes GST, so GST is
// taken out of the amount. Loose units cost MRP ÷ units per pack.
function line(batch, sellQty, unit, discountPct) {
  const loose = unit === 'loose' && batch.pack_size > 1;
  const units = loose ? sellQty : sellQty * batch.pack_size; // taken out of stock
  const gross = round2((batch.mrp * units) / batch.pack_size);
  const discount = round2((gross * discountPct) / 100);
  const amount = round2(gross - discount);
  const taxable = round2((amount * 100) / (100 + batch.gst_rate));
  return {
    medicine_id: batch.medicine_id,
    batch_id: batch.id,
    name: batch.name,
    hsn: batch.hsn,
    batch_no: batch.batch_no,
    expiry: batch.expiry,
    qty: units,
    sell_unit: loose ? 'loose' : 'pack',
    sell_qty: sellQty,
    unit_label: loose ? batch.unit_name : batch.pack_unit,
    pack_size: batch.pack_size,
    rate: loose ? round2(batch.mrp / batch.pack_size) : batch.mrp,
    mrp: batch.mrp,
    gst_rate: batch.gst_rate,
    gross,
    discount,
    amount,
    taxable,
    gst: round2(amount - taxable),
  };
}

async function getBill(env, billId) {
  const bill = await env.DB.prepare('SELECT * FROM bills WHERE id = ?').bind(billId).first();
  if (!bill) throw new HttpError(404, 'Bill not found');
  const { results } = await env.DB.prepare('SELECT * FROM bill_items WHERE bill_id = ? ORDER BY id').bind(billId).all();
  return { ...bill, items: results };
}

export async function create({ env, request }) {
  const b = parseBill(await readJson(request));
  const batchIds = [...new Set(b.lines.map((l) => l.batchId))];

  const { results: batches } = await env.DB.prepare(
    `SELECT b.id, b.medicine_id, b.batch_no, b.expiry, b.qty_left, b.mrp, b.pack_size, b.pack_unit, b.unit_name,
       m.name, m.hsn, m.gst_rate
     FROM batches b JOIN medicines m ON m.id = b.medicine_id
     WHERE b.id IN (${batchIds.map(() => '?').join(',')})`
  )
    .bind(...batchIds)
    .all();

  const thisMonth = istMonth();
  const lines = b.lines.map(({ batchId, unit, qty }) => {
    const batch = batches.find((x) => x.id === batchId);
    if (!batch) throw new HttpError(400, 'A selected batch no longer exists. Please refresh.');
    if (batch.expiry < thisMonth) {
      throw new HttpError(400, `${batch.name} batch ${batch.batch_no} is EXPIRED and cannot be sold`);
    }
    return line(batch, qty, unit, b.discount_pct);
  });

  // Stock check per batch, counting packs and loose lines of the same batch together.
  for (const batch of batches) {
    const needed = lines.filter((l) => l.batch_id === batch.id).reduce((s, l) => s + l.qty, 0);
    if (needed > batch.qty_left) {
      const left =
        batch.pack_size > 1
          ? `${Math.floor(batch.qty_left / batch.pack_size)} ${batch.pack_unit} + ${batch.qty_left % batch.pack_size} ${batch.unit_name} (${batch.qty_left} ${batch.unit_name})`
          : `${batch.qty_left} ${batch.pack_unit}`;
      throw new HttpError(400, `Only ${left} left of ${batch.name} batch ${batch.batch_no}`);
    }
  }

  const sum = (key) => round2(lines.reduce((s, l) => s + l[key], 0));
  const gross = sum('gross');
  const discount = sum('discount');
  const net = sum('amount');
  const total = Math.round(net);
  const billId = crypto.randomUUID();

  // One transaction: bill + items + stock reduction. The CHECK (qty_left >= 0) on
  // batches makes the whole thing roll back if stock ran out in the meantime.
  const stmts = [
    env.DB.prepare(
      `INSERT INTO bills (id, seq, bill_date, customer_name, customer_phone, doctor_name, payment_mode,
         discount_pct, gross, discount, net, gst_total, round_off, total)
       VALUES (?, (SELECT COALESCE(MAX(seq), 0) + 1 FROM bills), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(
      billId, istToday(), b.customer_name, b.customer_phone, b.doctor_name, b.payment_mode,
      b.discount_pct, gross, discount, net, sum('gst'), round2(total - net), total
    ),
  ];
  for (const l of lines) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO bill_items (bill_id, medicine_id, batch_id, name, hsn, batch_no, expiry, qty, mrp, gst_rate,
           gross, discount, amount, taxable, gst, sell_unit, sell_qty, unit_label, pack_size, rate)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        billId, l.medicine_id, l.batch_id, l.name, l.hsn, l.batch_no, l.expiry, l.qty, l.mrp, l.gst_rate,
        l.gross, l.discount, l.amount, l.taxable, l.gst, l.sell_unit, l.sell_qty, l.unit_label, l.pack_size, l.rate
      ),
      env.DB.prepare(`UPDATE batches SET qty_left = qty_left - ?, updated_at = datetime('now') WHERE id = ?`).bind(
        l.qty,
        l.batch_id
      )
    );
  }

  try {
    await env.DB.batch(stmts);
  } catch (err) {
    if (/CHECK constraint/i.test(String(err?.message))) {
      throw new HttpError(409, 'Stock changed while billing. Please refresh and try again.');
    }
    throw err;
  }
  return json(await getBill(env, billId), 201);
}

// GET /api/admin/bills?from=YYYY-MM-DD&to=YYYY-MM-DD&q=
export async function list({ env, url }) {
  const where = [];
  const binds = [];
  const from = url.searchParams.get('from');
  const to = url.searchParams.get('to');
  const q = str(url.searchParams.get('q'), 60);
  if (from) {
    where.push('bill_date >= ?');
    binds.push(date(from, 'From date'));
  }
  if (to) {
    where.push('bill_date <= ?');
    binds.push(date(to, 'To date'));
  }
  if (q) {
    const digits = q.replace(/\D/g, '');
    where.push(`(customer_name LIKE ? OR customer_phone LIKE ? OR doctor_name LIKE ?${digits ? ' OR seq = ?' : ''})`);
    binds.push(`%${q}%`, `%${q}%`, `%${q}%`);
    if (digits) binds.push(Number(digits));
  }
  const { results } = await env.DB.prepare(
    `SELECT b.*, (SELECT COUNT(*) FROM bill_items i WHERE i.bill_id = b.id) AS item_count
     FROM bills b ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     ORDER BY seq DESC LIMIT 300`
  )
    .bind(...binds)
    .all();
  return json(results);
}

export async function get({ env, params }) {
  return json(await getBill(env, params[0]));
}

// Cancelling puts the stock back into the same batches.
export async function cancel({ env, params }) {
  const bill = await getBill(env, params[0]);
  if (bill.status !== 'active') throw new HttpError(400, 'This bill is already cancelled');

  // Each restore only runs while the bill is still active, so a double click can't restore twice.
  const stmts = bill.items.map((it) =>
    env.DB.prepare(
      `UPDATE batches SET qty_left = qty_left + ?, updated_at = datetime('now')
       WHERE id = ? AND (SELECT status FROM bills WHERE id = ?) = 'active'`
    ).bind(it.qty, it.batch_id, bill.id)
  );
  stmts.push(
    env.DB.prepare(`UPDATE bills SET status = 'cancelled', cancelled_at = datetime('now') WHERE id = ? AND status = 'active'`).bind(
      bill.id
    )
  );
  await env.DB.batch(stmts);
  return json(await getBill(env, bill.id));
}
