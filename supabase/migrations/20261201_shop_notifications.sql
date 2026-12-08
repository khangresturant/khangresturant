-- Enterprise RBAC in-app notifications (leaders: superadmin + manager per shop)

CREATE TABLE IF NOT EXISTS public.shop_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES public.shops(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL,
  actor_user_id uuid NULL,
  event_type text NOT NULL,
  category text NOT NULL DEFAULT 'security',
  severity text NOT NULL DEFAULT 'info',
  title text NOT NULL,
  message text NOT NULL,
  entity_table text NULL,
  entity_id uuid NULL,
  metadata jsonb NULL DEFAULT '{}'::jsonb,
  read_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS shop_notifications_recipient_created_idx
  ON public.shop_notifications (shop_id, recipient_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS shop_notifications_unread_idx
  ON public.shop_notifications (recipient_user_id, read_at)
  WHERE read_at IS NULL;

ALTER TABLE public.shop_notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY shop_notifications_select_own
  ON public.shop_notifications FOR SELECT
  USING (recipient_user_id = auth.uid());

CREATE POLICY shop_notifications_update_own
  ON public.shop_notifications FOR UPDATE
  USING (recipient_user_id = auth.uid());

CREATE POLICY shop_notifications_insert_shop
  ON public.shop_notifications FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles up
      WHERE up.id = auth.uid() AND up.shop_id = shop_notifications.shop_id
    )
  );