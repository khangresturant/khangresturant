-- auth.users.confirmed_at is generated; manual UPDATE raises "can only be updated to DEFAULT".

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

NOTIFY pgrst, 'reload schema';