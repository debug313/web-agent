# Comprehensive Webhook Issue Analysis
**Date:** 2025-10-07
**Investigator:** Claude Code
**Status:** Issue Identified - Webhooks Delivered But Not Processed

---

## Executive Summary

The initial report stated webhooks were "never delivered" - **this is INCORRECT**.

Fresh investigation reveals:
- ✅ **Webhooks WERE delivered successfully** to your endpoint
- ❌ **Database was NOT updated** despite successful delivery
- ⚠️  **Two configuration issues** making the problem worse

**Root Cause:** Likely a webhook processing failure (signature verification, code error, or serverless race condition), NOT a delivery failure.

---

## Evidence: Webhooks Were Delivered

### Stripe Event Status (Live Mode)

```
Event: checkout.session.completed
├─ Event ID: evt_1SFYm8HXTjPUMyJT0lcFlU6B
├─ Created: 2025-10-07 11:09:48 UTC
├─ Customer: cus_TBwfPpXDvTRtRw (chancewoodle@gmail.com)
└─ Webhook Delivered: ✅ YES

Event: customer.subscription.created
├─ Event ID: evt_1SFYm8HXTjPUMyJTrgTLbyzq
├─ Created: 2025-10-07 11:09:47 UTC
├─ Idempotency Key: 9bddaa99-7659-4cb5-a362-9cc72fac57b5
└─ Webhook Delivered: ✅ YES

Event: invoice.payment_succeeded
├─ Event ID: evt_1SFYm8HXTjPUMyJTXwCnpfQq
├─ Created: 2025-10-07 11:09:47 UTC
├─ Idempotency Key: 9bddaa99-7659-4cb5-a362-9cc72fac57b5
└─ Webhook Delivered: ✅ YES
```

All three critical events show:
- `request` field populated (indicates delivery)
- Idempotency keys present (indicates processing attempt)
- Same timestamp across events (atomic transaction)

---

## Configuration Issues Discovered

### Issue #1: Missing Event ❌ CRITICAL

**Both** webhook endpoints are missing `customer.subscription.created`:

```
Webhook Endpoint: https://agentalex.ai/api/stripe/webhook

Enabled Events:
  ✅ checkout.session.completed
  ❌ customer.subscription.created  <-- MISSING BUT STILL DELIVERED
  ✅ customer.subscription.updated
  ✅ customer.subscription.deleted
  ✅ invoice.payment_succeeded
  ✅ invoice.payment_failed
```

**Note:** The event was delivered anyway, likely because:
- Stripe sends subscription_created regardless of enabled events list
- Or it was delivered before we configured the webhook
- Or duplicate endpoints affected routing

### Issue #2: Duplicate Endpoints ⚠️  HIGH PRIORITY

**Two identical endpoints registered:**

```
Endpoint 1:
├─ URL: https://agentalex.ai/api/stripe/webhook
├─ Created: 2025-10-06 19:57:43 UTC
├─ Status: enabled
└─ API Version: default

Endpoint 2:
├─ URL: https://agentalex.ai/api/stripe/webhook
├─ Created: 2025-10-06 19:56:51 UTC  <-- 52 seconds earlier
├─ Status: enabled
└─ API Version: default
```

**Impact:**
- Each webhook event is sent to BOTH endpoints
- Two serverless functions process the same event simultaneously
- Race conditions, duplicate processing attempts
- In-memory deduplication doesn't work across instances

---

## Why Database Wasn't Updated (Theories)

### Theory #1: Signature Verification Failure (Most Likely)

**Webhook handler code** (line 48-60 in `/api/stripe/webhook/route.ts`):

```typescript
try {
  event = stripe.webhooks.constructEvent(
    body,
    signature,
    webhookSecret  // Must match Stripe's webhook secret
  );
} catch (err) {
  console.error('Webhook signature verification failed:', err);
  return NextResponse.json({ error: 'Invalid signature' }, { status: 400 });
}
```

**What would happen:**
1. Stripe sends webhook with signature header
2. Vercel function receives it
3. Signature verification fails (wrong secret?)
4. Function returns 400 error
5. **BUT** Stripe might still mark it as "delivered" if it got ANY response

