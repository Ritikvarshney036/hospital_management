import { useEffect, useMemo, useState } from 'react';
import { store } from '../storeData.js';
import { MEDICINE_TYPES } from '../medicineTypes.js';
import { fetchMedicines } from '../api.js';
import Section from './Section.jsx';

const rupees = (n) => `₹${n.toLocaleString('en-IN', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

export default function Products() {
  const [medicines, setMedicines] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error
  const [type, setType] = useState('All');
  const [query, setQuery] = useState('');

  useEffect(() => {
    fetchMedicines()
      .then((list) => {
        setMedicines(list);
        setStatus('ready');
      })
      .catch(() => setStatus('error'));
  }, []);

  // Only show filter chips for types that actually have medicines.
  const types = useMemo(() => {
    const used = new Set(medicines.map((m) => m.type));
    return ['All', ...MEDICINE_TYPES.filter((t) => used.has(t))];
  }, [medicines]);

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return medicines.filter(
      (m) =>
        (type === 'All' || m.type === type) &&
        (!q || m.name.toLowerCase().includes(q) || m.manufacturer.toLowerCase().includes(q))
    );
  }, [medicines, type, query]);

  const ask = (name) =>
    `https://wa.me/${store.contact.whatsapp}?text=${encodeURIComponent(`Hello, is "${name}" available at ${store.name}?`)}`;

  return (
    <Section
      id="products"
      eyebrow="In the store"
      title="Medicines available"
      subtitle="Search our medicines below. Ask us on WhatsApp to check stock for anything not listed."
    >
      <div className="product-toolbar">
        <div className="search">
          <span>🔍</span>
          <input
            type="search"
            placeholder="Search by medicine or company…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {types.length > 2 && (
          <div className="chips">
            {types.map((t) => (
              <button key={t} className={`chip ${type === t ? 'active' : ''}`} onClick={() => setType(t)}>
                {t}
              </button>
            ))}
          </div>
        )}
      </div>

      {status === 'loading' && (
        <div className="product-grid">
          {Array.from({ length: 6 }, (_, i) => <div className="product-card skeleton" key={i} />)}
        </div>
      )}

      {status === 'error' && (
        <p className="empty muted">Could not load the medicine list right now. Please call or WhatsApp us.</p>
      )}

      {status === 'ready' && medicines.length === 0 && (
        <p className="empty muted">The medicine list will be available soon. Please call or WhatsApp us for availability.</p>
      )}

      {status === 'ready' && medicines.length > 0 && list.length === 0 && (
        <p className="empty muted">No matching medicines. Message us and we will check stock for you.</p>
      )}

      {status === 'ready' && list.length > 0 && (
        <div className="product-grid">
          {list.map((m) => (
            <div className={`product-card ${m.in_stock ? '' : 'out'}`} key={m.id}>
              <div className="product-top">
                <span className="product-cat">{m.type}</span>
                <span className="badges">
                  {m.rx && <span className="rx" title="Prescription required">Rx</span>}
                  {!m.in_stock && <span className="oos">Out of stock</span>}
                </span>
              </div>
              <h4>{m.name}</h4>
              {m.details && <p className="muted small">{m.details}</p>}
              {m.manufacturer && <p className="muted small maker">by {m.manufacturer}</p>}
              <div className="product-bottom">
                {(m.price != null || m.retail_price != null || m.wholesale_price != null) && (
                  <div className="prices">
                    {m.price != null && (
                      <span className="price-row">
                        <small className="muted">MRP</small>{' '}
                        <span className={m.retail_price == null ? 'price' : m.retail_price < m.price ? 'mrp' : ''}>{rupees(m.price)}</span>
                        {m.price_unit && <small className="muted"> / {m.price_unit}</small>}
                      </span>
                    )}
                    {m.retail_price != null && (
                      <span className="price-row">
                        <small className="muted">Retail</small> <span className="price">{rupees(m.retail_price)}</span>
                        <small className="muted"> / {m.pack_unit}</small>
                      </span>
                    )}
                    {m.wholesale_price != null && (
                      <span className="price-row">
                        <small className="muted">Wholesale</small> <span className="price">{rupees(m.wholesale_price)}</span>
                        <small className="muted"> / {m.pack_unit}</small>
                      </span>
                    )}
                  </div>
                )}
                <a className="ask-link" href={ask(m.name)} target="_blank" rel="noreferrer">
                  Check availability →
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
