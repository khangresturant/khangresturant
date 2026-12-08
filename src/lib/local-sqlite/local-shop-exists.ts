import "server-only";
import { readTableRows } from "@/lib/local-sqlite/database";
import { ensureTableSeeded } from "@/lib/local-sqlite/seed";

export function localShopExists(shopId: string): boolean {
  ensureTableSeeded("shops");
  const shops = readTableRows("shops") as { id?: string }[];
  return shops.some((s) => s.id === shopId);
}