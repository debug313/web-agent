Fastest path to MVP with paid option (no DB, no webhooks)
Stripe-gated access (no Supabase yet)
Add Stripe Checkout for a single “Pro” subscription.
Endpoints:
POST /api/billing/create-checkout-session → returns Checkout URL.
GET /api/billing/session-status?session_id=… → fetch Session, get customer_id and subscription status.
On success redirect, set a signed, httpOnly cookie with { customer_id }.
On each /api/calls/start:
If cookie exists, call Stripe to confirm active subscription (cache result in memory for ~1 hour by customer_id).
If not active, treat as free user.
Free vs paid limits
Free: cap to 1–2 calls/day with in-memory counters keyed by IP + a fallback cookie.
Paid: higher cap or “unlimited” for MVP (document soft limits).
Keep current infra as-is
Next.js on Vercel; bridge on Railway; keep X-Bridge-Secret (skip HMAC for now).
Keep in-memory rate limiting (replace with Redis later).
Keep in-memory call registry; store summaries only (skip DB for now).
Minimal UI
“Upgrade” button → create-checkout-session → redirect.
“Pro” badge/state if entitlement cookie present.
Simple error messages for rate limit and free-tier caps.
Minimal env vars
STRIPE_SECRET_KEY, NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
STRIPE_PRICE_ID_PRO
ENTITLEMENT_SIGNING_SECRET
Tradeoffs (acceptable for MVP)
Entitlement via cookie + periodic Stripe check (no webhooks) is simple but not bulletproof.
In-memory caps reset on redeploy; OK for MVP, replace with Redis later.
No per-minute billing yet; keep time-based caps and flat subscription until full plan lands.
Smooth upgrade path
Add Redis for durable rate limits.
Add Stripe webhooks + idempotency store.
Migrate entitlement to DB (Supabase) and implement wallets/credits and reconciliation.
Add HMAC bridge webhooks and metrics.