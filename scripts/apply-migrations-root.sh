#!/usr/bin/env bash
# Run on VPS as root (docker required). From flame9-src after git pull.
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="$(pwd)"
echo "=== flame9-src $(git rev-parse --short HEAD 2>/dev/null || echo '?') ==="

DB=flame9-db-1
docker ps --format '{{.Names}}' | grep -qx "$DB" || DB=flame9_db_1
docker ps --format '{{.Names}}' | grep -qx "$DB" || {
  echo "ERROR: Postgres container not found (flame9-db-1)."
  exit 1
}

apply() {
  local f="$1"
  local p="supabase/migrations/$f"
  if [[ ! -f "$p" ]]; then
    echo "SKIP missing $p"
    return 0
  fi
  echo ""
  echo "=== $f ==="
  if docker exec -i "$DB" psql -U postgres -d postgres -v ON_ERROR_STOP=1 <"$p"; then
    echo "OK $f"
  else
    echo "WARN: $f failed (may already be applied) — continuing"
  fi
}

MIGRATIONS=(
  "20261203_flame9_panel_schema_baseline.sql"
  "20261226_restaurant_deal_item_slots.sql"
  "20261227_invoice_deal_packing_text.sql"
  "20261208_wac_ignore_zero_stored_cost.sql"
  "20261205_purchase_wac_landed_packing.sql"
  "20261206_atomic_update_purchase_wac_packing.sql"
  "20261207_fix_create_staff_user_gen_salt.sql"
  "20261209_fix_staff_password_pgcrypto.sql"
  "20261209b_repair_staff_auth_identities.sql"
  "20261210_backfill_book_wac_from_pack_variant.sql"
  "20261211_staff_update_ensure_identity.sql"
  "20261212_receive_pack_meta_resolve.sql"
  "20261212b_atomic_update_pack_meta.sql"
  "20261214_receive_purchase_calls_atomic.sql"
  "20261215_repair_staff_auth_users_tokens.sql"
  "20261216_atomic_receive_imeis_json_null.sql"
  "20261217_staff_gotrue_identity_login.sql"
  "20261218_hx_ensure_no_confirmed_at.sql"
  "20261219_fix_auth_users_aud_staff.sql"
  "20261221_staff_create_same_shop_managers.sql"
  "20261222_register_session_close_shift.sql"
  "20261223_staff_user_shops_and_shop_link.sql"
  "20261224_flame9_single_shop_all_staff.sql"
  "20261225_flame9_reset_business_data.sql"
  "20261204_fix_stock_rpc_ambiguous_overload.sql"
  "20261204_fix_create_staff_user_ambiguous_overload.sql"
)

for f in "${MIGRATIONS[@]}"; do
  apply "$f"
done

docker restart flame9-rest-1 2>/dev/null || true
echo ""
echo "=== All done. Staff create + purchase WAC migrations applied. ==="
echo "Rebuild UI from same checkout (needs docker/.env — do NOT run compose without --env-file):"
echo "  bash scripts/docker-rebuild-app-root.sh"