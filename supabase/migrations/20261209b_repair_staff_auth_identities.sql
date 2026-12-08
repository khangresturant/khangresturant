-- One-time repair: staff rows in auth.users without auth.identities (cannot log in).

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
SELECT
  gen_random_uuid(),
  u.id,
  u.id::text,
  jsonb_build_object(
    'sub', u.id::text,
    'email', lower(trim(u.email)),
    'email_verified', true,
    'phone_verified', false
  ),
  'email',
  now(),
  now(),
  now()
FROM auth.users u
JOIN public.user_profiles p ON p.id = u.id
WHERE u.email IS NOT NULL
  AND trim(u.email) != ''
  AND u.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM auth.identities i
    WHERE i.user_id = u.id AND i.provider = 'email'
  );