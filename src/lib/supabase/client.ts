import { createBrowserClient } from "@supabase/ssr";
import { mockSupabase } from "../supabaseMock";
import {
  getSupabaseAnonKey,
  getSupabaseUrl,
  usesLocalDatabase,
} from "../config";
import { isFlame9Brand } from "@/lib/deployment/flame9-brand";
import { resolveBrowserSupabaseUrl } from "./browser-url";
import { flame9RealtimeClientOptions } from "./flame9-realtime-stub";

type BrowserClient = ReturnType<typeof createBrowserClient>;

let browserClient: BrowserClient | null = null;

function supabaseFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const timeoutMs = Number(process.env.NEXT_PUBLIC_SUPABASE_FETCH_TIMEOUT_MS || 15000);
  const timeoutSignal =
    timeoutMs > 0 && typeof AbortSignal.timeout === "function"
      ? AbortSignal.timeout(timeoutMs)
      : undefined;
  let signal = init?.signal || timeoutSignal;
  if (init?.signal && timeoutSignal && typeof AbortSignal.any === "function") {
    signal = AbortSignal.any([init.signal, timeoutSignal]);
  }

  return globalThis.fetch(input, {
    ...init,
    cache: "no-store",
    ...(signal ? { signal } : {}),
  });
}

/** Retail/restaurant POS: Flame9 server always uses Postgres via Supabase when USE_LOCAL_SQLITE=false. */
export function createClient() {
  if (usesLocalDatabase()) {
    return mockSupabase as any;
  }

  let cloudUrl: string;
  let cloudKey: string;
  try {
    cloudUrl = getSupabaseUrl();
    cloudKey = getSupabaseAnonKey();
  } catch (e) {
    if (process.env.NEXT_PUBLIC_USE_LOCAL_SQLITE === "false") {
      throw e;
    }
    console.error("[Supabase] Cloud URL/key missing — local mock fallback:", e);
    return mockSupabase as any;
  }

  if (browserClient) {
    return browserClient;
  }

  const browserUrl = resolveBrowserSupabaseUrl(cloudUrl);

  browserClient = createBrowserClient(browserUrl, cloudKey, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true,
    },
  // Self-hosted Flame9 has no Realtime server — stub transport, no wss retries.
    ...(isFlame9Brand()
      ? {
          realtime: {
            params: { eventsPerSecond: 1 },
            ...flame9RealtimeClientOptions(),
          },
        }
      : {}),
    global: {
      fetch: supabaseFetch,
    },
  });

  return browserClient;
}