const REDACTION_PATTERNS: RegExp[] = [
  /\bAIza[0-9A-Za-z_-]{20,}\b/g,
  /\bsk-[A-Za-z0-9]{20,}\b/g,
  /\bBearer\s+[A-Za-z0-9._-]+\b/gi,
  /postgresql:\/\/[^\s]+/gi,
  /SUPABASE_[A-Z_]+=\S+/gi,
  /GEMINI_API_KEY=\S+/gi,
  /NEXT_PUBLIC_[A-Z_]+=\S+/gi,
];

export function sanitizeModelOutput(text: string): string {
  let out = String(text || "");
  for (const re of REDACTION_PATTERNS) {
    out = out.replace(re, "[redacted]");
  }
  return out;
}

export function extractMarkdownLinks(text: string): Array<{ label: string; url: string }> {
  const extracted: Array<{ label: string; url: string }> = [];
  const linkRegex = /\[([^\]]+)\]\(([^)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = linkRegex.exec(text)) !== null) {
    const url = match[2].trim();
    if (url.startsWith("/") || url.startsWith("https://wa.me/")) {
      extracted.push({ label: match[1], url });
    }
  }
  return extracted;
}

const ALWAYS_ALLOWED_PREFIXES = [
  "/dashboard",
  "/login",
  "/signup",
  "/pricing",
  "https://wa.me/923263392082",
];

export function filterLinksForAllowedRoutes(
  links: Array<{ label: string; url: string }>,
  allowedRoutes: Array<{ path: string; label: string }>
): Array<{ label: string; url: string }> {
  const allowedPaths = new Set(allowedRoutes.map((r) => r.path));
  return links.filter((link) => {
    if (link.url.startsWith("https://wa.me/")) {
      return link.url.startsWith("https://wa.me/923263392082");
    }
    if (!link.url.startsWith("/")) return false;
    if (allowedPaths.size === 0) {
      return ALWAYS_ALLOWED_PREFIXES.some(
        (p) => p !== "https://wa.me/923263392082" && link.url.startsWith(p)
      );
    }
    if (allowedPaths.has(link.url)) return true;
    for (const path of allowedPaths) {
      if (link.url === path || link.url.startsWith(`${path}/`)) return true;
    }
    return false;
  });
}