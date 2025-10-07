# Webhook Delivery Failure Report

**Date:** 2025-10-07
**Issue:** Stripe subscription created but database not updated
**Impact:** User paid for Basic tier but still showing free tier limits

## Summary

User (chancewoodle@gmail.com) successfully subscribed to Basic tier ($19.99/month) via Stripe Checkout, but the application database was never updated with subscription information. User is still seeing free tier token limits (20k) instead of Basic tier limits.

## Investigation Results

### Stripe (CORRECT)
- Customer ID: `cus_TBwfPpXDvTRtRw`
- Subscription ID: `sub_1SFYm7HXTjPUMyJTl7Z8dTnW`
- Status: **active**
- Price ID: `price_1SFJpjHXTjPUMyJTtF5jnxvq` (Basic tier)
- Amount: $19.99 USD
- Created: 2025-10-07 11:09:44 UTC

### Database (WRONG)
```sql
email: chancewoodle@gmail.com
stripe_customer_id: null          -- Should be: cus_TBwfPpXDvTRtRw
stripe_price_id: null              -- Should be: price_1SFJpjHXTjPUMyJTtF5jnxvq
subscription_status: free          -- Should be: active
total_tokens_granted: 20000        -- Should be: Basic tier limit
updated_at: 2025-10-07 11:07:06    -- Before subscription created
```

### Webhook Events (FAILED)
Three critical events were created but **NONE were delivered**:

| Event Type | Event ID | Created | Delivered |
|------------|----------|---------|-----------|
| `checkout.session.completed` | `evt_1SFYm8HXTjPUMyJT0lcFlU6B` | 11:09:48 UTC | ❌ No |
| `customer.subscription.created` | `evt_1SFYm8HXTjPUMyJTrgTLbyzq` | 11:09:47 UTC | ❌ No |
| `invoice.payment_succeeded` | `evt_1SFYm8HXTjPUMyJTXwCnpfQq` | 11:09:47 UTC | ❌ No |

All events show `webhooks_delivered_at: null` - no delivery attempts were made.

## Root Causes Identified

### 1. Missing Event in Webhook Configuration
Current webhook endpoint (`https://agentalex.ai/api/stripe/webhook`) listens for:
- ✅ `checkout.session.completed`
- ✅ `invoice.payment_succeeded`
- ✅ `customer.subscription.updated`
- ✅ `customer.subscription.deleted`
- ✅ `invoice.payment_failed`
- ❌ **`customer.subscription.created`** - **MISSING!**

The `customer.subscription.created` event is critical for initial subscription setup but is not in the enabled events list.

### 2. Duplicate Webhook Endpoints
Stripe shows the same webhook URL registered twice. This could cause race conditions or delivery issues.

### 3. No Delivery Attempts
Even for events that ARE in the enabled list (`checkout.session.completed`, `invoice.payment_succeeded`), Stripe shows no delivery attempts (`webhooks_delivered_at: null`). This suggests a more fundamental delivery problem.

### 4. Recent Live Mode Migration
This issue occurred immediately after migrating from test mode to live mode. Test mode webhooks work correctly on preview branch, suggesting a live mode configuration issue.

## Recommended Actions

### Immediate (Manual Fix for User)
1. **Manually update database** to unblock the user:
   ```sql
   UPDATE user_usage
   SET
     stripe_customer_id = 'cus_TBwfPpXDvTRtRw',
     stripe_price_id = 'price_1SFJpjHXTjPUMyJTtF5jnxvq',
     subscription_status = 'active',
     total_tokens_granted = [BASIC_TIER_LIMIT],
     updated_at = NOW()
   WHERE email = 'chancewoodle@gmail.com';
   ```

### Investigation Required
1. **Check webhook endpoint URL accessibility**
   - Test: `curl -X POST https://agentalex.ai/api/stripe/webhook` with sample payload
   - Verify endpoint returns 200 OK
   - Check for HTTPS certificate issues

2. **Check Stripe webhook secret**
   - Verify `STRIPE_WEBHOOK_SECRET` env var in Vercel production
   - Confirm it matches live mode webhook secret: `whsec_REDACTED`
   - Check for trailing newlines/whitespace

3. **Check webhook signing verification**
   - Review `/api/stripe/webhook/route.ts` code
   - Ensure it's using live mode secret key
   - Check if signature verification is failing silently

4. **Check Vercel deployment logs**
   - Look for webhook delivery attempts in Vercel logs
   - Check for 4xx/5xx errors
   - Verify route is deployed correctly

### Configuration Fixes
1. **Add missing event to webhook**
   - Add `customer.subscription.created` to enabled events
   - This ensures initial subscription setup is captured

2. **Remove duplicate webhook endpoint**
   - Delete one of the two identical webhook registrations
   - Keep only one to avoid confusion

3. **Verify all environment variables**
   - `STRIPE_SECRET_KEY` - Live mode key
   - `STRIPE_WEBHOOK_SECRET` - Live mode webhook secret
   - `STRIPE_BASIC_PRICE_ID` - Matches live price ID
   - `STRIPE_PRO_PRICE_ID` - Matches live price ID
   - Confirm none have trailing whitespace

### Code Review
1. **Review webhook handler** (`/api/stripe/webhook/route.ts`)
   - Verify it handles `customer.subscription.created` event
   - Check error logging
   - Ensure database updates are atomic

2. **Add webhook delivery logging**
   - Log all incoming webhook requests
   - Log signature verification results
   - Log database update success/failure

3. **Add retry mechanism**
   - If webhook delivery fails, add retry logic
   - Consider using Stripe webhook retry settings

## Test Mode vs Live Mode

| Aspect | Test Mode (Preview) | Live Mode (Production) |
|--------|---------------------|------------------------|
| Webhook Endpoint | Works ✅ | Broken ❌ |
| Event Delivery | Success ✅ | Failed ❌ |
| Database Updates | Working ✅ | Not working ❌ |

This confirms the issue is specific to live mode configuration.

## Files Created for Investigation
- `scripts/check-user-subscription.js` - Query Stripe for subscription status
- `scripts/check-webhook-events.js` - Query Stripe for webhook delivery status

## Next Steps

1. **URGENT:** Manually update database for chancewoodle@gmail.com
2. **HIGH:** Add `customer.subscription.created` to webhook events
3. **HIGH:** Verify webhook secret in production environment
4. **HIGH:** Test webhook endpoint manually
5. **MEDIUM:** Remove duplicate webhook endpoint
6. **MEDIUM:** Add webhook logging to code
7. **LOW:** Document live mode setup process

## Notes

- User was charged successfully - this is a webhook delivery issue, not a payment issue
- Test mode works correctly, so the code logic is sound
- Issue is likely configuration-specific to live mode migration
- No other users affected yet (first live subscription)
