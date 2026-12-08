-- Allow same-shop users with Staff panel write/edit (not only superadmin) to create staff.

CREATE OR REPLACE FUNCTION public.hx_caller_can_manage_staff(p_shop_id uuid)
RETURNS boolean
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  caller_role text;
  caller_shop uuid;
  caller_perms jsonb;
  staff_panel jsonb;
BEGIN
  IF auth.uid() IS NULL OR p_shop_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT role, shop_id, permissions
  INTO caller_role, caller_shop, caller_perms
  FROM public.user_profiles
  WHERE id = auth.uid();

  IF caller_role = 'superadmin' THEN
    RETURN true;
  END IF;

  IF caller_shop IS DISTINCT FROM p_shop_id THEN
    RETURN false;
  END IF;

  staff_panel := caller_perms -> 'panels' -> 'staff';
  IF staff_panel IS NULL THEN
    RETURN COALESCE((caller_perms -> 'panels' ->> 'staff')::boolean, false);
  END IF;

  IF jsonb_typeof(staff_panel) = 'boolean' THEN
    RETURN staff_panel::text = 'true';
  END IF;

  RETURN COALESCE((staff_panel ->> 'write')::boolean, false)
    OR COALESCE((staff_panel ->> 'edit')::boolean, false);
END;
$$;

GRANT EXECUTE ON FUNCTION public.hx_caller_can_manage_staff(uuid)
  TO authenticated, service_role;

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

  PERFORM public.hx_ensure_staff_email_identity(new_user_id, norm_email);

  RETURN new_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_staff_user(text, text, text, uuid, text, jsonb)
  TO anon, authenticated, service_role;