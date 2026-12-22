-- Switch every active product priced per kg to sale by weight (ADR 0020). Run once, as
-- mm_migrator, after migration 0013 AND the API and storefront that understand weight_step_g are
-- live. Safe to repeat: products already sold by weight are left alone.
--
--   psql "$MM_MIGRATOR_URL" -1 -v ON_ERROR_STOP=1 -f infra/neon/sql/30-goods-by-weight.sql
--
-- Stock, safety stock, POS stock and cart lines go from whole kilograms to grams, so nothing
-- changes size; the next YesPOS sync then brings the exact weight. Orders keep their own measure.

SELECT pg_advisory_xact_lock(4242002); -- not in the middle of a YesPOS sync

CREATE TEMP TABLE by_weight ON COMMIT DROP AS
SELECT id,
       -- Half a kilo for cheap staples, 100 g for the dearer goods (same rule as the sync).
       CASE WHEN price_uzs <= 40000 THEN 500 ELSE 100 END AS step
  FROM products
 WHERE unit = 'kg' AND is_active AND weight_step_g IS NULL
   FOR UPDATE;

UPDATE products p
   SET weight_step_g = b.step,
       stock_quantity = p.stock_quantity * 1000,
       safety_stock = p.safety_stock * 1000,
       yespos_stock = p.yespos_stock * 1000,
       updated_at = now()
  FROM by_weight b
 WHERE p.id = b.id;

UPDATE cart_items c
   SET quantity = LEAST(c.quantity * 1000, 50000)
  FROM by_weight b
 WHERE c.product_id = b.id;

INSERT INTO audit_log (id, actor_user_id, actor_role, action, entity_type, entity_id, details)
SELECT gen_random_uuid(), NULL, 'admin', 'product.update', 'product', b.id::text,
       jsonb_build_object('changes', jsonb_build_object('weight_step_g', jsonb_build_array(NULL, b.step)),
                          'source', 'goods_by_weight')
  FROM by_weight b;

SELECT step, count(*) FROM by_weight GROUP BY step ORDER BY step;
