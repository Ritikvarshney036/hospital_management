// Billing counter: pick medicine -> pick batch (earliest expiry first) -> qty in packs or loose units -> save -> print
import { useMemo, useState } from 'react';
import { api } from '../../api.js';
import { PAYMENT_MODES } from '../../medicineTypes.js';
import { ExpiryTag, MedicinePicker, fmtPacking, fmtStock, money, monthsLeft, useLoad, useToast } from '../ui.jsx';
import BillView from './BillView.jsx';

const round2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
const EMPTY_CUSTOMER = { customer_name: '', customer_phone: '', doctor_name: '', payment_mode: 'Cash', discount_pct: '' };

// Loose units taken from stock for a cart line
const unitsOf = (l) => (l.unit === 'loose' ? l.qty : l.qty * l.pack_size);
// Line amount, same formula as the server: MRP per pack × units ÷ units per pack
const grossOf = (l) => round2((l.mrp * unitsOf(l)) / l.pack_size);

export default function NewBill() {
  const notify = useToast();
  const { data: meds, reload: reloadMeds } = useLoad(() => api.medicines(), []);
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER);
  const [cart, setCart] = useState([]);
  const [picked, setPicked] = useState(null); // { medicine, batches }
  const [batchId, setBatchId] = useState(null);
  const [qty, setQty] = useState(1);
  const [unit, setUnit] = useState('pack');
  const [busy, setBusy] = useState(false);
  const [savedBill, setSavedBill] = useState(null);

  const sellable = useMemo(() => (meds || []).filter((m) => m.stock > 0), [meds]);
  const setC = (k) => (e) => setCustomer({ ...customer, [k]: e.target.value });

  // Loose units of a batch already in the cart
  const inCart = (id) => cart.filter((l) => l.batch_id === id).reduce((s, l) => s + unitsOf(l), 0);
  const batch = picked?.batches.find((x) => x.id === batchId);

  const pickMedicine = async (m) => {
    try {
      const batches = await api.batches({ medicine_id: m.id, available: 1 });
      const valid = batches.filter((b) => monthsLeft(b.expiry) >= 0 && b.qty_left - inCart(b.id) > 0);
      setPicked({ medicine: m, batches });
      setBatchId(valid[0]?.id ?? null); // earliest expiry first (FEFO)
      setQty(1);
      setUnit('pack');
      if (!valid.length) notify(`No sellable stock of ${m.name}`, 'error');
    } catch (err) {
      notify(err.message, 'error');
    }
  };

  const addLine = () => {
    if (!batch) return notify('Choose a batch', 'error');
    const n = Number(qty);
    if (!Number.isInteger(n) || n < 1) return notify('Enter a valid quantity', 'error');
    const lineUnit = batch.pack_size > 1 ? unit : 'pack';
    const units = lineUnit === 'loose' ? n : n * batch.pack_size;
    const available = batch.qty_left - inCart(batch.id);
    if (units > available) {
      return notify(`Only ${fmtStock(available, batch.pack_size, batch.pack_unit, batch.unit_name)} left in batch ${batch.batch_no}`, 'error');
    }
    const m = picked.medicine;
    const key = `${batch.id}:${lineUnit}`;
    setCart((c) => {
      if (c.some((l) => l.key === key)) return c.map((l) => (l.key === key ? { ...l, qty: l.qty + n } : l));
      return [
        ...c,
        {
          key,
          batch_id: batch.id,
          unit: lineUnit,
          qty: n,
          name: m.name,
          rx: m.rx,
          gst_rate: m.gst_rate,
          batch_no: batch.batch_no,
          expiry: batch.expiry,
          mrp: batch.mrp,
          pack_size: batch.pack_size,
          pack_unit: batch.pack_unit,
          unit_name: batch.unit_name,
          stock: batch.qty_left,
        },
      ];
    });
    setPicked(null);
    setBatchId(null);
  };

  const setLineQty = (key, value) => {
    setCart((c) =>
      c.map((l) => {
        if (l.key !== key) return l;
        // the most this line can take = batch stock minus the other lines of the same batch
        const others = c.filter((x) => x.batch_id === l.batch_id && x.key !== key).reduce((s, x) => s + unitsOf(x), 0);
        const maxUnits = l.stock - others;
        const max = l.unit === 'loose' ? maxUnits : Math.floor(maxUnits / l.pack_size);
        return { ...l, qty: Math.max(1, Math.min(max, Math.floor(Number(value)) || 1)) };
      })
    );
  };

  // Preview totals (the server recalculates everything when saving)
  const discountPct = Math.min(100, Math.max(0, Number(customer.discount_pct) || 0));
  const totals = useMemo(() => {
    let gross = 0, discount = 0, gst = 0;
    for (const l of cart) {
      const g = grossOf(l);
      const d = round2((g * discountPct) / 100);
      const amount = round2(g - d);
      gross += g;
      discount += d;
      gst += amount - round2((amount * 100) / (100 + l.gst_rate));
    }
    const net = round2(gross - discount);
    return { gross: round2(gross), discount: round2(discount), gst: round2(gst), net, total: Math.round(net) };
  }, [cart, discountPct]);

  const save = async () => {
    if (!cart.length) return notify('Add at least one medicine', 'error');
    if (cart.some((l) => l.rx) && !customer.doctor_name.trim()) {
      if (!window.confirm('This bill has prescription (Rx) medicines but no doctor name. Save anyway?')) return;
    }
    setBusy(true);
    try {
      const bill = await api.createBill({
        ...customer,
        discount_pct: discountPct,
        items: cart.map((l) => ({ batch_id: l.batch_id, qty: l.qty, unit: l.unit })),
      });
      setSavedBill(bill);
      notify(`Bill saved: ${money(bill.total)}`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  const startNew = () => {
    setSavedBill(null);
    setCart([]);
    setCustomer(EMPTY_CUSTOMER);
    reloadMeds();
  };

  if (savedBill) return <BillView bill={savedBill} onNew={startNew} />;

  // Price preview for the item being added
  const preview =
    batch && Number(qty) > 0
      ? grossOf({ unit: batch.pack_size > 1 ? unit : 'pack', qty: Number(qty), mrp: batch.mrp, pack_size: batch.pack_size })
      : null;

  return (
    <div className="billing">
      <div className="page-stack">
        <section className="admin-card">
          <h2>Add medicine</h2>
          {meds ? (
            <MedicinePicker
              medicines={sellable}
              onSelect={pickMedicine}
              clearOnSelect
              autoFocus
              placeholder="Type medicine name… (only items in stock)"
              renderMeta={(m) => (m.pack_size > 1 ? `${m.stock} ${m.unit_name}` : `${m.stock} ${m.pack_unit}`)}
            />
          ) : (
            <p className="muted">Loading…</p>
          )}

          {picked && (
            <div className="batch-pick">
              <p>
                <strong>{picked.medicine.name}</strong> {picked.medicine.rx && <span className="rx">Rx</span>}{' '}
                <span className="muted small">choose the batch (earliest expiry is selected)</span>
              </p>
              <div className="batch-options">
                {picked.batches.map((b) => {
                  const expired = monthsLeft(b.expiry) < 0;
                  const left = b.qty_left - inCart(b.id);
                  const disabled = expired || left <= 0;
                  return (
                    <label key={b.id} className={`batch-option ${batchId === b.id ? 'selected' : ''} ${disabled ? 'disabled' : ''}`}>
                      <input
                        type="radio"
                        name="batch"
                        disabled={disabled}
                        checked={batchId === b.id}
                        onChange={() => {
                          setBatchId(b.id);
                          if (b.pack_size <= 1) setUnit('pack');
                        }}
                      />
                      <span className="mono">{b.batch_no}</span>
                      <ExpiryTag expiry={b.expiry} />
                      <span className="small">{fmtStock(left, b.pack_size, b.pack_unit, b.unit_name)} left</span>
                      <strong>
                        {money(b.mrp)}<small className="muted">/{b.pack_unit}</small>
                      </strong>
                      <span className="muted small">
                        {fmtPacking(b)}
                        {b.pack_size > 1 && ` · ${money(b.mrp / b.pack_size)}/${b.unit_name}`}
                        {b.stockist_name && ` · ${b.stockist_name}`}
                      </span>
                    </label>
                  );
                })}
              </div>
              <div className="add-row">
                <label>
                  Qty
                  <input type="number" min="1" step="1" value={qty} onChange={(e) => setQty(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addLine())} />
                </label>
                {batch && batch.pack_size > 1 ? (
                  <div className="unit-toggle" role="group" aria-label="Sell by">
                    <button type="button" className={unit === 'pack' ? 'on' : ''} onClick={() => setUnit('pack')}>
                      {batch.pack_unit} <small>({batch.pack_size})</small>
                    </button>
                    <button type="button" className={unit === 'loose' ? 'on' : ''} onClick={() => setUnit('loose')}>
                      {batch.unit_name}
                    </button>
                  </div>
                ) : (
                  batch && <span className="unit-fixed">{batch.pack_unit}</span>
                )}
                <button className="btn primary" onClick={addLine} disabled={!batchId}>
                  Add{preview != null ? ` · ${money(preview)}` : ''}
                </button>
                <button className="btn ghost" onClick={() => setPicked(null)}>Cancel</button>
              </div>
            </div>
          )}
        </section>

        <section className="admin-card">
          <h2>Bill items {cart.length > 0 && <small className="muted">({cart.length})</small>}</h2>
          {cart.length === 0 ? (
            <p className="muted">No items yet. Search a medicine above.</p>
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th>Batch</th>
                    <th>Exp</th>
                    <th className="num">Qty</th>
                    <th className="num">Rate</th>
                    <th className="num">Amount</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((l) => (
                    <tr key={l.key}>
                      <td>
                        <strong>{l.name}</strong> {l.rx && <span className="rx">Rx</span>}
                        <div className="muted small">{fmtPacking(l)} · GST {l.gst_rate}%</div>
                      </td>
                      <td className="mono">{l.batch_no}</td>
                      <td><ExpiryTag expiry={l.expiry} /></td>
                      <td className="num nowrap">
                        <input className="qty-input" type="number" min="1" value={l.qty} onChange={(e) => setLineQty(l.key, e.target.value)} />{' '}
                        <span className="small">{l.unit === 'loose' ? l.unit_name : l.pack_unit}</span>
                      </td>
                      <td className="num">
                        {money(l.unit === 'loose' ? l.mrp / l.pack_size : l.mrp)}
                        <span className="muted small">/{l.unit === 'loose' ? l.unit_name : l.pack_unit}</span>
                      </td>
                      <td className="num"><strong>{money(grossOf(l))}</strong></td>
                      <td className="num">
                        <button className="btn danger sm" onClick={() => setCart((c) => c.filter((x) => x.key !== l.key))}>✕</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>

      <aside className="admin-card bill-side">
        <h2>Customer</h2>
        <label>Patient name<input value={customer.customer_name} onChange={setC('customer_name')} maxLength={100} /></label>
        <label>Phone<input value={customer.customer_phone} onChange={setC('customer_phone')} maxLength={20} inputMode="tel" /></label>
        <label>Doctor<input value={customer.doctor_name} onChange={setC('doctor_name')} maxLength={100} placeholder="Required for Rx medicines" /></label>
        <div className="two-col">
          <label>
            Payment
            <select value={customer.payment_mode} onChange={setC('payment_mode')}>
              {PAYMENT_MODES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>
            Discount %
            <input type="number" min="0" max="100" step="0.5" value={customer.discount_pct} onChange={setC('discount_pct')} placeholder="0" />
          </label>
        </div>

        <dl className="side-totals">
          <div><dt>Total MRP</dt><dd>{money(totals.gross)}</dd></div>
          {totals.discount > 0 && <div><dt>Discount</dt><dd>− {money(totals.discount)}</dd></div>}
          <div><dt>GST included</dt><dd>{money(totals.gst)}</dd></div>
          <div className="grand"><dt>Payable</dt><dd>{money(totals.total)}</dd></div>
        </dl>
        <button className="btn primary block" onClick={save} disabled={busy || !cart.length}>
          {busy ? 'Saving…' : '💾 Save & show bill'}
        </button>
      </aside>

      {/* Phones: always-visible total + save button at the bottom of the screen */}
      {cart.length > 0 && (
        <div className="mobile-paybar">
          <div>
            <small>{cart.length} item{cart.length > 1 ? 's' : ''} · Payable</small>
            <strong>{money(totals.total)}</strong>
          </div>
          <button className="btn primary" onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save bill'}
          </button>
        </div>
      )}
    </div>
  );
}
