import { Client } from "ssh2";
const remote = `
docker inspect flame9-auth-1 --format '{{.State.Status}}'
docker exec flame9-db-1 psql -U postgres -c "SELECT count(*) AS auth_users FROM auth.users;"
docker exec flame9-db-1 psql -U postgres -c "SELECT id, email FROM auth.users LIMIT 8;"
docker exec flame9-db-1 psql -U postgres -c "SELECT id, shop_id, role, name FROM user_profiles LIMIT 8;"
docker exec flame9-db-1 psql -U postgres -c "\\d user_shops" 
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