import { store } from '../storeData.js';
import { formatTime, useCountUp, useOpenStatus } from '../hooks.js';
import ownerPhoto from '../assets/owner-photo.jpg';

function Stat({ value, suffix, label }) {
  const [ref, n] = useCountUp(value);
  return (
    <div className="stat" ref={ref}>
      <strong>
        {n.toLocaleString()}
        {suffix}
      </strong>
      <span>{label}</span>
    </div>
  );
}

export default function Hero() {
  const { open, closesAt, opensAt } = useOpenStatus(store.hours);
  const statusText = open
    ? `Open now · until ${formatTime(closesAt)}`
    : opensAt
      ? `Closed now · opens at ${formatTime(opensAt)}`
      : 'Closed now · opens tomorrow';

  return (
    <section className="hero" id="top">
      <div className="hero-bg">
        <span className="blob b1" />
        <span className="blob b2" />
        <span className="blob b3" />
      </div>
      <div className="container hero-inner">
        <div className="hero-text">
          <span className={`status-pill ${open ? 'open' : 'closed'}`}>
            <span className="dot" />
            {statusText}
          </span>
          <h1>{store.name}</h1>
          <p className="lead">{store.tagline}</p>
          <p className="muted">{store.hospital}</p>
          <div className="hero-buttons">
            <a className="btn primary" href={`tel:${store.contact.phone.replace(/\s/g, '')}`}>📞 Call the store</a>
            <a className="btn ghost" href="#licence">View licence details</a>
          </div>
        </div>

        <div className="hero-card">
          <div className="hero-profile">
            <div className="photo-ring">
              <img src={ownerPhoto} alt={`${store.pharmacist.name}, ${store.photoCaption}`} />
              <span className="seal" title="Government licensed">✔</span>
            </div>
            <div>
              <h3>{store.pharmacist.name}</h3>
              <p className="muted small">{store.photoCaption}</p>
              <span className="verified-tag">Government licensed · Drug Licence</span>
            </div>
          </div>
          <div className="hero-licence">
            {store.licenses
              .filter((l) => /drug licen/i.test(l.label))
              .map((l) => (
                <div key={l.label} className="hero-licence-row">
                  <span className="hero-licence-form">{l.label.match(/form\s*\d+/i)?.[0] ?? 'Drug Licence'}</span>
                  <span>{l.value}</span>
                </div>
              ))}
          </div>
          <dl>
            <div><dt>Pharmacist Reg. No.</dt><dd>{store.pharmacist.registrationNo}</dd></div>
            <div><dt>Valid till</dt><dd>{store.licenseValidTill}</dd></div>
            <div><dt>Issued by</dt><dd>{store.issuingAuthority}</dd></div>
          </dl>
        </div>
      </div>

      <div className="container stats">
        {store.stats.map((s) => <Stat key={s.label} {...s} />)}
      </div>
    </section>
  );
}
