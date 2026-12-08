# Flame 9 / cafe — production Next.js (standalone) for Docker + Postgres
FROM node:22-bookworm-slim AS deps
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
# Full install so @next/swc-linux-* and sharp work; sqlite native ok for build trace.
RUN npm ci

FROM node:22-bookworm-slim AS builder
RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_OPTIONS=--max-old-space-size=4096
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ARG NEXT_PUBLIC_SUPABASE_URL=http://localhost:8000
ARG NEXT_PUBLIC_SUPABASE_ANON_KEY=placeholder
ARG NEXT_PUBLIC_USE_LOCAL_SQLITE=false
ARG NEXT_PUBLIC_USE_MOCK=false
ARG NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID=
ARG PUBLIC_MENU_SHOP_ID=
# Rewrites must hit Kong inside Docker — not the public /supabase URL (avoids proxy loop).
ARG SUPABASE_UPSTREAM_URL=http://kong:8000
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_STANDALONE=true
ENV NEXT_PUBLIC_USE_LOCAL_SQLITE=false
ENV NEXT_PUBLIC_USE_MOCK=false
ENV NEXT_PUBLIC_BRAND=flame9
ENV NEXT_PUBLIC_PERMANENT_LICENSE=true
ENV NEXT_PUBLIC_SUPABASE_URL=$NEXT_PUBLIC_SUPABASE_URL
ENV NEXT_PUBLIC_SUPABASE_ANON_KEY=$NEXT_PUBLIC_SUPABASE_ANON_KEY
ENV NEXT_PUBLIC_USE_LOCAL_SQLITE=$NEXT_PUBLIC_USE_LOCAL_SQLITE
ENV NEXT_PUBLIC_USE_MOCK=$NEXT_PUBLIC_USE_MOCK
ENV SUPABASE_UPSTREAM_URL=$SUPABASE_UPSTREAM_URL
ENV SUPABASE_INTERNAL_URL=$SUPABASE_UPSTREAM_URL
ENV NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID=$NEXT_PUBLIC_PUBLIC_MENU_SHOP_ID
ENV PUBLIC_MENU_SHOP_ID=$PUBLIC_MENU_SHOP_ID
RUN npx next build --webpack \
  && cp .next/BUILD_ID public/flame9-build-id.txt

FROM node:22-bookworm-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
ENV NEXT_PUBLIC_USE_LOCAL_SQLITE=false
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
  && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/public ./public
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
RUN chmod -R 755 /app/public
EXPOSE 3000
CMD ["node", "server.js"]