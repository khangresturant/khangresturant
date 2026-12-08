import { NextRequest, NextResponse } from "next/server";
import { requireApiUser, resolveApiShopId, type AuthContext } from "@/lib/auth/apiAuth";
import { createServiceSupabaseClient } from "@/lib/supabase/server";
import type { StaffPermissions } from "@/lib/auth/resolveAccess";
import { guardUserInput } from "@/lib/ai-agent/guard";
import { checkAiRateLimit } from "@/lib/ai-agent/rate-limit";
import {
  allowedRoutesForAccess,
  buildActorFromAuth,
  dataScopeFromAccess,
  resolveAiAgentAccess,
} from "@/lib/ai-agent/policy";
import { gatherLiveDbSnapshot } from "@/lib/ai-agent/snapshot";
import { buildGeminiContents, buildSystemPrompt } from "@/lib/ai-agent/prompt";
import { generateGeminiText, loadGeminiApiKeys, streamGeminiText } from "@/lib/ai-agent/gemini";
import { buildScopedFallback } from "@/lib/ai-agent/fallback";
import { isOffTopicUserMessage, OFF_TOPIC_HELP_REPLY } from "@/lib/ai-agent/topic";
import {
  extractMarkdownLinks,
  filterLinksForAllowedRoutes,
  sanitizeModelOutput,
} from "@/lib/ai-agent/sanitize";

interface ChatRequestBody {
  message: string;
  history?: Array<{ sender: "ai" | "user"; text: string }>;
  shopId?: string;
  pathname?: string;
  stream?: boolean;
}

function guestJson(text: string, extra?: Record<string, unknown>) {
  return NextResponse.json({
    text,
    links: extractMarkdownLinks(text),
    isGuest: true,
    connectedShop: null,
    ...extra,
  });
}

type AiSessionProfile = {
  name: string | null;
  role: string | null;
  permissions: StaffPermissions | null;
};

async function resolveAuthenticatedContext(
  bodyShopId?: string
): Promise<
  | { mode: "guest" }
  | { mode: "authenticated_no_shop"; ctx: AuthContext; profile: AiSessionProfile }
  | { mode: "user"; ctx: AuthContext; shopId: string; profile: AiSessionProfile }
> {
  const auth = await requireApiUser();
  if (!auth.ok) return { mode: "guest" };

  const { data: profile } = await auth.ctx.supabase
    .from("user_profiles")
    .select("name, role, permissions")
    .eq("id", auth.ctx.user.id)
    .maybeSingle();

  const resolved = await resolveApiShopId(auth.ctx, bodyShopId);
  const aiProfile: AiSessionProfile = {
    name: profile?.name ?? null,
    role: profile?.role ?? null,
    permissions: (profile?.permissions as StaffPermissions) ?? null,
  };

  if ("error" in resolved) {
    return { mode: "authenticated_no_shop", ctx: auth.ctx, profile: aiProfile };
  }

  return {
    mode: "user",
    ctx: auth.ctx,
    shopId: resolved.shopId,
    profile: aiProfile,
  };
}

