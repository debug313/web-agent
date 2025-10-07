# SOLUTION FOUND - 307 Redirect Fixed
**Date:** 2025-10-07
**Status:** RESOLVED

---

## Root Cause Identified

**In Vercel domain settings, agentalex.ai was set to "307 Redirect" instead of "Production"**

This caused:
- All webhooks to agentalex.ai to return 307 redirect
- Stripe refused to follow redirects
- Webhooks failed with 307 ERR
- Database never updated

**User changed setting to "Production" - Issue should now be resolved!**

---

## Next Steps to Verify Fix

### Step 1: Test Webhook Endpoint

The endpoint should now respond without redirecting.

Expected: Returns 405 Method Not Allowed (endpoint only accepts POST, not GET)

If you still see 307, the change hasn't propagated yet (wait 1-2 minutes).

### Step 2: Resend Webhook from Stripe

**To test if webhooks now work:**

1. Go to: **Stripe Dashboard → Developers → Events** (in LIVE mode)
2. Find event: **evt_1SFYm8HXTjPUMyJT0lcFlU6B** (the original payment)
3. Click on it
4. Click **"Resend webhook"** button
5. Stripe will send it again to your endpoint

### Step 3: Check Webhook Logs

After resending:

1. Go to: **Stripe Dashboard → Developers → Webhooks**
2. Click on: **https://agentalex.ai/api/stripe/webhook**
3. Click **"Logs"** tab
4. Find the resend attempt (should be most recent)

**What you should see:**
```
200 OK    checkout.session.completed    [timestamp]
```

Instead of:
```
307 ERR   checkout.session.completed    [timestamp]
```

### Step 4: Check Database

Run in Supabase SQL Editor:

```sql
SELECT
  user_id,
  email,
  stripe_customer_id,
  stripe_price_id,
  subscription_status,
  total_tokens_granted,
  updated_at
FROM user_usage
WHERE user_id = 'e9612794-5fb3-458d-9f5d-8cc05d26986c';
```

**Expected result after successful webhook:**
```
user_id: e9612794-5fb3-458d-9f5d-8cc05d26986c
email: chancewoodle@gmail.com
stripe_customer_id: cus_TBwfPpXDvTRtRw
stripe_price_id: price_1SFJpjHXTjPUMyJTtF5jnxvq
subscription_status: active
total_tokens_granted: 200000
updated_at: [recent timestamp]
```

---

## If Still Not Working

### Possibility 1: User Doesn't Exist in Database

If webhook now returns 200 OK but database still doesn't update, the user might not exist in the table.

The webhook uses UPDATE which can't create new rows:
```typescript
.update({ ... })
.eq('user_id', userId)
```

If user doesn't exist, UPDATE affects 0 rows and silently succeeds.

**Fix:** Manually insert user:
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
  'active', 200000, 0, 0, 0, 0, 0, 0, NOW(), NOW()
);
```

### Possibility 2: Need to Wait for Deployment

Vercel might need a minute to update the domain routing.

Wait 1-2 minutes, then try resending webhook again.

---

## Other Cleanup Tasks

### Delete Duplicate Webhook Endpoint

You have 2 webhook endpoints pointing to agentalex.ai:
- we_1SFKXTHXTjPUMyJT1ZvAuZ5d (newer)
- we_1SFKWdHXTjPUMyJTS28RsnYd (older)

**Recommendation:** Delete the older one to avoid:
- Duplicate webhook processing
- Race conditions
- Confusion

**Steps:**
1. Stripe Dashboard → Developers → Webhooks
2. Find the older endpoint (created 2025-10-06T19:56:51Z)
3. Delete it

### Add Missing Event

Your webhook is missing `customer.subscription.created` in enabled events.

**To add it:**
1. Stripe Dashboard → Developers → Webhooks
2. Click on the webhook endpoint
3. Edit → Add event: `customer.subscription.created`
4. Save

This provides redundancy if checkout.session.completed fails.

---

## Summary

✅ Root cause: Vercel domain set to redirect instead of production
✅ User fixed: Changed to production
⏳ Next: Test by resending webhook
⏳ Verify: Check webhook logs show 200 OK
⏳ Confirm: Check database updates correctly

**The fix should work! Test it and report back what you see.**
