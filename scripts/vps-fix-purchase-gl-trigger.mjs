import { Client } from "ssh2";

const sql = `
-- purchase_orders uses supplier_id, not party_id; no supplier_name column
CREATE OR REPLACE FUNCTION public.post_purchase_to_gl() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    AS $$
DECLARE
    v_journal_id   UUID;
    v_credit_amt   DECIMAL(15,2) := 0;
    v_cash_amt     DECIMAL(15,2) := 0;
BEGIN
    IF NEW.status IN ('PAID', 'PARTIAL', 'CREDIT')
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
                   (SELECT ' • Supplier: ' || name FROM public.parties WHERE id = NEW.supplier_id),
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

NOTIFY pgrst, 'reload schema';
`;

const remote = `docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=1`;
const c = new Client();
c.on("ready", () => {
  c.exec(remote, (err, stream) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    stream.on("data", (d) => process.stdout.write(d));
    stream.stderr.on("data", (d) => process.stderr.write(d));
    stream.on("close", (code) => process.exit(code ?? 0));
    stream.end(sql);
  });
});
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });