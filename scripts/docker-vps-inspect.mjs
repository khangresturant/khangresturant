import { Client } from "ssh2";
const cmd = `cd /home/falconswift-flame9/cafe-flame9
docker run --rm -u 0:0 --entrypoint sh flame9-app:latest -c 'id; ls -la /app/public; ls -la /app/public/brands 2>&1; ls -la /app/public/images 2>&1'
ls -la public/brands 2>&1 | head -5
`;
const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", () => process.exit(0));
  })
);
c.on("error", console.error);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });