#!/usr/bin/env bash
# Run on VPS as root (docker). Wipes sales/receipts/stock/journals for Flame 9 restaurant shop only.
set -euo pipefail
cd "$(dirname "$0")/.."

DB=flame9-db-1
docker ps --format '{{.Names}}' | grep -qx "$DB" || DB=flame9_db_1
docker ps --format '{{.Names}}' | grep -qx "$DB" || {
  echo "ERROR: Postgres container not found"
  exit 1
}

MIG="supabase/migrations/20261225_flame9_reset_business_data.sql"
if [[ -f "$MIG" ]]; then
  echo "=== Applying $MIG (idempotent) ==="
  docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <"$MIG"
fi

SHOP_ID="${FLAME9_RESET_SHOP_ID:-}"
if [[ -z "$SHOP_ID" ]]; then
  SHOP_ID="$(docker exec flame9-app-1 printenv NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID 2>/dev/null || true)"
fi
if [[ -z "$SHOP_ID" ]]; then
  SHOP_ID="$(docker exec flame9-rest-1 printenv NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID 2>/dev/null || true)"
fi
if [[ -z "$SHOP_ID" ]]; then
  echo "ERROR: Set FLAME9_RESET_SHOP_ID or NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID on app container"
  exit 1
fi

CONFIRM="${FLAME9_RESET_CONFIRM:-}"
if [[ "$CONFIRM" != "YES_RESET_FLAME9" ]]; then
  echo "Refusing wipe: export FLAME9_RESET_CONFIRM=YES_RESET_FLAME9"
  exit 1
fi

echo "=== flame9_reset_business_data shop=$SHOP_ID ==="
docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 -c \
  "SELECT public.flame9_reset_business_data('${SHOP_ID}'::uuid);"

echo "=== Done. Products/menu/staff unchanged; all sales & stock zero. ==="