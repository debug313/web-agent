Feasibility quick answers
Twilio automatic number provisioning: Yes. Use AvailablePhoneNumbers + IncomingPhoneNumbers REST APIs (region/capability filters), then assign the PhoneNumberSid to the user. Many countries require regulatory bundles; US numbers are straightforward.
Twilio streaming bridge hosting: Must run on a host that supports long-lived WebSockets and public TLS. Not Vercel. Use Fly.io, Render, Railway, AWS ECS/EKS, or GCP Cloud Run.
Auth: Google sign-in via Auth.js (NextAuth) or a hosted auth (Clerk/Auth0).
Metered billing + credits: Stripe Billing supports subscriptions and metered usage; also easy to do pre-paid credits/top-ups using a wallet balance table plus Stripe webhooks.
MVP architecture (prod-ready)
Frontend/API (Vercel, Next.js 15)
Protect sensitive routes; issue Realtime ephemeral tokens server-side only.
Replace in-memory call registry with DB + Redis.
Twilio bridge (Fly.io/Render/Railway/AWS)
Stateless Fastify service; keep X-Bridge-Secret and add HMAC signing for webhooks.
Accept from number in /start-call to support per-user caller ID.
Data layer (shared)
Postgres (Neon/Supabase/Vercel Postgres) for users, numbers, calls, transcripts, wallets, usage ledger, subscriptions.
Redis (Upstash/Redis Cloud) for ephemeral call state and rate limiting.
Payments
Stripe (Subscriptions for “Starter/Pro”; usage-based or per-minute metering; one-time top-ups for credits).
Stripe webhooks to grant monthly credits and record usage.
Optional storage
S3/R2 for transcripts/recordings if you choose to persist beyond summaries.
Data model (minimal)
users: id, email, auth_provider_id, created_at
stripe_customers: user_id, stripe_customer_id
subscriptions: user_id, stripe_subscription_id, plan, status, current_period_end
wallets: user_id, credit_cents_balance
usage_ledger: user_id, call_id?, type ('realtime_sec'|'twilio_min'|'search'), quantity, unit_price_cents, total_cents, occurred_at
phone_numbers: id, user_id, twilio_sid, e164, iso_country, capabilities, status
calls: id (internal), user_id, twilio_sid, from_e164, to_e164, status, start_at, end_at, duration_sec, summary, transcript_url
memories (later): user_id, text, embedding (pgvector), source, created_at
Core flows
Sign-in (Google)
On first login: create Stripe customer; credit wallet with $5 “trial” if not consumed; enqueue “provision number” job.
Provision number (background job)
Search/purchase: pick US local/toll-free with voice capability; store phone_numbers.
Optional: configure TwiML Voice URL if you want inbound later (not required for outbound).
Bridge change: allow from param; store/return errors.
Outbound call (tool → API → bridge)
Tool makePhoneCall includes userId; backend fetches user’s assigned number; POST to bridge with {callId, to, from, context}.
Bridge creates Twilio call with that from.
On end: bridge POSTs webhook with summary + (optionally) Twilio call duration fetched via REST; backend stores call, debits wallet or records usage.
Billing
Credits-first: deduct from wallets.credit_cents_balance per minute/second used across Realtime + Twilio. When exhausted, block or auto-charge (user setting).
Subscriptions: Stripe webhook grants monthly credits (e.g., $19.99 → X credits). For metered plans, report usage via Stripe usage records daily/hourly.
Rate limiting and abuse prevention
Per-user and per-IP limits (Upstash Ratelimit/Redis).
Enforce max concurrent calls per user and max call length (e.g., 10–15 minutes).
Memory (later)
Store compact, curated facts in memories with embeddings for retrieval.
Keep PII minimal and add retention policies.
Twilio bridge adjustments for multi-tenant
Accept from in /start-call; use it in twilioClient.calls.create({ from: fromE164, to, twiml }).
Include userId in request body and retain in callContexts for logging/metrics.
On stop/close, fetch Twilio Call resource to get duration; include in webhook.
Add JWT auth (signed by Next) alongside X-Bridge-Secret for call-init/cancel endpoints; verify issuer/audience.
Security/authN/authZ
App: Auth.js (Google provider). Protect /api/calls/* and /api/search by user session.
Bridge: Private, only callable by app backend; X-Bridge-Secret + JWT; webhook HMAC signature + secret.
Secrets: Vercel env vars for app; bridge env in provider; rotate periodically.
Deployment options for the bridge
Fly.io: Global regions, good WebSocket support, simple scaling.
Render/Railway: Simpler UX; verify WebSocket stability/perf for your volume.
AWS ECS/Fargate + ALB: Enterprise-grade; more setup; fine for scale.
GCP Cloud Run: WebSockets supported; request timeouts configurable (ensure longer than typical call).
Plans and credits (example)
Free (no login): $5 credits (wallet only).
Logged-in free: +$5 one-time on first login.
Starter ($19.99/mo): Recurring credits + optional pay-as-you-go when wallet hits zero.
Pro ($59.99/mo): More monthly credits, priority rate limits.
Implement limits: Max calls/day, max concurrent calls, max search/minute.
Concrete next steps
1) Persistence and auth
Add Auth.js with Google; gate /api/*.
Introduce Prisma + Postgres schema above; migrate.
Replace in-memory callRegistry with DB + Redis for status and cleanup.
2) Bridge multi-tenant
Accept from and userId.
Fetch Twilio call duration on end; include in webhook.
Add JWT auth checks; keep X-Bridge-Secret.
3) Provisioning
Background worker to auto-purchase numbers on first login; store to DB.
Update app’s call start to pick user’s from number.
4) Billing/credits
Stripe integration (customer, subscriptions, webhooks).
Wallet crediting on signup + monthly.
Usage debiting on call end + Realtime session durations; block when exhausted.
5) Observability and safety
Sentry for app/bridge.
Structured logs; metrics (calls started/completed, minutes, spend).
Abuse limits (per-user/IP/region) and call max duration.
6) Compliance & UX
Keep TCPA disclosure (already in instructions); visible ToS/Privacy.
Add call history page; show credits remaining.
Minimal code edits you’ll need
Bridge: allow from and add duration in webhook.
App API: look up from by userId, pass to bridge; switch callRegistry to DB.
Tool payload: include userId server-side; keep client clean.
Add auth checks in /api/calls/* and /api/search.
Risks and mitigations
Twilio trial: outbound limited to verified numbers; buy a paid number to test real flows.
Regulatory constraints: non-US numbers may require bundles; start US-only.
WebSocket reliability: choose a host with stable long-lived WebSockets; add retries.
Cost tracking drift: regularly reconcile Twilio call durations and OpenAI session times; cap usage per user.
Timeline (fast path)
Day 1–2: Auth + DB schema + wallet + Stripe customer; switch call registry to DB+Redis.
Day 3–4: Bridge multi-tenant (from, JWT), number provisioning job; integrate UI to show assigned number.
Day 5: Stripe subscriptions + webhooks; credit application; usage debits; guardrails.
Day 6–7: Observability, rate limits, polish UX; deploy.
Twilio numbers can be purchased and assigned per user; stream bridge must run off-Vercel.
Use Google sign-in + Stripe wallet-based credits; metered usage supported.
Share a single Postgres across app and bridge; use Redis for ephemeral call state.
Small bridge/apps edits make multi-tenant calling and billing feasible for an MVP.
