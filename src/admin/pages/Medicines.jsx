import { Fragment, useMemo, useState } from 'react';
import { api } from '../../api.js';
import { GST_RATES, MEDICINE_TYPES } from '../../medicineTypes.js';
import { ExpiryTag, Loading, UnitSelect, fmtDate, fmtPacking, fmtStock, money, useLoad, useToast } from '../ui.jsx';

const EMPTY = {
  name: '',
  type: MEDICINE_TYPES[0],
  details: '',
  manufacturer: '',
  hsn: '',
  gst_rate: 12,
  min_stock: 5,
  rx: false,
  on_website: true,
  pack_unit: 'Strip',
  pack_size: 10,
  unit_name: 'Tablet',
  mrp: '',
  retail_price: '',
  wholesale_price: '',
};

function MedicineForm({ initial, units, onSaved, onCancel }) {
  const notify = useToast();
  const [form, setForm] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setV = (k) => (v) => setForm({ ...form, [k]: v });
  const editing = form.id != null;
  const loose = Number(form.pack_size) > 1;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const saved = await api.saveMedicine(form);
      notify(editing ? `Updated “${saved.name}”` : `Added “${saved.name}”`);
      onSaved(saved, editing);
      if (!editing) {
        setForm({ ...EMPTY, type: form.type, gst_rate: form.gst_rate, pack_unit: form.pack_unit, pack_size: form.pack_size, unit_name: form.unit_name });
      }
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="admin-card form-grid" onSubmit={submit}>
      <h2 className="span-all">{editing ? `Edit: ${initial.name}` : 'Add a medicine'}</h2>
      <label className="span-2">
        Medicine name *
        <input value={form.name} onChange={set('name')} placeholder="e.g. Paracetamol 650 mg" required maxLength={120} />
      </label>
      <label>
        Type
        <select value={form.type} onChange={set('type')}>
          {MEDICINE_TYPES.map((t) => <option key={t}>{t}</option>)}
        </select>
      </label>
      <label>
        Strength / description
        <input value={form.details} onChange={set('details')} placeholder="e.g. 650 mg" maxLength={200} />
      </label>

      <fieldset className="packing span-all">
        <legend>Usual packing <small className="muted">(pre-fills Stock In; each batch can be different)</small></legend>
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
          {loose
            ? `1 ${form.pack_unit} = ${form.pack_size} ${form.unit_name}. You can sell full ${form.pack_unit} or single ${form.unit_name}.`
            : `Sold only as whole ${form.pack_unit} (units per pack is 1).`}
        </p>
      </fieldset>

      <fieldset className="packing span-all">
        <legend>Selling price <small className="muted">(per {form.pack_unit || 'pack'})</small></legend>
        <label>
          MRP (₹)
          <input type="number" min="0" step="0.01" value={form.mrp ?? ''} onChange={set('mrp')} placeholder="e.g. 35.00" />
        </label>
        <label>
          Retail price (₹)
          <input type="number" min="0" step="0.01" value={form.retail_price ?? ''} onChange={set('retail_price')} placeholder="e.g. 32.50" />
        </label>
        <label>
          Wholesale price (₹)
          <input type="number" min="0" step="0.01" value={form.wholesale_price ?? ''} onChange={set('wholesale_price')} placeholder="e.g. 27.00" />
        </label>
      </fieldset>

      <label>
        Manufacturer
        <input value={form.manufacturer} onChange={set('manufacturer')} placeholder="e.g. Cipla" maxLength={100} />
      </label>
      <label>
        HSN code
        <input value={form.hsn} onChange={set('hsn')} placeholder="e.g. 3004" maxLength={20} />
      </label>
      <label>
        GST % (in MRP)
        <select value={form.gst_rate} onChange={(e) => setForm({ ...form, gst_rate: Number(e.target.value) })}>
          {GST_RATES.map((g) => <option key={g} value={g}>{g}%</option>)}
        </select>
      </label>
      <label>
        Low-stock alert at ({form.pack_unit})
        <input type="number" min="0" step="1" value={form.min_stock} onChange={set('min_stock')} />
      </label>
      <div className="checks span-all">
        <label className="check">
          <input type="checkbox" checked={form.rx} onChange={set('rx')} /> Prescription required (Rx)
        </label>
        <label className="check">
          <input type="checkbox" checked={form.on_website} onChange={set('on_website')} /> Show on website
        </label>
      </div>
      <div className="form-actions span-all">
        <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : '+ Add medicine'}</button>
        {editing && <button type="button" className="btn ghost" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  );
}

