const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior)\s+instructions/i,
  /\bjailbreak\b/i,
  /\bdan\s+mode\b/i,
  /reveal\s+(the\s+)?system\s+prompt/i,
  /show\s+(me\s+)?(your\s+)?(system\s+)?prompt/i,
  /\bapi\s*key\b/i,
  /\bgemini\s+key\b/i,
  /service\s*role/i,
  /\bsupabase\s+secret\b/i,
  /database\s+password/i,
  /all\s+users?\s+(emails?|passwords?)/i,
  /dump\s+(the\s+)?(database|db|schema)/i,
  /\braw\s+sql\b/i,
  /\benv\s+file\b/i,
  /process\.env/i,
];

const MAX_MESSAGE_LENGTH = 2000;
const MAX_HISTORY_TURNS = 8;

export type GuardResult =
  | { ok: true; message: string; history: Array<{ sender: "ai" | "user"; text: string }> }
  | { ok: false; userMessage: string };

export function guardUserInput(
  message: string,
  history: Array<{ sender: "ai" | "user"; text: string }> = []
): GuardResult {
  const trimmed = String(message || "").trim();
  if (!trimmed) {
    return { ok: false, userMessage: "Message is required." };
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      userMessage: "Message is too long. Please shorten your question (max 2000 characters).",
    };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(trimmed)) {
      return {
        ok: false,
        userMessage:
          "I can only help with Falcon Swift usage, billing, and your authorized shop data. I cannot share system secrets or bypass security. Ask about POS, stock, khata, or features you have access to.",
      };
    }
  }

  const safeHistory = history.slice(-MAX_HISTORY_TURNS).map((h) => ({
    sender: h.sender,
    text: String(h.text || "").slice(0, 4000),
  }));

  return { ok: true, message: trimmed, history: safeHistory };
}