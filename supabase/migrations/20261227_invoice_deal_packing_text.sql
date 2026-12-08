-- Combo deals store DEAL_ID|CHOICES in packing_name; varchar(255) was too short for KOT/bill sync.

ALTER TABLE public.invoice_items
  ALTER COLUMN packing_name TYPE TEXT;