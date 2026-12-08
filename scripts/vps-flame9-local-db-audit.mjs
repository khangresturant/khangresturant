import { Client } from "ssh2";
const cmd = `
cd /home/falconswift-flame9/cafe-flame9
echo "=== flame9-docker-db counts ==="
docker exec flame9-db-1 psql -U postgres -t -c "SELECT count(*) shops FROM shops;"
docker exec flame9-db-1 psql -U postgres -t -c "SELECT count(*) prods FROM products;"
docker exec flame9-db-1 psql -U postgres -t -c "SELECT count(*) cats FROM categories;"
docker exec flame9-db-1 psql -U postgres -t -c "SELECT id,name FROM shops LIMIT 3;"
`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 60000 });