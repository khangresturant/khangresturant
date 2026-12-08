import { Client } from "ssh2";
const remote = `docker exec flame9-app-1 printenv NEXT_PUBLIC_SUPABASE_URL 2>/dev/null || echo no_app
docker exec flame9-app-1 printenv NEXT_PUBLIC_USE_LOCAL_SQLITE 2>/dev/null
head -20 /home/falconswift-flame9/cafe-flame9/docker/.env | grep -E 'SUPABASE|KONG|SITE|POSTGRES_PASSWORD|DATABASE' | sed 's/POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=***/' | sed 's/password=[^@]*/password=***/'
ps aux | grep -E 'docker.*build|next build' | grep -v grep || echo no_build_running
`;
const c = new Client();
c.on("ready", () => c.exec(remote, (e, s) => {
  s.on("data", (d) => process.stdout.write(d));
  s.on("close", () => process.exit(0));
}));
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 60000 });