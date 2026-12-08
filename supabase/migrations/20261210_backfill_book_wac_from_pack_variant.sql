-- Products with book WAC 0 but packing variant has purchase price (e.g. Cheese after pack purchase).

UPDATE public.products p
SET purchase_price_single = ROUND((v.purchase_price / v.pack_size)::numeric, 6)
FROM public.product_variants v
WHERE v.product_id = p.id
  AND COALESCE(v.is_packing, false) = true
  AND COALESCE(v.pack_size, 0) > 0
  AND COALESCE(v.purchase_price, 0) > 0
  AND COALESCE(p.purchase_price_single, 0) = 0;