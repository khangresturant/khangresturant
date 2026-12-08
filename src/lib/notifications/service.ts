import type { SupabaseClient } from "@supabase/supabase-js";
import {
  EmitEnterpriseNotificationInput,
  LEADER_NOTIFICATION_ROLES,
  ShopNotificationRow,
} from "./types";

type LeaderRow = { id: string; name?: string | null; role?: string | null };

/** Pure routing: notify other leaders; if sole leader, still notify self for audit. */
export function pickNotificationRecipientIds(
  leaderIds: string[],
  actorUserId: string | null
): string[] {
  if (!leaderIds.length) return [];
  if (!actorUserId) return [...leaderIds];
  const withoutActor = leaderIds.filter((id) => id !== actorUserId);
  return withoutActor.length ? withoutActor : [...leaderIds];
}

function newId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `ntf-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function fetchLeaderRecipients(
  supabase: SupabaseClient,
  shopId: string
): Promise<LeaderRow[]> {
  const { data, error } = await supabase
    .from("user_profiles")
    .select("id, name, role")
    .eq("shop_id", shopId);

  if (error || !data?.length) return [];

  return data.filter((row) => {
    const role = String(row.role || "").toLowerCase();
    return LEADER_NOTIFICATION_ROLES.has(role);
  });
}

/**
 * Insert leader notifications — call only after the business transaction committed successfully.
 */
export async function insertLeaderNotifications(
  supabase: SupabaseClient,
  input: EmitEnterpriseNotificationInput
): Promise<{ inserted: number; skipped?: string }> {
  const leaders = await fetchLeaderRecipients(supabase, input.shopId);
  if (!leaders.length) {
    return { inserted: 0, skipped: "no_leaders" };
  }

  const severity = input.severity || "warning";
  const now = new Date().toISOString();
  const actorId = input.actorUserId || null;

  const targetIds = pickNotificationRecipientIds(
    leaders.map((l) => l.id),
    actorId
  );
  const rows: ShopNotificationRow[] = targetIds.map((leaderId) => ({
    id: newId(),
    shop_id: input.shopId,
    recipient_user_id: leaderId,
    actor_user_id: actorId,
    event_type: input.eventType,
    category: input.category,
    severity,
    title: input.title,
    message: input.message,
    entity_table: input.entityTable ?? null,
    entity_id: input.entityId ?? null,
    metadata: {
      ...(input.metadata || {}),
      actor_name: input.actorName || null,
    },
    read_at: null,
    created_at: now,
  }));

  const { error } = await supabase.from("shop_notifications").insert(rows);
  if (error) {
    console.warn("[shop_notifications] insert failed:", error.message);
    return { inserted: 0, skipped: error.message };
  }

  return { inserted: rows.length };
}

export async function listNotificationsForUser(
  supabase: SupabaseClient,
  shopId: string,
  userId: string,
  limit = 40
): Promise<ShopNotificationRow[]> {
  const { data, error } = await supabase
    .from("shop_notifications")
    .select("*")
    .eq("shop_id", shopId)
    .eq("recipient_user_id", userId)
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error) {
    console.warn("[shop_notifications] list failed:", error.message);
    return [];
  }
  return (data as ShopNotificationRow[]) || [];
}

export async function markNotificationsRead(
  supabase: SupabaseClient,
  shopId: string,
  userId: string,
  ids: string[]
): Promise<void> {
  if (!ids.length) return;
  const now = new Date().toISOString();
  const { error } = await supabase
    .from("shop_notifications")
    .update({ read_at: now })
    .eq("shop_id", shopId)
    .eq("recipient_user_id", userId)
    .in("id", ids);

  if (error) {
    console.warn("[shop_notifications] mark read failed:", error.message);
  }
}