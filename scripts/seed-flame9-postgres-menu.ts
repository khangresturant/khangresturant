/**
 * Delete old restaurant menu for Flame shop + insert full catalog (PostgreSQL).
 * Usage: npx tsx scripts/seed-flame9-postgres-menu.ts [shop-uuid]
 * Env: DIRECT_DATABASE_URL or DATABASE_URL
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import pg from "pg";
import { buildFlame9FullMenuCatalog } from "../src/lib/local-sqlite/flame9-full-menu-catalog-seed";

/** RFC-4122 UUID v5 (SHA-1) */
function uuidv5(name: string, namespace: string): string {
  const ns = namespace.replace(/-/g, "");
  if (!/^[0-9a-f]{32}$/i.test(ns)) throw new Error("namespace must be UUID");
  const nsBytes = Buffer.from(ns, "hex");
  const hash = createHash("sha1")
    .update(Buffer.concat([nsBytes, Buffer.from(name, "utf8")]))
    .digest();
  hash[6] = (hash[6] & 0x0f) | 0x50;
  hash[8] = (hash[8] & 0x3f) | 0x80;
  const hex = hash.subarray(0, 16).toString("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}

const DEFAULT_SHOP = "0e83faa2-26f9-4776-886c-f593f0f19dc7";
const SHOP = process.argv[2]?.trim() || process.env.PUBLIC_MENU_SHOP_ID?.trim() || DEFAULT_SHOP;

function loadEnvLocal() {
  const p = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m || process.env[m[1]]) continue;
    let v = m[2].trim().replace(/^["']|["']$/g, "");
    process.env[m[1]] = v;
  }
}

loadEnvLocal();

const conn =
  process.env.DIRECT_DATABASE_URL?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  process.env.SUPABASE_DB_URL?.trim();

if (!conn) {
  console.error("Set DIRECT_DATABASE_URL");
  process.exit(1);
}

/** Stable UUID per catalog string id */
const idMap = new Map<string, string>();
function uuidFor(key: string): string {
  if (!idMap.has(key)) idMap.set(key, uuidv5(`flame9-menu:${key}`, SHOP));
  return idMap.get(key)!;
}

function remapShopId(row: Record<string, unknown>): Record<string, unknown> {
  const out = { ...row, shop_id: SHOP };
  if (typeof out.id === "string") out.id = uuidFor(out.id);
  if (typeof out.category_id === "string") out.category_id = uuidFor(out.category_id);
  if (typeof out.product_id === "string") out.product_id = uuidFor(out.product_id);
  if (typeof out.deal_id === "string") out.deal_id = uuidFor(out.deal_id);
  if (typeof out.parent_product_id === "string")
    out.parent_product_id = uuidFor(out.parent_product_id);
  if (Array.isArray(out.allowed_product_ids)) {
    out.allowed_product_ids = out.allowed_product_ids.map((x) => uuidFor(String(x)));
  }
  delete out.kitchen_station_id;
  return out;
}

async function main() {
  const raw = buildFlame9FullMenuCatalog();
  const categories = raw.categories.map((r) => remapShopId(r as Record<string, unknown>));
  const products = raw.products.map((r) => {
    const p = remapShopId(r as Record<string, unknown>);
    return {
      ...p,
      show_in_restaurant_pos: true,
      is_ingredient: false,
    };
  });
  const sizes = raw.restaurant_menu_sizes.map((r) => remapShopId(r as Record<string, unknown>));
  const deals = raw.restaurant_deals.map((r) => remapShopId(r as Record<string, unknown>));
  const dealItems = raw.restaurant_deal_items.map((r) => remapShopId(r as Record<string, unknown>));
  const modifiers = raw.restaurant_modifiers.map((r) => remapShopId(r as Record<string, unknown>));

  const client = new pg.Client({ connectionString: conn, connectionTimeoutMillis: 20000 });
  await client.connect();
  console.log("Connected. Shop:", SHOP);

  await client.query(
    `ALTER TABLE products ADD COLUMN IF NOT EXISTS show_in_restaurant_pos BOOLEAN DEFAULT true`
  );
  const showPos = await columnExists(client, "products", "show_in_restaurant_pos");

    await client.query(
    `INSERT INTO shops (id, name, industry_type, currency, subscription_tier)
     VALUES ($1, $2, 'restaurant', 'PKR', 'enterprise')
     ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name, industry_type = 'restaurant'`,
    [SHOP, "Flame 9"]
  );

  await client.query("BEGIN");
  try {
    await client.query(
      `DELETE FROM restaurant_deal_items WHERE deal_id IN (SELECT id FROM restaurant_deals WHERE shop_id = $1)`,
      [SHOP]
    );
    await client.query(`DELETE FROM restaurant_deals WHERE shop_id = $1`, [SHOP]);
    await client.query(
      `DELETE FROM product_recipes
       WHERE menu_size_id IN (SELECT id FROM restaurant_menu_sizes WHERE shop_id = $1)
          OR parent_product_id IN (
            SELECT id FROM products WHERE shop_id = $1 AND COALESCE(is_ingredient, false) = false
          )`,
      [SHOP]
    );
    await client.query(`DELETE FROM restaurant_menu_sizes WHERE shop_id = $1`, [SHOP]);
    if (await tableExists(client, "restaurant_modifiers")) {
      await client.query(`DELETE FROM restaurant_modifiers WHERE shop_id = $1`, [SHOP]);
    }
    await client.query(
      `DELETE FROM products WHERE shop_id = $1 AND COALESCE(is_ingredient,false) = false`,
      [SHOP]
    );
    await client.query(`DELETE FROM categories WHERE shop_id = $1`, [SHOP]);
    console.log("Old menu cleared.");

    for (const c of categories) {
      await client.query(
        `INSERT INTO categories (id, shop_id, name) VALUES ($1, $2, $3)
         ON CONFLICT (id) DO UPDATE SET name = EXCLUDED.name`,
        [c.id, c.shop_id, c.name]
      );
    }

    for (const p of products) {
      if (showPos) {
        await client.query(
          `INSERT INTO products (
            id, shop_id, name, category_id, sale_price_single, purchase_price_single,
            current_stock, min_stock_level, is_ingredient, show_in_restaurant_pos, note
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            category_id = EXCLUDED.category_id,
            sale_price_single = EXCLUDED.sale_price_single,
            show_in_restaurant_pos = true`,
          [
            p.id,
            p.shop_id,
            p.name,
            p.category_id,
            p.sale_price_single ?? 0,
            p.purchase_price_single ?? 0,
            p.current_stock ?? 0,
            p.min_stock_level ?? 0,
            false,
            true,
            p.note ?? null,
          ]
        );
      } else {
        await client.query(
          `INSERT INTO products (
            id, shop_id, name, category_id, sale_price_single, purchase_price_single,
            current_stock, min_stock_level, is_ingredient, note
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
          ON CONFLICT (id) DO UPDATE SET
            name = EXCLUDED.name,
            category_id = EXCLUDED.category_id,
            sale_price_single = EXCLUDED.sale_price_single`,
          [
            p.id,
            p.shop_id,
            p.name,
            p.category_id,
            p.sale_price_single ?? 0,
            p.purchase_price_single ?? 0,
            p.current_stock ?? 0,
            p.min_stock_level ?? 0,
            false,
            p.note ?? null,
          ]
        );
      }
    }

    for (const s of sizes) {
      await client.query(
        `INSERT INTO restaurant_menu_sizes (id, shop_id, product_id, size_name, price, sort_order, is_available)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (shop_id, product_id, size_name) DO UPDATE SET price = EXCLUDED.price, is_available = true`,
        [s.id, s.shop_id, s.product_id, s.size_name, s.price, s.sort_order ?? 0, s.is_available !== false]
      );
    }

    for (const d of deals) {
      await client.query(
        `INSERT INTO restaurant_deals (id, shop_id, name, description, original_price, deal_price, discount_percentage, is_active)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          d.id,
          d.shop_id,
          d.name,
          d.description,
          d.original_price,
          d.deal_price,
          d.discount_percentage ?? 0,
          d.is_active !== false,
        ]
      );
    }

    for (const di of dealItems) {
      await client.query(
        `INSERT INTO restaurant_deal_items (id, deal_id, product_id, quantity, size_name, item_type, slot_label, allowed_product_ids)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          di.id,
          di.deal_id,
          di.product_id,
          di.quantity ?? 1,
          di.size_name,
          di.item_type ?? "item",
          di.slot_label ?? null,
          di.allowed_product_ids ? JSON.stringify(di.allowed_product_ids) : null,
        ]
      );
    }

    await client.query(`
      CREATE TABLE IF NOT EXISTS restaurant_modifiers (
        id UUID PRIMARY KEY,
        shop_id UUID REFERENCES shops(id) ON DELETE CASCADE,
        name VARCHAR(160) NOT NULL,
        price_add NUMERIC(15, 2) NOT NULL DEFAULT 0,
        is_active BOOLEAN DEFAULT true,
        sort_order INTEGER DEFAULT 0,
        applies_to VARCHAR(40) DEFAULT 'all',
        created_at TIMESTAMPTZ DEFAULT now()
      )
    `);
    for (const m of modifiers) {
      await client.query(
        `INSERT INTO restaurant_modifiers (id, shop_id, name, price_add, is_active, sort_order, applies_to)
         VALUES ($1,$2,$3,$4,$5,$6,$7)
         ON CONFLICT (id) DO UPDATE SET
           name = EXCLUDED.name,
           price_add = EXCLUDED.price_add,
           is_active = EXCLUDED.is_active,
           sort_order = EXCLUDED.sort_order,
           applies_to = EXCLUDED.applies_to`,
        [
          m.id,
          m.shop_id,
          m.name,
          m.price_add,
          m.is_active !== false,
          m.sort_order ?? 0,
          m.applies_to || "all",
        ]
      );
    }
    await client.query(`NOTIFY pgrst, 'reload schema'`).catch(() => {});

    await client.query("COMMIT");
    const productCountSql = showPos
      ? `(SELECT COUNT(*)::int FROM products WHERE shop_id = $1 AND COALESCE(is_ingredient,false)=false) AS products`
      : `(SELECT COUNT(*)::int FROM products WHERE shop_id = $1 AND COALESCE(is_ingredient,false)=false) AS products`;
    const counts = await client.query(
      `SELECT
        (SELECT COUNT(*)::int FROM categories WHERE shop_id = $1) AS categories,
        ${productCountSql},
        (SELECT COUNT(*)::int FROM restaurant_menu_sizes WHERE shop_id = $1) AS sizes,
        (SELECT COUNT(*)::int FROM restaurant_deals WHERE shop_id = $1) AS deals`,
      [SHOP]
    );
    console.log("Done.", counts.rows[0]);
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  } finally {
    await client.end();
  }
}

async function columnExists(client: pg.Client, table: string, column: string) {
  const r = await client.query(
    `SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = $2`,
    [table, column]
  );
  return r.rows.length > 0;
}

async function tableExists(client: pg.Client, table: string) {
  const r = await client.query(
    `SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = $1`,
    [table]
  );
  return r.rows.length > 0;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});