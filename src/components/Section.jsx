import { useReveal } from '../hooks.js';

export default function Section({ id, eyebrow, title, subtitle, children, alt }) {
  const ref = useReveal();
  return (
    <section id={id} className={`section ${alt ? 'alt' : ''}`}>
      <div className="container reveal" ref={ref}>
        <div className="section-head">
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2>{title}</h2>
          {subtitle && <p className="muted">{subtitle}</p>}
        </div>
        {children}
      </div>
    </section>
  );
}
