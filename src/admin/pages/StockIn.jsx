// Stock entry: add a purchased batch (medicine + stockist + batch no + expiry + packing + qty + rates)
import { useState } from 'react';
import { api } from '../../api.js';
import {
  ExpiryTag, Loading, MedicinePicker, UnitSelect, fmtDate, fmtPacking, fmtStock, money, todayISO, useLoad, useToast,
} from '../ui.jsx';
import { PRICE_ALERT_PCT, notifyPriceDataChanged, unitPrice, usePriceData } from '../priceAlerts.js';

// Compares the rate being entered with the best recent rate from any stockist (per loose unit)
function PriceCheck({ med, rate, packSize, unit, stockistId }) {
  if (!med?.best) return null;
  const mine = Number(rate) > 0 ? Number(rate) / packSize : null;
  const best = med.best;
  const others = med.stockists.filter((s) => s.recent).slice(0, 4);
  const diff = mine != null ? ((mine - best.last_unit_rate) / best.last_unit_rate) * 100 : null;
  const sameAsBest = String(best.stockist_id ?? '') === String(stockistId || '');
  return (
    <div className={`price-check span-all ${diff != null && diff >= PRICE_ALERT_PCT ? 'bad' : diff != null && diff <= 0.01 ? 'good' : ''}`}>
      <strong>⚖️ Price check</strong>{' '}
      <span>
        Best recent price: <b>{unitPrice(best.last_unit_rate)}/{unit}</b> from {best.stockist_name} ({fmtDate(best.last_date)}).
      </span>{' '}
      {diff != null && (
        <span className="pc-verdict">
          {diff > 0.01
            ? `This rate is ${unitPrice(mine)}/${unit}: ${diff.toFixed(1)}% higher${sameAsBest ? ' than this stockist charged last time' : ''}.`
            : diff < -0.01
              ? `This rate is ${unitPrice(mine)}/${unit}: ${Math.abs(diff).toFixed(1)}% cheaper. New best price ✓`
              : `Same as the best price ✓`}
        </span>
      )}
      {others.length > 1 && (
        <div className="pc-others small">
          {others.map((s) => (
            <span key={s.stockist_id ?? 0}>{s.stockist_name}: {unitPrice(s.last_unit_rate)}</span>
          ))}
        </div>
      )}
    </div>
  );
}

// Usual packing and MRP of the medicine (pre-fills a new batch)
const packingOf = (m) => ({ pack_unit: m.pack_unit, pack_size: m.pack_size, unit_name: m.unit_name, mrp: m.mrp ?? '' });

const blank = (stockistId = '') => ({
  medicine_id: null,
  stockist_id: stockistId,
  batch_no: '',
  expiry: '',
  pack_unit: 'Strip',
  pack_size: 10,
  unit_name: 'Tablet',
  qty_packs: '',
  purchase_rate: '',
  mrp: '',
  invoice_no: '',
  purchase_date: todayISO(),
});

