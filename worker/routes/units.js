// Admin-defined units: pack units (Strip, Bottle, Box…) and loose units (Tablet, ml…)
import { HttpError, id, json, readJson, str } from '../http.js';

export async function list({ env }) {
  const { results } = await env.DB.prepare('SELECT id, name, kind FROM units ORDER BY kind, name COLLATE NOCASE').all();
  return json(results);
}

export async function create({ env, request }) {
  const body = await readJson(request);
  const name = str(body.name, 20);
  if (!name) throw new HttpError(400, 'Unit name is required');
  if (!['pack', 'loose'].includes(body.kind)) throw new HttpError(400, 'Choose pack unit or loose unit');
  const exists = await env.DB.prepare('SELECT id FROM units WHERE name = ? COLLATE NOCASE AND kind = ?')
    .bind(name, body.kind)
    .first();
  if (exists) throw new HttpError(409, `“${name}” already exists`);
  const row = await env.DB.prepare('INSERT INTO units (name, kind) VALUES (?, ?) RETURNING id, name, kind')
    .bind(name, body.kind)
    .first();
  return json(row, 201);
}

// Removing a unit only removes it from the dropdowns; saved medicines, batches and bills keep their text.
export async function remove({ env, params }) {
  const res = await env.DB.prepare('DELETE FROM units WHERE id = ?').bind(id(params[0], 'Unit id')).run();
  if (!res.meta.changes) throw new HttpError(404, 'Unit not found');
  return json({ ok: true });
}
