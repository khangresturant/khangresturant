-- Flame 9: one restaurant shop for all staff (not SaaS platform shop).

DO $$
DECLARE
  v_rest uuid;
BEGIN
  SELECT s.id INTO v_rest
  FROM public.shops s
  WHERE s.industry_type = 'restaurant'
  ORDER BY s.name
  LIMIT 1;

  IF v_rest IS NULL THEN
    SELECT s.id INTO v_rest FROM public.shops s ORDER BY s.name LIMIT 1;
  END IF;

  IF v_rest IS NULL THEN
    RETURN;
  END IF;

  UPDATE public.user_profiles up
  SET shop_id = v_rest
  WHERE lower(COALESCE(up.role, '')) NOT IN ('superadmin', 'saasadmin')
    AND (
      up.shop_id IS NULL
      OR up.shop_id IS DISTINCT FROM v_rest
    );

  INSERT INTO public.user_shops (user_id, shop_id, role)
  SELECT up.id, v_rest, COALESCE(up.role, 'staff')
  FROM public.user_profiles up
  WHERE up.shop_id = v_rest
  ON CONFLICT (user_id, shop_id) DO NOTHING;
END $$;