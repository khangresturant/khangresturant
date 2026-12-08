"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { createClient } from "@/lib/supabase/client";
import { useShop } from "@/context/ShopContext";
import {
  RESTAURANT_SHIFT_SYSTEM_ENABLED,
  type RegisterSessionRow,
  fetchOpenRegisterSession,
} from "@/lib/restaurant-register-shift";

type RestaurantShiftContextValue = {
  session: RegisterSessionRow | null;
  sessionId: string | null;
  loading: boolean;
  refresh: () => Promise<void>;
};

const RestaurantShiftContext = createContext<RestaurantShiftContextValue>({
  session: null,
  sessionId: null,
  loading: true,
  refresh: async () => {},
});

export function RestaurantShiftProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const { shopId } = useShop();
  const supabase = useMemo(() => createClient(), []);
  const [session, setSession] = useState<RegisterSessionRow | null>(null);
  const [loading, setLoading] = useState(RESTAURANT_SHIFT_SYSTEM_ENABLED);

  const refresh = useCallback(async () => {
    if (!RESTAURANT_SHIFT_SYSTEM_ENABLED) {
      setSession(null);
      setLoading(false);
      return;
    }
    if (!shopId) {
      setSession(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const open = await fetchOpenRegisterSession(supabase, shopId);
      setSession(open);
    } catch {
      setSession(null);
    } finally {
      setLoading(false);
    }
  }, [shopId, supabase]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!RESTAURANT_SHIFT_SYSTEM_ENABLED || !shopId) return;
    const channel = supabase
      .channel(`restaurant_register_sessions_${shopId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "register_sessions",
          filter: `shop_id=eq.${shopId}`,
        },
        () => {
          void refresh();
        }
      )
      .subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [shopId, supabase, refresh]);

  const value = useMemo(
    () => ({
      session,
      sessionId: session?.id ?? null,
      loading,
      refresh,
    }),
    [session, loading, refresh]
  );

  return (
    <RestaurantShiftContext.Provider value={value}>
      {children}
    </RestaurantShiftContext.Provider>
  );
}

export function useRestaurantShift() {
  return useContext(RestaurantShiftContext);
}