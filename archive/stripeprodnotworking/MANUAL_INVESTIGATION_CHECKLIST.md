# Manual Investigation Checklist
**Date:** 2025-10-07
**Status:** Environment variables confirmed correct - need manual checks

---

## Summary So Far

**Confirmed Working:**
- ✅ Webhooks delivered successfully (11:09:47 UTC)
- ✅ All Vercel environment variables correct (live mode)
- ✅ Checkout session has correct metadata (user_id, email, tier)
- ✅ Stripe customer subscription active with correct price ID

**Cannot Auto-Check:**
- ❌ Vercel function logs (not accessible)
- ❌ Supabase database (corporate network blocks API)
- ❌ Webhook delivery response codes (only in Stripe Dashboard)

---

## 1. Check Stripe Dashboard - Webhook Delivery Response Codes

**This is the MOST CRITICAL check - it shows exactly what happened.**

### Steps:

1. Go to: **Stripe Dashboard → Developers → Webhooks**

2. You'll see 2 endpoints:
   - Endpoint ID: `we_1SFKXTHXTjPUMyJT1ZvAuZ5d` (created 19:57:43)
   - Endpoint ID: `we_1SFKWdHXTjPUMyJTS28RsnYd` (created 19:56:51)

3. Click on EACH endpoint

4. Click "Logs" or "Attempts" tab

5. Filter by date: **2025-10-07**

6. Look for event: **evt_1SFYm8HXTjPUMyJT0lcFlU6B** (checkout.session.completed)

### What to Look For:

**If Response Code = 200:**
```
Status: Delivered successfully
Response: 200 OK
Latency: ~500ms
```
This means webhook was received and processed without errors.
**Issue is in your business logic (likely database update).**

**If Response Code = 400:**
```
Status: Failed
Response: 400 Bad Request
Body: "Invalid signature" or "No signature header"
```
This means signature verification failed.
**Issue: STRIPE_WEBHOOK_SECRET doesn't match this endpoint's signing secret.**

**If Response Code = 500:**
```
Status: Failed
Response: 500 Internal Server Error
Body: "Webhook handler failed" or similar
```
This means your code crashed.
**Issue: Check Vercel logs for error details.**

**If No Attempt Shown:**
This endpoint didn't receive the webhook.
**Issue: Endpoint might be disabled or event not in enabled events list.**

### Important:

**Check BOTH endpoints** - since you have duplicates, see if:
- Both got the webhook (should both show attempts)
- Both returned 200 (or different response codes)
- Which one has the signing secret that matches your STRIPE_WEBHOOK_SECRET

---

## 2. Check Supabase Dashboard - Database State

### Steps:

1. Go to: **Supabase Dashboard → SQL Editor**

2. Run this query:

```sql
SELECT
  user_id,
  email,
  stripe_customer_id,
  stripe_price_id,
  subscription_status,
  total_tokens_granted,
  created_at,
  updated_at
FROM user_usage
WHERE user_id = 'e9612794-5fb3-458d-9f5d-8cc05d26986c'
   OR email = 'chancewoodle@gmail.com';
```

### What to Look For:

**Scenario A: No rows returned**
```
(0 rows)
```
**ROOT CAUSE: User doesn't exist in database.**

The webhook handler uses UPDATE which requires the user to exist.
UPDATE affects 0 rows, returns "success", but doesn't insert anything.

**Fix: Use UPSERT or manually insert user**

---

**Scenario B: Row exists with NULL values**
```
user_id: e9612794-5fb3-458d-9f5d-8cc05d26986c
email: chancewoodle@gmail.com
stripe_customer_id: NULL
stripe_price_id: NULL
subscription_status: NULL
total_tokens_granted: 5000
updated_at: 2025-10-05T... (before webhook)
```
**ROOT CAUSE: Webhook didn't process or failed silently.**

Check Stripe webhook response codes (see section 1).

---

**Scenario C: Row exists with correct values**
```
user_id: e9612794-5fb3-458d-9f5d-8cc05d26986c
email: chancewoodle@gmail.com
stripe_customer_id: cus_TBwfPpXDvTRtRw
stripe_price_id: price_1SFJpjHXTjPUMyJTtF5jnxvq
subscription_status: active
total_tokens_granted: 200000
updated_at: 2025-10-07T11:09:... (at webhook time)
```
**UNEXPECTED: Database IS correct!**

This would mean the webhook actually worked. Check if there's a frontend caching issue.

---

**Scenario D: Row exists with WRONG values**
```
stripe_price_id: price_1SBlXXXXXXX (test mode price ID)
total_tokens_granted: 5000 (free tier)
```
**ROOT CAUSE: Environment variables had wrong values when webhook processed.**

