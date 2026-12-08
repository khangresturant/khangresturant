import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `
echo "=== app db ==="
docker inspect flame9-app-1 --format '{{range .Config.Env}}{{println .}}{{end}}' | grep -E '^DATABASE_URL=|^DIRECT_DATABASE_URL='
echo "=== flame9-db ==="
docker exec flame9-db-1 psql -U postgres -c "SELECT industry_type, name FROM shops;"
docker exec flame9-db-1 psql -U postgres -c "SELECT COUNT(*) AS products FROM products; SELECT COUNT(*) AS menu FROM products WHERE shop_id='${shop}' AND COALESCE(is_ingredient,false)=false; SELECT COUNT(*) AS cats FROM categories WHERE shop_id='${shop}';"
docker exec flame9-db-1 psql -U postgres -c "SELECT name FROM products WHERE shop_id='${shop}' AND COALESCE(is_ingredient,false)=false ORDER BY name LIMIT 15;"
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