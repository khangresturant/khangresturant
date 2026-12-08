/** User-visible text for catch blocks (Supabase/PostgREST often throw plain objects). */
export function formatAppError(err: unknown): string {
  if (err instanceof Error && err.message.trim()) {
    return err.message;
  }
  if (err && typeof err === "object") {
    const o = err as {
      message?: string;
      error?: string;
      details?: string;
      hint?: string;
      code?: string;
    };
    const parts = [o.message, o.details, o.hint, o.error, o.code].filter(
      (p) => typeof p === "string" && p.trim().length > 0
    );
    if (parts.length > 0) return parts.join(" — ");
    try {
      return JSON.stringify(err);
    } catch {
      return "Unknown error";
    }
  }
  if (err == null) return "Unknown error";
  return String(err);
}