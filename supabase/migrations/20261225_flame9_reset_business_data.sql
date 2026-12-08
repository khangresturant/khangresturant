-- Wipe sales, receipts, stock movements, journals, and balances for ONE shop.
-- Keeps: products, categories, recipes, deals, tables, staff, cash account names, party names.

CREATE OR REPLACE FUNCTION public.flame9_reset_business_data(p_shop_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_shop uuid := p_shop_id;
  v_summary jsonb := '{}'::jsonb;
  v_n bigint;
BEGIN
  IF v_shop IS NULL THEN
    RAISE EXCEPTION 'shop_id required';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.shops s WHERE s.id = v_shop) THEN
    RAISE EXCEPTION 'shop not found: %', v_shop;
  END IF;

  -- Restaurant floor: free tables before invoice delete
  UPDATE public.restaurant_tables
  SET active_invoice_id = NULL, status = 'available'
  WHERE shop_id = v_shop;

  DELETE FROM public.restaurant_waiter_calls WHERE shop_id = v_shop;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('restaurant_waiter_calls_deleted', v_n);

  DELETE FROM public.kitchen_order_items koi
  USING public.kitchen_orders ko
  WHERE koi.kitchen_order_id = ko.id AND ko.shop_id = v_shop;
  DELETE FROM public.kitchen_orders WHERE shop_id = v_shop;

  DELETE FROM public.installment_payments ip
  USING public.installment_plans ipn
  WHERE ip.plan_id = ipn.id AND ipn.shop_id = v_shop;
  DELETE FROM public.installment_plans WHERE shop_id = v_shop;

  DELETE FROM public.sale_items si
  USING public.sales s
  WHERE si.sale_id = s.id AND s.shop_id = v_shop;
  DELETE FROM public.sales WHERE shop_id = v_shop;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('sales_deleted', v_n);

  DELETE FROM public.shift_meter_readings sm
  USING public.register_sessions rs
  WHERE sm.register_session_id = rs.id AND rs.shop_id = v_shop;

  DELETE FROM public.emi_schedules es
  USING public.invoices i
  WHERE es.invoice_id = i.id AND i.shop_id = v_shop;

  DELETE FROM public.tailor_measurements tm
  USING public.invoices i
  WHERE tm.invoice_id = i.id AND i.shop_id = v_shop;

  DELETE FROM public.return_items ri
  USING public.returns r
  WHERE ri.return_id = r.id AND r.shop_id = v_shop;
  DELETE FROM public.returns WHERE shop_id = v_shop;

  DELETE FROM public.invoices WHERE shop_id = v_shop;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('invoices_deleted', v_n);

  DELETE FROM public.purchase_orders WHERE shop_id = v_shop;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('purchase_orders_deleted', v_n);

  DELETE FROM public.expenses WHERE shop_id = v_shop;
  DELETE FROM public.credit_transactions WHERE shop_id = v_shop;
  DELETE FROM public.product_wastage WHERE shop_id = v_shop;
  DELETE FROM public.stock_adjustments WHERE shop_id = v_shop;
  DELETE FROM public.stock WHERE shop_id = v_shop;
  DELETE FROM public.product_batches WHERE shop_id = v_shop;
  DELETE FROM public.product_imeis WHERE shop_id = v_shop;

  DELETE FROM public.register_sessions WHERE shop_id = v_shop;

  DELETE FROM public.payroll_items pi
  USING public.payroll_slips ps
  WHERE pi.slip_id = ps.id AND ps.shop_id = v_shop;
  DELETE FROM public.payroll_slips WHERE shop_id = v_shop;

  DELETE FROM public.seasonal_khata WHERE shop_id = v_shop;

  DELETE FROM public.closing_balances cb
  USING public.closing_books b
  WHERE cb.closing_book_id = b.id AND b.shop_id = v_shop;
  DELETE FROM public.closing_stocks cs
  USING public.closing_books b
  WHERE cs.closing_book_id = b.id AND b.shop_id = v_shop;
  DELETE FROM public.closing_books WHERE shop_id = v_shop;

  DELETE FROM public.journal_lines jl
  USING public.journal_entries je
  WHERE jl.entry_id = je.id AND je.shop_id = v_shop;
  DELETE FROM public.journal_entries WHERE shop_id = v_shop;

  DELETE FROM public.repair_tickets WHERE shop_id = v_shop;
  DELETE FROM public.audit_logs WHERE shop_id = v_shop;

  UPDATE public.products SET current_stock = 0, updated_at = now() WHERE shop_id = v_shop;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('products_stock_zeroed', v_n);

  UPDATE public.product_variants SET stock_quantity = 0 WHERE shop_id = v_shop;

  UPDATE public.parties
  SET current_balance = 0, loyalty_points = 0
  WHERE shop_id = v_shop;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('parties_balances_zeroed', v_n);

  UPDATE public.cash_accounts SET current_balance = 0 WHERE shop_id = v_shop;
  GET DIAGNOSTICS v_n = ROW_COUNT;
  v_summary := v_summary || jsonb_build_object('cash_accounts_zeroed', v_n);

  UPDATE public.karigars SET balance = 0 WHERE shop_id = v_shop;

  v_summary := v_summary || jsonb_build_object('shop_id', v_shop, 'ok', true);
  RETURN v_summary;
END;
$$;

REVOKE ALL ON FUNCTION public.flame9_reset_business_data(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.flame9_reset_business_data(uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.flame9_reset_business_data(uuid) TO postgres;

COMMENT ON FUNCTION public.flame9_reset_business_data(uuid) IS
  'Flame 9: delete transactional data for one shop; keep product/menu catalog.';