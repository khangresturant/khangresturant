-- PostgREST cannot call RPC when two overloads exist (numeric vs double precision).
-- Flame 9 prod had legacy double precision + migration numeric — settle fails on billing desk.

DROP FUNCTION IF EXISTS public.decrement_product_stock(uuid, double precision);
DROP FUNCTION IF EXISTS public.increment_product_stock(uuid, double precision);
DROP FUNCTION IF EXISTS public.decrement_variant_stock(uuid, double precision);
DROP FUNCTION IF EXISTS public.increment_variant_stock(uuid, double precision);

CREATE OR REPLACE FUNCTION public.decrement_product_stock(p_id uuid, qty numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.products
  SET current_stock = COALESCE(current_stock, 0) - qty
  WHERE id = p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_product_stock(p_id uuid, qty numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.products
  SET current_stock = COALESCE(current_stock, 0) + qty
  WHERE id = p_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.decrement_variant_stock(v_id uuid, qty numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.product_variants
  SET stock_quantity = COALESCE(stock_quantity, 0) - qty
  WHERE id = v_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.increment_variant_stock(v_id uuid, qty numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.product_variants
  SET stock_quantity = COALESCE(stock_quantity, 0) + qty
  WHERE id = v_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.decrement_product_stock(uuid, numeric) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_product_stock(uuid, numeric) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.decrement_variant_stock(uuid, numeric) TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.increment_variant_stock(uuid, numeric) TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';