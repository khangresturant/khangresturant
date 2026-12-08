import { Client } from "ssh2";

const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `set -e
PROD=$(docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT id FROM products WHERE shop_id='${shop}' AND COALESCE(is_ingredient,false)=true AND lower(name)='chicken' LIMIT 1")
echo chicken:$PROD
docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<SQL
SELECT public.atomic_receive_purchase(
  jsonb_build_object(
    'shop_id', '${shop}',
    'total_amount', 100,
    'paid_amount', 100,
    'discount', 0,
    'tax_amount', 0,
    'status', 'PAID',
    'payment_mode', 'cash',
    'items', jsonb_build_array(
      jsonb_build_object(
        'product_id', '${shop}',
        'quantity', 1,
        'purchase_price', 100
      )
    )
  )
);
SQL
`;

// fix bad product id in heredoc - use bash variable
const remote2 = `set -e
PROD=$(docker exec flame9-db-1 psql -U postgres -t -A -c "SELECT id FROM products WHERE shop_id='${shop}' AND COALESCE(is_ingredient,false)=true AND lower(name)='chicken' LIMIT 1")
test -n "$PROD"
docker exec flame9-db-1 psql -U postgres -v ON_ERROR_STOP=1 -c "SELECT public.atomic_receive_purchase(jsonb_build_object('shop_id','${shop}','total_amount',100,'paid_amount',100,'discount',0,'tax_amount',0,'status','PAID','payment_mode','cash','items', jsonb_build_array(jsonb_build_object('product_id','$PROD','quantity',100,'purchase_price',0.1))))"
`;

const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
    s.end(remote2);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });