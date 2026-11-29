-- ============================================================
--  Loose selling (e.g. 2 tablets out of a strip of 10)
--
--  * Stock (batches.qty / qty_left) is now counted in LOOSE units (tablets, ml, …).
--  * Each batch has its own pack size, because strip sizes can change between batches.
--  * MRP and purchase rate stay "per pack", as printed on the strip.
--  * Existing rows get pack_size = 1, so their numbers keep the same meaning.
-- ============================================================

-- Units the admin can choose from (and add to). kind = 'pack' (Strip, Bottle…) or 'loose' (Tablet, ml…)
CREATE TABLE IF NOT EXISTS units (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  name       TEXT NOT NULL,
  kind       TEXT NOT NULL CHECK (kind IN ('pack', 'loose')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (name, kind)
);

INSERT OR IGNORE INTO units (name, kind) VALUES
  ('Strip', 'pack'), ('Bottle', 'pack'), ('Box', 'pack'), ('Tube', 'pack'), ('Vial', 'pack'),
  ('Packet', 'pack'), ('Pack', 'pack'),
  ('Tablet', 'loose'), ('Capsule', 'loose'), ('ml', 'loose'), ('Sachet', 'loose'), ('Piece', 'loose'),
  ('Unit', 'loose');

-- Default packing for a medicine (pre-fills the Stock In form)
ALTER TABLE medicines ADD COLUMN pack_unit TEXT    NOT NULL DEFAULT 'Pack';
ALTER TABLE medicines ADD COLUMN unit_name TEXT    NOT NULL DEFAULT 'Unit';
ALTER TABLE medicines ADD COLUMN pack_size INTEGER NOT NULL DEFAULT 1;

-- Packing of each batch (can differ from batch to batch)
ALTER TABLE batches ADD COLUMN pack_unit TEXT    NOT NULL DEFAULT 'Pack';
ALTER TABLE batches ADD COLUMN unit_name TEXT    NOT NULL DEFAULT 'Unit';
ALTER TABLE batches ADD COLUMN pack_size INTEGER NOT NULL DEFAULT 1 CHECK (pack_size >= 1);

-- How each bill line was sold. bill_items.qty stays the number of loose units taken from stock.
ALTER TABLE bill_items ADD COLUMN sell_unit  TEXT    NOT NULL DEFAULT 'pack';  -- 'pack' | 'loose'
ALTER TABLE bill_items ADD COLUMN sell_qty   INTEGER;                          -- e.g. 2 (tablets) or 1 (strip)
ALTER TABLE bill_items ADD COLUMN unit_label TEXT    NOT NULL DEFAULT '';      -- e.g. 'Tablet' / 'Strip'
ALTER TABLE bill_items ADD COLUMN pack_size  INTEGER NOT NULL DEFAULT 1;
ALTER TABLE bill_items ADD COLUMN rate       REAL;                             -- price per sell unit

UPDATE bill_items SET sell_qty = qty, rate = mrp WHERE sell_qty IS NULL;
