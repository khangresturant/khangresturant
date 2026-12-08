-- Staff login + staff list: link user to shop in user_shops; backfill orphans.

INSERT INTO public.user_shops (user_id, shop_id, role)
SELECT up.id, up.shop_id, COALESCE(up.role, 'staff')
FROM public.user_profiles up
WHERE up.shop_id IS NOT NULL
  AND NOT EXISTS (
    SELECT 1 FROM public.user_shops us
    WHERE us.user_id = up.id AND us.shop_id = up.shop_id
  )
ON CONFLICT (user_id, shop_id) DO NOTHING;

-- Staff rows on SaaS/platform shop id with no menu data → move to main restaurant shop.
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
    RETURN;
  END IF;

  UPDATE public.user_profiles up
  SET shop_id = v_rest
  WHERE lower(COALESCE(up.role, '')) NOT IN ('superadmin', 'saasadmin')
    AND (
      up.shop_id IS NULL
      OR (
        up.shop_id IS DISTINCT FROM v_rest
        AND NOT EXISTS (
          SELECT 1 FROM public.products p WHERE p.shop_id = up.shop_id LIMIT 1
        )
      )
    );

  INSERT INTO public.user_shops (user_id, shop_id, role)
  SELECT up.id, up.shop_id, COALESCE(up.role, 'staff')
  FROM public.user_profiles up
  WHERE up.shop_id IS NOT NULL
  ON CONFLICT (user_id, shop_id) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.create_staff_user(
  staff_email text,
  staff_password text,
  staff_name text,
  staff_shop_id uuid,
  staff_role text,
  staff_permissions jsonb
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  new_user_id uuid;
  norm_email text;
BEGIN
  norm_email := lower(trim(staff_email));
  IF norm_email = '' THEN
    RAISE EXCEPTION 'Email is required';
  END IF;
  IF staff_shop_id IS NULL THEN
    RAISE EXCEPTION 'Shop is required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.shops s WHERE s.id = staff_shop_id) THEN
    RAISE EXCEPTION 'Invalid shop_id — shop does not exist';
  END IF;

  IF NOT public.hx_caller_can_manage_staff(staff_shop_id) THEN
    RAISE EXCEPTION 'Unauthorized: cannot create staff for this shop.';
  END IF;

  new_user_id := gen_random_uuid();

  INSERT INTO auth.users (
    instance_id, id, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    role, aud, confirmation_token, recovery_token,
    email_change_token_new, email_change, is_sso_user
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    new_user_id,
    norm_email,
    public.hx_crypt_password(staff_password),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('name', staff_name, 'email', norm_email),
    now(),
    now(),
    'authenticated',
    '',
    '', '', '', '', false
  );

  INSERT INTO public.user_profiles (id, shop_id, role, name, permissions, email)
  VALUES (new_user_id, staff_shop_id, staff_role, staff_name, staff_permissions, norm_email);

  INSERT INTO public.user_shops (user_id, shop_id, role)
  VALUES (new_user_id, staff_shop_id, COALESCE(staff_role, 'staff'))
  ON CONFLICT (user_id, shop_id) DO UPDATE
    SET role = EXCLUDED.role;

  PERFORM public.hx_ensure_staff_email_identity(new_user_id, norm_email);

  RETURN new_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_staff_user(text, text, text, uuid, text, jsonb)
  TO anon, authenticated, service_role;