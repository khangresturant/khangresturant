import { NextRequest, NextResponse } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  gotrueAdminCreateEmailUser,
  gotrueAdminSyncStaffCredentials,
} from "@/lib/auth/gotrue-admin";
import { ensureStaffEmailIdentityRpc } from "@/lib/auth/ensure-staff-email-identity";
import { callerCanManageShopStaff } from "@/lib/auth/staff-management-auth";

export async function POST(req: NextRequest) {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
    error: authErr,
  } = await supabase.auth.getUser();
  if (authErr || !user) {
    return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    userId?: string;
    email?: string;
    password?: string;
    name?: string;
    createIfMissing?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ success: false, error: "Invalid JSON" }, { status: 400 });
  }

  const userId = body.userId?.trim();
  const password = body.password ?? "";
  const email = (body.email ?? "").trim().toLowerCase();
  if (!userId || password.length < 4) {
    return NextResponse.json(
      { success: false, error: "userId and password (min 4 chars) required" },
      { status: 400 }
    );
  }

  if (!email) {
    return NextResponse.json(
      { success: false, error: "email required for staff auth sync" },
      { status: 400 }
    );
  }

  const { data: targetProfile } = await supabase
    .from("user_profiles")
    .select("shop_id")
    .eq("id", userId)
    .maybeSingle();

  const allowed = await callerCanManageShopStaff(
    supabase,
    user.id,
    targetProfile?.shop_id ?? null
  );
  if (!allowed) {
    return NextResponse.json({ success: false, error: "Forbidden" }, { status: 403 });
  }

  try {
    const mode = await gotrueAdminSyncStaffCredentials({
      userId,
      email,
      password,
      userMetadata: { name: body.name ?? "", email },
    });
    await ensureStaffEmailIdentityRpc(userId, email);
    return NextResponse.json({ success: true, userId, mode });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const notFound =
      msg.includes("404") ||
      msg.toLowerCase().includes("not found") ||
      msg.toLowerCase().includes("user not found");
    if (!notFound || !body.createIfMissing) {
      console.error("[sync-gotrue-password]", msg);
      return NextResponse.json({ success: false, error: msg }, { status: 500 });
    }
    try {
      const id = await gotrueAdminCreateEmailUser({
        userId,
        email,
        password,
        userMetadata: { name: body.name ?? "", email },
      });
      await ensureStaffEmailIdentityRpc(id, email);
      return NextResponse.json({ success: true, userId: id, mode: "created" });
    } catch (createErr) {
      const cm = createErr instanceof Error ? createErr.message : String(createErr);
      console.error("[sync-gotrue-password] create", cm);
      return NextResponse.json({ success: false, error: cm }, { status: 500 });
    }
  }
}