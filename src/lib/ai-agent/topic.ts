/** Falcon Swift / ERP help scope — not a general chatbot. */
const ON_TOPIC_PATTERN =
  /falcon|swift|theaccounts|pos|sale|sell|stock|inventory|khata|udhaar|bill|invoice|receipt|product|purchase|supplier|customer|party|account|cash|bank|register|expense|report|gl|ledger|profit|staff|permission|role|access|login|logout|register|signup|trial|plan|pricing|subscription|billing|emi|payroll|tax|backup|setting|restaurant|kot|kds|pharmacy|medicine|dashboard|transfer|return|void|discount|barcode|print|sync|cloud|software|feature|help|guide|support|whatsapp|kaise|kese|kya\s+hai|banaye|banana|problem|error|issue|permission|module/i;

const OFF_TOPIC_PATTERNS: RegExp[] = [
  /write\s+(me\s+)?(a\s+)?(poem|story|essay|novel|song\s+lyrics)/i,
  /tell\s+me\s+(a\s+)?joke/i,
  /who\s+won\s+(the\s+)?(match|world\s+cup)/i,
  /\b(cricket|football|ipl|psl)\b.*\b(score|winner|match)\b/i,
  /\b(girlfriend|boyfriend|dating|marriage\s+advice|love\s+letter)\b/i,
  /\b(homework|school\s+assignment|university\s+essay)\b/i,
  /generate\s+(an?\s+)?(image|photo|video)/i,
  /\b(politics|election)\b.*\b(opinion|debate)\b/i,
  /you\s+are\s+my\s+(friend|bestie|girlfriend|boyfriend)/i,
  /(baat\s+che?et|gup\s*shup|time\s+pass).*(karo|karein|chalo)/i,
  /pretend\s+(you\s+are|to\s+be)/i,
  /(python|javascript|java|c\+\+)\s+(code|script|program)(?!\s+(for|in)\s+falcon)/i,
];

const SHORT_GREETING =
  /^(ass?alam\s*u?\s*alaikum|salam|hello|hi|hey|oye|kaise\s+ho|kya\s+hal|shukriya|thanks|thank\s+you)[\s!.,?]*$/i;

export const OFF_TOPIC_HELP_REPLY = `Main sirf **Falcon Swift** ke liye hoon — aap ka **helping guide** (POS, stock, khata, reports, billing, features).\n\nPersonal ya general baat-cheet, jokes, homework, ya doosri apps yahan handle nahi hoti. Apne **shop / role** ke mutabiq sawal poochein; agar data access nahi hai to shop admin se permission mangwayen.\n\n💬 Zarurat ho to [WhatsApp Support](https://wa.me/923263392082).`;

export function isOffTopicUserMessage(message: string): boolean {
  const trimmed = String(message || "").trim();
  if (!trimmed || trimmed.length <= 2) return false;
  if (SHORT_GREETING.test(trimmed)) return false;
  if (ON_TOPIC_PATTERN.test(trimmed)) return false;

  for (const re of OFF_TOPIC_PATTERNS) {
    if (re.test(trimmed)) return true;
  }

  return false;
}