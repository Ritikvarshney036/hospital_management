// Price comparison data + alerts, shared by the top banner, the Prices page and Stock In.
// Dismissed alerts are remembered in this browser. A new purchase creates a new alert key,
// so a dismissed alert comes back if prices change again.
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import { store } from '../storeData.js';

export const PRICE_ALERT_PCT = store.priceAlertPct ?? 10;
const KEY = 'dismissed-price-alerts';
const CHANGED = 'price-alerts-changed';
const DATA_CHANGED = 'price-data-changed';

function readDismissed() {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) || '[]'));
  } catch {
    return new Set();
  }
}

function writeDismissed(set) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...set].slice(-500)));
  } catch {}
  window.dispatchEvent(new Event(CHANGED));
}

export const dismissAlert = (key) => writeDismissed(new Set([...readDismissed(), key]));
export const restoreAlerts = () => writeDismissed(new Set());

// Call after stock entries change so the banner and Prices page refresh.
export const notifyPriceDataChanged = () => window.dispatchEvent(new Event(DATA_CHANGED));

export function usePriceData() {
  const [data, setData] = useState(null);
  const [dismissed, setDismissed] = useState(readDismissed);

  const reload = useCallback(
    () =>
      api
        .prices(PRICE_ALERT_PCT)
        .then(setData)
        .catch(() => {}),
    []
  );

  useEffect(() => {
    reload();
    const onDismiss = () => setDismissed(readDismissed());
    window.addEventListener(CHANGED, onDismiss);
    window.addEventListener(DATA_CHANGED, reload);
    return () => {
      window.removeEventListener(CHANGED, onDismiss);
      window.removeEventListener(DATA_CHANGED, reload);
    };
  }, [reload]);

  const all = data?.alerts || [];
  const alerts = all.filter((a) => !dismissed.has(a.key));
  return { data, alerts, dismissedCount: all.length - alerts.length, reload };
}

export const unitPrice = (n) => `₹${Number(n).toFixed(2)}`;

// One-line description of an alert
export function alertText(a) {
  if (a.type === 'spread') {
    return `${a.best.name} ${unitPrice(a.best.unit_rate)}/${a.unit} vs ${a.worst.name} ${unitPrice(a.worst.unit_rate)}/${a.unit}`;
  }
  return `${a.stockist} raised price ${unitPrice(a.from)} → ${unitPrice(a.to)}/${a.unit}`;
}
