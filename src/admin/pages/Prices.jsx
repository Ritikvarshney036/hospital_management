// Compare purchase prices of each medicine across stockists (per loose unit, e.g. ₹/tablet)
import { Fragment, useMemo, useState } from 'react';
import { api } from '../../api.js';
import { Loading, fmtDate, fmtPacking, money, useLoad } from '../ui.jsx';
import { PRICE_ALERT_PCT, alertText, dismissAlert, restoreAlerts, unitPrice, usePriceData } from '../priceAlerts.js';

const Pct = ({ value, good = 'down' }) => {
  if (value == null) return <span className="muted">—</span>;
  if (Math.abs(value) < 0.01) return <span className="muted">0%</span>;
  const up = value > 0;
  const bad = good === 'down' ? up : !up;
  return <span className={bad ? 'text-bad' : 'text-good'}>{up ? '▲' : '▼'} {Math.abs(value).toFixed(1)}%</span>;
};

function History({ medicineId, unit }) {
  const { data, loading } = useLoad(() => api.batches({ medicine_id: medicineId }), [medicineId]);
  if (loading && !data) return <Loading />;
  const rows = (data || [])
    .filter((b) => b.purchase_rate != null)
    .sort((a, b) => b.purchase_date.localeCompare(a.purchase_date) || b.id - a.id);
  if (!rows.length) return null;
  return (
    <>
      <h3 className="sub-head">Purchase history</h3>
      <div className="table-wrap">
        <table className="data-table inner">
          <thead>
            <tr>
              <th>Date</th>
              <th>Stockist</th>
              <th>Batch</th>
              <th>Packing</th>
              <th className="num">Rate / pack</th>
              <th className="num">Rate / {unit}</th>
              <th className="num">MRP / pack</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id}>
                <td className="nowrap">{fmtDate(b.purchase_date)}</td>
                <td>{b.stockist_name || '—'}</td>
                <td className="mono">{b.batch_no}</td>
                <td className="small">{fmtPacking(b)}</td>
                <td className="num">{money(b.purchase_rate)}</td>
                <td className="num"><strong>{unitPrice(b.purchase_rate / b.pack_size)}</strong></td>
                <td className="num muted">{money(b.mrp)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function Compare({ med }) {
  return (
    <div className="compare">
      <div className="table-wrap">
        <table className="data-table inner">
          <thead>
            <tr>
              <th>Stockist</th>
              <th className="num">Latest / {med.unit}</th>
              <th className="num">vs best</th>
              <th className="num">Last rate</th>
              <th className="num">Change</th>
              <th className="num">Lowest – highest</th>
              <th className="num">Margin</th>
              <th>Last bought</th>
            </tr>
          </thead>
          <tbody>
            {med.stockists.map((s) => (
              <tr key={s.stockist_id ?? 0} className={s.is_best ? 'best-row' : s.recent ? '' : 'dim'}>
                <td>
                  <strong>{s.stockist_name}</strong> {s.is_best && <span className="tag good">Best price</span>}
                  {!s.recent && <span className="tag">old</span>}
                  <div className="muted small">{s.purchases} purchase{s.purchases > 1 ? 's' : ''}</div>
                </td>
                <td className="num"><strong>{unitPrice(s.last_unit_rate)}</strong></td>
                <td className="num">{s.is_best ? <span className="text-good">—</span> : <Pct value={s.vs_best_pct} />}</td>
                <td className="num small">
                  {money(s.last_rate)} / {s.last_pack_unit}
                  {s.last_pack_size > 1 && ` of ${s.last_pack_size}`}
                </td>
                <td className="num"><Pct value={s.change_pct} /></td>
                <td className="num small">
                  {unitPrice(s.min_unit_rate)} – {unitPrice(s.max_unit_rate)}
                </td>
                <td className="num small">{s.margin_pct != null ? `${s.margin_pct.toFixed(0)}%` : '—'}</td>
                <td className="nowrap small">{fmtDate(s.last_date)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <History medicineId={med.medicine_id} unit={med.unit} />
    </div>
  );
}

export default function Prices({ params }) {
  const { data, alerts, dismissedCount } = usePriceData();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('multi');
  const [open, setOpen] = useState(params.medicineId ?? null);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (data?.medicines || []).filter(
      (m) =>
        (!q || m.name.toLowerCase().includes(q) || m.stockists.some((s) => s.stockist_name.toLowerCase().includes(q))) &&
        (filter === 'all' || (filter === 'multi' && m.stockist_count > 1) || (filter === 'diff' && m.spread_pct >= PRICE_ALERT_PCT))
    );
  }, [data, query, filter]);

  if (!data) return <Loading />;

  const openMedicine = (id) => {
    setOpen(id);
    setFilter('all');
    setQuery('');
    setTimeout(() => document.getElementById(`price-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  };

  return (
    <div className="page-stack">
      <section className={`admin-card ${alerts.length ? 'alert-card' : ''}`}>
        <div className="list-head">
          <h2>⚠️ Price alerts {alerts.length > 0 && <small className="muted">({alerts.length})</small>}</h2>
          {dismissedCount > 0 && (
            <button className="link-btn small" onClick={restoreAlerts}>Show {dismissedCount} dismissed</button>
          )}
        </div>
        <p className="muted small">
          Shown when stockists' latest prices for a medicine differ by {PRICE_ALERT_PCT}% or more, or a stockist raises its
          price by {PRICE_ALERT_PCT}% or more. Prices are compared per tablet / unit, so different strip sizes compare fairly.
        </p>
        {alerts.length === 0 ? (
          <p className="muted">No price alerts 👍</p>
        ) : (
          <ul className="alert-list">
            {alerts.map((a) => (
              <li key={a.key} className={a.type}>
                <span className="alert-pct">{a.type === 'rise' ? '▲' : '↔'} {a.pct.toFixed(1)}%</span>
                <span className="alert-body">
                  <strong>{a.medicine_name}</strong>
                  <span className="muted small">{a.type === 'rise' ? 'Price increase' : 'Price difference between stockists'}</span>
                  <span>{alertText(a)}</span>
                </span>
                <span className="alert-actions">
                  <button className="btn ghost sm" onClick={() => openMedicine(a.medicine_id)}>Compare</button>
                  <button className="btn ghost sm" onClick={() => dismissAlert(a.key)} title="Hide this alert">Dismiss</button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="admin-card">
        <div className="list-head">
          <h2>Compare by medicine</h2>
          <div className="list-tools">
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="multi">Bought from 2+ stockists</option>
              <option value="diff">Price difference ≥ {PRICE_ALERT_PCT}%</option>
              <option value="all">All medicines</option>
            </select>
            <div className="search">
              <span>🔍</span>
              <input type="search" placeholder="Medicine or stockist…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
        </div>
        {list.length === 0 ? (
          <p className="muted">
            {data.medicines.length
              ? 'Nothing matches. Try "All medicines".'
              : 'No purchase rates yet. Enter the purchase rate in Stock In to compare stockists.'}
          </p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th className="num">Stockists</th>
                  <th>Best price</th>
                  <th className="num">Difference</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <Fragment key={m.medicine_id}>
                    <tr id={`price-${m.medicine_id}`} className={`clickable ${open === m.medicine_id ? 'open' : ''}`}
                      onClick={() => setOpen(open === m.medicine_id ? null : m.medicine_id)}>
                      <td>
                        <span className="caret">{open === m.medicine_id ? '▾' : '▸'}</span> <strong>{m.name}</strong>
                        <div className="muted small indent">{m.purchases} purchases · compared per {m.unit}</div>
                      </td>
                      <td className="num">{m.stockist_count}</td>
                      <td>
                        {m.best ? (
                          <>
                            <strong>{unitPrice(m.best.last_unit_rate)}/{m.unit}</strong>
                            <div className="muted small">{m.best.stockist_name}</div>
                          </>
                        ) : '—'}
                      </td>
                      <td className="num">
                        {m.stockist_count > 1 ? (
                          <span className={m.spread_pct >= PRICE_ALERT_PCT ? 'text-bad' : 'muted'}>{m.spread_pct.toFixed(1)}%</span>
                        ) : <span className="muted">—</span>}
                      </td>
                    </tr>
                    {open === m.medicine_id && (
                      <tr className="expand-row">
                        <td colSpan={4}><Compare med={m} /></td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
