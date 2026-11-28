import { useState } from 'react';
import { faqs } from '../storeData.js';
import Section from './Section.jsx';

export default function Faq() {
  const [openIndex, setOpenIndex] = useState(0);
  return (
    <Section id="faq" eyebrow="Questions" title="Frequently asked questions">
      <div className="faq-list">
        {faqs.map((f, i) => {
          const isOpen = openIndex === i;
          return (
            <div key={f.q} className={`faq-item ${isOpen ? 'open' : ''}`}>
              <button onClick={() => setOpenIndex(isOpen ? -1 : i)} aria-expanded={isOpen}>
                <span>{f.q}</span>
                <span className="faq-icon">+</span>
              </button>
              <div className="faq-answer">
                <div>
                  <p className="muted">{f.a}</p>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}
