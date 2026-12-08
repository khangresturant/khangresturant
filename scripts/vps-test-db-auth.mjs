import { Client } from "ssh2";

const remote = `set -e
cd /home/falconswift-flame9/cafe-flame9
PW_FILE=$(grep '^POSTGRES_PASSWORD=' docker/.env | cut -d= -f2- | tr -d '\\r')
echo "=== from db container env ==="
docker exec flame9-db-1 bash -lc 'PGPASSWORD="$POSTGRES_PASSWORD" psql -U postgres -h 127.0.0.1 -d postgres -t -A -c "select 1 as ok"' || echo fail_container_env
echo "=== from docker/.env file ==="
docker exec flame9-db-1 bash -lc "PGPASSWORD='$PW_FILE' psql -U postgres -h 127.0.0.1 -d postgres -t -A -c 'select 1 as ok'" || echo fail_dotenv
echo "=== compare (same password?) ==="
docker exec flame9-db-1 bash -lc '[ "$POSTGRES_PASSWORD" = "'"$PW_FILE"'" ] && echo match || echo mismatch'
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });