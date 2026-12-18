-- ============================================================
--  MRP of each medicine (per PACK, e.g. per Strip). NULL = not set.
--  Pre-fills the MRP in Stock In; each batch still keeps its own MRP.
-- ============================================================

ALTER TABLE medicines ADD COLUMN mrp REAL;
