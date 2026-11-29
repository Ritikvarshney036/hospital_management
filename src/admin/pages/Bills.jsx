import { useState } from 'react';
import { api } from '../../api.js';
import { Loading, billNo, fmtDate, fmtTime, money, todayISO, useLoad, useToast } from '../ui.jsx';
import BillView from './BillView.jsx';

export default function Bills() {
  const notify = useToast();
  const [filters, setFilters] = useState({ from: `${todayISO().slice(0, 7)}-01`, to: todayISO(), q: '' });
  const [applied, setApplied] = useState(filters);
  const { data, loading, reload } = useLoad(() => api.bills(applied), [applied]);
  const [viewing, setViewing] = useState(null);

  const open = async (id) => {
    try {
      setViewing(await api.bill(id));
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (viewing) {
    return (
      <BillView
        bill={viewing}
        backLabel="← All bills"
        onBack={() => {
          setViewing(null);
          reload();
        }}
      />
    );
  }

  const active = (data || []).filter((b) => b.status === 'active');
  const total = active.reduce((s, b) => s + b.total, 0);
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <div className="page-stack">
      <form className="admin-card filters" onSubmit={(e) => { e.preventDefault(); setApplied(filters); }}>
        <label>From<input type="date" value={filters.from} onChange={set('from')} /></label>
        <label>To<input type="date" value={filters.to} onChange={set('to')} /></label>
        <label className="grow">Search<input type="search" value={filters.q} onChange={set('q')} placeholder="Bill no, patient, phone, doctor" /></label>
        <button className="btn primary">Show</button>
      </form>

      <section className="admin-card">
        <div className="list-head">
          <h2>Bills</h2>
          {data && (
            <span className="muted">
              {active.length} bills · <strong className="text-strong">{money(total)}</strong>
            </span>
          )}
        </div>
        {loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <p className="muted">No bills for these dates.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Bill no.</th>
                  <th>Date</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th className="num">Items</th>
                  <th>Payment</th>
                  <th className="num">Total</th>
                </tr>
              </thead>
              <tbody>
                {data.map((b) => (
                  <tr key={b.id} className={`clickable ${b.status === 'cancelled' ? 'dim' : ''}`} onClick={() => open(b.id)}>
                    <td className="mono"><strong>{billNo(b.seq)}</strong>{b.status === 'cancelled' && <span className="tag bad">cancelled</span>}</td>
                    <td className="nowrap">{fmtDate(b.bill_date)} <span className="muted small">{fmtTime(b.created_at)}</span></td>
                    <td>{b.customer_name || '—'}{b.customer_phone && <div className="muted small">{b.customer_phone}</div>}</td>
                    <td>{b.doctor_name || '—'}</td>
                    <td className="num">{b.item_count}</td>
                    <td>{b.payment_mode}</td>
                    <td className="num"><strong>{money(b.total)}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
