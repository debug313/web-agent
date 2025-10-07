# Quick Investigation Checklist - 3 Things to Check

## Status: Environment variables confirmed correct. Need to check:

---

## 1. Stripe Dashboard - Webhook Response Codes (MOST IMPORTANT)

**Where:** Stripe Dashboard > Developers > Webhooks > [click endpoint] > Logs tab

**Filter:** Date = 2025-10-07

**Find:** Event evt_1SFYm8HXTjPUMyJT0lcFlU6B

**Check both endpoints:**
- we_1SFKXTHXTjPUMyJT1ZvAuZ5d
- we_1SFKWdHXTjPUMyJTS28RsnYd

**What response code shows:**

- **200 OK** = Webhook processed successfully, issue is in business logic
- **400 Bad Request** = Signature verification failed, wrong webhook secret
- **500 Error** = Code crashed, check Vercel logs
- **No attempt** = Webhook wasn't sent to this endpoint

---

## 2. Supabase Dashboard - Does User Exist?

**Where:** Supabase Dashboard > SQL Editor

**Query:**
```sql
SELECT * FROM user_usage
WHERE user_id = 'e9612794-5fb3-458d-9f5d-8cc05d26986c';
```

**Result:**

- **0 rows** = User doesn't exist (webhook UPDATE affects 0 rows)
- **Row exists but stripe_customer_id is NULL** = Webhook didn't process
- **Row exists with correct values** = Webhook worked (check frontend)

**Expected correct values:**
```
stripe_customer_id: cus_TBwfPpXDvTRtRw
stripe_price_id: price_1SFJpjHXTjPUMyJTtF5jnxvq
subscription_status: active
total_tokens_granted: 200000
```

---

## 3. Stripe Dashboard - Webhook Signing Secrets

**Where:** Stripe Dashboard > Developers > Webhooks > [click endpoint]

**Check:** What is the "Signing secret" for each endpoint?

**Compare to:** Your Vercel STRIPE_WEBHOOK_SECRET = whsec_REDACTED

**Action:** Delete the endpoint whose secret does NOT match Vercel

---

## Most Likely Issues

### Issue #1: User doesn't exist (60% probability)
- Webhook code does UPDATE, needs user to already exist
- Fix: Manually insert user or change code to UPSERT

### Issue #2: Wrong webhook secret (25% probability)
- One endpoint has different signing secret than Vercel env var
- Fix: Delete wrong endpoint or update Vercel env var

### Issue #3: Duplicate webhooks race condition (10% probability)
- Both endpoints process simultaneously, causing conflicts
- Fix: Delete one endpoint

---

## Quick Fix SQL (if user doesn't exist)

```sql
INSERT INTO user_usage (
  user_id, email, stripe_customer_id, stripe_price_id,
  subscription_status, total_tokens_granted,
  text_input_tokens, text_output_tokens,
  audio_input_tokens, audio_output_tokens,
  text_input_cached_tokens, audio_input_cached_tokens,
  created_at, updated_at
) VALUES (
  'e9612794-5fb3-458d-9f5d-8cc05d26986c',
  'chancewoodle@gmail.com',
  'cus_TBwfPpXDvTRtRw',
  'price_1SFJpjHXTjPUMyJTtF5jnxvq',
  'active', 200000,
  0, 0, 0, 0, 0, 0,
  NOW(), NOW()
);
```

---

## Report Back

After checking above, tell me:
1. What response code(s) in Stripe webhook logs
2. Does user exist in database (yes/no/what values)
3. Do both endpoint signing secrets match Vercel env var

Then I can give you exact fix.
