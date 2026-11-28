import { store } from '../storeData.js';

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container footer-inner">
        <div>
          <strong>{store.name}</strong>
          <p className="muted small">{store.contact.address}</p>
        </div>
        <div className="footer-lic muted small">
          {store.licenses.slice(0, 2).map((l) => (
            <span key={l.label}>
              {l.label}: <b>{l.value}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="container muted small footer-bottom">
        © {new Date().getFullYear()} {store.owner}. Medicines are dispensed only against a valid prescription where required.
      </div>
    </footer>
  );
}