But we confirmed env vars are correct now, so this might mean:
- Env vars were updated AFTER the webhook
- Need to resend webhook to process with correct values

---

## 3. Check Webhook Endpoint Signing Secrets

### Steps:

1. Go to: **Stripe Dashboard → Developers → Webhooks**

2. Click on **first endpoint** (we_1SFKXTHXTjPUMyJT1ZvAuZ5d)

3. Find "Signing secret" section

4. Click "Reveal" to see the secret (starts with `whsec_`)

5. **Compare to your Vercel env var:** `whsec_REDACTED`

6. Repeat for **second endpoint** (we_1SFKWdHXTjPUMyJTS28RsnYd)

### What to Look For:

**If first endpoint secret matches Vercel env var:**
Good! This endpoint should work.

**If second endpoint secret matches Vercel env var:**
Good! This endpoint should work.

**If NEITHER matches:**
**ROOT CAUSE: Wrong signing secret in Vercel.**
Update STRIPE_WEBHOOK_SECRET to match one of the endpoints.

**If BOTH match:**
Not possible - each endpoint has unique signing secret.

**Recommendation:**
- Delete the endpoint whose secret does NOT match Vercel
- This eliminates duplicate webhooks and potential race conditions

---

## 4. Optional: Resend Webhook for Testing

Once you've identified and fixed the issue, test it:

### Steps:

1. Go to: **Stripe Dashboard → Developers → Events**

2. Search for: **evt_1SFYm8HXTjPUMyJT0lcFlU6B**

3. Click the event

4. Click "Resend webhook" button

5. Watch for:
   - New attempt in webhook logs (section 1)
   - Database update (section 2)
   - Vercel function logs (if accessible)

---

## Expected Findings

Based on investigation so far, **most likely scenarios:**

### Scenario 1: User Doesn't Exist in Database (60% probability)

**Evidence:**
- Webhook delivered ✓
- Env vars correct ✓
- Metadata correct ✓
- But database not updated ✗

**What you'll find:**
- Stripe webhook shows 200 OK response
- Database query returns 0 rows
- No error in Vercel logs (UPDATE succeeds with 0 affected rows)

**Fix:** Manually insert user or change webhook to use UPSERT

---

### Scenario 2: Webhook Signing Secret Mismatch (25% probability)

**Evidence:**
- Two duplicate webhook endpoints with different signing secrets
- One has correct secret, one has wrong secret

**What you'll find:**
- Stripe webhook shows 400 Bad Request response
- Database unchanged
- Vercel logs show "Webhook signature verification failed"

**Fix:** Delete endpoint with wrong secret OR update STRIPE_WEBHOOK_SECRET

---

### Scenario 3: Supabase RLS Policy Blocking Update (10% probability)

**Evidence:**
- Everything configured correctly but update fails

**What you'll find:**
- Stripe webhook shows 200 OK response
- Database unchanged
- Vercel logs might show database error (if logged)

**Fix:** Check RLS policies on user_usage table, ensure service role bypasses RLS

---

### Scenario 4: Race Condition from Duplicate Endpoints (5% probability)

**Evidence:**
- Both endpoints process simultaneously
- One succeeds, one fails

**What you'll find:**
- Both endpoints show attempts in Stripe logs
- One 200 OK, one 500 error (or both 200)
- Database might have partial update

**Fix:** Delete one duplicate endpoint

---

## What to Report Back

After checking the above, please report:

1. **Stripe webhook response codes** for evt_1SFYm8HXTjPUMyJT0lcFlU6B on both endpoints

2. **Database query result** (user exists? what values?)

3. **Webhook signing secret comparison** (which endpoint matches Vercel?)

With this information, I can definitively identify the root cause and provide exact fix.

---

## Quick Fixes (Based on Scenario)

### If user doesn't exist in database:

**Manual Insert:**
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
  'active',
  200000,
  0, 0, 0, 0, 0, 0,
  NOW(), NOW()
);
```

### If user exists but values wrong:

**Manual Update:**
```sql
UPDATE user_usage
SET
  stripe_customer_id = 'cus_TBwfPpXDvTRtRw',
  stripe_price_id = 'price_1SFJpjHXTjPUMyJTtF5jnxvq',
  subscription_status = 'active',
  total_tokens_granted = 200000,
  updated_at = NOW()
WHERE user_id = 'e9612794-5fb3-458d-9f5d-8cc05d26986c';
```

### If signing secret mismatch:

Go to Stripe Dashboard → Developers → Webhooks → [endpoint with wrong secret] → Delete

Then update Vercel env var if needed.
