import { Client } from "ssh2";
const cmd = `
cd /home/falconswift-flame9/cafe-flame9
echo "=== docker .env (db-related) ==="
grep -E '^(POSTGRES|DATABASE|SUPABASE|NEXT_PUBLIC_USE|NEXT_PUBLIC_SUPABASE)' docker/.env 2>/dev/null | sed 's/\\r$//' | head -20
echo "=== app container env ==="
docker inspect flame9-app-1 --format '{{range .Config.Env}}{{println .}}{{end}}' 2>/dev/null | grep -E 'USE_LOCAL|USE_MOCK|DATABASE|SUPABASE_URL|BRAND' | head -15
echo "=== db container ==="
docker ps --filter name=flame9-db --format '{{.Names}} {{.Image}} {{.Status}}'
docker exec flame9-db-1 psql -U postgres -t -c "SELECT current_database(), version();" 2>/dev/null | head -2
`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 60000 });