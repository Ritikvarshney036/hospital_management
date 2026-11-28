import { services } from '../storeData.js';
import Section from './Section.jsx';

export default function Services() {
  return (
    <Section id="services" eyebrow="What we offer" title="Our services" alt>
      <div className="card-grid">
        {services.map((s) => (
          <article className="service-card" key={s.title}>
            <span className="service-icon">{s.icon}</span>
            <h3>{s.title}</h3>
            <p className="muted">{s.text}</p>
          </article>
        ))}
      </div>
    </Section>
  );
}
