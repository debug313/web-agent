# Stripe Support Ticket

**Copy and paste this into Stripe Support:**

---

## Subject
All webhook deliveries failing - zero delivery attempts for 3+ days

## Priority
URGENT - Business Critical

## Issue Summary
All webhooks (both test and live mode) have completely stopped being delivered since approximately October 5-6, 2025. Stripe shows ZERO delivery attempts in the Dashboard, and all events show `webhooks_delivered_at: null`. This is preventing paying customers from receiving access to our service after successful payments.

## Environment
- **Stripe Account ID:** (check your Stripe Dashboard → Settings → Account details)
- **Business Name:** Agent Alex / Michael Woodle
- **Website:** https://agentalex.ai
- **Issue Duration:** 3+ days (started ~Oct 5-6, 2025)

## Affected Webhook Endpoints

### Test Mode
- **Endpoint ID:** we_1SF1doQaupB1PjY0hH0M9D8Z
- **URL:** https://web-agent-git-stripe-testing-michaels-projects-48056b15.vercel.app/api/stripe/webhook
- **Status:** Enabled
- **Events checked:** 76 events since Oct 5
- **Successful deliveries:** 0 (0%)

### Live Mode
- **Endpoint ID:** we_1SFl6yHXTjPUMyJThhyIUHaZ
- **URL:** https://agentalex.ai/api/stripe/webhook
- **Status:** Enabled
- **Events checked:** 23 events since Oct 6
- **Successful deliveries:** 0 (0%)

## Symptoms
1. **Zero delivery attempts:** The "Event deliveries" tab in the Stripe Dashboard shows NO delivery attempts at all (empty)
2. **webhooks_delivered_at is null:** All events via API show `webhooks_delivered_at: null`
3. **Endpoints appear enabled:** Dashboard shows endpoints as "enabled" with no errors
4. **No disabled_reason:** Endpoint status shows no disabled reason or warnings

## Evidence That Our Endpoints Work

We have confirmed our webhook endpoints are functioning correctly:

### Manual Testing Results
- **Endpoint accessibility:** ✅ Endpoints respond to HTTPS requests
- **Signature verification:** ✅ Works correctly with proper Stripe-Signature header
- **Code execution:** ✅ Returns 200 OK with {"received": true}
- **Database updates:** ✅ Successfully processes webhook payload and updates database

### Test Details
```bash
# Manual POST request with valid Stripe signature
curl -X POST https://agentalex.ai/api/stripe/webhook \
  -H "Content-Type: application/json" \
  -H "Stripe-Signature: t=1759883021,v1=a5370867b93d1e477185059a7fdf796b55..."

Response: 200 OK
Body: {"received": true}
```

This proves:
- The endpoint is publicly accessible
- DNS resolution works
- SSL certificate is valid
- Code processes webhooks correctly
- Signature verification works

**Yet Stripe shows ZERO delivery attempts.**

## What We've Tried

1. **Deleted and recreated webhook endpoint** (Oct 8, 2025)
   - Created new endpoint with fresh signing secret
   - Updated production environment variables
   - Redeployed application
   - Result: Still zero delivery attempts

2. **Tested multiple URL formats**
   - https://agentalex.ai/api/stripe/webhook
   - https://www.agentalex.ai/api/stripe/webhook
   - https://web-agent-one.vercel.app/api/stripe/webhook
   - Result: All URLs respond correctly, none receive deliveries

3. **Verified endpoint configuration**
   - Confirmed all required events are enabled
   - Confirmed endpoint is not disabled
   - Confirmed API version is correct
   - Confirmed livemode setting is correct

4. **Triggered new test events**
   - Created checkout session and immediately expired it (Oct 8)
   - Event created successfully: evt_1SFlK0HXTjPUMyJTqxfkAjux
   - Event shows in Stripe Dashboard
   - Result: No delivery attempt, webhooks_delivered_at: null

## Business Impact

**Critical:** Customers are paying for subscriptions but not receiving access to the service.

### Current Situation
- User subscribes and pays $19.99
- Stripe successfully processes payment
- Stripe creates events (checkout.session.completed, customer.subscription.created, invoice.payment_succeeded)
- **Webhook is NOT delivered to our application**
- Database is NOT updated with subscription information
- Customer paid but still sees free tier (no access)
- Customer support nightmare

### Immediate Workaround
We've manually updated the one affected customer's database, but this is not scalable. We cannot accept new subscriptions until webhook delivery is restored.

## Timeline

- **Before Oct 5, 2025:** Webhooks working normally in test mode (development)
- **Oct 5-6, 2025:** Webhooks stopped being delivered (both test and live mode)
- **Oct 6, 2025:** Created live mode webhook endpoint for production launch
- **Oct 7, 2025:** First paying customer - webhook not delivered
- **Oct 8, 2025:** Recreated webhook endpoint - still not working
- **Present:** 76+ events in test mode, 23+ events in live mode, ZERO deliveries

## Specific Questions for Stripe Support

1. **Why are there zero delivery attempts?** Even failed deliveries should show attempts in the logs
2. **Is there an account-level issue preventing webhook delivery?** (verification, limits, billing, etc.)
3. **Are Stripe's servers able to reach our endpoints?** We can reach them, but can Stripe?
4. **Are there any internal Stripe errors or blocks on webhook delivery?** Something not visible in Dashboard or API
5. **What changed on Stripe's side around Oct 5-6?** This affected both test and live mode simultaneously

## What We Need

**Please check your internal Stripe logs** for why webhook delivery is not being attempted at all. The Dashboard and API show no errors, but clearly something is preventing delivery.

We need webhooks restored ASAP as our entire subscription business depends on them.

## Contact Information

- **Email:** chancewoodle@gmail.com
- **Best time to contact:** Anytime (this is urgent)
- **Preferred contact method:** Email

## Additional Technical Details

**Enabled Events (Live Mode):**
- checkout.session.completed
- customer.subscription.created
- customer.subscription.updated
- customer.subscription.deleted
- invoice.payment_succeeded
- invoice.payment_failed

**API Version:** 2025-08-27.basil

**Recent Event Example:**
- Event ID: evt_1SFlK0HXTjPUMyJTqxfkAjux
- Type: checkout.session.expired
- Created: 2025-10-08T00:33:35.000Z
- webhooks_delivered_at: null
- Expected delivery to: we_1SFl6yHXTjPUMyJThhyIUHaZ
- Actual delivery attempts: 0

---

## How to Submit This Ticket

1. Go to: https://support.stripe.com/contact
2. Select topic: **Webhooks**
3. Select issue: **Webhooks not being delivered**
4. Copy/paste the content above
5. Submit

**Mark as URGENT** - this is preventing paying customers from accessing your service.
