# Webhook Root Cause Analysis
**Date:** October 8, 2025
**Issue:** Stripe webhooks not being delivered (0% delivery rate)

## Timeline of Discovery

### Initial Problem (Oct 7)
- User paid $19.99 for Basic tier
- Database not updated (still showing 20k free tokens instead of 200k)
- User confirmed testing worked in preview mode days earlier

### Investigation Findings

#### Oct 8 - Webhook Endpoint History
```
TEST MODE:
- we_1SF1doQaupB1PjY0hH0M9D8Z (ENABLED)
  URL: https://web-agent-git-stripe-testing-michaels-projects-48056b15.vercel.app
  Created: Oct 5, 2025
  Status: Working during preview testing

- we_1SEe0FQaupB1PjY0CapWwslf (DISABLED)
  URL: https://web-agent-one.vercel.app
  Created: Oct 4, 2025
  Status: Disabled

LIVE MODE:
- we_1SFl6yHXTjPUMyJThhyIUHaZ (ENABLED)
  URL: https://agentalex.ai/api/stripe/webhook
  Created: Oct 8, 2025 00:20 AM
  Status: Enabled but NOT delivering
```

## ROOT CAUSE #1: Timing Issue
**User's $19.99 payment happened on Oct 7**
**First live webhook endpoint created on Oct 8**

When the payment event fired on Oct 7, **NO webhook endpoint existed in live mode**. Stripe couldn't deliver because there was nowhere to send it.

## ROOT CAUSE #2: Current Endpoint Not Delivering
Even after creating the endpoint on Oct 8, **zero webhooks are being delivered**:
- Last 20 events: 0 delivered, 20 not delivered
- Delivery rate: 0.0%
- Status: Enabled

### Endpoint Validation Results
Manual testing shows the endpoint works perfectly:
```
✓ DNS Resolution: 216.198.79.1
✓ HEAD request: 405 Method Not Allowed (correct)
✓ POST with Stripe signature: 200 {"received":true}
✓ Server: Vercel (confirmed)
✓ SSL: Valid
```

**The endpoint is 100% functional when tested manually.**

## Current Hypothesis

### Theory 1: Event Subscription Mismatch
The webhook endpoint is missing some event types:
```
Currently subscribed:
- checkout.session.completed ✓
- customer.subscription.created ✓
- customer.subscription.updated ✓
- customer.subscription.deleted ✓
- invoice.payment_succeeded ✓
- invoice.payment_failed ✓

Missing:
- checkout.session.expired ✗
- Any wildcard (*) events ✗
```

However, even subscribed events show 0% delivery, so this isn't the full explanation.

### Theory 2: Stripe Account Configuration
Possible account-level issues:
- Webhook delivery disabled for account
- IP whitelist blocking Stripe's servers
- Account flagged or under review
- Test vs Live mode configuration mismatch

### Theory 3: Vercel/Domain Issue
- Custom domain (agentalex.ai) vs Vercel URL
- Vercel deployment protection
- DNS propagation issues
- SSL certificate validation failing on Stripe's side

### Theory 4: Recent Creation
The endpoint was just created on Oct 8. Stripe may:
- Have a delay before activating new endpoints
- Require manual verification
- Need time to propagate endpoint config

## Testing Evidence

### Manual Webhook Test (Oct 8, 11:33 AM)
```bash
Created: cs_live_a1glj8QcbYYaBrDegxNEWb9yqHNiq8xUrd2OxFq1gsRdqLdjMeyMCGCIyo
Expired: cs_live_a1glj8QcbYYaBrDegxNEWb9yqHNiq8xUrd2OxFq1gsRdqLdjMeyMCGCIyo
Event: evt_1SFvcxHXTjPUMyJTQsnOvvBM
Result: webhooks_delivered_at = null (NOT DELIVERED)
```

### Endpoint Reachability Test (Oct 8, 11:35 AM)
```
HEAD https://agentalex.ai/api/stripe/webhook
Status: 405 ✓

POST https://agentalex.ai/api/stripe/webhook
Status: 200 {"received":true} ✓

DNS: 216.198.79.1 ✓
Server: Vercel ✓
```

## Comparison: Working vs Broken

### Test Mode (WORKED during preview):
- URL: `web-agent-git-stripe-testing...vercel.app`
- Created: Oct 5
- Status: Enabled
- User confirmed: Tokens updated, Supabase changed, everything worked

### Live Mode (BROKEN):
- URL: `agentalex.ai/api/stripe/webhook`
- Created: Oct 8
- Status: Enabled
- Delivery rate: 0.0%

## Key Question

**Why does the endpoint return 200 OK when we test it manually, but Stripe shows zero delivery attempts?**

This suggests:
1. Stripe isn't actually attempting delivery at all
2. OR Stripe is using different parameters/headers that we're not replicating
3. OR there's a Stripe-side issue preventing delivery initiation

## Next Steps

1. **Check Stripe Dashboard** - Look for:
   - Account alerts or warnings
   - Webhook endpoint validation errors
   - Delivery attempt logs (if any exist)

2. **Test with Vercel URL** - Create endpoint using:
   - `https://web-agent-one.vercel.app/api/stripe/webhook`
   - See if Vercel URL works vs custom domain

3. **Contact Stripe Support** - Provide:
   - Webhook endpoint ID: we_1SFl6yHXTjPUMyJThhyIUHaZ
   - Sample event ID: evt_1SFvcxHXTjPUMyJTQsnOvvBM
   - Ask why zero delivery attempts on enabled endpoint

4. **Check for Silent Failures** - Investigate:
   - Stripe CLI logs
   - Vercel function logs
   - Any error patterns in Stripe Dashboard

## Impact

- **Current state**: New subscriptions WILL NOT update user tokens
- **Workaround**: Manual webhook simulation (as done for user's account)
- **Risk**: Every new paying customer will need manual intervention
- **Urgency**: HIGH - affects revenue and user experience

## Files Created During Investigation
- scripts/check-webhook-status.js
- scripts/test-live-webhook-delivery.js
- scripts/check-event-delivery.js
- scripts/test-endpoint-reachability-live.js
- WEBHOOK_ROOT_CAUSE_ANALYSIS.md (this file)
