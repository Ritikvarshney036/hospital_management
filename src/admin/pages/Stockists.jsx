import { useState } from 'react';
import { api } from '../../api.js';
import { Loading, useLoad, useToast } from '../ui.jsx';

const EMPTY = { name: '', phone: '', gstin: '', dl_no: '', address: '' };

export default function Stockists() {
  const notify = useToast();
  const { data, setData, loading } = useLoad(() => api.stockists(), []);
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const editing = form.id != null;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const saved = await api.saveStockist(form);
      setData((l) =>
        (editing ? l.map((s) => (s.id === saved.id ? saved : s)) : [...l, saved]).sort((a, b) => a.name.localeCompare(b.name))
      );
      notify(editing ? `Updated ${saved.name}` : `Added ${saved.name}`);
      setForm(EMPTY);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (s) => {
    if (!window.confirm(`Delete stockist “${s.name}”?`)) return;
    try {
      await api.deleteStockist(s.id);
      setData((l) => l.filter((x) => x.id !== s.id));
      notify(`Deleted ${s.name}`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="page-stack">
      <form className="admin-card form-grid" onSubmit={submit}>
        <h2 className="span-all">{editing ? `Edit: ${form.name}` : 'Add a stockist'}</h2>
        <label className="span-2">
          Stockist / distributor name *
          <input value={form.name} onChange={set('name')} required maxLength={120} placeholder="e.g. Aligarh Pharma Distributors" />
        </label>
        <label>
          Phone
          <input value={form.phone} onChange={set('phone')} maxLength={20} inputMode="tel" />
        </label>
        <label>
          GSTIN
          <input value={form.gstin} onChange={set('gstin')} maxLength={20} className="mono upper" />
        </label>
        <label>
          Drug licence no.
          <input value={form.dl_no} onChange={set('dl_no')} maxLength={80} />
        </label>
        <label className="span-2">
          Address
          <input value={form.address} onChange={set('address')} maxLength={250} />
        </label>
        <div className="form-actions span-all">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : '+ Add stockist'}</button>
          {editing && <button type="button" className="btn ghost" onClick={() => setForm(EMPTY)}>Cancel</button>}
        </div>
      </form>

      <section className="admin-card">
        <h2>Stockists</h2>
        {loading && !data ? (
          <Loading />
        ) : !data?.length ? (
          <p className="muted">No stockists yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>GSTIN</th>
                  <th>DL no.</th>
                  <th className="num">Batches</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.name}</strong>
                      {s.address && <div className="muted small">{s.address}</div>}
                    </td>
                    <td>{s.phone ? <a href={`tel:${s.phone}`}>{s.phone}</a> : '—'}</td>
                    <td className="mono">{s.gstin || '—'}</td>
                    <td className="small">{s.dl_no || '—'}</td>
                    <td className="num">{s.batch_count}</td>
                    <td className="num nowrap">
                      <button className="btn ghost sm" onClick={() => { setForm(s); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Edit</button>{' '}
                      <button className="btn danger sm" onClick={() => remove(s)} disabled={s.batch_count > 0} title={s.batch_count ? 'Has stock entries' : 'Delete'}>✕</button>
                    </td>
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
