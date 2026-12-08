import { Client } from "ssh2";
const remote = `set -e
docker exec flame9-db-1 psql -U postgres -c "INSERT INTO auth.schema_migrations (version) VALUES ('20221208132122') ON CONFLICT DO NOTHING;"
cd /home/falconswift-flame9/cafe-flame9
docker compose -f docker/docker-compose.yml --env-file docker/.env up -d --force-recreate auth
sleep 8
docker inspect flame9-auth-1 --format '{{.State.Status}}'
docker logs flame9-auth-1 --tail 6 2>&1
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