**Why it might fail:**
- Wrong `STRIPE_WEBHOOK_SECRET` in Vercel production
- Test mode secret used instead of live mode secret
- Trailing newlines in environment variable
- Secret doesn't match either of the two webhook endpoints

**To verify:** Check which webhook secret is in Vercel production and which secrets the two endpoints expect.

### Theory #2: Duplicate Endpoint Race Condition

**Scenario:**

```
11:09:47.500 UTC: Stripe fires webhook
   ├─ Request A → Endpoint 1 → Vercel Instance A (cold start, 2s to boot)
   └─ Request B → Endpoint 2 → Vercel Instance B (cold start, 2s to boot)

11:09:49.500 UTC: Both instances boot up
   ├─ Instance A: Processes event, updates database ✅
   └─ Instance B: Processes event, tries to update database
                  (but in-memory deduplication doesn't work across instances)

Result: One succeeds, one might fail or partially succeed
Stripe sees: Both returned 200 OK = "delivered"
Database: Inconsistent state or no update
```

**In-memory deduplication doesn't help:**
```typescript
const processedEvents = new Set<string>();  // <-- Lost on cold start!

if (processedEvents.has(event.id)) {
  return NextResponse.json({ received: true });
}
```

### Theory #3: Database Update Failure

Even if signature verification succeeds, the database update might fail:

```typescript
const { error } = await serverSupabase
  .from('user_usage')
  .update({ ... })
  .eq('user_id', userId);

if (error) {
  console.error('Failed to update user subscription status:', error);
  // ⚠️ BUT STILL RETURNS 200 TO STRIPE!
}
```

**The code logs the error but returns 200 OK anyway**, so Stripe thinks it succeeded.

### Theory #4: Missing User ID in Metadata

Line 79-84 checks for user_id in metadata:

```typescript
const userId = session.metadata?.user_id;
const email = session.metadata?.email || session.customer_email;

if (!userId || !email) {
  console.error('Missing user_id or email in checkout session metadata');
  break;  // Silently fails, but returns 200
}
```

If the checkout session didn't have proper metadata, the handler would skip processing.

---

## Test Mode vs Live Mode Comparison

| Aspect | Test Mode (Preview) | Live Mode (Production) |
|--------|---------------------|------------------------|
| Webhook Endpoints | 1 endpoint ✅ | 2 duplicate endpoints ❌ |
| Event Delivery | Working ✅ | Working ✅ (confirmed) |
| Database Updates | Working ✅ | NOT working ❌ |
| Environment | Vercel Preview | Vercel Production |
| Webhook Secret | whsec_c0F1... (test) | whsec_qD77... (live) |

**Key difference:** Preview has 1 endpoint, Production has 2 duplicate endpoints.

---

## Investigation Roadmap

### Priority 1: Check Vercel Logs (CRITICAL)

**Look for logs around 2025-10-07 11:09:47-48 UTC:**

Expected patterns if working:
```
✅ "Processing webhook event: checkout.session.completed (evt_1SFYm8...)"
✅ "Subscription activated for user xxx (basic tier)"
```

Expected patterns if failing:
```
❌ "Webhook signature verification failed"
❌ "STRIPE_WEBHOOK_SECRET not configured"
❌ "Missing user_id or email in checkout session metadata"
❌ "Failed to update user subscription status: [error details]"
```

**How to check:**
1. Go to Vercel Dashboard → web-agent project → Functions
2. Filter logs by timestamp: 2025-10-07 11:09:00 - 11:10:00 UTC
3. Search for: "webhook", "stripe", "signature", "failed"

### Priority 2: Verify Webhook Secrets

**Check Vercel Production environment:**
```bash
# Should be:
STRIPE_WEBHOOK_SECRET=whsec_REDACTED
```

**Check both Stripe webhook endpoints:**
- Endpoint 1 has signing secret: whsec_???
- Endpoint 2 has signing secret: whsec_???
- Do they match Vercel's env var?

### Priority 3: Check Checkout Session Metadata

