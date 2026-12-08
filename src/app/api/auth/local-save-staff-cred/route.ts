import { NextRequest, NextResponse } from "next/server";
import { readTableRows, writeTableRows } from "@/lib/local-sqlite/database";
import { usesLocalDatabase } from "@/lib/config";

const TABLE = "local_staff_credentials";

/** Save / update login password for a staff email (local SQLite only). */
export async function POST(request: NextRequest) {
  if (!usesLocalDatabase()) {
    return NextResponse.json({ error: "Local only" }, { status: 400 });
  }

  let body: { email?: string; password?: string; userId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const userId = String(body.userId ?? "");
  if (!email || !password || !userId) {
    return NextResponse.json(
      { error: "email, password, userId required" },
      { status: 400 }
    );
  }

  let rows: { id: string; email: string; userId: string; password: string }[] =
    [];
  try {
    rows = readTableRows(TABLE) as typeof rows;
  } catch {
    rows = [];
  }
  const next = rows.filter((r) => r.email !== email);
  next.push({ id: email, email, userId, password });
  writeTableRows(TABLE, next);

  return NextResponse.json({ ok: true });
}