"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  fetchRestaurantMenuSizesCatalog,
  type RestaurantMenuSizesCatalog,
} from "@/lib/restaurant-menu-sizes-catalog";

export type MenuSizesCatalogStatus = "idle" | "loading" | "ready" | "error";

/**
 * Loads the full shop menu-size catalog once (shared in-memory cache per shop).
 */
export function useRestaurantMenuSizesCatalog(
  shopId: string | null | undefined,
  productIdsToSeal?: string[]
) {
  const supabase = createClient();
  const [catalog, setCatalog] = useState<RestaurantMenuSizesCatalog | null>(null);
  const [status, setStatus] = useState<MenuSizesCatalogStatus>("idle");
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(
    async (bypassCache = false) => {
      if (!shopId) return;
      setStatus("loading");
      const { catalog: next, error: err } = await fetchRestaurantMenuSizesCatalog(
        supabase,
        shopId,
        { bypassCache, productIdsToSeal }
      );
      if (err) {
        setError(err.message);
        setStatus("error");
        setCatalog(next);
        return;
      }
      setError(null);
      setCatalog(next);
      setStatus("ready");
    },
    [shopId, supabase, productIdsToSeal]
  );

  useEffect(() => {
    if (!shopId) {
      setCatalog(null);
      setStatus("idle");
      return;
    }
    void reload(false);
  }, [shopId, reload]);

  const getSizesForProduct = useCallback(
    (productId: string) => {
      if (status !== "ready" || !catalog) return undefined;
      return catalog.byProductId[productId] ?? [];
    },
    [status, catalog]
  );

  return {
    catalog,
    status,
    error,
    reload,
    getSizesForProduct,
    priceRows: catalog?.priceRows ?? [],
  };
}