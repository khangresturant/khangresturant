-- Flame 9 server: align columns + GL triggers with live cafe panels (idempotent)

-- ── Shops / settings / profiles ───────────────────────────────────────────────
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS default_tax_rate NUMERIC(8,2) DEFAULT 0;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS default_tax_type VARCHAR(30) DEFAULT 'percentage';
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS has_ecommerce BOOLEAN DEFAULT false;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS store_slug VARCHAR(120);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS store_tagline TEXT;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS store_theme_color VARCHAR(40);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS store_banner_url TEXT;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS delivery_fee NUMERIC(15,2) DEFAULT 0;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS delivery_charges NUMERIC(15,2) DEFAULT 0;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS receipt_design_settings JSONB DEFAULT '{}'::jsonb;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS receipt_font VARCHAR(80);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS receipt_font_size INTEGER;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS receipt_page_size VARCHAR(40);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS email VARCHAR(255);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS website TEXT;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS city VARCHAR(120);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS contact_number VARCHAR(50);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS plan VARCHAR(40);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS referral_credits NUMERIC(15,2) DEFAULT 0;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS referred_by_shop_id UUID;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS backup_enabled BOOLEAN DEFAULT false;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS backup_time VARCHAR(20);
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS gdrive_refresh_token TEXT;
ALTER TABLE public.shops ADD COLUMN IF NOT EXISTS gdrive_folder_id TEXT;

ALTER TABLE public.company_details ADD COLUMN IF NOT EXISTS default_tax_rate NUMERIC(8,2) DEFAULT 0;
ALTER TABLE public.company_details ADD COLUMN IF NOT EXISTS default_tax_type VARCHAR(30) DEFAULT 'percentage';
ALTER TABLE public.company_details ADD COLUMN IF NOT EXISTS kitchen_printer_name VARCHAR(200);
ALTER TABLE public.company_details ADD COLUMN IF NOT EXISTS customer_printer_name VARCHAR(200);
ALTER TABLE public.company_details ADD COLUMN IF NOT EXISTS printer_name VARCHAR(200);

ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS phone TEXT;
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS is_offline BOOLEAN DEFAULT false;
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS ui_preferences JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS active_shop_id UUID REFERENCES public.shops(id) ON DELETE SET NULL;

UPDATE public.user_profiles
SET active_shop_id = shop_id
WHERE active_shop_id IS NULL AND shop_id IS NOT NULL;

-- ── Products / restaurant / invoices ────────────────────────────────────────
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS not_discounted BOOLEAN DEFAULT false;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS show_in_restaurant_pos BOOLEAN DEFAULT true;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS kitchen_station_id UUID;
ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_ingredient BOOLEAN DEFAULT false;
ALTER TABLE public.restaurant_menu_sizes ADD COLUMN IF NOT EXISTS crust_options TEXT;
ALTER TABLE public.restaurant_menu_sizes ADD COLUMN IF NOT EXISTS variant_label VARCHAR(50);
ALTER TABLE public.restaurant_menu_sizes ADD COLUMN IF NOT EXISTS size_description VARCHAR(100);

ALTER TABLE public.product_recipes ADD COLUMN IF NOT EXISTS menu_size_id UUID;
ALTER TABLE public.invoice_items ADD COLUMN IF NOT EXISTS menu_size_id UUID;
ALTER TABLE public.invoice_items ADD COLUMN IF NOT EXISTS purchase_price NUMERIC(15, 4);
ALTER TABLE public.invoice_items ADD COLUMN IF NOT EXISTS custom_name TEXT;

ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS tip_amount NUMERIC(15, 2) DEFAULT 0;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS cost_amount NUMERIC(15, 2) DEFAULT 0;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS profit_amount NUMERIC(15, 2) DEFAULT 0;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS stock_deducted BOOLEAN DEFAULT false;
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(100);
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS customer_name VARCHAR(255);
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS customer_phone VARCHAR(50);
ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS customer_address TEXT;

ALTER TABLE public.restaurant_tables ADD COLUMN IF NOT EXISTS floor_name VARCHAR(50) DEFAULT 'Ground';
ALTER TABLE public.restaurant_tables ADD COLUMN IF NOT EXISTS section_name VARCHAR(50);

-- ── Purchase / parties / accounts ───────────────────────────────────────────
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS supplier_id UUID;
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS party_id UUID;
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS supplier_name VARCHAR(255);
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS tax_rate NUMERIC(5,2) DEFAULT 0;
ALTER TABLE public.purchase_orders ADD COLUMN IF NOT EXISTS tax_amount NUMERIC(15,2) DEFAULT 0;

ALTER TABLE public.parties ADD COLUMN IF NOT EXISTS is_deleted BOOLEAN DEFAULT false;
ALTER TABLE public.parties ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;

ALTER TABLE public.account_transactions ADD COLUMN IF NOT EXISTS reconciled BOOLEAN DEFAULT false;

-- Keep party_id + supplier_name in sync with supplier_id for reports / old UI
CREATE OR REPLACE FUNCTION public.purchase_orders_sync_supplier_fields()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.supplier_id IS NOT NULL THEN
    NEW.party_id := COALESCE(NEW.party_id, NEW.supplier_id);
    IF NEW.supplier_name IS NULL OR NEW.supplier_name = '' THEN
      SELECT name INTO NEW.supplier_name FROM public.parties WHERE id = NEW.supplier_id;
    END IF;
  ELSIF NEW.party_id IS NOT NULL AND NEW.supplier_id IS NULL THEN
    NEW.supplier_id := NEW.party_id;
    IF NEW.supplier_name IS NULL OR NEW.supplier_name = '' THEN
      SELECT name INTO NEW.supplier_name FROM public.parties WHERE id = NEW.party_id;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_purchase_orders_sync_supplier ON public.purchase_orders;
