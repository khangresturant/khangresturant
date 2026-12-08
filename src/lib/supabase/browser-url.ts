/**
 * In the browser, route Supabase REST/auth through same-origin `/supabase` (see next.config rewrites).
 * Custom gateways (e.g. theaccounts.cloud) often send ACAO * with credentials, which browsers block.
 */
export function resolveBrowserSupabaseUrl(configuredUrl: string): string {
  const configured = configuredUrl.replace(/\/$/, "");
  if (typeof window === "undefined" || !configured) {
    return configured;
  }

  const host = window.location.hostname.toLowerCase();
  const onFlame9Site =
    host.includes("falconswift.online") || host.startsWith("flame9.");

  const explicit = process.env.NEXT_PUBLIC_SUPABASE_SAME_ORIGIN?.trim();
  if (explicit === "false" && !onFlame9Site) {
    return configured;
  }

  const autoProxy =
    onFlame9Site ||
    explicit === "true" ||
    configured.includes("theaccounts.cloud") ||
    configured.includes("/supabase");

  if (!autoProxy) {
    return configured;
  }

  return `${window.location.origin}/supabase`;
}