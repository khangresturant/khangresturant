import { sanitizeModelOutput } from "./sanitize";

export async function loadGeminiApiKeys(
  serviceSupabase: import("@supabase/supabase-js").SupabaseClient
): Promise<{ keys: string[]; model: string }> {
  const { getPlatformShopId } = await import("@/lib/config");
  let apiKeysList: string[] = [];
  let selectedModel = "gemini-2.5-flash";

  try {
    const { data: platformCompany } = await serviceSupabase
      .from("company_details")
      .select("website")
      .eq("shop_id", getPlatformShopId())
      .maybeSingle();

    if (platformCompany?.website?.trim().startsWith("{")) {
      const cleaned = platformCompany.website.replace(/[\u0000-\u001F\u007F-\u009F]/g, " ");
      const parsed = JSON.parse(cleaned) as {
        global_gemini_api_keys?: string;
        global_gemini_model?: string;
      };
      if (parsed.global_gemini_api_keys) {
        apiKeysList = parsed.global_gemini_api_keys
          .split("\n")
          .map((k) => k.trim())
          .filter(Boolean);
      }
      if (parsed.global_gemini_model) selectedModel = parsed.global_gemini_model;
    }
  } catch {
    /* platform settings optional */
  }

  if (process.env.GEMINI_API_KEY) apiKeysList.push(process.env.GEMINI_API_KEY.trim());
  if (process.env.NEXT_PUBLIC_GEMINI_API_KEY) {
    apiKeysList.push(process.env.NEXT_PUBLIC_GEMINI_API_KEY.trim());
  }

  apiKeysList = Array.from(new Set(apiKeysList.filter(Boolean)));
  return { keys: apiKeysList, model: selectedModel };
}

export async function generateGeminiText(
  apiKeys: string[],
  model: string,
  contents: ReturnType<typeof import("./prompt").buildGeminiContents>
): Promise<string | null> {
  const models = [model, "gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"].filter(
    (m, i, arr) => m && arr.indexOf(m) === i
  );

  for (const apiKey of apiKeys) {
    for (const modelToTry of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelToTry}:generateContent?key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents,
              generationConfig: { temperature: 0.55, maxOutputTokens: 1200 },
            }),
          }
        );
        if (!res.ok) continue;
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return sanitizeModelOutput(text);
      } catch {
        /* try next */
      }
    }
  }
  return null;
}

export async function streamGeminiText(
  apiKeys: string[],
  model: string,
  contents: ReturnType<typeof import("./prompt").buildGeminiContents>,
  onChunk: (text: string) => void
): Promise<string | null> {
  const models = [model, "gemini-2.5-flash", "gemini-2.0-flash", "gemini-1.5-flash"].filter(
    (m, i, arr) => m && arr.indexOf(m) === i
  );

  for (const apiKey of apiKeys) {
    for (const modelToTry of models) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelToTry}:streamGenerateContent?alt=sse&key=${apiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents,
              generationConfig: { temperature: 0.55, maxOutputTokens: 1200 },
            }),
          }
        );
        if (!res.ok || !res.body) continue;

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let full = "";

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() || "";

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith("data:")) continue;
            const payload = trimmed.slice(5).trim();
            if (payload === "[DONE]") continue;
            try {
              const json = JSON.parse(payload);
              const part = json?.candidates?.[0]?.content?.parts?.[0]?.text;
              if (part) {
                full += part;
                onChunk(part);
              }
            } catch {
              /* skip malformed sse */
            }
          }
        }

        if (full) return sanitizeModelOutput(full);
      } catch {
        /* try next */
      }
    }
  }

  return null;
}