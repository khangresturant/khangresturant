-- Ensure email identity exists when staff password/profile is updated (fixes login 400).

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
  IF norm_email = '' THEN
    RETURN;
  END IF;

  UPDATE auth.users
  SET email = norm_email,
      email_confirmed_at = COALESCE(email_confirmed_at, now()),
      raw_app_meta_data = COALESCE(
        raw_app_meta_data,
        '{"provider":"email","providers":["email"]}'::jsonb
      ),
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
      p_user_id::text,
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
    SET identity_data = jsonb_build_object(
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
  staff_email text;
BEGIN
  SELECT role INTO caller_role FROM public.user_profiles WHERE id = auth.uid();
  IF caller_role IS NULL OR caller_role != 'superadmin' THEN
    RAISE EXCEPTION 'Unauthorized: Only superadmins can modify staff users.';
  END IF;

  SELECT COALESCE(NULLIF(trim(p.email), ''), NULLIF(trim(u.email), ''))
  INTO staff_email
  FROM public.user_profiles p
  LEFT JOIN auth.users u ON u.id = p.id
  WHERE p.id = staff_id;

  UPDATE public.user_profiles
  SET name = staff_name,
      role = staff_role,
      permissions = staff_permissions
  WHERE id = staff_id;

  PERFORM public.hx_ensure_staff_email_identity(staff_id, staff_email);

  IF staff_password IS NOT NULL AND trim(staff_password) != '' THEN
    UPDATE auth.users
    SET encrypted_password = public.hx_crypt_password(staff_password),
        email_confirmed_at = COALESCE(email_confirmed_at, now()),
        updated_at = now()
    WHERE id = staff_id;
  END IF;
END;
$$;

GRANT EXECUTE ON FUNCTION public.update_staff_user(uuid, text, text, jsonb, text)
  TO anon, authenticated, service_role;

NOTIFY pgrst, 'reload schema';