-- Shift close: trigger referenced expected_closing_balance but column was missing → UPDATE failed.

ALTER TABLE public.register_sessions
  ADD COLUMN IF NOT EXISTS expected_closing_balance double precision;

CREATE OR REPLACE FUNCTION public.post_cash_shortage_to_gl()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_journal_id uuid;
  v_expected decimal(15, 2) := 0;
  v_actual decimal(15, 2) := 0;
  v_difference decimal(15, 2) := 0;
BEGIN
  IF NEW.status = 'closed'
    AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'closed')
    AND NEW.closing_balance IS NOT NULL
  THEN
    v_actual := COALESCE(NEW.closing_balance, 0);
    v_expected := COALESCE(NEW.expected_closing_balance, 0);
    v_difference := v_expected - v_actual;

    IF ABS(v_difference) > 0.01 THEN
      INSERT INTO public.journal_entries (
        shop_id, entry_date, ref_type, ref_id, narration
      ) VALUES (
        NEW.shop_id,
        CURRENT_DATE,
        'register',
        NEW.id,
        CASE WHEN v_difference > 0
          THEN 'Auto: Cash Shortage – Shift #' || UPPER(SUBSTRING(NEW.id::TEXT, 1, 8))
          ELSE 'Auto: Cash Overage – Shift #' || UPPER(SUBSTRING(NEW.id::TEXT, 1, 8))
        END
      )
      RETURNING id INTO v_journal_id;

      IF v_difference > 0 THEN
        INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
        VALUES (v_journal_id, '5003', 'Operating Expenses (General)', v_difference, 0);
        INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
        VALUES (v_journal_id, '1001', 'Cash & Bank Accounts', 0, v_difference);
      ELSE
        INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
        VALUES (v_journal_id, '1001', 'Cash & Bank Accounts', ABS(v_difference), 0);
        INSERT INTO public.journal_lines (entry_id, account_code, account_name, debit, credit)
        VALUES (v_journal_id, '4300', 'Other Operating Income', 0, ABS(v_difference));
      END IF;
    END IF;
  END IF;
  RETURN NEW;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'post_cash_shortage_to_gl skipped: %', SQLERRM;
  RETURN NEW;
END;
$$;