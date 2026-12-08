import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `
cd /home/falconswift-flame9/cafe-flame9
SVC=$(grep '^SERVICE_ROLE_KEY=' docker/.env | cut -d= -f2-)
curl -s -m 20 "https://flame9.falconswift.online/supabase/rest/v1/shops?id=eq.${shop}&select=name" -H "apikey: $SVC" -H "Authorization: Bearer $SVC"
echo
curl -s -m 40 "https://flame9.falconswift.online/api/public/restaurant-menu?shop=${shop}" | head -c 650
echo
docker inspect flame9-app-1 --format '{{range .Config.Env}}{{println .}}{{end}}' | grep SERVICE_ROLE_KEY | head -1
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