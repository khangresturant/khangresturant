# Database backend: ek switch, do implementations

Goal: **Supabase cloud** ya **local SQLite** — sirf **ek jagah** change se poora app us hisaab se chale. UI aur zyada tar code same rehta hai.

## 1. Switch (sirf yahan change karo)

| Mode | `.env` |
|------|--------|
| **Local (default jab URL na ho)** | `NEXT_PUBLIC_USE_LOCAL_SQLITE=true` |
| **Cloud Supabase** | `NEXT_PUBLIC_USE_LOCAL_SQLITE=false` + `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_ANON_KEY` |

Logic: `src/lib/config.ts`  
**Canonical API for new code:** `src/lib/database/backend.ts` + `import { … } from "@/lib/database"`

```ts
import { getDatabaseBackend, runWithBackend, createClient } from "@/lib/database";

if (getDatabaseBackend() === "local-sqlite") { /* … */ }
```

## 2. Teen layers (AI / dev ko yaad rakho)

```mermaid
flowchart TB
  ENV[".env switch"]
  CFG["config + database/backend"]
  FACADE["createClient / createServerSupabaseClient"]
  UI["Pages + components: .from().select()"]
  API["Route handlers: atomic work"]
  LOCAL["lib/local-sqlite/*-local.ts"]
  CLOUD["supabase.rpc + SQL migrations"]

  ENV --> CFG
  CFG --> FACADE
  FACADE --> UI
  CFG --> API
  API --> LOCAL
  API --> CLOUD
```

| Layer | Kya karta hai | Code |
|-------|----------------|------|
| **Switch** | Local vs cloud decide | `usesLocalDatabase()`, `getDatabaseBackend()` |
| **Facade** | Har jagah same Supabase-style API | `createClient()`, `createServerSupabaseClient()` → mock + SQLite **ya** real Supabase |
| **Atomic ops** | Stock, checkout, purchase, void (transaction jaisa) | `POST /api/checkout`, `/api/void`, `/api/purchase/*` — andar `runWithBackend({ local, cloud })` |

**Rule:** Tables/read-write zyada tar **facade** se. Jo Postgres RPC tha (checkout, void, receive purchase, update PO) woh **API route** mein **local module** ya **rpc** se split karo — cloud RPC ko components se direct mat bulao.

## 3. Nayi feature add karte waqt checklist

1. **CRUD only** (products, parties, …)  
   → Sirf `const supabase = createClient()` / server client. Local pe mock SQLite table auto chalti hai.

2. **Multi-table / stock / paise (atomic)**  
   → `src/app/api/<name>/route.ts`  
   → `await runWithBackend({ local: () => fooLocal(...), cloud: async () => { await supabase.rpc(...) } })`  
   → Local logic: `src/lib/local-sqlite/<name>-local.ts` (server-only)

3. **Client se call**  
   → `src/lib/money/rpc.ts` jaisa: **hamesha `/api/*` pe fetch**; local mode mein cloud RPC fallback **band** (`usesLocalDatabase()`).

4. **Kabhi mat karo**  
   - `createServerClient` from `@supabase/ssr` directly in new routes (use `createServerSupabaseClient`)  
   - `NEXT_PUBLIC_SUPABASE_URL` check scattered in app code  
   - New `supabase.rpc("atomic_*")` from client without API + local branch

## 4. Local files map (atomic)

| Cloud RPC | Local module | API |
|-----------|--------------|-----|
| `atomic_pos_checkout` | `pos-checkout-local.ts` | `/api/checkout` |
| `atomic_void_invoice` | `void-invoice-local.ts` | `/api/void` |
| `receive_purchase` | `receive-purchase.ts` | `/api/purchase/receive` |
| `atomic_update_purchase_order` | `update-purchase-local.ts` | `/api/purchase/update` |
| Sync queue | no-op | `/api/sync` (local) |

SQLite file: `data/cafe-master.sqlite` via `/api/local-sqlite`. Seed: `ensureTableSeeded` / `ensureLocalOperationalTables`.

## 5. Example route pattern

```ts
import { createServerSupabaseClient, runWithBackend } from "@/lib/database";
import { posCheckoutLocal } from "@/lib/local-sqlite/pos-checkout-local";

export async function POST(req: Request) {
  const supabase = await createServerSupabaseClient();
  const body = await req.json();

  const rpcData = await runWithBackend({
    local: () => posCheckoutLocal(body),
    cloud: async () => {
      const { data, error } = await supabase.rpc("atomic_pos_checkout", { ...body });
      if (error) throw error;
      return data;
    },
  });

  return Response.json({ success: true, data: rpcData });
}
```

## 6. Abhi jo switch ke bahar hai (jaan lo)

- Kuch admin/AI routes optional cloud URL assume karte hain (`batch-setup`, migrate scan-ai).  
- Restaurant **stock flow** kitchen side ab bhi recipe × invoices (exact bin deduct log alag kaam).  
- `proxy.ts` abhi direct `createServerClient` — middleware; auth local ke liye alag path hai (`proxy` + local cookies).

In cheezon ko nayi feature ke liye **pattern §3** follow karke gradually andar la sakte ho.

---

**Short Urdu:** `.env` → `database/backend` → client/server Supabase facade → simple queries yahi se; bari logic `/api` + `local-sqlite/*-local.ts`. Ek switch, do implementation, UI ek jaisa.