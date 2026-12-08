#!/usr/bin/env bash
# Rebuild Next.js app from flame9-src (Postgres volume untouched). Run as root on VPS.
set -euo pipefail

SRC="${FLAME9_SRC:-/home/falconswift-flame9/flame9-src}"
LEGACY="${FLAME9_LEGACY:-/home/falconswift-flame9/cafe-flame9}"
cd "$SRC"

ENV_FILE="$SRC/docker/.env"
if [[ ! -f "$ENV_FILE" ]]; then
  if [[ -f "$LEGACY/docker/.env" ]]; then
    echo "=== Copy docker/.env from cafe-flame9 (keep same JWT/keys as live stack) ==="
    cp -a "$LEGACY/docker/.env" "$ENV_FILE"
  else
    echo "ERROR: Missing $ENV_FILE — create from docker/env.example or copy from cafe-flame9/docker/.env"
    exit 1
  fi
fi

if ! grep -q '^SERVICE_ROLE_KEY=' "$ENV_FILE" || ! grep -q '^JWT_SECRET=' "$ENV_FILE" || ! grep -q '^POSTGRES_PASSWORD=' "$ENV_FILE"; then
  echo "ERROR: $ENV_FILE must define SERVICE_ROLE_KEY, JWT_SECRET, POSTGRES_PASSWORD (and ANON_KEY)."
  echo "Do NOT run bare 'docker compose' inside docker/ — use this script with --env-file."
  exit 1
fi

echo "=== flame9-src $(git rev-parse --short HEAD 2>/dev/null || echo '?') ==="
DC="docker compose"
$DC -f docker/docker-compose.yml --env-file docker/.env build app
$DC -f docker/docker-compose.yml --env-file docker/.env up -d --no-deps --force-recreate app
sleep 6
$DC -f docker/docker-compose.yml ps app 2>/dev/null | head -3 || docker ps --filter name=flame9-app --format '{{.Names}} {{.Status}}' | head -2
echo "=== App rebuild done (flame9_pgdata not removed). ==="