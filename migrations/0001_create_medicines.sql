-- ============================================================
--  Pharmacy stock & billing schema
--
--  medicines   master list (one row per medicine)
--  stockists   suppliers / distributors
--  batches     every stock purchase: medicine + stockist + batch no + expiry + qty
--  bills       sales invoices
--  bill_items  one line per batch sold on a bill
-- ============================================================

CREATE TABLE IF NOT EXISTS medicines (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  name         TEXT    NOT NULL,
  type         TEXT    NOT NULL DEFAULT 'Tablet',
  details      TEXT    NOT NULL DEFAULT '',   -- strength / pack, e.g. "650 mg · strip of 15"
  manufacturer TEXT    NOT NULL DEFAULT '',
  hsn          TEXT    NOT NULL DEFAULT '',   -- HSN code printed on the bill
  gst_rate     REAL    NOT NULL DEFAULT 12,   -- GST % included in MRP
  rx           INTEGER NOT NULL DEFAULT 0,    -- 1 = prescription required
  on_website   INTEGER NOT NULL DEFAULT 1,    -- 1 = show on the public website
  min_stock    INTEGER NOT NULL DEFAULT 10,   -- low-stock alert level
  created_at   TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_medicines_name ON medicines (name COLLATE NOCASE);

CREATE TABLE IF NOT EXISTS stockists (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  phone      TEXT NOT NULL DEFAULT '',
  gstin      TEXT NOT NULL DEFAULT '',
  dl_no      TEXT NOT NULL DEFAULT '',        -- stockist's drug licence number
  address    TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS batches (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  medicine_id   INTEGER NOT NULL REFERENCES medicines (id),
  stockist_id   INTEGER REFERENCES stockists (id),
  batch_no      TEXT    NOT NULL,
  expiry        TEXT    NOT NULL,             -- 'YYYY-MM' (valid until the end of that month)
  qty           INTEGER NOT NULL CHECK (qty >= 0),       -- quantity purchased
  qty_left      INTEGER NOT NULL CHECK (qty_left >= 0),  -- current stock; CHECK stops overselling
  purchase_rate REAL,                         -- cost per unit
  mrp           REAL    NOT NULL,             -- selling MRP per unit (GST inclusive)
  invoice_no    TEXT    NOT NULL DEFAULT '',  -- stockist's purchase invoice number
  purchase_date TEXT    NOT NULL,             -- 'YYYY-MM-DD'
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_batches_medicine_expiry ON batches (medicine_id, expiry);
CREATE INDEX IF NOT EXISTS idx_batches_stockist ON batches (stockist_id);

CREATE TABLE IF NOT EXISTS bills (
  id             TEXT    PRIMARY KEY,         -- random UUID
  seq            INTEGER NOT NULL UNIQUE,     -- running bill number 1, 2, 3 …
  bill_date      TEXT    NOT NULL,            -- 'YYYY-MM-DD' (India time)
  customer_name  TEXT    NOT NULL DEFAULT '',
  customer_phone TEXT    NOT NULL DEFAULT '',
  doctor_name    TEXT    NOT NULL DEFAULT '',
  payment_mode   TEXT    NOT NULL DEFAULT 'Cash',
  discount_pct   REAL    NOT NULL DEFAULT 0,
  gross          REAL    NOT NULL,            -- sum of MRP × qty
  discount       REAL    NOT NULL,
  net            REAL    NOT NULL,            -- after discount, before round-off
  gst_total      REAL    NOT NULL,            -- GST included in net
  round_off      REAL    NOT NULL,
  total          REAL    NOT NULL,            -- amount to pay
  status         TEXT    NOT NULL DEFAULT 'active',  -- 'active' | 'cancelled'
  cancelled_at   TEXT,
  created_at     TEXT    NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_bills_date ON bills (bill_date);

CREATE TABLE IF NOT EXISTS bill_items (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_id     TEXT    NOT NULL REFERENCES bills (id),
  medicine_id INTEGER NOT NULL REFERENCES medicines (id),
  batch_id    INTEGER NOT NULL REFERENCES batches (id),
  name        TEXT    NOT NULL,               -- copied at sale time so old bills never change
  hsn         TEXT    NOT NULL DEFAULT '',
  batch_no    TEXT    NOT NULL,
  expiry      TEXT    NOT NULL,
  qty         INTEGER NOT NULL,
  mrp         REAL    NOT NULL,
  gst_rate    REAL    NOT NULL,
  gross       REAL    NOT NULL,
  discount    REAL    NOT NULL,
  amount      REAL    NOT NULL,
  taxable     REAL    NOT NULL,
  gst         REAL    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_bill_items_bill ON bill_items (bill_id);
CREATE INDEX IF NOT EXISTS idx_bill_items_batch ON bill_items (batch_id);
