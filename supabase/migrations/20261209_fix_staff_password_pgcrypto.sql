-- Staff create/update password hashing + GoTrue identity (fix gen_salt + login).

CREATE SCHEMA IF NOT EXISTS extensions;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.hx_crypt_password(plain text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, extensions
AS $$
DECLARE
  hashed text;
BEGIN
  IF plain IS NULL OR length(trim(plain)) = 0 THEN
    RAISE EXCEPTION 'Password is required';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE p.proname = 'gen_salt' AND n.nspname = 'extensions'
  ) THEN
    hashed := extensions.crypt(plain, extensions.gen_salt('bf'::text));
  ELSE
    hashed := public.crypt(plain, public.gen_salt('bf'::text));
  END IF;
  RETURN hashed;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hx_crypt_password(text) TO authenticated, service_role;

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
  norm_email text;
BEGIN
  norm_email := lower(trim(staff_email));
  IF norm_email = '' THEN
    RAISE EXCEPTION 'Email is required';
  END IF;

  SELECT role INTO caller_role FROM public.user_profiles WHERE id = auth.uid();
  IF caller_role IS NULL OR caller_role != 'superadmin' THEN
    RAISE EXCEPTION 'Unauthorized: Only superadmins can create staff users.';
  END IF;

  new_user_id := gen_random_uuid();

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
    email_change,
    is_sso_user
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
    'authenticated',
    '',
    '',
    '',
    '',
    false
  );

  IF NOT EXISTS (
    SELECT 1 FROM auth.identities WHERE user_id = new_user_id AND provider = 'email'
  ) THEN
    INSERT INTO auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    )
    VALUES (
      gen_random_uuid(),
      new_user_id,
      new_user_id::text,
      jsonb_build_object(
        'sub', new_user_id::text,
        'email', norm_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      now(),
      now(),
      now()
    );
  END IF;

  INSERT INTO public.user_profiles (id, shop_id, role, name, permissions, email)
  VALUES (new_user_id, staff_shop_id, staff_role, staff_name, staff_permissions, norm_email);

  RETURN new_user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.update_staff_user(
  staff_id uuid,
  staff_name text,
  staff_role text,
  staff_permissions jsonb,
  staff_password text DEFAULT NULL::text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  caller_role text;
BEGIN
  SELECT role INTO caller_role FROM public.user_profiles WHERE id = auth.uid();
  IF caller_role IS NULL OR caller_role != 'superadmin' THEN
    RAISE EXCEPTION 'Unauthorized: Only superadmins can modify staff users.';
  END IF;

  UPDATE public.user_profiles
  SET name = staff_name,
      role = staff_role,
      permissions = staff_permissions
  WHERE id = staff_id;

  IF staff_password IS NOT NULL AND trim(staff_password) != '' THEN
    UPDATE auth.users
    SET encrypted_password = public.hx_crypt_password(staff_password),
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = staff_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_staff_user(text, text, text, uuid, text, jsonb)
  TO anon, authenticated, service_role;

GRANT EXECUTE ON FUNCTION public.update_staff_user(uuid, text, text, jsonb, text)
  TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';