import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `
docker exec -i flame9-db-1 psql -U postgres -v ON_ERROR_STOP=1 <<'SQL'
INSERT INTO user_profiles (id, shop_id, role, name, email)
SELECT id, '${shop}', 'superadmin', 'Flame 9 Admin', email
FROM auth.users
WHERE email = 'admin@flame9.pizza'
ON CONFLICT (id) DO UPDATE SET shop_id = EXCLUDED.shop_id, role = EXCLUDED.role, name = EXCLUDED.name;
INSERT INTO user_shops (user_id, shop_id, role)
SELECT id, '${shop}', 'superadmin'
FROM auth.users
WHERE email = 'admin@flame9.pizza'
ON CONFLICT (user_id, shop_id) DO NOTHING;
SELECT u.email, p.role, p.shop_id, (SELECT count(*) FROM products WHERE shop_id = p.shop_id) AS products
FROM auth.users u
JOIN user_profiles p ON p.id = u.id;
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