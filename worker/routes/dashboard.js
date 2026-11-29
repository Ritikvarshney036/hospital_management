import { addMonths, istMonth, istToday, json } from '../http.js';
import { ADMIN_MEDICINES_SQL } from './medicines.js';

const ALERT_MONTHS = 3; // "expiring soon" = within this many months

export async function summary({ env }) {
  const today = istToday();
  const thisMonth = istMonth();
  const soon = addMonths(thisMonth, ALERT_MONTHS);

  const BATCH_SELECT = `
    SELECT b.id, b.batch_no, b.expiry, b.qty_left, b.mrp, b.pack_size, b.pack_unit, b.unit_name,
      m.name AS medicine_name, s.name AS stockist_name
    FROM batches b JOIN medicines m ON m.id = b.medicine_id LEFT JOIN stockists s ON s.id = b.stockist_id`;

  const [todaySales, monthSales, meds, expiring, expired] = await env.DB.batch([
    env.DB.prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS amount FROM bills WHERE bill_date = ? AND status = 'active'`).bind(today),
    env.DB.prepare(`SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS amount FROM bills WHERE bill_date LIKE ? AND status = 'active'`).bind(`${thisMonth}-%`),
    env.DB.prepare(ADMIN_MEDICINES_SQL).bind(thisMonth),
    env.DB.prepare(`${BATCH_SELECT} WHERE b.qty_left > 0 AND b.expiry >= ? AND b.expiry <= ? ORDER BY b.expiry, m.name LIMIT 100`).bind(thisMonth, soon),
    env.DB.prepare(`${BATCH_SELECT} WHERE b.qty_left > 0 AND b.expiry < ? ORDER BY b.expiry, m.name LIMIT 100`).bind(thisMonth),
  ]);

  const medicines = meds.results;
  return json({
    today: todaySales.results[0],
    month: monthSales.results[0],
    medicine_count: medicines.length,
    // stock is in loose units; the alert level is in packs
    low_stock: medicines
      .filter((m) => m.stock <= m.min_stock * m.pack_size)
      .map(({ id, name, stock, min_stock, type, pack_size, pack_unit, unit_name }) => ({
        id, name, stock, min_stock, type, pack_size, pack_unit, unit_name,
      })),
    expiring: expiring.results,
    expired: expired.results,
    alert_months: ALERT_MONTHS,
  });
}
