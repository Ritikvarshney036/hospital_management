import { api } from '../../api.js';
import { ExpiryTag, Loading, fmtStock, money, useLoad } from '../ui.jsx';

function BatchTable({ rows }) {
  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            <th>Medicine</th>
            <th>Batch</th>
            <th>Expiry</th>
            <th className="num">Qty</th>
            <th>Stockist</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <td><strong>{b.medicine_name}</strong></td>
              <td className="mono">{b.batch_no}</td>
              <td><ExpiryTag expiry={b.expiry} /></td>
              <td className="num">{fmtStock(b.qty_left, b.pack_size, b.pack_unit, b.unit_name)}</td>
              <td className="muted">{b.stockist_name || '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function Dashboard({ go }) {
  const { data, loading } = useLoad(() => api.dashboard(), []);
  if (loading && !data) return <Loading />;
  if (!data) return null;

  return (
    <div className="page-stack">
      <div className="admin-stats">
        <div className="stat accent">
          <strong>{money(data.today.amount)}</strong>
          <span>Today's sales · {data.today.count} bill{data.today.count === 1 ? '' : 's'}</span>
        </div>
        <div className="stat">
          <strong>{money(data.month.amount)}</strong>
          <span>This month · {data.month.count} bills</span>
        </div>
        <div className={`stat ${data.low_stock.length ? 'warn' : ''}`}>
          <strong>{data.low_stock.length}</strong>
          <span>Low / out of stock</span>
        </div>
        <div className={`stat ${data.expired.length ? 'bad' : data.expiring.length ? 'warn' : ''}`}>
          <strong>{data.expiring.length + data.expired.length}</strong>
          <span>Expired or expiring ≤ {data.alert_months} months</span>
        </div>
      </div>

      <div className="quick-actions">
        <button className="btn primary" onClick={() => go('billing')}>🧾 New bill</button>
        <button className="btn ghost" onClick={() => go('stock')}>📦 Add stock</button>
        <button className="btn ghost" onClick={() => go('medicines')}>💊 Medicines ({data.medicine_count})</button>
      </div>

      {data.expired.length > 0 && (
        <section className="admin-card danger-card">
          <h2>⛔ Expired stock: remove from shelf ({data.expired.length})</h2>
          <p className="muted small">These batches cannot be billed. Return them to the stockist or set their stock to 0.</p>
          <BatchTable rows={data.expired} />
        </section>
      )}

      <section className="admin-card">
        <h2>⏳ Expiring in the next {data.alert_months} months</h2>
        {data.expiring.length ? <BatchTable rows={data.expiring} /> : <p className="muted">Nothing expiring soon 👍</p>}
      </section>

      <section className="admin-card">
        <h2>📉 Low stock</h2>
        {data.low_stock.length ? (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th className="num">In stock</th>
                  <th className="num">Alert level</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.low_stock.map((m) => (
                  <tr key={m.id}>
                    <td><strong>{m.name}</strong> <small className="muted">{m.type}</small></td>
                    <td className={`num ${m.stock === 0 ? 'text-bad' : 'text-warn'}`}>
                      {fmtStock(m.stock, m.pack_size, m.pack_unit, m.unit_name)}
                    </td>
                    <td className="num muted">{m.min_stock} {m.pack_unit}</td>
                    <td className="num">
                      <button className="btn ghost sm" onClick={() => go('stock', { medicineId: m.id })}>+ Add stock</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">All medicines are above their alert level 👍</p>
        )}
      </section>
    </div>
  );
}