CREATE TRIGGER trg_purchase_orders_sync_supplier
  BEFORE INSERT OR UPDATE ON public.purchase_orders
  FOR EACH ROW EXECUTE FUNCTION public.purchase_orders_sync_supplier_fields();

UPDATE public.purchase_orders po
SET party_id = COALESCE(po.party_id, po.supplier_id),
    supplier_name = COALESCE(po.supplier_name, p.name)
FROM public.parties p
WHERE p.id = COALESCE(po.supplier_id, po.party_id)
  AND (po.supplier_name IS NULL OR po.party_id IS NULL);

-- ── GL triggers (match actual columns) ────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.post_purchase_to_gl() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_journal_id   UUID;
    v_credit_amt   DECIMAL(15,2) := 0;
    v_cash_amt     DECIMAL(15,2) := 0;
BEGIN
    IF NEW.status IN ('PAID', 'PARTIAL', 'CREDIT', 'paid', 'partial', 'credit')
        AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM NEW.status)
        AND NOT COALESCE(NEW.is_voided, FALSE)
    THEN
        INSERT INTO public.journal_entries (
            shop_id, entry_date, ref_type, ref_id, narration, closing_book_id
        ) VALUES (
            NEW.shop_id,
            COALESCE(NEW.created_at::DATE, CURRENT_DATE),
            'purchase',
            NEW.id,
            'Purchase #' || UPPER(SUBSTRING(NEW.id::TEXT, 1, 8))
              || COALESCE(' | Inv: ' || NULLIF(NEW.invoice_number, ''), '')
              || COALESCE(
                   NULLIF(TRIM(NEW.supplier_name), ''),
                   (SELECT ' • Supplier: ' || name FROM public.parties WHERE id = COALESCE(NEW.supplier_id, NEW.party_id)),
                   ''
                 ),
            NEW.closing_book_id
        )
        RETURNING id INTO v_journal_id;

        v_cash_amt   := COALESCE(NEW.paid_amount, 0);
        v_credit_amt := COALESCE(NEW.total_amount, 0) - v_cash_amt;

        INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
        VALUES (v_journal_id, '1003', 'Stock / Inventory Asset', COALESCE(NEW.total_amount, 0), 0);

        IF v_cash_amt > 0 THEN
            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '1001', 'Cash & Bank Accounts', 0, v_cash_amt);
        END IF;

        IF v_credit_amt > 0 THEN
            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '2001', 'Accounts Payable (Suppliers)', 0, v_credit_amt);
        END IF;

        IF COALESCE(NEW.discount, 0) > 0 THEN
            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '1003', 'Stock / Inventory Asset', 0, NEW.discount);

            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '4002', 'Discount Received', 0, -NEW.discount);
        END IF;

    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.post_invoice_to_gl() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_journal_id   UUID;
    v_total_cost   DECIMAL(15,2) := 0;
    v_credit_amt   DECIMAL(15,2) := 0;
    v_cash_amt     DECIMAL(15,2) := 0;
    r_item         RECORD;
BEGIN
    IF NEW.status = 'completed'
        AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'completed')
    THEN
        INSERT INTO public.journal_entries (
            shop_id, entry_date, ref_type, ref_id, narration, closing_book_id
        ) VALUES (
            NEW.shop_id,
            COALESCE(NEW.created_at::DATE, CURRENT_DATE),
            'invoice',
            NEW.id,
            'POS Sale #' || UPPER(SUBSTRING(NEW.id::TEXT, 1, 8))
              || COALESCE(' • Customer: ' || NULLIF(NEW.customer_name, ''), (SELECT ' • Customer: ' || name FROM public.parties WHERE id = NEW.party_id), ' • Walk-in Customer'),
            NEW.closing_book_id
        )
        RETURNING id INTO v_journal_id;

        SELECT COALESCE(SUM(
            ii.quantity * COALESCE(p.purchase_price_single, 0)
        ), 0)
        INTO v_total_cost
        FROM public.invoice_items ii
        JOIN public.products p ON p.id = ii.product_id
        WHERE ii.invoice_id = NEW.id;

        v_cash_amt   := COALESCE(NEW.paid_amount, 0);
        v_credit_amt := COALESCE(NEW.total_amount, 0) - v_cash_amt;

        INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
        VALUES (v_journal_id, '4001', 'Sales Revenue', 0, COALESCE(NEW.total_amount, 0));

        IF v_cash_amt > 0 THEN
            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '1001', 'Cash & Bank Accounts', v_cash_amt, 0);
        END IF;

        IF v_credit_amt > 0 THEN
            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '1002', 'Accounts Receivable (Customers)', v_credit_amt, 0);
        END IF;

        IF v_total_cost > 0 THEN
            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '5001', 'Cost of Goods / Purchases', v_total_cost, 0);

            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '1003', 'Stock / Inventory Asset', 0, v_total_cost);
        END IF;

        IF COALESCE(NEW.discount, 0) > 0 THEN
            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '5002', 'Discount Allowed', NEW.discount, 0);

            INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
            VALUES (v_journal_id, '4001', 'Sales Revenue', 0, -NEW.discount);
        END IF;

    END IF;
    RETURN NEW;
END;
$$;

-- See also 20261204_flame9_cafe_panel_hardening.sql (journal trigger + expenses columns)

NOTIFY pgrst, 'reload schema';