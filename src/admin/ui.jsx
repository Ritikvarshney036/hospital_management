// Shared helpers and small components for the admin panel
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { store } from '../storeData.js';

/* ---------- formatting ---------- */
export const money = (n) =>
  '₹' + (Number(n) || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

// '2027-06' -> '06/27' (how expiry is printed on packs)
export const fmtExpiry = (ym) => (ym ? `${ym.slice(5, 7)}/${ym.slice(2, 4)}` : '—');

export const fmtDate = (d) =>
  d
    ? new Date(d.length === 10 ? `${d}T00:00:00` : `${d.replace(' ', 'T')}Z`).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      })
    : '';

export const fmtTime = (d) =>
  d ? new Date(`${d.replace(' ', 'T')}Z`).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '';

// Stock is kept in loose units. 38 tablets, strip of 10 -> "3 Strip + 8 Tablet"
export function fmtStock(units, packSize = 1, packUnit = 'Pack', unitName = 'Unit') {
  if (!packSize || packSize <= 1) return `${units} ${packUnit}`;
  const packs = Math.floor(units / packSize);
  const loose = units % packSize;
  const parts = [];
  if (packs) parts.push(`${packs} ${packUnit}`);
  if (loose || !packs) parts.push(`${loose} ${unitName}`);
  return parts.join(' + ');
}

// "Strip of 10 Tablet" / "Bottle"
export const fmtPacking = (b) => (b.pack_size > 1 ? `${b.pack_unit} of ${b.pack_size} ${b.unit_name}` : b.pack_unit);

// Dropdown of admin-defined units of one kind ('pack' | 'loose'); keeps a saved value even if it was removed from the list.
export function UnitSelect({ units, kind, value, onChange }) {
  const names = (units || []).filter((u) => u.kind === kind).map((u) => u.name);
  if (value && !names.some((n) => n.toLowerCase() === value.toLowerCase())) names.unshift(value);
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)}>
      {names.map((n) => <option key={n}>{n}</option>)}
    </select>
  );
}

export const billNo = (seq) => `${store.billPrefix || 'INV'}-${String(seq).padStart(5, '0')}`;

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

// Months from this month until the expiry month (negative = expired)
export function monthsLeft(ym) {
  const [y, m] = ym.split('-').map(Number);
  const now = new Date();
  return (y - now.getFullYear()) * 12 + (m - (now.getMonth() + 1));
}

export function ExpiryTag({ expiry }) {
  const left = monthsLeft(expiry);
  const cls = left < 0 ? 'bad' : left <= 3 ? 'warn' : 'ok';
  const title = left < 0 ? 'Expired' : left === 0 ? 'Expires this month' : `${left} month${left > 1 ? 's' : ''} left`;
  return (
    <span className={`exp-tag ${cls}`} title={title}>
      {fmtExpiry(expiry)}
      {left < 0 && ' · EXPIRED'}
    </span>
  );
}

/* ---------- toast notifications ---------- */
const ToastCtx = createContext(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }) {
  const [toast, setToast] = useState(null);
  const timer = useRef();
  const notify = useCallback((text, kind = 'ok') => {
    setToast({ text, kind });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), kind === 'error' ? 5000 : 2800);
  }, []);
  return (
    <ToastCtx.Provider value={notify}>
      {children}
      {toast && <div className={`toast ${toast.kind}`}>{toast.text}</div>}
    </ToastCtx.Provider>
  );
}

/* ---------- data loading ---------- */
export function useLoad(loader, deps = []) {
  const notify = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(() => {
    setLoading(true);
    return loader()
      .then((d) => {
        setData(d);
        return d;
      })
      .catch((err) => {
        if (err.status !== 401) notify(err.message, 'error');
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    reload();
  }, [reload]);
  return { data, setData, loading, reload };
}

/* ---------- searchable medicine picker ---------- */
export function MedicinePicker({ medicines, value, onSelect, placeholder = 'Search medicine…', renderMeta, clearOnSelect, autoFocus }) {
  const selected = value != null ? medicines.find((m) => m.id === value) : null;
  const [text, setText] = useState(selected?.name || '');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);

  useEffect(() => {
    if (value !== undefined) setText(selected?.name || '');
  }, [value, selected?.name]);

  const options = useMemo(() => {
    const q = text.trim().toLowerCase();
    const list =
      q && q !== selected?.name.toLowerCase()
        ? medicines.filter((m) => m.name.toLowerCase().includes(q) || (m.manufacturer || '').toLowerCase().includes(q))
        : medicines;
    return list.slice(0, 50);
  }, [text, medicines, selected]);

  const pick = (m) => {
    onSelect(m);
    setText(clearOnSelect ? '' : m.name);
    setOpen(false);
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setHi((h) => Math.min(h + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHi((h) => Math.max(h - 1, 0));
    } else if (e.key === 'Enter' && open && options[hi]) {
      e.preventDefault();
      pick(options[hi]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div className="picker">
      <input
        value={text}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => {
          setText(e.target.value);
          setOpen(true);
          setHi(0);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKey}
      />
      {open && (
        <ul className="picker-list">
          {options.length === 0 && <li className="muted">No medicine found</li>}
          {options.map((m, i) => (
            <li
              key={m.id}
              className={i === hi ? 'hi' : ''}
              onMouseDown={(e) => {
                e.preventDefault();
                pick(m);
              }}
              onMouseEnter={() => setHi(i)}
            >
              <span>
                <strong>{m.name}</strong>
                <small className="muted"> {[m.type, m.manufacturer].filter(Boolean).join(' · ')}</small>
              </span>
              {renderMeta && <span className="picker-meta">{renderMeta(m)}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export const Loading = () => <p className="muted pad">Loading…</p>;