const NO_SHOP_GUIDE =
  "Aap login hain lekin abhi kisi shop se assign nahi — is liye live business data share nahi ki ja sakti. Shop **admin/owner** se access mangen. Aap [Plans & Billing](/dashboard/billing) ya [WhatsApp Support](https://wa.me/923263392082) se bhi rabta kar sakte hain.";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as ChatRequestBody;
    const guarded = guardUserInput(body.message, body.history);
    if (!guarded.ok) {
      return guestJson(guarded.userMessage);
    }

    const session = await resolveAuthenticatedContext(body.shopId);
    const authedUser = session.mode === "user" || session.mode === "authenticated_no_shop";
    const rateKey = authedUser
      ? `user:${session.ctx.user.id}`
      : `guest:${req.headers.get("x-forwarded-for") || "anon"}`;

    const rate = checkAiRateLimit(rateKey, authedUser);
    if (!rate.ok) {
      return NextResponse.json(
        {
          text: `Bahut ziada requests. ${rate.retryAfterSec || 60} seconds baad dubara try karein.`,
          links: [],
          isGuest: session.mode === "guest",
        },
        { status: 429 }
      );
    }

    if (isOffTopicUserMessage(guarded.message)) {
      const offPayload = {
        text: OFF_TOPIC_HELP_REPLY,
        links: filterLinksForAllowedRoutes(extractMarkdownLinks(OFF_TOPIC_HELP_REPLY), []),
        connectedShop: null,
        isGuest: session.mode === "guest",
        role:
          session.mode === "user" || session.mode === "authenticated_no_shop"
            ? session.profile.role
            : null,
      };
      if (body.stream) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode(
                `data: ${JSON.stringify({ type: "delta", text: OFF_TOPIC_HELP_REPLY })}\n\n`
              )
            );
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "done", ...offPayload })}\n\n`)
            );
            controller.close();
          },
        });
        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
          },
        });
      }
      return NextResponse.json(offPayload);
    }

    let liveDbSnapshot = null;
    let actor = null;
    let scope = null;
    let access = null;
    let routes: ReturnType<typeof allowedRoutesForAccess> = [];

    if (session.mode === "authenticated_no_shop") {
      const payload = {
        text: NO_SHOP_GUIDE,
        links: filterLinksForAllowedRoutes(extractMarkdownLinks(NO_SHOP_GUIDE), []),
        connectedShop: null,
        isGuest: false,
        role: session.profile.role,
      };
      if (body.stream) {
        const encoder = new TextEncoder();
        const stream = new ReadableStream({
          start(controller) {
            controller.enqueue(
              encoder.encode(`data: ${JSON.stringify({ type: "delta", text: NO_SHOP_GUIDE })}\n\n`)
            );
            controller.enqueue(encoder.encode(`data: ${JSON.stringify({ type: "done", ...payload })}\n\n`));
            controller.close();
          },
        });
        return new Response(stream, {
          headers: {
            "Content-Type": "text/event-stream; charset=utf-8",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
          },
        });
      }
      return NextResponse.json(payload);
    }

    if (session.mode === "user") {
      const { data: shopRow } = await session.ctx.supabase
        .from("shops")
        .select(
          "subscription_tier, subscription_expires_at, has_emi, has_payroll, has_tax, has_assets_rec, has_loyalty, has_gift_cards, has_ecommerce, allow_negative_stock"
        )
        .eq("id", session.shopId)
        .maybeSingle();

      access = resolveAiAgentAccess({
        role: session.profile.role,
        email: session.ctx.user.email,
        permissions: session.profile.permissions,
        subscriptionTier: shopRow?.subscription_tier,
        subscriptionExpiresAt: shopRow?.subscription_expires_at,
        shopToggles: shopRow || undefined,
      });

      actor = buildActorFromAuth(session.ctx.user, session.profile, access);
      scope = dataScopeFromAccess(access);
      routes = allowedRoutesForAccess(access);
      liveDbSnapshot = await gatherLiveDbSnapshot(session.ctx.supabase, session.shopId, scope);
    } else {
      routes = [];
    }

    const systemPrompt = buildSystemPrompt({
      actor,
      scope,
      routes,
      liveDbSnapshot,
      pathname: body.pathname,
    });

    const contents = buildGeminiContents(systemPrompt, guarded.message, guarded.history);
    const serviceSupabase = createServiceSupabaseClient();
    const { keys, model } = await loadGeminiApiKeys(serviceSupabase);

    const finishPayload = (rawText: string) => {
      const text = sanitizeModelOutput(rawText);
      const links = filterLinksForAllowedRoutes(extractMarkdownLinks(text), routes);
      return {
        text,
        links,
        connectedShop: liveDbSnapshot?.shopProfile?.name || null,
        isGuest: session.mode === "guest",
        role: session.mode === "user" ? session.profile.role : null,
      };
    };

    if (body.stream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          const send = (obj: Record<string, unknown>) => {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));
          };

          let full = "";
          const streamed = keys.length
            ? await streamGeminiText(keys, model, contents, (chunk) => {
                full += chunk;
                send({ type: "delta", text: chunk });
              })
            : null;

          if (!streamed) {
            full = buildScopedFallback(guarded.message, liveDbSnapshot, scope);
            send({ type: "delta", text: full });
          }

          const finalText = streamed ?? sanitizeModelOutput(full);
          send({ type: "done", ...finishPayload(finalText) });
          controller.close();
        },
      });

      return new Response(stream, {
        headers: {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "no-cache, no-transform",
          Connection: "keep-alive",
        },
      });
    }

    let aiResponseText =
      keys.length > 0 ? await generateGeminiText(keys, model, contents) : null;

    if (!aiResponseText) {
      aiResponseText = buildScopedFallback(guarded.message, liveDbSnapshot, scope);
    }

    return NextResponse.json(finishPayload(aiResponseText));
  } catch (error) {
    console.error("AI Agent Route Error:", error);
    return NextResponse.json({
      text: "Request process nahi ho saki. Internet check karein ya [WhatsApp Support](https://wa.me/923263392082) se rabta karein.",
      links: [{ label: "💬 WhatsApp Support", url: "https://wa.me/923263392082" }],
      isGuest: true,
    });
  }
}