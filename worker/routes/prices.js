// Purchase-price comparison between stockists.
//
// Strip sizes differ between batches, so prices are compared PER LOOSE UNIT
// (purchase rate per pack ÷ units per pack), e.g. ₹/tablet.
//
// GET /api/admin/prices?threshold=10
//   medicines: per medicine, the latest rate from each stockist (+ min/max/history counts)
//   alerts:    'spread' – latest rates of different stockists differ by ≥ threshold %
//              'rise'   – a stockist's latest rate is ≥ threshold % above its previous one
import { istToday, json, round2 } from '../http.js';

const RECENT_DAYS = 365; // only purchases from the last year are compared between stockists

export async function summary({ env, url }) {
  const threshold = Math.min(100, Math.max(1, Number(url.searchParams.get('threshold')) || 10));
  const since = new Date(Date.parse(istToday()) - RECENT_DAYS * 86400000).toISOString().slice(0, 10);

  const { results } = await env.DB.prepare(
    `SELECT b.id, b.medicine_id, b.stockist_id, b.batch_no, b.purchase_rate, b.mrp, b.pack_size, b.pack_unit,
       b.unit_name, b.purchase_date,
       m.name AS medicine_name, m.type, m.pack_size AS med_pack_size, m.pack_unit AS med_pack_unit,
       m.unit_name AS med_unit_name, s.name AS stockist_name
     FROM batches b
     JOIN medicines m ON m.id = b.medicine_id
     LEFT JOIN stockists s ON s.id = b.stockist_id
     WHERE b.purchase_rate IS NOT NULL AND b.purchase_rate > 0
     ORDER BY b.medicine_id, b.purchase_date, b.id`
  ).all();

  // group purchases: medicine -> stockist -> [purchases oldest..newest]
  const byMedicine = new Map();
  for (const r of results) {
    if (!byMedicine.has(r.medicine_id)) byMedicine.set(r.medicine_id, { rows: [], info: r });
    byMedicine.get(r.medicine_id).rows.push({
      batch_id: r.id,
      stockist_id: r.stockist_id,
      stockist_name: r.stockist_name || 'No stockist',
      batch_no: r.batch_no,
      date: r.purchase_date,
      rate: r.purchase_rate,
      pack_size: r.pack_size,
      pack_unit: r.pack_unit,
      unit_rate: r.purchase_rate / r.pack_size,
      mrp_unit: r.mrp / r.pack_size,
    });
  }

  const medicines = [];
  const alerts = [];

  for (const [medicineId, { rows, info }] of byMedicine) {
    // the unit prices are compared in
    const unit = info.med_pack_size > 1 ? info.med_unit_name : info.med_pack_unit;

    const stockistMap = new Map();
    for (const p of rows) {
      const key = p.stockist_id ?? 0;
      if (!stockistMap.has(key)) stockistMap.set(key, []);
      stockistMap.get(key).push(p);
    }

    const stockists = [...stockistMap.values()].map((list) => {
      const last = list[list.length - 1];
      const prev = list.length > 1 ? list[list.length - 2] : null;
      const unitRates = list.map((p) => p.unit_rate);
      return {
        stockist_id: last.stockist_id,
        stockist_name: last.stockist_name,
        purchases: list.length,
        last_date: last.date,
        last_batch: last.batch_no,
        last_batch_id: last.batch_id,
        last_rate: last.rate,
        last_pack_size: last.pack_size,
        last_pack_unit: last.pack_unit,
        last_unit_rate: round2(last.unit_rate * 100) / 100, // 4 decimals for small tablet prices
        prev_unit_rate: prev ? round2(prev.unit_rate * 100) / 100 : null,
        change_pct: prev ? round2(((last.unit_rate - prev.unit_rate) / prev.unit_rate) * 100) : null,
        min_unit_rate: round2(Math.min(...unitRates) * 100) / 100,
        max_unit_rate: round2(Math.max(...unitRates) * 100) / 100,
        margin_pct: last.mrp_unit > 0 ? round2(((last.mrp_unit - last.unit_rate) / last.mrp_unit) * 100) : null,
        recent: last.date >= since,
      };
    });
    stockists.sort((a, b) => a.last_unit_rate - b.last_unit_rate);

    const recent = stockists.filter((s) => s.recent);
    const best = recent[0] || null;
    const worst = recent[recent.length - 1] || null;
    const spread = best && worst && recent.length > 1 ? round2(((worst.last_unit_rate - best.last_unit_rate) / best.last_unit_rate) * 100) : 0;
    for (const s of stockists) {
      s.vs_best_pct = best && s.recent ? round2(((s.last_unit_rate - best.last_unit_rate) / best.last_unit_rate) * 100) : null;
      s.is_best = !!best && s === best && recent.length > 1;
    }

    const med = {
      medicine_id: medicineId,
      name: info.medicine_name,
      type: info.type,
      unit,
      stockist_count: stockists.length,
      purchases: rows.length,
      best,
      spread_pct: spread,
      stockists,
    };
    medicines.push(med);

    if (spread >= threshold) {
      alerts.push({
        key: `spread:${medicineId}:${recent.map((s) => s.last_batch_id).join('-')}`,
        type: 'spread',
        medicine_id: medicineId,
        medicine_name: info.medicine_name,
        unit,
        pct: spread,
        best: { name: best.stockist_name, unit_rate: best.last_unit_rate, date: best.last_date },
        worst: { name: worst.stockist_name, unit_rate: worst.last_unit_rate, date: worst.last_date },
      });
    }
    for (const s of stockists) {
      if (s.recent && s.change_pct != null && s.change_pct >= threshold) {
        alerts.push({
          key: `rise:${medicineId}:${s.last_batch_id}`,
          type: 'rise',
          medicine_id: medicineId,
          medicine_name: info.medicine_name,
          unit,
          pct: s.change_pct,
          stockist: s.stockist_name,
          from: s.prev_unit_rate,
          to: s.last_unit_rate,
          date: s.last_date,
        });
      }
    }
  }

  medicines.sort((a, b) => b.spread_pct - a.spread_pct || a.name.localeCompare(b.name));
  alerts.sort((a, b) => b.pct - a.pct);
  return json({ threshold, since, medicines, alerts });
}
