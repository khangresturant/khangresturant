-- GoTrue rejects auth.users rows with NULL token columns (staff SQL inserts).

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
    hashed := extensions.crypt(plain, extensions.gen_salt('bf'::text, 10));
  ELSE
    hashed := public.crypt(plain, public.gen_salt('bf'::text, 10));
  END IF;
  RETURN hashed;
END;
$$;

UPDATE auth.users u
SET
  confirmation_token         = COALESCE(confirmation_token, ''),
  email_change               = COALESCE(email_change, ''),
  email_change_token_new     = COALESCE(email_change_token_new, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  recovery_token             = COALESCE(recovery_token, ''),
  phone_change               = COALESCE(phone_change, ''),
  phone_change_token         = COALESCE(phone_change_token, ''),
  reauthentication_token     = COALESCE(reauthentication_token, ''),
  email                      = lower(trim(u.email)),
  email_confirmed_at         = COALESCE(email_confirmed_at, now()),
  raw_app_meta_data          = COALESCE(
    raw_app_meta_data,
    '{"provider":"email","providers":["email"]}'::jsonb
  )
FROM public.user_profiles p
WHERE p.id = u.id
  AND u.deleted_at IS NULL
  AND p.email IS NOT NULL;

DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT p.id, COALESCE(NULLIF(lower(trim(p.email)), ''), lower(trim(u.email))) AS em
    FROM public.user_profiles p
    JOIN auth.users u ON u.id = p.id
    WHERE u.deleted_at IS NULL
      AND COALESCE(p.permissions->>'is_offline', 'false') <> 'true'
  LOOP
    PERFORM public.hx_ensure_staff_email_identity(r.id, r.em);
  END LOOP;
END;
$$;

NOTIFY pgrst, 'reload schema';