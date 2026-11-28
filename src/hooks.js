import { useEffect, useRef, useState } from 'react';

// Adds the "visible" class when the element scrolls into view.
export function useReveal() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          el.classList.add('visible');
          io.disconnect();
        }
      },
      // threshold 0 so even very tall sections (e.g. long lists on phones) still appear
      { threshold: 0, rootMargin: '0px 0px -60px 0px' }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return ref;
}

// Counts from 0 up to `target` once the element is visible.
export function useCountUp(target, duration = 1400) {
  const ref = useRef(null);
  const [value, setValue] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf;
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const start = performance.now();
      const tick = (now) => {
        const p = Math.min((now - start) / duration, 1);
        setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
        if (p < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [target, duration]);
  return [ref, value];
}

const toMinutes = (t) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
};

// "18:00" -> "6:00 PM"
export const formatTime = (t) => {
  if (t === '24:00') return '12:00 AM';
  const [h, m] = t.split(':').map(Number);
  const suffix = h >= 12 ? 'PM' : 'AM';
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${suffix}`;
};

// Returns { open, closesAt, opensAt, dayIndex } based on the hours table and the current time.
// opensAt is the next opening time later today (null if none).
export function useOpenStatus(hours) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(id);
  }, []);
  const dayIndex = (now.getDay() + 6) % 7; // Monday = 0
  const slots = hours[dayIndex]?.slots ?? [];
  const mins = now.getHours() * 60 + now.getMinutes();
  const current = slots.find((s) => mins >= toMinutes(s.open) && mins < toMinutes(s.close));
  const next = slots.find((s) => toMinutes(s.open) > mins);
  return {
    open: !!current,
    closesAt: current ? current.close : null,
    opensAt: next ? next.open : null,
    dayIndex,
  };
}
