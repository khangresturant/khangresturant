import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const remote = `
cd /home/falconswift-flame9/cafe-flame9
SVC=$(grep '^SERVICE_ROLE_KEY=' docker/.env | cut -d= -f2-)
docker exec flame9-db-1 psql -U postgres -t -c "SELECT name FROM shops WHERE id='${shop}';"
docker exec flame9-app-1 printenv SUPABASE_INTERNAL_URL 2>/dev/null || true
docker exec flame9-app-1 wget -qO- "http://kong:8000/rest/v1/shops?id=eq.${shop}&select=name" --header="apikey: $SVC" --header="Authorization: Bearer $SVC" 2>&1 | head -c 200
echo
docker exec flame9-app-1 wget -qO- "http://kong:8000/rest/v1/categories?shop_id=eq.${shop}&select=name&limit=3" --header="apikey: $SVC" --header="Authorization: Bearer $SVC" 2>&1 | head -c 300
echo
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