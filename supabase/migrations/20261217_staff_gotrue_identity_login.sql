-- Staff login: GoTrue requires auth.identities (provider=email). SQL-only users had 0 identities → 400 invalid_credentials.

CREATE OR REPLACE FUNCTION public.hx_ensure_staff_email_identity(p_user_id uuid, p_email text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  norm_email text;
BEGIN
  norm_email := lower(trim(COALESCE(p_email, '')));
  IF norm_email = '' OR norm_email LIKE '%@shop.local' THEN
    RETURN;
  END IF;

  UPDATE auth.users
  SET email = norm_email,
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = COALESCE(
        raw_app_meta_data,
        '{"provider":"email","providers":["email"]}'::jsonb
      ),
      confirmation_token         = COALESCE(confirmation_token, ''),
      recovery_token             = COALESCE(recovery_token, ''),
      email_change                 = COALESCE(email_change, ''),
      email_change_token_new     = COALESCE(email_change_token_new, ''),
      email_change_token_current = COALESCE(email_change_token_current, ''),
      phone_change               = COALESCE(phone_change, ''),
      phone_change_token         = COALESCE(phone_change_token, ''),
      reauthentication_token     = COALESCE(reauthentication_token, ''),
      is_sso_user                  = COALESCE(is_sso_user, false),
      updated_at = now()
  WHERE id = p_user_id;

  IF NOT EXISTS (
    SELECT 1 FROM auth.identities
    WHERE user_id = p_user_id AND provider = 'email'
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
      p_user_id,
      norm_email,
      jsonb_build_object(
        'sub', p_user_id::text,
        'email', norm_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      now(),
      now(),
      now()
    );
  ELSE
    UPDATE auth.identities
    SET provider_id = norm_email,
        identity_data = jsonb_build_object(
          'sub', p_user_id::text,
          'email', norm_email,
          'email_verified', true,
          'phone_verified', false
        ),
        updated_at = now()
    WHERE user_id = p_user_id AND provider = 'email';
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.hx_ensure_staff_email_identity(uuid, text)
  TO authenticated, service_role;

-- create_staff_user: always ensure identity after auth.users + profile insert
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

  INSERT INTO public.user_profiles (id, shop_id, role, name, permissions, email)
  VALUES (new_user_id, staff_shop_id, staff_role, staff_name, staff_permissions, norm_email);

  PERFORM public.hx_ensure_staff_email_identity(new_user_id, norm_email);

  RETURN new_user_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.create_staff_user(text, text, text, uuid, text, jsonb)
  TO anon, authenticated, service_role;

-- Repair every non-offline staff profile linked to auth.users
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT p.id,
           COALESCE(NULLIF(lower(trim(p.email)), ''), lower(trim(u.email))) AS em
    FROM public.user_profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE u.deleted_at IS NULL
      AND COALESCE(p.permissions->>'is_offline', 'false') <> 'true'
      AND COALESCE(NULLIF(lower(trim(p.email)), ''), lower(trim(u.email))) IS NOT NULL
      AND COALESCE(NULLIF(lower(trim(p.email)), ''), lower(trim(u.email))) NOT LIKE '%@shop.local'
  LOOP
    PERFORM public.hx_ensure_staff_email_identity(r.id, r.em);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';