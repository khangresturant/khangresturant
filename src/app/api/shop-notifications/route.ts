import { NextRequest, NextResponse } from "next/server";
import {
  insertLeaderNotifications,
  listNotificationsForUser,
  markNotificationsRead,
} from "@/lib/notifications/service";
import { validateEmitPayload } from "@/lib/notifications/validate";
import { canReceiveLeaderNotifications } from "@/lib/notifications/rbac";
import { requireApiUser, resolveApiShopId } from "@/lib/auth/apiAuth";

export async function GET(req: NextRequest) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  if (
    !canReceiveLeaderNotifications({
      role: auth.ctx.role,
      isPlatformSuperAdmin: auth.ctx.isSuperAdmin,
    })
  ) {
    return NextResponse.json({
      success: true,
      data: { rows: [], unread: 0, leaderFeed: false },
    });
  }

  const shopParam = req.nextUrl.searchParams.get("shopId");
  const resolved = await resolveApiShopId(auth.ctx, shopParam || undefined);
  if ("error" in resolved) return resolved.error;
  const shopId = resolved.shopId;

  const limitRaw = req.nextUrl.searchParams.get("limit");
  const limit = Math.min(
    200,
    Math.max(1, parseInt(limitRaw || "40", 10) || 40)
  );

  const rows = await listNotificationsForUser(
    auth.ctx.supabase,
    shopId,
    auth.ctx.user.id,
    limit
  );
  const unread = rows.filter((r) => !r.read_at).length;

  return NextResponse.json({
    success: true,
    data: { rows, unread, leaderFeed: true },
  });
}

export async function POST(req: NextRequest) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const validated = validateEmitPayload(
    raw as Parameters<typeof validateEmitPayload>[0]
  );
  if (!validated.ok) {
    return NextResponse.json({ success: false, error: validated.error }, { status: 400 });
  }

  const resolved = await resolveApiShopId(auth.ctx, validated.value.shopId);
  if ("error" in resolved) return resolved.error;

  const declaredActor = validated.value.actorUserId?.trim() || null;
  if (declaredActor && declaredActor !== auth.ctx.user.id) {
    return NextResponse.json(
      { success: false, error: "actorUserId must match authenticated user." },
      { status: 403 }
    );
  }

  const payload = {
    ...validated.value,
    shopId: resolved.shopId,
    actorUserId: auth.ctx.user.id,
  };

  const result = await insertLeaderNotifications(auth.ctx.supabase, payload);

  return NextResponse.json({ success: true, data: result });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireApiUser();
  if (!auth.ok) return auth.response;

  if (
    !canReceiveLeaderNotifications({
      role: auth.ctx.role,
      isPlatformSuperAdmin: auth.ctx.isSuperAdmin,
    })
  ) {
    return NextResponse.json({ success: true, data: { updated: 0 } });
  }

  let shopId: string;
  let ids: string[];
  try {
    const body = await req.json();
    ids = Array.isArray(body.ids) ? body.ids.map(String) : [];
    const resolved = await resolveApiShopId(auth.ctx, body.shopId);
    if ("error" in resolved) return resolved.error;
    shopId = resolved.shopId;
  } catch {
    return NextResponse.json({ success: false, error: "Invalid payload" }, { status: 400 });
  }

  await markNotificationsRead(auth.ctx.supabase, shopId, auth.ctx.user.id, ids);
  return NextResponse.json({ success: true, data: { updated: ids.length } });
}