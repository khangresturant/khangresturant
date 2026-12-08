import { Client } from "ssh2";

const sql = `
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

ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS is_offline BOOLEAN DEFAULT false;

ALTER TABLE public.invoices ADD COLUMN IF NOT EXISTS invoice_number VARCHAR(100);
ALTER TABLE public.invoice_items ADD COLUMN IF NOT EXISTS custom_name TEXT;

ALTER TABLE public.showroom_vehicles ADD COLUMN IF NOT EXISTS vehicle_type TEXT;
ALTER TABLE public.showroom_vehicles ADD COLUMN IF NOT EXISTS purchase_cost NUMERIC(15,2) DEFAULT 0;
ALTER TABLE public.showroom_vehicles ADD COLUMN IF NOT EXISTS cash_price NUMERIC(15,2) DEFAULT 0;
ALTER TABLE public.showroom_vehicles ADD COLUMN IF NOT EXISTS installment_price NUMERIC(15,2) DEFAULT 0;
ALTER TABLE public.showroom_vehicles ADD COLUMN IF NOT EXISTS sold_price NUMERIC(15,2);
ALTER TABLE public.showroom_vehicles ADD COLUMN IF NOT EXISTS sold_at TIMESTAMPTZ;
ALTER TABLE public.showroom_vehicles ADD COLUMN IF NOT EXISTS buyer_name TEXT;

NOTIFY pgrst, 'reload schema';
`;

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<'SQL'
${sql}
SQL
cd /home/falconswift-flame9/cafe-flame9
ANON=$(grep '^ANON_KEY=' docker/.env | cut -d= -f2-)
LOGIN=$(curl -sk -m 20 -X POST "https://flame9.falconswift.online/supabase/auth/v1/token?grant_type=password" \\
  -H "apikey: $ANON" -H "Content-Type: application/json" \\
  -d '{"email":"admin@flame9.pizza","password":"admin123"}')
TOKEN=$(echo "$LOGIN" | python3 -c "import sys,json; print(json.load(sys.stdin).get('access_token',''))")
check() {
  local name="$1" url="$2"
  local code
  code=$(curl -sk -m 20 -o /tmp/colcheck.json -w "%{http_code}" "$url" \\
    -H "apikey: $ANON" -H "Authorization: Bearer $TOKEN")
  echo "$name $code"
  python3 -c "import json; d=json.load(open('/tmp/colcheck.json')); print(d if not isinstance(d, list) else 'rows '+str(len(d)))"
}
check shops "https://flame9.falconswift.online/supabase/rest/v1/shops?id=eq.${shop}&select=name,default_tax_rate,default_tax_type,has_ecommerce,store_slug,store_tagline,delivery_fee,delivery_charges,receipt_design_settings,email,website"
check company "https://flame9.falconswift.online/supabase/rest/v1/company_details?shop_id=eq.${shop}&select=name,default_tax_rate,default_tax_type,kitchen_printer_name,customer_printer_name&limit=1"
check profiles "https://flame9.falconswift.online/supabase/rest/v1/user_profiles?shop_id=eq.${shop}&select=id,name,is_offline&limit=1"
check items "https://flame9.falconswift.online/supabase/rest/v1/invoice_items?select=id,custom_name&limit=1"
check invoices "https://flame9.falconswift.online/supabase/rest/v1/invoices?select=id,invoice_number&limit=1"
`;

const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });
