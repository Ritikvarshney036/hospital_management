import { useMemo, useState } from 'react';
import { categories, products, store } from '../storeData.js';
import Section from './Section.jsx';

export default function Products() {
  const [cat, setCat] = useState('All');
  const [query, setQuery] = useState('');

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter(
      (p) => (cat === 'All' || p.category === cat) && (!q || p.name.toLowerCase().includes(q))
    );
  }, [cat, query]);

  const ask = (name) =>
    `https://wa.me/${store.contact.whatsapp}?text=${encodeURIComponent(`Hello, is "${name}" available at ${store.name}?`)}`;

  return (
    <Section
      id="products"
      eyebrow="In the store"
      title="Products we stock"
      subtitle="A sample of what is available. Ask us on WhatsApp to check stock for anything else."
    >
      <div className="product-toolbar">
        <div className="search">
          <span>🔍</span>
          <input
            type="search"
            placeholder="Search medicines & products…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <div className="chips">
          {categories.map((c) => (
            <button key={c} className={`chip ${cat === c ? 'active' : ''}`} onClick={() => setCat(c)}>
              {c}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <p className="empty muted">No matching products. Message us and we will check stock for you.</p>
      ) : (
        <div className="product-grid">
          {list.map((p) => (
            <div className="product-card" key={p.name}>
              <div className="product-top">
                <span className="product-cat">{p.category}</span>
                {p.rx && <span className="rx" title="Prescription required">Rx</span>}
              </div>
              <h4>{p.name}</h4>
              <p className="muted small">{p.info}</p>
              <a className="ask-link" href={ask(p.name)} target="_blank" rel="noreferrer">
                Check availability →
              </a>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
