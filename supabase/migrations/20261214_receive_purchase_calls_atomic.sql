-- Legacy receive_purchase must not skip pack → book WAC; delegate to atomic_receive_purchase.

CREATE OR REPLACE FUNCTION public.receive_purchase(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_po_id uuid := COALESCE(NULLIF(p_payload->>'purchase_order_id', '')::uuid, gen_random_uuid());
  v_existing uuid;
BEGIN
  SELECT id INTO v_existing FROM public.purchase_orders WHERE id = v_po_id;
  IF FOUND THEN
    RETURN jsonb_build_object(
      'purchase_order_id', v_existing,
      'idempotent', true,
      'ok', true
    );
  END IF;

  RETURN public.atomic_receive_purchase(p_payload);
END;
$$;

GRANT EXECUTE ON FUNCTION public.receive_purchase(jsonb) TO authenticated;

NOTIFY pgrst, 'reload schema';