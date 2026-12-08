import { Client } from "ssh2";
const remote = `
cd /home/falconswift-flame9/cafe-flame9
echo "=== file service payload ==="
grep '^SERVICE_ROLE_KEY=' docker/.env | cut -d= -f2- | cut -d. -f2 | base64 -d 2>/dev/null; echo
echo "=== app service payload ==="
docker exec flame9-app-1 printenv SUPABASE_SERVICE_ROLE_KEY | cut -d. -f2 | base64 -d 2>/dev/null; echo
echo "=== file anon payload ==="
grep '^ANON_KEY=' docker/.env | cut -d= -f2- | cut -d. -f2 | base64 -d 2>/dev/null; echo
echo "=== app anon payload ==="
docker exec flame9-app-1 printenv NEXT_PUBLIC_SUPABASE_ANON_KEY | cut -d. -f2 | base64 -d 2>/dev/null; echo
echo "=== rest created ==="
docker inspect flame9-rest-1 --format '{{.Created}} {{.State.Status}}'
docker inspect flame9-app-1 --format '{{.Created}}'
`;
const c = new Client();
c.on("ready", () =>
  c.exec("bash -s", (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
    s.end(remote);
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });