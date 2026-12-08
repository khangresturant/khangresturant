-- PostgREST embeds (restaurant_tables(name)) need an explicit FK on table_id.

CREATE TABLE IF NOT EXISTS public.restaurant_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id UUID REFERENCES public.shops(id) ON DELETE CASCADE,
  guest_name VARCHAR(120) NOT NULL,
  guest_phone VARCHAR(40),
  party_size INTEGER DEFAULT 2,
  reserved_at TIMESTAMPTZ NOT NULL,
  table_id UUID,
  notes TEXT,
  status VARCHAR(30) DEFAULT 'booked',
  created_at TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.restaurant_reservations
  ADD COLUMN IF NOT EXISTS table_id UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'restaurant_reservations_table_id_fkey'
      AND conrelid = 'public.restaurant_reservations'::regclass
  ) THEN
    ALTER TABLE public.restaurant_reservations
      ADD CONSTRAINT restaurant_reservations_table_id_fkey
      FOREIGN KEY (table_id) REFERENCES public.restaurant_tables(id) ON DELETE SET NULL;
  END IF;
END $$;

ALTER TABLE public.restaurant_reservations ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "restaurant_reservations_all" ON public.restaurant_reservations;
CREATE POLICY "restaurant_reservations_all"
  ON public.restaurant_reservations
  FOR ALL
  TO authenticated
  USING (true)
  WITH CHECK (true);

NOTIFY pgrst, 'reload schema';