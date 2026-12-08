-- Combo deals: choice slots + KOT/guest bill labels (Flame 9 server was missing these columns).

ALTER TABLE public.restaurant_deal_items
  ADD COLUMN IF NOT EXISTS slot_label VARCHAR(120);

ALTER TABLE public.restaurant_deal_items
  ADD COLUMN IF NOT EXISTS allowed_product_ids JSONB;

-- Deal lines on draft invoices (Send KOT / POS cart sync)
ALTER TABLE public.invoice_items
  ADD COLUMN IF NOT EXISTS menu_size_id UUID;

ALTER TABLE public.invoice_items
  ADD COLUMN IF NOT EXISTS custom_name TEXT;

COMMENT ON COLUMN public.restaurant_deal_items.slot_label IS 'Customer-facing slot name, e.g. Medium Pizza';
COMMENT ON COLUMN public.restaurant_deal_items.allowed_product_ids IS 'JSON array of product ids for item_type=choice slots';