-- Flame 9 cafe: fix GL journal triggers + missing panel columns (idempotent)

-- ── Journal balance trigger (schema uses journal_lines.entry_id, not journal_entry_id) ──
CREATE OR REPLACE FUNCTION public.hx_assert_journal_balanced()
RETURNS trigger
LANGUAGE plpgsql
AS $fn$
DECLARE
  v_entry uuid;
  v_debits numeric;
  v_credits numeric;
BEGIN
  v_entry := COALESCE(NEW.entry_id, OLD.entry_id);
  IF v_entry IS NULL THEN
    RETURN COALESCE(NEW, OLD);
  END IF;

  SELECT
    COALESCE(SUM(COALESCE(debit, 0)), 0),
    COALESCE(SUM(COALESCE(credit, 0)), 0)
  INTO v_debits, v_credits
  FROM public.journal_lines
  WHERE entry_id = v_entry;

  IF abs(v_debits - v_credits) > 0.009 THEN
    RAISE EXCEPTION 'Unbalanced journal entry %: debits % credits %', v_entry, v_debits, v_credits;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$fn$;

-- ── Expenses panel ────────────────────────────────────────────────────────────
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS edit_history JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS payment_mode VARCHAR(20) DEFAULT 'cash';

-- ── Khata / AI context (optional reads) ───────────────────────────────────────
ALTER TABLE public.company_details ADD COLUMN IF NOT EXISTS company_name VARCHAR(255);
ALTER TABLE public.company_details ADD COLUMN IF NOT EXISTS business_type VARCHAR(80);
ALTER TABLE public.company_details ADD COLUMN IF NOT EXISTS currency VARCHAR(10) DEFAULT 'PKR';

UPDATE public.company_details
SET company_name = COALESCE(company_name, name)
WHERE company_name IS NULL AND name IS NOT NULL;

NOTIFY pgrst, 'reload schema';