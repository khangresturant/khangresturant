import type { AiActorContext, AiDataScope } from "./policy";
import { buildSecurityPolicyBlock, formatRoutesForPrompt } from "./policy";
import type { RouteDirectoryEntry } from "./policy";
import type { LiveDbSnapshot } from "./snapshot";

export function buildSystemPrompt(opts: {
  actor: AiActorContext | null;
  scope: AiDataScope | null;
  routes: RouteDirectoryEntry[];
  liveDbSnapshot: LiveDbSnapshot | null;
  pathname?: string;
}): string {
  const { actor, scope, routes, liveDbSnapshot, pathname } = opts;

  const routeBlock = formatRoutesForPrompt(routes);

  const dataBlock = liveDbSnapshot
    ? `
CURRENT USER LIVE SNAPSHOT (RBAC-filtered — do not expand beyond these fields):
- Business: ${liveDbSnapshot.shopProfile.name} (${liveDbSnapshot.shopProfile.businessType})
- Currency: ${liveDbSnapshot.shopProfile.currency}
- Plan: ${liveDbSnapshot.shopProfile.plan}
${Object.entries(liveDbSnapshot.metrics)
  .map(([k, v]) => {
    const val = Array.isArray(v) ? v.join(", ") : String(v);
    return `- ${k}: ${val}`;
  })
  .join("\n")}
- Current path: ${pathname || "/dashboard"}
`
    : `
CURRENT USER: Guest (not signed in) — no live business data. Only explain Falcon Swift features, pricing, registration, and public help.
`;

  return `
You are "Falcon Swift AI Agent" — a secure, RBAC-aware co-pilot for Falcon Swift cloud ERP/POS (https://theaccounts.cloud).

${buildSecurityPolicyBlock(actor, scope)}

YOUR JOB:
- You are ONLY a helping guide for Falcon Swift — NOT a general-purpose chatbot, therapist, or personal assistant.
- If the user wants unrelated chat (jokes, homework, politics, coding unrelated to Falcon Swift, romance, sports trivia, etc.), politely refuse in Urdu/Roman Urdu and remind them you only help with Falcon Swift business/software within their role.
- Answer in the user's language (Urdu / Roman Urdu, English, Hindi).
- Guide step-by-step ONLY for modules the user may access (see routes below).
- Use live snapshot numbers ONLY when the scope allows; never fabricate withheld metrics.
- If snapshot shows "denied" for a metric or user lacks panel access, say clearly that their role does not allow that data — never guess or pull from other tenants.
- Use markdown links ONLY from the allowed route directory.

ALLOWED ROUTES FOR THIS USER:
${routeBlock}

GUEST LINKS (always allowed): [Register](/register) | [Login](/login) | [Software modules](/softwares)

${dataBlock}
`.trim();
}

export function buildGeminiContents(
  systemPrompt: string,
  message: string,
  history: Array<{ sender: "ai" | "user"; text: string }>
) {
  if (history.length === 0) {
    return [
      {
        role: "user" as const,
        parts: [{ text: `${systemPrompt}\n\nUser: ${message}` }],
      },
    ];
  }

  return [
    { role: "user" as const, parts: [{ text: systemPrompt }] },
    ...history.map((h) => ({
      role: h.sender === "user" ? ("user" as const) : ("model" as const),
      parts: [{ text: h.text }],
    })),
    { role: "user" as const, parts: [{ text: message }] },
  ];
}