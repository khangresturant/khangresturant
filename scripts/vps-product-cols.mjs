import { Client } from "ssh2";
const remote = `docker exec flame9-db-1 psql -U postgres -c "SELECT column_name FROM information_schema.columns WHERE table_name='products' AND column_name IN ('kitchen_station_id','not_discounted','show_in_restaurant_pos','is_ingredient');"`;
const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });