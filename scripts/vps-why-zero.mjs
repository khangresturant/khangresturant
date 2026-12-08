import { Client } from "ssh2";
const uid = "8a8ee15d-8fb1-4f28-b07f-fd733ffd2f7d";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `
docker exec flame9-db-1 psql -U postgres -c "SELECT pg_get_functiondef('public.user_has_shop(uuid)'::regprocedure);"
docker exec flame9-db-1 psql -U postgres -c "SELECT pg_get_functiondef('public.is_superadmin()'::regprocedure);"
docker exec -i flame9-db-1 psql -U postgres <<SQL
BEGIN;
SELECT set_config('request.jwt.claim.sub', '${uid}', true);
SELECT set_config('request.jwt.claim.role', 'authenticated', true);
SET LOCAL role authenticated;
SELECT auth.uid() AS uid, public.is_superadmin() AS super, public.user_has_shop('${shop}'::uuid) AS has_shop;
SELECT count(*) AS visible_products FROM products;
ROLLBACK;
SQL
`;
const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", () => process.exit(0));
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });