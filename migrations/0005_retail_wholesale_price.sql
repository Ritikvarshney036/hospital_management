-- ============================================================
--  Retail and wholesale selling price of each medicine
--
--  Both are per PACK (e.g. per Strip), like MRP. NULL = not set.
-- ============================================================

ALTER TABLE medicines ADD COLUMN retail_price    REAL;
ALTER TABLE medicines ADD COLUMN wholesale_price REAL;