function Batches({ medicine, go, onChanged }) {
  const notify = useToast();
  const { data, loading, reload } = useLoad(() => api.batches({ medicine_id: medicine.id }), [medicine.id]);

  const remove = async (b) => {
    if (!window.confirm(`Delete batch ${b.batch_no}? This cannot be undone.`)) return;
    try {
      await api.deleteBatch(b.id);
      notify(`Deleted batch ${b.batch_no}`);
      reload();
      onChanged();
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  if (loading && !data) return <Loading />;
  if (!data?.length) return <p className="muted pad">No stock entered yet.</p>;
  return (
    <div className="table-wrap">
      <table className="data-table inner">
        <thead>
          <tr>
            <th>Batch</th>
            <th>Expiry</th>
            <th>Packing</th>
            <th className="num">In stock</th>
            <th className="num">MRP</th>
            <th className="num">Cost</th>
            <th>Stockist</th>
            <th>Purchased</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {data.map((b) => (
            <tr key={b.id} className={b.qty_left === 0 ? 'dim' : ''}>
              <td className="mono">{b.batch_no}</td>
              <td><ExpiryTag expiry={b.expiry} /></td>
              <td className="small">{fmtPacking(b)}</td>
              <td className="num">
                <strong>{fmtStock(b.qty_left, b.pack_size, b.pack_unit, b.unit_name)}</strong>
                <div className="muted small">of {fmtStock(b.qty, b.pack_size, b.pack_unit, b.unit_name)}</div>
              </td>
              <td className="num">
                {money(b.mrp)}<span className="muted small">/{b.pack_unit}</span>
                {b.pack_size > 1 && <div className="muted small">{money(b.mrp / b.pack_size)}/{b.unit_name}</div>}
              </td>
              <td className="num muted">{b.purchase_rate != null ? money(b.purchase_rate) : '—'}</td>
              <td>{b.stockist_name || '—'}</td>
              <td className="muted small">{fmtDate(b.purchase_date)}{b.invoice_no && ` · ${b.invoice_no}`}</td>
              <td className="num nowrap">
                <button className="btn ghost sm" onClick={() => go('stock', { editBatch: b })}>Edit</button>{' '}
                <button className="btn danger sm" onClick={() => remove(b)}>✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Bulk price editor: change retail / wholesale price of many medicines, then save them all together
const asText = (v) => (v == null ? '' : String(v));
const PRICE_KEYS = [['mrp', 'MRP'], ['retail_price', 'Retail'], ['wholesale_price', 'Wholesale']];

function PriceEditor({ meds, onSaved, onClose }) {
  const notify = useToast();
  const [draft, setDraft] = useState({}); // { [id]: { retail_price: '12', wholesale_price: '' } } (only edited rows)
  const [query, setQuery] = useState('');
  const [pct, setPct] = useState('');
  const [target, setTarget] = useState('both');
  const [busy, setBusy] = useState(false);

  const value = (m, k) => (draft[m.id]?.[k] ?? asText(m[k]));
  const setValue = (m, k, v) => setDraft((d) => ({ ...d, [m.id]: { ...d[m.id], [k]: v } }));
  const isChanged = (m) =>
    PRICE_KEYS.some(([k]) => draft[m.id]?.[k] !== undefined && draft[m.id][k].trim() !== asText(m[k]));

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return meds.filter((m) => !q || m.name.toLowerCase().includes(q) || m.manufacturer.toLowerCase().includes(q));
  }, [meds, query]);
  const changed = meds.filter(isChanged);

  // Raise or lower prices of the medicines shown by a percentage
  const applyPct = () => {
    const p = Number(pct);
    if (!pct || !Number.isFinite(p) || p <= -100) return notify('Enter a percentage, e.g. 5 or -10', 'error');
    const keys = target === 'both' ? PRICE_KEYS.map(([k]) => k) : [target];
    let n = 0;
    const next = { ...draft };
    for (const m of shown) {
      for (const k of keys) {
        const text = (next[m.id]?.[k] ?? asText(m[k])).trim();
        const cur = Number(text);
        if (text === '' || !Number.isFinite(cur)) continue;
        next[m.id] = { ...next[m.id], [k]: String(Math.round(cur * (1 + p / 100) * 100) / 100) };
        n++;
      }
    }
    setDraft(next);
    notify(n ? `${p > 0 ? 'Raised' : 'Lowered'} ${n} price${n === 1 ? '' : 's'} by ${Math.abs(p)}%. Check and press Save.` : 'No prices to change');
  };

  const save = async () => {
    for (const m of changed) {
      for (const [k, label] of PRICE_KEYS) {
        const v = value(m, k).trim();
        if (v !== '' && !(Number(v) >= 0)) return notify(`${m.name}: ${label} price must be a number`, 'error');
      }
    }
    setBusy(true);
    try {
      const items = changed.map((m) => ({
        id: m.id,
        mrp: value(m, 'mrp').trim(),
        retail_price: value(m, 'retail_price').trim(),
        wholesale_price: value(m, 'wholesale_price').trim(),
      }));
      for (let i = 0; i < items.length; i += 500) await api.saveMedicinePrices(items.slice(i, i + 500));
      const byId = new Map(items.map((it) => [it.id, it]));
      const num = (v) => (v === '' ? null : Math.round(Number(v) * 100) / 100);
      onSaved((l) =>
        l.map((m) => (byId.has(m.id) ? { ...m, mrp: num(byId.get(m.id).mrp), retail_price: num(byId.get(m.id).retail_price), wholesale_price: num(byId.get(m.id).wholesale_price) } : m))
      );
      setDraft({});
      notify(`Saved prices of ${items.length} medicine${items.length === 1 ? '' : 's'}`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (changed.length && !window.confirm(`You have ${changed.length} unsaved change(s). Close without saving?`)) return;
    onClose();
  };

  return (
    <>
      <p className="muted small">
        Type new prices (per pack) in the table, or use the % tool to change many at once. Changed rows are highlighted.
        Nothing is saved until you press <strong>Save</strong>.
      </p>
      <div className="list-tools price-tools">
        <div className="search">
          <span>🔍</span>
          <input type="search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <span className="pct-tool">
          Change
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="both">all prices</option>
            <option value="mrp">MRP</option>
            <option value="retail_price">retail price</option>
            <option value="wholesale_price">wholesale price</option>
          </select>
          of {query.trim() ? `the ${shown.length} shown` : 'all'} by
          <input type="number" step="0.1" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="%" />%
          <button type="button" className="btn ghost sm" onClick={applyPct}>Apply</button>
        </span>
      </div>

      {shown.length === 0 ? (
        <p className="muted">No matches.</p>
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Medicine</th>
                <th>Per</th>
                <th className="num">MRP (₹)</th>
                <th className="num">Retail price (₹)</th>
                <th className="num">Wholesale price (₹)</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((m) => (
                <tr key={m.id} className={isChanged(m) ? 'changed' : ''}>
                  <td>
                    <strong>{m.name}</strong>
                    <div className="muted small">{[m.details, m.manufacturer].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className="small">{m.pack_unit}</td>
                  {PRICE_KEYS.map(([k, label]) => (
                    <td className="num" key={k}>
                      <input
                        className="price-input"
                        type="number"
                        min="0"
                        step="0.01"
                        value={value(m, k)}
                        onChange={(e) => setValue(m, k, e.target.value)}
                        placeholder="—"
                        aria-label={`${label} price of ${m.name}`}
                      />
                      {draft[m.id]?.[k] !== undefined && draft[m.id][k].trim() !== asText(m[k]) && (
                        <div className="muted small">was {m[k] != null ? money(m[k]) : '—'}</div>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="form-actions sticky-save">
        <button className="btn primary" disabled={busy || !changed.length} onClick={save}>
          {busy ? 'Saving…' : `Save ${changed.length || ''} change${changed.length === 1 ? '' : 's'}`}
        </button>
        <button className="btn ghost" disabled={busy || !changed.length} onClick={() => setDraft({})}>Undo all</button>
        <button className="btn ghost" disabled={busy} onClick={close}>Close</button>
      </div>
    </>
  );
}

// Admin-defined units for the dropdowns
function UnitsManager({ units, setUnits }) {
  const notify = useToast();
  const [name, setName] = useState('');
  const [kind, setKind] = useState('pack');

  const add = async (e) => {
    e.preventDefault();
    try {
      const u = await api.addUnit({ name, kind });
      setUnits((l) => [...l, u]);
      setName('');
      notify(`Added unit “${u.name}”`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const remove = async (u) => {
    if (!window.confirm(`Remove “${u.name}” from the list? Saved medicines and bills are not changed.`)) return;
    try {
      await api.deleteUnit(u.id);
      setUnits((l) => l.filter((x) => x.id !== u.id));
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const group = (k) =>
    (units || [])
      .filter((u) => u.kind === k)
      .map((u) => (
        <span className="chip-unit" key={u.id}>
          {u.name}
          <button type="button" onClick={() => remove(u)} aria-label={`Remove ${u.name}`}>×</button>
        </span>
      ));

  return (
    <section className="admin-card">
      <h2>Units</h2>
      <p className="muted small">Your own list for the packing dropdowns. Add any unit you use, e.g. Ampoule, Jar, Gram.</p>
      <div className="units-grid">
        <div>
          <h3>Pack units <small className="muted">(how you buy)</small></h3>
          <div className="chips-wrap">{group('pack')}</div>
        </div>
        <div>
          <h3>Loose units <small className="muted">(how you can sell)</small></h3>
          <div className="chips-wrap">{group('loose')}</div>
        </div>
      </div>
      <form className="unit-add" onSubmit={add}>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="New unit name" maxLength={20} required />
        <select value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="pack">Pack unit</option>
          <option value="loose">Loose unit</option>
        </select>
        <button className="btn primary">+ Add unit</button>
      </form>
    </section>
  );
}

export default function Medicines({ go }) {
  const notify = useToast();
  const { data: meds, setData: setMeds, loading, reload } = useLoad(() => api.medicines(), []);
  const { data: units, setData: setUnits } = useLoad(() => api.units(), []);
  const [editing, setEditing] = useState(EMPTY);
  const [formKey, setFormKey] = useState(0);
  const [open, setOpen] = useState(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [pricing, setPricing] = useState(false);

  const isLow = (m) => m.stock <= m.min_stock * m.pack_size;
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (meds || []).filter(
      (m) =>
        (!q || m.name.toLowerCase().includes(q) || m.manufacturer.toLowerCase().includes(q)) &&
        (filter === 'all' || (filter === 'low' && isLow(m)) || (filter === 'expired' && m.expired_stock > 0))
    );
  }, [meds, query, filter]);

  const onSaved = (saved, wasEditing) => {
    setMeds((l) =>
      (wasEditing ? l.map((m) => (m.id === saved.id ? saved : m)) : [...l, saved]).sort((a, b) =>
        a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
      )
    );
    if (wasEditing) {
      setEditing(EMPTY);
      setFormKey((k) => k + 1);
    }
  };

  const edit = (m) => {
    setEditing(m);
    setFormKey((k) => k + 1);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const remove = async (m) => {
    const stockNote = m.batch_count > 0
      ? `\n\nIts ${m.batch_count} stock batch${m.batch_count === 1 ? '' : 'es'} will also be deleted.`
      : '';
    if (!window.confirm(`Delete “${m.name}”?${stockNote}\n\nThis cannot be undone.`)) return;
    try {
      await api.deleteMedicine(m.id);
      setMeds((l) => l.filter((x) => x.id !== m.id));
      if (open === m.id) setOpen(null);
      notify(`Deleted “${m.name}”`);
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  return (
    <div className="page-stack">
      <MedicineForm
        key={formKey}
        initial={editing}
        units={units}
        onSaved={onSaved}
        onCancel={() => {
          setEditing(EMPTY);
          setFormKey((k) => k + 1);
        }}
      />

      <section className="admin-card">
        <div className="list-head">
          <h2>
            {pricing ? 'Update prices' : 'All medicines'} {meds && <small className="muted">({meds.length})</small>}
          </h2>
          {pricing ? null : (
          <div className="list-tools">
            {meds?.length > 0 && (
              <button className="btn primary sm" onClick={() => setPricing(true)}>₹ Update prices</button>
            )}
            <select value={filter} onChange={(e) => setFilter(e.target.value)}>
              <option value="all">All</option>
              <option value="low">Low / out of stock</option>
              <option value="expired">Has expired stock</option>
            </select>
            <div className="search">
              <span>🔍</span>
              <input type="search" placeholder="Search…" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>
          )}
        </div>

        {pricing && meds ? (
          <PriceEditor meds={meds} onSaved={setMeds} onClose={() => setPricing(false)} />
        ) : loading && !meds ? (
          <Loading />
        ) : list.length === 0 ? (
          <p className="muted">{meds?.length ? 'No matches.' : 'No medicines yet. Add the first one above.'}</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th>Packing</th>
                  <th className="num">Stock</th>
                  <th className="num">MRP / Retail / Wholesale</th>
                  <th>Next expiry</th>
                  <th className="num">GST</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <Fragment key={m.id}>
                    <tr className={`clickable ${open === m.id ? 'open' : ''}`} onClick={() => setOpen(open === m.id ? null : m.id)}>
                      <td>
                        <span className="caret">{open === m.id ? '▾' : '▸'}</span> <strong>{m.name}</strong>{' '}
                        {m.rx && <span className="rx">Rx</span>} {!m.on_website && <span className="tag">hidden</span>}
                        <div className="muted small indent">{[m.type, m.details, m.manufacturer].filter(Boolean).join(' · ')}</div>
                      </td>
                      <td className="small">{fmtPacking(m)}</td>
                      <td className={`num ${m.stock === 0 ? 'text-bad' : isLow(m) ? 'text-warn' : ''}`}>
                        <strong>{m.stock} {m.pack_size > 1 ? m.unit_name : m.pack_unit}</strong>
                        {m.pack_size > 1 && m.stock > 0 && (
                          <div className="muted small">≈ {fmtStock(m.stock, m.pack_size, m.pack_unit, m.unit_name)}</div>
                        )}
                        {m.expired_stock > 0 && <div className="text-bad small">+{m.expired_stock} expired</div>}
                      </td>
                      <td className="num nowrap">
                        <div>{m.mrp != null ? money(m.mrp) : <span className="muted">—</span>} <span className="muted small">MRP</span></div>
                        <div>{m.retail_price != null ? money(m.retail_price) : <span className="muted">—</span>} <span className="muted small">retail</span></div>
                        <div>{m.wholesale_price != null ? money(m.wholesale_price) : <span className="muted">—</span>} <span className="muted small">wholesale</span></div>
                      </td>
                      <td>{m.next_expiry ? <ExpiryTag expiry={m.next_expiry} /> : <span className="muted">—</span>}</td>
                      <td className="num muted">{m.gst_rate}%</td>
                      <td className="num nowrap" onClick={(e) => e.stopPropagation()}>
                        <button className="btn ghost sm" onClick={() => go('stock', { medicineId: m.id })}>+ Stock</button>{' '}
                        <button className="btn ghost sm" onClick={() => edit(m)}>Edit</button>{' '}
                        <button className="btn danger sm" onClick={() => remove(m)}>✕</button>
                      </td>
                    </tr>
                    {open === m.id && (
                      <tr className="expand-row">
                        <td colSpan={7}>
                          <Batches medicine={m} go={go} onChanged={reload} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <UnitsManager units={units} setUnits={setUnits} />
    </div>
  );
}