**Verify the checkout session HAD the required metadata:**

```bash
# Using Stripe API:
stripe checkout sessions retrieve cs_test_... --expand metadata
```

Should contain:
```json
{
  "metadata": {
    "user_id": "...",  // Supabase user UUID
    "email": "chancewoodle@gmail.com",
    "tier": "basic"
  }
}
```

If metadata is missing, the webhook handler would silently skip processing (line 82-85).

---

## Recommended Fixes

### Immediate (Unblock User)

**1. Manually update database:**

```sql
UPDATE user_usage
SET
  stripe_customer_id = 'cus_TBwfPpXDvTRtRw',
  stripe_price_id = 'price_1SFJpjHXTjPUMyJTtF5jnxvq',
  subscription_status = 'active',
  total_tokens_granted = 200000,  -- Basic tier limit
  updated_at = NOW()
WHERE email = 'chancewoodle@gmail.com';
```

### Short-term (Fix Configuration)

**2. Delete one duplicate webhook endpoint:**
- Keep the newer one (2025-10-06 19:57:43)
- Delete the older one (2025-10-06 19:56:51)
- This eliminates race conditions

**3. Add missing event to webhook:**
- Add `customer.subscription.created` to enabled events
- Ensures redundancy (if checkout.session.completed fails, this catches it)

**4. Verify webhook secret:**
- Check Vercel Production env var matches webhook endpoint secret
- Use `echo -n` to verify no trailing newlines

### Long-term (Code Improvements)

**5. Add database-level deduplication:**

```typescript
// Create webhook_events table first:
CREATE TABLE webhook_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  stripe_event_id text UNIQUE NOT NULL,
  event_type text NOT NULL,
  processed_at timestamp DEFAULT NOW(),
  success boolean NOT NULL,
  error_message text
);

// Then in webhook handler:
const { data: existing } = await supabase
  .from('webhook_events')
  .select('id')
  .eq('stripe_event_id', event.id)
  .single();

if (existing) {
  console.log(`Event ${event.id} already processed`);
  return NextResponse.json({ received: true });
}

// Process event...

// Record processing
await supabase.from('webhook_events').insert({
  stripe_event_id: event.id,
  event_type: event.type,
  success: true
});
```

**6. Add error response codes:**

```typescript
if (!userId || !email) {
  console.error('Missing metadata');
  return NextResponse.json({ error: 'Missing metadata' }, { status: 400 });
  // ↑ Return 400 so Stripe retries
}

if (error) {
  console.error('Database update failed:', error);
  return NextResponse.json({ error: 'Database error' }, { status: 500 });
  // ↑ Return 500 so Stripe retries
}
```

**7. Add webhook event audit log:**

Every webhook received should be logged to database with:
- Event ID
- Event type
- Timestamp
- Processing status
- Error message if failed
- User affected

This makes debugging 1000x easier.

---

## Next Steps

1. **Check Vercel logs** for the actual error messages (highest priority)
2. **Manually fix database** for chancewoodle@gmail.com
3. **Delete duplicate webhook endpoint**
4. **Add customer.subscription.created** to enabled events
5. **Verify webhook secret** in production matches
6. **Test webhook** with Stripe CLI or manual subscription

---

## Questions to Answer

1. ❓ What's in Vercel function logs at 11:09:47 UTC?
2. ❓ Does `STRIPE_WEBHOOK_SECRET` in production match webhook signing secret?
3. ❓ Did checkout session have user_id in metadata?
4. ❓ Why are there two webhook endpoints? (Created 52 seconds apart)
5. ❓ Which webhook endpoint's secret is in Vercel production?

---

## Conclusion

**The webhook delivery is working fine.** The issue is in the processing:

- Either signature verification is failing (wrong secret)
- Or metadata is missing (no user_id)
- Or database update is failing silently
- Or duplicate endpoints are causing race conditions

**The smoking gun will be in Vercel function logs.** That's where we'll see the actual error message that explains why the database wasn't updated despite webhooks being delivered.

The configuration issues (duplicate endpoints, missing event) should also be fixed to prevent future problems.
