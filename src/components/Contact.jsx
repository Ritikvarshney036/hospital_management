import { store } from '../storeData.js';
import Section from './Section.jsx';

export default function Contact() {
  const c = store.contact;
  const items = [
    { icon: '📞', label: 'Phone', value: c.phone, href: `tel:${c.phone.replace(/\s/g, '')}` },
    { icon: '💬', label: 'WhatsApp', value: 'Chat with us', href: `https://wa.me/${c.whatsapp}` },
    { icon: '✉️', label: 'Email', value: c.email, href: `mailto:${c.email}` },
    {
      icon: '📍',
      label: 'Address',
      value: c.address,
      href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(c.mapQuery)}`,
    },
  ];
  return (
    <Section id="contact" eyebrow="Get in touch" title="Contact the store" alt>
      <div className="contact-grid">
        {items.map((it) => {
          const external = it.href.startsWith('http');
          return (
            <a
              key={it.label}
              className="contact-card"
              href={it.href}
              target={external ? '_blank' : undefined}
              rel={external ? 'noreferrer' : undefined}
            >
              <span className="contact-icon">{it.icon}</span>
              <span className="muted small">{it.label}</span>
              <strong>{it.value}</strong>
            </a>
          );
        })}
      </div>
      {c.mapEmbedUrl && (
        <div className="map-wrap">
          <iframe
            title="Store location map"
            src={c.mapEmbedUrl}
            loading="lazy"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}
    </Section>
  );
}
