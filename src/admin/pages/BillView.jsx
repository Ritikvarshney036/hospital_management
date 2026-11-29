// Printable invoice. Use the browser's Print (or "Save as PDF").
import { useState } from 'react';
import { store } from '../../storeData.js';
import { api } from '../../api.js';
import { billNo, fmtDate, fmtExpiry, fmtTime, money, useToast } from '../ui.jsx';

const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve',
  'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
const two = (n) => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : ''));
const three = (n) => {
  const h = Math.floor(n / 100);
  const r = n % 100;
  return (h ? `${ONES[h]} Hundred${r ? ' ' : ''}` : '') + (r ? two(r) : '');
};
// Indian numbering: 1,23,45,678 -> One Crore Twenty Three Lakh …
function inWords(amount) {
  let n = Math.round(Math.abs(amount));
  if (n === 0) return 'Zero';
  const crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5;
  const thousand = Math.floor(n / 1000); n %= 1000;
  return [crore && `${three(crore)} Crore`, lakh && `${two(lakh)} Lakh`, thousand && `${two(thousand)} Thousand`, n && three(n)]
    .filter(Boolean)
    .join(' ');
}

export default function BillView({ bill: initial, onBack, backLabel = '← Back', onNew }) {
  const notify = useToast();
  const [bill, setBill] = useState(initial);
  const [busy, setBusy] = useState(false);
  const cancelled = bill.status === 'cancelled';
  const gstin = store.licenses.find((l) => /gstin/i.test(l.label))?.value;
  const dl = store.licenses.filter((l) => /drug licen/i.test(l.label)).map((l) => l.value);

  // GST summary per rate (MRP is GST-inclusive; split equally into CGST + SGST)
  const gstRows = Object.values(
    bill.items.reduce((acc, it) => {
      const r = (acc[it.gst_rate] ||= { rate: it.gst_rate, taxable: 0, gst: 0 });
      r.taxable += it.taxable;
      r.gst += it.gst;
      return acc;
    }, {})
  ).filter((r) => r.rate > 0);

  const cancelBill = async () => {
    if (!window.confirm(`Cancel bill ${billNo(bill.seq)}? The stock will be added back to the same batches.`)) return;
    setBusy(true);
    try {
      setBill(await api.cancelBill(bill.id));
      notify(`Bill ${billNo(bill.seq)} cancelled, stock restored`);
    } catch (err) {
      notify(err.message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page-stack">
      <div className="bill-actions no-print">
        {onBack && <button className="btn ghost" onClick={onBack}>{backLabel}</button>}
        <button className="btn primary" onClick={() => window.print()}>🖨️ Print / Save PDF</button>
        {onNew && <button className="btn ghost" onClick={onNew}>+ New bill</button>}
        {!cancelled && <button className="btn danger" onClick={cancelBill} disabled={busy}>Cancel bill</button>}
      </div>

      <article className={`invoice ${cancelled ? 'is-cancelled' : ''}`}>
        {cancelled && <div className="watermark">CANCELLED</div>}
        <header className="inv-head">
          <div>
            <h2>{store.name}</h2>
            <p>{store.contact.address}</p>
            <p>Phone: {store.contact.phone}</p>
          </div>
          <div className="inv-lic">
            {dl.length > 0 && <p>D.L. No: {dl.join(', ')}</p>}
            {gstin && <p>GSTIN: {gstin}</p>}
            <p>Pharmacist: {store.pharmacist.name} ({store.pharmacist.registrationNo})</p>
          </div>
        </header>

        <div className="inv-title">{gstin ? 'TAX INVOICE' : 'CASH MEMO'}</div>

        <div className="inv-meta">
          <div>
            <p><span>Bill No:</span> <strong>{billNo(bill.seq)}</strong></p>
            <p><span>Date:</span> {fmtDate(bill.bill_date)} {fmtTime(bill.created_at)}</p>
            <p><span>Payment:</span> {bill.payment_mode}</p>
          </div>
          <div>
            <p><span>Patient:</span> {bill.customer_name || '—'}</p>
            {bill.customer_phone && <p><span>Phone:</span> {bill.customer_phone}</p>}
            <p><span>Doctor:</span> {bill.doctor_name || '—'}</p>
          </div>
        </div>

        {/* "opt" columns are hidden on small phone screens but always printed */}
        <div className="inv-scroll">
          <table className="inv-table">
            <thead>
              <tr>
                <th className="opt">#</th>
                <th>Medicine</th>
                <th className="opt">HSN</th>
                <th>Batch</th>
                <th>Exp</th>
                <th className="num">Qty</th>
                <th className="num opt">MRP</th>
                <th className="num">Rate</th>
                <th className="num opt">GST</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {bill.items.map((it, i) => (
                <tr key={it.id}>
                  <td className="opt">{i + 1}</td>
                  <td>{it.name}</td>
                  <td className="opt">{it.hsn || '—'}</td>
                  <td className="mono">{it.batch_no}</td>
                  <td>{fmtExpiry(it.expiry)}</td>
                  <td className="num nowrap">
                    {it.sell_qty ?? it.qty} {it.unit_label}
                  </td>
                  <td className="num opt nowrap">
                    {it.mrp.toFixed(2)}
                    {it.pack_size > 1 && <small>/{it.pack_size}</small>}
                  </td>
                  <td className="num">{(it.rate ?? it.mrp).toFixed(2)}</td>
                  <td className="num opt">{it.gst_rate}%</td>
                  <td className="num">{it.gross.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="inv-foot">
          <div className="inv-gst">
            {gstRows.length > 0 && (
              <table>
                <thead>
                  <tr><th>GST</th><th className="num">Taxable</th><th className="num">CGST</th><th className="num">SGST</th></tr>
                </thead>
                <tbody>
                  {gstRows.map((r) => (
                    <tr key={r.rate}>
                      <td>{r.rate}%</td>
                      <td className="num">{r.taxable.toFixed(2)}</td>
                      <td className="num">{(r.gst / 2).toFixed(2)}</td>
                      <td className="num">{(r.gst / 2).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <p className="in-words">Rupees {inWords(bill.total)} Only</p>
          </div>
          <dl className="inv-totals">
            <div><dt>Total MRP</dt><dd>{money(bill.gross)}</dd></div>
            {bill.discount > 0 && <div><dt>Discount ({bill.discount_pct}%)</dt><dd>− {money(bill.discount)}</dd></div>}
            <div><dt>GST included</dt><dd>{money(bill.gst_total)}</dd></div>
            {bill.round_off !== 0 && <div><dt>Round off</dt><dd>{bill.round_off > 0 ? '+' : '−'} {money(Math.abs(bill.round_off))}</dd></div>}
            <div className="grand"><dt>Net payable</dt><dd>{money(bill.total)}</dd></div>
          </dl>
        </div>

        <footer className="inv-sign">
          <p className="small">{store.billFooter}</p>
          <p className="sign">Pharmacist's signature</p>
        </footer>
      </article>
    </div>
  );
}
