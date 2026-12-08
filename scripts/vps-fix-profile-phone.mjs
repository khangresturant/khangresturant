import { Client } from "ssh2";

const sql = `
ALTER TABLE public.user_profiles ADD COLUMN IF NOT EXISTS phone text;
NOTIFY pgrst, 'reload schema';
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'user_profiles'
ORDER BY ordinal_position;
`;

const remote = `docker exec -i flame9-db-1 psql -U postgres -d postgres -v ON_ERROR_STOP=1`;
const c = new Client();
c.on("ready", () => {
  c.exec(remote, (err, stream) => {
    if (err) {
      console.error(err);
      process.exit(1);
    }
    stream.on("data", (d) => process.stdout.write(d));
    stream.stderr.on("data", (d) => process.stderr.write(d));
    stream.on("close", (code) => process.exit(code ?? 0));
    stream.end(sql);
  });
});
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS });
