import { store } from '../storeData.js';
import { formatTime, useOpenStatus } from '../hooks.js';
import Section from './Section.jsx';

export default function Hours() {
  const { dayIndex, open } = useOpenStatus(store.hours);
  return (
    <Section id="hours" eyebrow="Visit us" title="Store timings" alt>
      <div className="hours-card">
        {store.hours.map((h, i) => (
          <div key={h.day} className={`hours-row ${i === dayIndex ? 'today' : ''}`}>
            <span>
              {h.day}
              {i === dayIndex && <em className={open ? 'open' : 'closed'}>{open ? 'Open now' : 'Closed now'}</em>}
            </span>
            {h.slots.length === 0 ? (
              <strong className="closed-day">Closed</strong>
            ) : (
              <div className="slots">
                {h.slots.map((s) => (
                  <strong key={s.open}>
                    {formatTime(s.open)} – {formatTime(s.close)}
                  </strong>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </Section>
  );
}
