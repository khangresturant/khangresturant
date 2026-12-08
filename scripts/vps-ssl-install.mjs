import { Client } from "ssh2";

const domain = "flame9.falconswift.online";
const siteUser = "falconswift-flame9";

const cmd = `set -e
DOMAIN="${domain}"
CRT=/etc/nginx/ssl-certificates/$DOMAIN.crt
KEY=/etc/nginx/ssl-certificates/$DOMAIN.key
CONF=/etc/nginx/sites-enabled/$DOMAIN.conf

echo "=== current cert ==="
if [ -f "$CRT" ]; then
  openssl x509 -in "$CRT" -noout -subject -issuer -dates 2>/dev/null || true
else
  echo "no cert file"
fi

echo "=== nginx proxy block ==="
grep -E 'listen|ssl_|proxy_pass|server_name' "$CONF" 2>/dev/null | head -30

echo "=== try clpctl letsencrypt ==="
if command -v clpctl >/dev/null; then
  clpctl lets-encrypt:install:certificate --domainName="$DOMAIN" --subjectAlternativeName="" 2>&1 || \\
  clpctl site:letsencrypt:install --domainName="$DOMAIN" 2>&1 || \\
  clpctl letsencrypt:install --domainName="$DOMAIN" 2>&1 || true
fi

echo "=== cert after install ==="
if [ -f "$CRT" ]; then
  openssl x509 -in "$CRT" -noout -subject -issuer -dates 2>/dev/null || true
fi

nginx -t 2>&1 && systemctl reload nginx 2>&1 || service nginx reload 2>&1 || true
echo done
`;

const c = new Client();
c.on("ready", () =>
  c.exec(cmd, (e, s) => {
    s.on("data", (d) => process.stdout.write(d));
    s.stderr.on("data", (d) => process.stderr.write(d));
    s.on("close", (x) => {
      c.end();
      process.exit(x ?? 0);
    });
  })
);
c.connect({ host: "31.97.215.18", username: "root", password: process.env.DEPLOY_PASS, readyTimeout: 120000 });