-- PostgREST: two create_staff_user() with same arg names, different positions → ambiguous RPC.
-- Keep canonical order used by dashboard/staff (email, password, name, shop_id, role, permissions).
-- pgcrypto lives in extensions on Supabase/Flame9 Postgres (not public).

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

DROP FUNCTION IF EXISTS public.create_staff_user(uuid, text, text, jsonb, text, text);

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
  caller_role text;
  new_user_id uuid;
BEGIN
  SELECT role INTO caller_role FROM public.user_profiles WHERE id = auth.uid();
  IF caller_role IS NULL OR caller_role != 'superadmin' THEN
    RAISE EXCEPTION 'Unauthorized: Only superadmins can create staff users.';
  END IF;

  INSERT INTO auth.users (
    instance_id,
    id,
    email,
    encrypted_password,
    email_confirmed_at,
    raw_app_meta_data,
    raw_user_meta_data,
    created_at,
    updated_at,
    role,
    aud,
    confirmation_token,
    recovery_token,
    email_change_token_new,
    email_change
  )
  VALUES (
    '00000000-0000-0000-0000-000000000000',
    gen_random_uuid(),
    staff_email,
    extensions.crypt(staff_password, extensions.gen_salt('bf')),
    now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('name', staff_name),
    now(),
    now(),
    'authenticated',
    'authenticated',
    '',
    '',
    '',
    ''
  )
  RETURNING id INTO new_user_id;

  INSERT INTO public.user_profiles (id, shop_id, role, name, permissions, email)
  VALUES (new_user_id, staff_shop_id, staff_role, staff_name, staff_permissions, staff_email);

  RETURN new_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_staff_user(text, text, text, uuid, text, jsonb)
  TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';