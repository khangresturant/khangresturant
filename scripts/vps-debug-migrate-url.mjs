import { Client } from "ssh2";

const remote = `cd /home/falconswift-flame9/cafe-flame9
docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm migrate sh -c 'echo URL_len=\${#DIRECT_DATABASE_URL}; echo host=\$(echo \$DIRECT_DATABASE_URL | sed -n "s|.*@\\([^/]*\\)/.*|\\1|p")'
docker compose -f docker/docker-compose.yml --env-file docker/.env run --rm migrate node -e "
const u=process.env.DIRECT_DATABASE_URL;
console.log('has_pw', u && u.includes('@db:'));
const pg=require('pg');
const c=new pg.Client({connectionString:u});
c.connect().then(()=>c.query('select 1')).then(r=>console.log('ok',r.rows)).catch(e=>console.error('err',e.code,e.message)).finally(()=>c.end());
"
`;

const c = new Client();
c.on("ready", () =>
  c.exec(remote, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (code) => process.exit(code ?? 0));
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 300000 });