import { useState } from 'react';
import { store } from '../storeData.js';
import Section from './Section.jsx';

function LicenceCard({ label, value, note }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {}
  };
  return (
    <div className="licence-card">
      <span className="licence-label">{label}</span>
      <div className="licence-value">{value}</div>
      <p className="muted small">{note}</p>
      <button className={`copy-btn ${copied ? 'done' : ''}`} onClick={copy}>
        {copied ? '✓ Copied' : '⧉ Copy number'}
      </button>
    </div>
  );
}

export default function Licenses() {
  const { pharmacist } = store;
  return (
    <Section
      id="licence"
      eyebrow="Verified & registered"
      title="Licence & registration details"
      subtitle="We are a fully licensed medical store. Copy any number to verify it with the authority."
    >
      <div className="licence-grid">
        {store.licenses.map((l) => <LicenceCard key={l.label} {...l} />)}
      </div>

      <div className="info-strip">
        <div>
          <span className="muted small">Registered pharmacist</span>
          <strong>{pharmacist.name}, {pharmacist.qualification}</strong>
          <span className="muted small">Reg. No. {pharmacist.registrationNo}</span>
        </div>
        <div>
          <span className="muted small">Licence holder</span>
          <strong>{store.owner}</strong>
          <span className="muted small">Since {store.established}</span>
        </div>
        <div>
          <span className="muted small">Valid till</span>
          <strong>{store.licenseValidTill}</strong>
          <span className="muted small">{store.issuingAuthority}</span>
        </div>
      </div>
    </Section>
  );
}
