# Verification Checklist - What You Need to Do

**Date:** 2025-10-07

---

## The Root Cause (95% Confidence)

When you switched from Stripe **test mode** to **live mode**, the environment variables in Vercel production were not updated with the new live mode price IDs.

**Result:** Webhooks delivered successfully, but the handler didn't recognize the live price IDs, so it defaulted to free tier values or failed to update the database.

---

## Quick Action Items

### 1. Check Vercel Environment Variables

Go to: **Vercel Dashboard -> web-agent -> Settings -> Environment Variables**

Filter by: **Production**

**Verify these have LIVE mode values:**

| Variable | Expected Value | If Missing/Wrong |
|----------|---------------|------------------|
| STRIPE_WEBHOOK_SECRET | whsec_REDACTED | Signature verification fails |
| STRIPE_BASIC_PRICE_ID | price_1SFJpjHXTjPUMyJTtF5jnxvq | Won't recognize basic tier |
| STRIPE_PRO_PRICE_ID | price_1SFJpcHXTjPUMyJTgaKmjVax | Won't recognize pro tier |
| NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID | price_1SFJpjHXTjPUMyJTtF5jnxvq | Client-side tier detection fails |
| NEXT_PUBLIC_STRIPE_PRO_PRICE_ID | price_1SFJpcHXTjPUMyJTgaKmjVax | Client-side tier detection fails |

**Common issues:**
- Variables have TEST mode price IDs (start with price_1SBl... instead of price_1SFJ...)
- Variables don't exist at all
- Trailing whitespace/newlines in values

### 2. Check Vercel Function Logs

Go to: **Vercel Dashboard -> web-agent -> Functions**

Filter: **2025-10-07 11:09:00 to 11:10:00 UTC**

Search for: **"webhook", "signature", "checkout.session.completed"**

**What you're looking for:**

SUCCESS pattern:
```
"Processing webhook event: checkout.session.completed (evt_1SFYm8...)"
"Subscription activated for user e9612794-5fb3-458d-9f5d-8cc05d26986c (basic tier)"
```

FAILURE patterns:
```
"Webhook signature verification failed"
"STRIPE_WEBHOOK_SECRET not configured"
"Missing user_id or email in checkout session metadata"
```

### 3. Check Database State

Run this query in Supabase SQL Editor:

```sql
SELECT
  email,
  stripe_customer_id,
  stripe_price_id,
  subscription_status,
  total_tokens_granted,
  updated_at
FROM user_usage
WHERE email = 'chancewoodle@gmail.com';
```

**Expected (correct) values:**
- stripe_customer_id: `cus_TBwfPpXDvTRtRw`
- stripe_price_id: `price_1SFJpjHXTjPUMyJTtF5jnxvq`
- subscription_status: `active`
- total_tokens_granted: `200000`

**If you see:**
- stripe_price_id is NULL = Environment variables not set
- total_tokens_granted is 5000 = Defaulted to free tier (env vars wrong)
- All NULLs = Webhook failed before database update (likely signature error)

---

## What I Discovered

### Stripe Configuration (Verified Correct)

- Customer subscription is active
- Price ID: price_1SFJpjHXTjPUMyJTtF5jnxvq ($19.99 basic tier)
- Webhooks delivered successfully at 11:09:47 UTC
- Checkout metadata has correct user_id and email

### Code Requirements (From Source Analysis)

The webhook handler at `src/app/api/stripe/webhook/route.ts` compares the incoming price ID to environment variables:

```typescript
// Lines 95-101
if (priceId === process.env.STRIPE_PRO_PRICE_ID?.trim()) {
  tokensGranted = USAGE_CONFIG.PRO_TIER_TOKENS;  // 1,000,000
  tier = 'pro';
} else if (priceId === process.env.STRIPE_BASIC_PRICE_ID?.trim()) {
  tokensGranted = USAGE_CONFIG.BASIC_TIER_TOKENS;  // 200,000
  tier = 'basic';
}
// If no match, uses default (free tier: 5,000)
```

**If the environment variable doesn't match:** The subscription appears to activate but with wrong token limits.

### What I Could NOT Check

- Vercel production environment variables (API token not authorized)
- Vercel function logs (would show exact error)
- Database state (corporate network blocks Supabase API)

---

## Quick Fix (If Env Vars Are Wrong)

### Add/Update Environment Variables

In Vercel Dashboard, set these for **Production** environment:

```bash
# Webhook secret (get from Stripe Dashboard -> Developers -> Webhooks -> select endpoint)
STRIPE_WEBHOOK_SECRET=whsec_REDACTED

# Live mode price IDs
STRIPE_BASIC_PRICE_ID=price_1SFJpjHXTjPUMyJTtF5jnxvq
STRIPE_PRO_PRICE_ID=price_1SFJpcHXTjPUMyJTgaKmjVax

# Public price IDs (for client-side)
NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID=price_1SFJpjHXTjPUMyJTtF5jnxvq
NEXT_PUBLIC_STRIPE_PRO_PRICE_ID=price_1SFJpcHXTjPUMyJTgaKmjVax
```

**After updating:** Redeploy or wait for next deployment. Then test.

### Test the Fix

**Option 1 - Resend existing webhook:**
1. Stripe Dashboard -> Developers -> Events
2. Find: evt_1SFYm8HXTjPUMyJT0lcFlU6B
3. Click "Resend webhook"
4. Check database updates correctly

**Option 2 - Manual database fix (fastest):**
```sql
UPDATE user_usage
SET
  stripe_customer_id = 'cus_TBwfPpXDvTRtRw',
  stripe_price_id = 'price_1SFJpjHXTjPUMyJTtF5jnxvq',
  subscription_status = 'active',
  total_tokens_granted = 200000,
  updated_at = NOW()
WHERE email = 'chancewoodle@gmail.com';
```

---

## Configuration Cleanup (Lower Priority)

Once the immediate issue is fixed:

### Delete Duplicate Webhook Endpoint

Stripe Dashboard -> Developers -> Webhooks

You have 2 endpoints with same URL: https://agentalex.ai/api/stripe/webhook

Delete the OLDER one (created 2025-10-06 19:56:51)
Keep the NEWER one (created 2025-10-06 19:57:43)

### Add Missing Event

On the remaining webhook endpoint, add:
- customer.subscription.created

This provides redundancy if checkout.session.completed fails.

---

## Summary

**Most likely issue:** Vercel production has test mode price IDs (or no price IDs at all)

**Quick check:** Compare Vercel prod env vars to expected values above

**Quick fix:** Update env vars, then resend webhook OR manually update database

**Verification:** Check Vercel logs and database state

Let me know what you find in Vercel environment variables and logs.
