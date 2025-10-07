# Updated Diagnosis - Environment Variables Confirmed Correct
**Date:** 2025-10-07
**Status:** New Root Cause Theory

---

## Confirmed Correct ✓

- ✅ Webhooks delivered successfully at 11:09:47 UTC
- ✅ Checkout session has correct metadata (user_id, email, tier)
- ✅ All Vercel production environment variables are correct (live mode)
- ✅ Customer subscription active with correct price ID
- ✅ Stripe configuration correct

---

## New Root Cause Theory: Database UPDATE Affects 0 Rows

Looking at the webhook handler code (lines 104-114), I found a critical issue:

```typescript
const { error } = await serverSupabase
  .from('user_usage')
  .update({
    subscription_status: 'active',
    stripe_customer_id: session.customer as string,
    stripe_price_id: priceId,
    total_tokens_granted: tokensGranted,
    updated_at: new Date().toISOString()
  })
  .eq('user_id', userId);
```

**This is an UPDATE, not an UPSERT!**

**What happens if the user doesn't exist in user_usage table:**
1. UPDATE executes
2. Affects 0 rows (no match for user_id)
3. Returns no error (this is normal Supabase behavior)
4. Webhook handler thinks it succeeded
5. Returns 200 OK to Stripe
6. Database remains unchanged

---

## Critical Questions

### 1. Does the user exist in user_usage table?

Check if there's a row for user_id: `e9612794-5fb3-458d-9f5d-8cc05d26986c`

**If NO row exists:** That's the root cause. The UPDATE can't update a non-existent row.

**If row EXISTS:** Check what values are currently there (might reveal other issues).

### 2. What do Vercel logs show?

Check Vercel function logs at 2025-10-07 11:09:47 UTC for:

**Expected if processing:**
```
"Processing webhook event: checkout.session.completed (evt_1SFYm8HXTjPUMyJT0lcFlU6B)"
"Subscription activated for user e9612794-5fb3-458d-9f5d-8cc05d26986c (basic tier)"
```

**If error:**
```
"Webhook signature verification failed"
"Missing user_id or email in checkout session metadata"
"Failed to update user subscription status: [error]"
```

**If silent failure:**
No logs at all = function crashed before logging

### 3. Duplicate Endpoint Race Condition

You have 2 duplicate webhook endpoints. Both receive the webhook simultaneously.

**Scenario:**
```
11:09:47 UTC: Stripe sends webhook
  ├─ Endpoint 1 → Vercel Instance A
  └─ Endpoint 2 → Vercel Instance B

Both process simultaneously:
  ├─ Instance A: Processes, tries to update database
  └─ Instance B: Processes, tries to update database (same time)
```

In-memory deduplication (line 64) **doesn't work across instances**:
```typescript
const processedEvents = new Set<string>();  // Lost on cold start!
```

This could cause issues if both try to update simultaneously, especially with RLS policies or constraints.

---

## Other Possibilities

### A. Supabase RLS Policy Blocking Update

If Row Level Security is enabled on user_usage table, the serverless function might not have permission to update.

**Check:** Does SUPABASE_SERVICE_ROLE_KEY bypass RLS? It should, but verify.

### B. Database Constraint Violation

Could there be a constraint preventing the update?
- Unique constraint on stripe_customer_id (if already used by another user)
- Foreign key constraint
- Check constraint on total_tokens_granted

### C. Silent Code Error

Lines 82-85 have a problematic pattern:
```typescript
if (!userId || !email) {
  console.error('Missing user_id or email in checkout session metadata');
  break;  // Just breaks, doesn't return error code!
}
```

If ANY error occurs, the handler returns 200 OK anyway. Stripe thinks it succeeded even if it failed.

### D. createServerSupabaseClient() Failure

What if the Supabase client creation is failing in production?

Check the implementation of `createServerSupabaseClient()` in src/lib/supabase-server.ts

---

## Diagnostic Steps You Need To Take

### Step 1: Check Database (CRITICAL)

Run this SQL query in Supabase:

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

**If no rows returned:** User doesn't exist = root cause (UPDATE can't update non-existent row)

**If row exists with NULL values:** UPDATE failed silently or didn't execute

**If row exists with wrong values:** UPDATE executed with wrong data

### Step 2: Check Vercel Function Logs

1. Go to Vercel Dashboard → web-agent → Functions → Logs
2. Filter: 2025-10-07 11:09:00 to 11:10:00 UTC
3. Search for: "webhook", "evt_1SFYm8", "checkout.session.completed"

**Look for:**
- Any error messages
- "Processing webhook event" log (line 70)
- "Subscription activated" log (line 119)
- "Failed to update" log (line 117)

### Step 3: Check Supabase Logs (Optional)

Supabase Dashboard → Logs → Filter by timestamp

Look for failed queries or RLS policy violations around 11:09:47 UTC.

---

## Quick Test: Resend Webhook

If you want to test immediately:

1. Go to Stripe Dashboard → Developers → Events
2. Find event: evt_1SFYm8HXTjPUMyJT0lcFlU6B
3. Click "Resend webhook"
4. Watch Vercel logs in real-time
5. Check database immediately after

This will help you see exactly what's happening.

---

## Most Likely Root Cause (Updated)

**Hypothesis:** User doesn't exist in user_usage table, so UPDATE affects 0 rows and returns "success" without actually changing anything.

**Why this makes sense:**
1. Environment variables are correct ✓
2. Webhooks delivered ✓
3. Metadata correct ✓
4. But database not updated ✗

The missing piece: **Does the user exist in the table before the webhook tries to update it?**

---

## What I Need From You

Please provide:

1. **Database query result** (does user exist? what are current values?)
2. **Vercel function logs** (what happened at 11:09:47 UTC?)
3. **(Optional) Supabase logs** (any errors around that timestamp?)

These three pieces of information will definitively identify the root cause.