export default function StockIn({ params, go }) {
  const notify = useToast();
  const { data: meds } = useLoad(
    () =>
      api.medicines().then((list) => {
        // Pre-select the medicine when coming from "+ Stock" on the Medicines page
        if (params.medicineId && !params.editBatch) {
          const m = list.find((x) => x.id === params.medicineId);
          if (m) setForm((f) => ({ ...f, medicine_id: m.id, ...packingOf(m) }));
        }
        return list;
      }),
    []
  );
  const { data: stockists } = useLoad(() => api.stockists(), []);
  const { data: units } = useLoad(() => api.units(), []);
  const { data: recent, loading, reload } = useLoad(() => api.batches({ limit: 50 }), []);
  const { data: priceData } = usePriceData();

  const editBatch = params.editBatch;
  const [form, setForm] = useState(() =>
    editBatch
      ? {
          ...editBatch,
          stockist_id: editBatch.stockist_id ?? '',
          purchase_rate: editBatch.purchase_rate ?? '',
          qty_packs: Math.round(editBatch.qty / editBatch.pack_size),
        }
      : blank()
  );
  const [busy, setBusy] = useState(false);
  const editing = form.id != null;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setV = (k) => (v) => setForm({ ...form, [k]: v });

  const size = Math.max(1, Number(form.pack_size) || 1);
  const loose = size > 1;
  const totalUnits = (Number(form.qty_packs) || 0) * size;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.medicine_id) return notify('Choose a medicine first', 'error');
    setBusy(true);
    try {
      const saved = await api.saveBatch({ ...form, stockist_id: form.stockist_id || null });
      notifyPriceDataChanged();
      notify(
        editing
          ? `Updated batch ${saved.batch_no}`
          : `Added ${fmtStock(saved.qty, saved.pack_size, saved.pack_unit, saved.unit_name)} of ${saved.medicine_name} (batch ${saved.batch_no})`
      );
      if (editing) {
        go('medicines');
        return;
      }
      // Keep stockist, invoice and date for the next line of the same purchase bill.
      setForm({ ...blank(form.stockist_id), invoice_no: form.invoice_no, purchase_date: form.purchase_date });
      reload();
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (b) => {
    if (!window.confirm(`Delete batch ${b.batch_no} of ${b.medicine_name}?`)) return;
    try {
      await api.deleteBatch(b.id);
      notify(`Deleted batch ${b.batch_no}`);
      reload();
      notifyPriceDataChanged();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const margin =
    Number(form.mrp) > 0 && Number(form.purchase_rate) > 0
      ? Math.round(((form.mrp - form.purchase_rate) / form.mrp) * 100)
      : null;

  return (
    <div className="page-stack">
      <form className="admin-card form-grid" onSubmit={submit}>
        <h2 className="span-all">{editing ? `Edit batch ${editBatch.batch_no}` : 'Add stock (purchase entry)'}</h2>
        {!editing && (
          <p className="muted small span-all">
            Enter each batch you received. The same medicine can come from different stockists, each with its own batch
            number, expiry, strip size and MRP.
          </p>
        )}

        <label className="span-2">
          Medicine *
          {meds ? (
            <MedicinePicker
              medicines={meds}
              value={form.medicine_id}
              onSelect={(m) => setForm({ ...form, medicine_id: m.id, ...(editing ? {} : packingOf(m)) })}
              renderMeta={(m) => fmtPacking(m)}
              autoFocus={!editing && !params.medicineId}
            />
          ) : (
            <input disabled placeholder="Loading…" />
          )}
          <small className="muted">
            Not in the list? <button type="button" className="link-btn" onClick={() => go('medicines')}>Add a new medicine</button>
          </small>
        </label>

        <label>
          Stockist
          <select value={form.stockist_id} onChange={set('stockist_id')}>
            <option value="">— Select stockist —</option>
            {(stockists || []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <small className="muted">
            <button type="button" className="link-btn" onClick={() => go('stockists')}>+ New stockist</button>
          </small>
        </label>
        <label>
          Stockist invoice no.
          <input value={form.invoice_no} onChange={set('invoice_no')} placeholder="Optional" maxLength={40} />
        </label>

        <label>
          Batch number *
          <input value={form.batch_no} onChange={set('batch_no')} placeholder="e.g. PCM2405" required maxLength={40} className="mono upper" />
        </label>
        <label>
          Expiry (month) *
          <input type="month" value={form.expiry} onChange={set('expiry')} required />
        </label>
        <label>
          Purchase date
          <input type="date" value={form.purchase_date} onChange={set('purchase_date')} />
        </label>

        <fieldset className="packing span-all">
          <legend>Packing of this batch</legend>
          <label>
            Pack unit
            <UnitSelect units={units} kind="pack" value={form.pack_unit} onChange={setV('pack_unit')} />
          </label>
          <label>
            Units per pack
            <input type="number" min="1" step="1" value={form.pack_size} onChange={set('pack_size')} required />
          </label>
          <label>
            Loose unit
            <UnitSelect units={units} kind="loose" value={form.unit_name} onChange={setV('unit_name')} />
          </label>
          <p className="packing-note">
            {loose ? `1 ${form.pack_unit} = ${size} ${form.unit_name}` : `Sold as whole ${form.pack_unit} only`}
          </p>
        </fieldset>

        <label>
          {form.pack_unit} bought *
          <input type="number" min={editing ? 0 : 1} step="1" value={form.qty_packs} onChange={set('qty_packs')} required placeholder="e.g. 20" />
          {loose && totalUnits > 0 && <small className="muted">= {totalUnits} {form.unit_name}</small>}
        </label>
        {editing && (
          <label>
            Current stock ({loose ? form.unit_name : form.pack_unit})
            <input type="number" min="0" step="1" value={form.qty_left} onChange={set('qty_left')} required />
            <small className="muted">= {fmtStock(Number(form.qty_left) || 0, size, form.pack_unit, form.unit_name)}</small>
          </label>
        )}
        <label>
          MRP per {form.pack_unit} (₹) *
          <input type="number" min="0.01" step="0.01" value={form.mrp} onChange={set('mrp')} required />
          {loose && Number(form.mrp) > 0 && (
            <small className="muted">= {money(form.mrp / size)} per {form.unit_name}</small>
          )}
        </label>
        <label>
          Purchase rate per {form.pack_unit} (₹)
          <input type="number" min="0" step="0.01" value={form.purchase_rate} onChange={set('purchase_rate')} placeholder="Optional" />
          {margin != null && <small className={margin < 0 ? 'text-bad' : 'muted'}>Margin {margin}%</small>}
        </label>

        {!editing && form.medicine_id && (
          <PriceCheck
            med={priceData?.medicines.find((m) => m.medicine_id === form.medicine_id)}
            rate={form.purchase_rate}
            packSize={size}
            unit={loose ? form.unit_name : form.pack_unit}
            stockistId={form.stockist_id}
          />
        )}

        <div className="form-actions span-all">
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save batch' : '+ Add to stock'}</button>
          {editing && <button type="button" className="btn ghost" onClick={() => go('medicines')}>Cancel</button>}
        </div>
      </form>

      <section className="admin-card">
        <h2>Recent stock entries</h2>
        {loading && !recent ? (
          <Loading />
        ) : !recent?.length ? (
          <p className="muted">No stock entered yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Batch</th>
                  <th>Expiry</th>
                  <th>Packing</th>
                  <th className="num">In stock</th>
                  <th className="num">MRP</th>
                  <th>Stockist</th>
                  <th>Date</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {recent.map((b) => (
                  <tr key={b.id}>
                    <td><strong>{b.medicine_name}</strong></td>
                    <td className="mono">{b.batch_no}</td>
                    <td><ExpiryTag expiry={b.expiry} /></td>
                    <td className="small">{fmtPacking(b)}</td>
                    <td className="num">
                      <strong>{fmtStock(b.qty_left, b.pack_size, b.pack_unit, b.unit_name)}</strong>
                      <div className="muted small">of {fmtStock(b.qty, b.pack_size, b.pack_unit, b.unit_name)}</div>
                    </td>
                    <td className="num">{money(b.mrp)}<span className="muted small">/{b.pack_unit}</span></td>
                    <td>{b.stockist_name || '—'}</td>
                    <td className="muted small nowrap">{fmtDate(b.purchase_date)}</td>
                    <td className="num nowrap">
                      <button className="btn ghost sm" onClick={() => go('stock', { editBatch: b })}>Edit</button>{' '}
                      <button className="btn danger sm" onClick={() => remove(b)} disabled={b.times_sold > 0} title={b.times_sold ? 'Already sold from this batch' : 'Delete'}>✕</button>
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
