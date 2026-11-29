import { HttpError, id, json, readJson, str } from '../http.js';

function parseStockist(body) {
  const name = str(body.name, 120);
  if (!name) throw new HttpError(400, 'Stockist name is required');
  return {
    name,
    phone: str(body.phone, 20),
    gstin: str(body.gstin, 20).toUpperCase(),
    dl_no: str(body.dl_no, 80),
    address: str(body.address, 250),
  };
}

const SELECT = `
  SELECT s.*, COUNT(b.id) AS batch_count
  FROM stockists s LEFT JOIN batches b ON b.stockist_id = s.id`;

export async function list({ env }) {
  const { results } = await env.DB.prepare(`${SELECT} GROUP BY s.id ORDER BY s.name COLLATE NOCASE`).all();
  return json(results);
}

async function getOne(env, sid) {
  const row = await env.DB.prepare(`${SELECT} WHERE s.id = ? GROUP BY s.id`).bind(sid).first();
  if (!row) throw new HttpError(404, 'Stockist not found');
  return row;
}

export async function create({ env, request }) {
  const s = parseStockist(await readJson(request));
  const row = await env.DB.prepare(
    `INSERT INTO stockists (name, phone, gstin, dl_no, address) VALUES (?, ?, ?, ?, ?) RETURNING id`
  )
    .bind(s.name, s.phone, s.gstin, s.dl_no, s.address)
    .first();
  return json(await getOne(env, row.id), 201);
}

export async function update({ env, request, params }) {
  const sid = id(params[0], 'Stockist id');
  const s = parseStockist(await readJson(request));
  const res = await env.DB.prepare(
    `UPDATE stockists SET name = ?, phone = ?, gstin = ?, dl_no = ?, address = ?, updated_at = datetime('now')
     WHERE id = ?`
  )
    .bind(s.name, s.phone, s.gstin, s.dl_no, s.address, sid)
    .run();
  if (!res.meta.changes) throw new HttpError(404, 'Stockist not found');
  return json(await getOne(env, sid));
}

export async function remove({ env, params }) {
  const sid = id(params[0], 'Stockist id');
  const used = await env.DB.prepare('SELECT COUNT(*) AS n FROM batches WHERE stockist_id = ?').bind(sid).first();
  if (used.n > 0) throw new HttpError(409, 'This stockist has stock entries, so it cannot be deleted.');
  const res = await env.DB.prepare('DELETE FROM stockists WHERE id = ?').bind(sid).run();
  if (!res.meta.changes) throw new HttpError(404, 'Stockist not found');
  return json({ ok: true });
}
