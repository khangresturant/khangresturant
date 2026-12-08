import type { EmitEnterpriseNotificationInput } from "./types";

/**
 * Fire-and-forget: notify shop leaders after a client-side transaction succeeded.
 * Never await before the primary mutation; call only in success handlers.
 */
export function notifyLeadersAfterSuccess(input: EmitEnterpriseNotificationInput): void {
  void fetch("/api/shop-notifications", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    cache: "no-store",
    credentials: "include",
  })
    .then(async (res) => {
      if (!res.ok) {
        const detail = await res.text().catch(() => "");
        console.warn(
          "[notifyLeadersAfterSuccess]",
          res.status,
          detail.slice(0, 300) || res.statusText
        );
      }
    })
    .catch((err) => {
      console.warn("[notifyLeadersAfterSuccess]", err);
    });
}