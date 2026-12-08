import { Client } from "ssh2";

const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
ENV_PW=$(grep '^POSTGRES_PASSWORD=' docker/.env | cut -d= -f2- | tr -d '\\r\\n')
echo "env_pw_set:$([ -n "$ENV_PW" ] && echo yes || echo no)"
docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=1 <<EOSQL
ALTER USER postgres PASSWORD '$ENV_PW';
EOSQL
echo "postgres password synced to docker/.env"
docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm --no-deps migrate
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 900000 });