// Sales & purchase history by day / week / month / year, and purchases by stockist
import { useState } from 'react';
import { api } from '../../api.js';
import BarChart from '../BarChart.jsx';
import { Loading, fmtDate, fmtStock, money, todayISO, useLoad, useToast } from '../ui.jsx';

const PERIODS = [
  ['day', 'Daily'],
  ['week', 'Weekly'],
  ['month', 'Monthly'],
  ['year', 'Yearly'],
];

const isoDaysAgo = (n) => {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

function defaultRange(period) {
  const today = todayISO();
  const y = Number(today.slice(0, 4));
  const mo = Number(today.slice(5, 7));
  if (period === 'day') return { from: isoDaysAgo(29), to: today };
  if (period === 'week') return { from: isoDaysAgo(7 * 11), to: today };
  if (period === 'month') {
    const d = new Date(y, mo - 12, 1);
    return { from: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`, to: today };
  }
  return { from: `${y - 4}-01-01`, to: today };
}

const dt = (key) => new Date(`${key.length === 7 ? `${key}-01` : key}T00:00:00`);
const shortLabel = (period) => (b) =>
  period === 'day'
    ? dt(b.key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
    : period === 'week'
      ? dt(b.key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
      : period === 'month'
        ? dt(b.key).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
        : b.key;
const longLabel = (period, key) =>
  period === 'day'
    ? dt(key).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
    : period === 'week'
      ? `Week of ${dt(key).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`
      : period === 'month'
        ? dt(key).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })
        : key;

const compact = new Intl.NumberFormat('en-IN', { notation: 'compact', maximumFractionDigits: 1 });
const axisMoney = (v) => `₹${compact.format(v)}`;
const pct = (part, whole) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : '—');

/* ---------------- Sales ---------------- */
function SalesReport({ data, period }) {
  const t = data.totals;
  const rows = data.buckets.filter((b) => b.bills > 0).reverse();
  const noun = PERIODS.find((p) => p[0] === period)[1].toLowerCase();
  return (
    <>
      <div className="admin-stats">
        <div className="stat accent"><strong>{money(t.amount)}</strong><span>Total sales</span></div>
        <div className="stat"><strong>{t.bills}</strong><span>Bills · avg {money(t.avg_bill)}</span></div>
        <div className="stat">
          <strong>{money(t.profit)}</strong>
          <span>
            Gross profit{t.margin_pct != null && ` · ${t.margin_pct.toFixed(1)}%`}
            {t.amount > 0 && t.profit_coverage_pct < 99.5 && (
              <em className="stat-note"> (on {t.profit_coverage_pct.toFixed(0)}% of sales with a purchase rate)</em>
            )}
          </span>
        </div>
        <div className="stat"><strong>{money(t.gst)}</strong><span>GST included · discount {money(t.discount)}</span></div>
      </div>

      <section className="admin-card">
        <h2>Sales · {noun}</h2>
        <BarChart
          data={data.buckets}
          value={(b) => b.amount}
          axisFormat={axisMoney}
          label={shortLabel(period)}
          title={`Sales ${noun} from ${data.from} to ${data.to}`}
          tooltip={(b) => [longLabel(period, b.key), `Sales ${money(b.amount)}`, `${b.bills} bill${b.bills === 1 ? '' : 's'}`, `Profit ${money(b.profit)}`]}
        />
      </section>

      <section className="admin-card">
        <h2>Sales by {period}</h2>
        {rows.length === 0 ? (
          <p className="muted">No sales in this range.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{period === 'week' ? 'Week' : period === 'day' ? 'Date' : period === 'month' ? 'Month' : 'Year'}</th>
                  <th className="num">Bills</th>
                  <th className="num">Sales</th>
                  <th className="num">Profit</th>
                  <th className="num">GST</th>
                  <th className="num">Discount</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.key}>
                    <td><strong>{longLabel(period, b.key)}</strong></td>
                    <td className="num">{b.bills}</td>
                    <td className="num"><strong>{money(b.amount)}</strong></td>
                    <td className="num">{money(b.profit)}</td>
                    <td className="num muted">{money(b.gst)}</td>
                    <td className="num muted">{money(b.discount)}</td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td><strong>Total</strong></td>
                  <td className="num">{t.bills}</td>
                  <td className="num"><strong>{money(t.amount)}</strong></td>
                  <td className="num">{money(t.profit)}</td>
                  <td className="num">{money(t.gst)}</td>
                  <td className="num">{money(t.discount)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="report-grid">
        <section className="admin-card">
          <h2>Top selling medicines</h2>
          {data.top_medicines.length === 0 ? (
            <p className="muted">No sales in this range.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th className="num">Quantity</th>
                    <th className="num">Bills</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {data.top_medicines.map((m) => (
                    <tr key={m.medicine_id}>
                      <td><strong>{m.name}</strong></td>
                      <td className="num small">{fmtStock(m.units, m.pack_size || 1, m.pack_unit || 'Pack', m.unit_name || 'Unit')}</td>
                      <td className="num">{m.bills}</td>
                      <td className="num"><strong>{money(m.amount)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="admin-card">
          <h2>Payment modes</h2>
          {data.by_payment.length === 0 ? (
            <p className="muted">No sales in this range.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Mode</th>
                    <th className="num">Bills</th>
                    <th className="num">Amount</th>
                    <th className="num">Share</th>
                  </tr>
                </thead>
                <tbody>
                  {data.by_payment.map((p) => (
                    <tr key={p.mode}>
                      <td><strong>{p.mode}</strong></td>
                      <td className="num">{p.bills}</td>
                      <td className="num">{money(p.amount)}</td>
                      <td className="num">{pct(p.amount, t.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}

/* ---------------- Purchases ---------------- */
function PurchaseReport({ data, period, onPickStockist, stockistName }) {
  const t = data.totals;
  const rows = data.buckets.filter((b) => b.entries > 0).reverse();
  const noun = PERIODS.find((p) => p[0] === period)[1].toLowerCase();
  return (
    <>
      <div className="admin-stats">
        <div className="stat accent"><strong>{money(t.cost)}</strong><span>Purchase cost{stockistName && ` · ${stockistName}`}</span></div>
        <div className="stat"><strong>{t.entries}</strong><span>Stock entries (batches)</span></div>
        <div className="stat"><strong>{money(t.mrp_value)}</strong><span>MRP value of stock bought</span></div>
        <div className="stat"><strong>{t.stockists}</strong><span>Stockists</span></div>
      </div>
      {t.no_rate > 0 && (
        <p className="muted small note-line">
          ⓘ {t.no_rate} stock entr{t.no_rate === 1 ? 'y has' : 'ies have'} no purchase rate, so {t.no_rate === 1 ? 'its' : 'their'} cost
          is not counted. Add it with Edit in Stock In.
        </p>
      )}

      <section className="admin-card">
        <h2>Purchases · {noun}{stockistName && ` · ${stockistName}`}</h2>
        <BarChart
          data={data.buckets}
          value={(b) => b.cost}
          axisFormat={axisMoney}
          label={shortLabel(period)}
          title={`Purchases ${noun} from ${data.from} to ${data.to}`}
          tooltip={(b) => [longLabel(period, b.key), `Cost ${money(b.cost)}`, `${b.entries} entr${b.entries === 1 ? 'y' : 'ies'}`, `MRP value ${money(b.mrp_value)}`]}
        />
      </section>

      <section className="admin-card">
        <h2>By stockist</h2>
        {data.by_stockist.length === 0 ? (
          <p className="muted">No purchases in this range.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Stockist</th>
                  <th className="num">Entries</th>
                  <th className="num">Medicines</th>
                  <th className="num">Invoices</th>
                  <th className="num">Cost</th>
                  <th className="num">Share</th>
                  <th>Last purchase</th>
                </tr>
              </thead>
              <tbody>
                {data.by_stockist.map((s) => (
                  <tr key={s.stockist_id ?? 'none'} className="clickable" onClick={() => onPickStockist(s.stockist_id ?? 'none')}>
                    <td><strong>{s.name}</strong></td>
                    <td className="num">{s.entries}</td>
                    <td className="num">{s.medicines}</td>
                    <td className="num">{s.invoices}</td>
                    <td className="num"><strong>{money(s.cost)}</strong></td>
                    <td className="num">{pct(s.cost, t.cost)}</td>
                    <td className="nowrap small">{fmtDate(s.last_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <h2>Purchases by {period}</h2>
        {rows.length === 0 ? (
          <p className="muted">No purchases in this range.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>{period === 'week' ? 'Week' : period === 'day' ? 'Date' : period === 'month' ? 'Month' : 'Year'}</th>
                  <th className="num">Entries</th>
                  <th className="num">Cost</th>
                  <th className="num">MRP value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.key}>
                    <td><strong>{longLabel(period, b.key)}</strong></td>
                    <td className="num">{b.entries}</td>
                    <td className="num"><strong>{money(b.cost)}</strong></td>
                    <td className="num muted">{money(b.mrp_value)}</td>
                  </tr>
                ))}
                <tr className="total-row">
                  <td><strong>Total</strong></td>
                  <td className="num">{t.entries}</td>
                  <td className="num"><strong>{money(t.cost)}</strong></td>
                  <td className="num">{money(t.mrp_value)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="admin-card">
        <h2>Purchase register {data.entries.length >= 300 && <small className="muted">(latest 300)</small>}</h2>
        {data.entries.length === 0 ? (
          <p className="muted">No purchases in this range.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Date</th>
                  <th>Stockist</th>
                  <th>Invoice</th>
                  <th>Batch</th>
                  <th className="num">Quantity</th>
                  <th className="num">Rate</th>
                  <th className="num">Cost</th>
                </tr>
              </thead>
              <tbody>
                {data.entries.map((e) => (
                  <tr key={e.id}>
                    <td><strong>{e.medicine_name}</strong></td>
                    <td className="nowrap">{fmtDate(e.purchase_date)}</td>
                    <td>{e.stockist_name || '—'}</td>
                    <td className="small">{e.invoice_no || '—'}</td>
                    <td className="mono">{e.batch_no}</td>
                    <td className="num small">{fmtStock(e.qty, e.pack_size, e.pack_unit, e.unit_name)}</td>
                    <td className="num small">{e.purchase_rate != null ? `${money(e.purchase_rate)}/${e.pack_unit}` : '—'}</td>
                    <td className="num"><strong>{e.cost != null ? money(e.cost) : '—'}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/* ---------------- Page ---------------- */
export default function Reports() {
  const [view, setView] = useState('sales');
  const [period, setPeriod] = useState('day');
  const [range, setRange] = useState(() => defaultRange('day'));
  const [stockist, setStockist] = useState('');
  const { data: stockists } = useLoad(() => api.stockists(), []);

  const params = { period, ...range };
  const { data, loading } = useLoad(
    () => (view === 'sales' ? api.salesReport(params) : api.purchaseReport({ ...params, stockist_id: stockist })),
    [view, period, range.from, range.to, stockist]
  );

  const changePeriod = (p) => {
    setPeriod(p);
    setRange(defaultRange(p));
  };
  const notify = useToast();
  const [exporting, setExporting] = useState(false);

  // Download exactly what is selected on screen as an .xlsx file
  const downloadExcel = async () => {
    setExporting(true);
    try {
      const { exportSalesReport, exportPurchaseReport } = await import('../exportExcel.js');
      if (view === 'sales') {
        await exportSalesReport(data, longLabel);
      } else {
        // fetch the full purchase register (the page only shows the latest 300)
        const full = await api.purchaseReport({ ...params, stockist_id: stockist, register_limit: 10000 });
        await exportPurchaseReport(full, longLabel, stockistName);
      }
      notify('Excel file downloaded');
    } catch (err) {
      notify(`Could not create the Excel file: ${err.message}`, 'error');
    } finally {
      setExporting(false);
    }
  };

  const stockistName =
    stockist === 'none' ? 'No stockist' : stockist ? (stockists || []).find((s) => String(s.id) === String(stockist))?.name : '';
  const ready = data && data.period === period && (view === 'sales' ? 'top_medicines' in data : 'by_stockist' in data);

  return (
    <div className="page-stack">
      <div className="admin-card report-controls">
        <div className="seg" role="tablist" aria-label="Report">
          <button className={view === 'sales' ? 'on' : ''} onClick={() => setView('sales')}>🧾 Sales</button>
          <button className={view === 'purchases' ? 'on' : ''} onClick={() => setView('purchases')}>📦 Purchases</button>
        </div>
        <div className="seg" role="tablist" aria-label="Group by">
          {PERIODS.map(([p, l]) => (
            <button key={p} className={period === p ? 'on' : ''} onClick={() => changePeriod(p)}>{l}</button>
          ))}
        </div>
        <div className="range">
          <label>From<input type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })} /></label>
          <label>To<input type="date" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })} /></label>
          {view === 'purchases' && (
            <label>
              Stockist
              <select value={stockist} onChange={(e) => setStockist(e.target.value)}>
                <option value="">All stockists</option>
                {(stockists || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                <option value="none">No stockist</option>
              </select>
            </label>
          )}
        </div>
        <button className="btn primary excel-btn" onClick={downloadExcel} disabled={!ready || exporting}>
          {exporting ? 'Preparing…' : '⬇ Download Excel'}
        </button>
      </div>

      {!ready ? (
        <Loading />
      ) : view === 'sales' ? (
        <SalesReport data={data} period={period} />
      ) : (
        <PurchaseReport
          data={data}
          period={period}
          stockistName={stockistName}
          onPickStockist={(id) => {
            setStockist(String(id));
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
      {loading && ready && <div className="loading-veil">Updating…</div>}
    </div>
  );
}
