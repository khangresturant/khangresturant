import { Client } from "ssh2";
const shop = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const svc = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQVviE6Hm1ZRZFd3LiOJ48";
const remote = `
curl -s "http://127.0.0.1:8100/rest/v1/shops?id=eq.${shop}&select=id,name" -H "apikey: ${svc}" -H "Authorization: Bearer ${svc}"
echo
curl -s "http://127.0.0.1:8100/rest/v1/categories?shop_id=eq.${shop}&select=id,name&limit=2" -H "apikey: ${svc}" -H "Authorization: Bearer ${svc}"
echo
curl -s "http://127.0.0.1:8100/rest/v1/products?shop_id=eq.${shop}&select=id,name,show_in_restaurant_pos,is_ingredient&limit=2" -H "apikey: ${svc}" -H "Authorization: Bearer ${svc}"
echo
docker compose -f /home/falconswift-flame9/cafe-flame9/docker/docker-compose.yml ps rest auth 2>/dev/null | tail -3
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