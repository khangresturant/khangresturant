-- WAC: stored purchase_price 0 = unset (product setup). New purchase rate must apply.

CREATE OR REPLACE FUNCTION public.hx_wac_blend(
  old_qty numeric,
  old_cost numeric,
  add_qty numeric,
  in_cost numeric
)
RETURNS numeric
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  oq numeric := COALESCE(old_qty, 0);
  aq numeric := COALESCE(add_qty, 0);
  oc numeric := COALESCE(old_cost, 0);
  ic numeric := COALESCE(in_cost, 0);
BEGIN
  IF aq <= 0 THEN
    RETURN CASE WHEN oc > 0 THEN oc ELSE ic END;
  END IF;
  IF ic <= 0 THEN
    RETURN oc;
  END IF;
  IF oc <= 0 THEN
    RETURN ROUND(ic, 4);
  END IF;
  IF oq + aq <= 0 THEN
    RETURN ROUND(ic, 4);
  END IF;
  RETURN ROUND((oq * oc + aq * ic) / (oq + aq), 4);
END;
$$;

-- Re-apply receive + update after hx_wac_blend exists (run apply-migrations-root.sh on VPS).
-- atomic_receive_purchase / atomic_update_purchase_order are updated in 20261205 + 20261206 sources;
-- servers that already applied older 20261205 must run this file then re-run 20261205 and 20261206.