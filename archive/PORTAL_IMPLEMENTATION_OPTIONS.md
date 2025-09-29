# Customer Portal Implementation Options

##IMPORTANT - THIS IS AI GENERATED OFFICAL DOCS ARE HERE: docs\stripe_customer_portal_session.md

## Problem Statement
Basic tier subscribers cannot upgrade to Pro. The "Upgrade to Pro" button incorrectly calls the portal management function instead of the checkout function.

## Required Changes

### 1. Critical Bug Fix
**File:** `src/app/components/UsageLimitModal.tsx`
**Line:** 269
**Current:** `onClick={handleCustomerPortal}`
**Change to:** `onClick={() => handleSubscriptionCheckout('pro')}`

### 2. Code Cleanup
Remove debug logging from `UsageLimitModal.tsx` (lines 35-47, 51, 56, 61, 67-72)

### 3. Portal Configuration
Choose ONE option below:

---

## Option A: Dashboard Configuration (Recommended for Simplicity)

### Steps
1. Navigate to: https://dashboard.stripe.com/settings/billing/portal
2. Configure these settings:
   - **Business name:** Your App Name
   - **Default return URL:** https://web-agent-one.vercel.app
   - **Features to enable:**
     - [x] Invoice history
     - [x] Payment method update
     - [x] Cancel subscriptions (at period end)
   - **Features to disable:**
     - [ ] Customer information update
     - [ ] Subscription plan switching
3. Click "Save changes"

### Time Required
2 minutes

### Pros
- Visual interface
- Immediate confirmation
- No code required
- Can preview customer experience

### Cons
- Manual process
- Not in version control
- Must repeat for test/production environments

---

## Option B: API Configuration (Recommended for Repeatability)

### One-Time Setup Script
```javascript
// setup-portal.js
const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

async function setupPortal() {
  try {
    const config = await stripe.billingPortal.configurations.create({
      business_profile: {
        headline: 'Manage Your Subscription',
      },
      default_return_url: process.env.NEXT_PUBLIC_APP_URL || 'https://web-agent-one.vercel.app',
      features: {
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: {
          enabled: true,
          mode: 'at_period_end'
        },
        subscription_update: { enabled: false },
        customer_update: { enabled: false }
      }
    });

    console.log('Portal configuration created successfully');
    console.log('Configuration ID:', config.id);
    console.log('Active:', config.active);
  } catch (error) {
    console.error('Error creating portal configuration:', error.message);
  }
}

setupPortal();
```

### Execution
```bash
node setup-portal.js
```

### Time Required
1 minute

### Pros
- Reproducible across environments
- Version controlled
- Automated deployment possible
- Consistent configuration

### Cons
- Requires API key setup
- No visual preview
- Need to run for test and production

---

## Alternative: CLI Command

### Single Command
```bash
stripe billing_portal configurations create \
  --business-profile.headline="Manage Your Subscription" \
  --default-return-url="https://web-agent-one.vercel.app" \
  --features.invoice-history.enabled=true \
  --features.payment-method-update.enabled=true \
  --features.subscription-cancel.enabled=true \
  --features.subscription-cancel.mode="at_period_end" \
  --features.subscription-update.enabled=false \
  --features.customer-update.enabled=false
```

### Prerequisites
- Stripe CLI installed
- Authenticated with `stripe login`

---

## Features Enabled

| Feature | Purpose | Enabled |
|---------|---------|---------|
| Invoice History | Download receipts for accounting | Yes |
| Payment Method Update | Update expired cards | Yes |
| Cancel Subscription | Self-service cancellation | Yes |
| Switch Plans | Change subscription tier | No |
| Update Profile | Edit customer information | No |

## Testing Checklist

1. [ ] Fix button handler in UsageLimitModal.tsx
2. [ ] Remove debug console.log statements
3. [ ] Configure portal (choose option A or B)
4. [ ] Test Basic to Pro upgrade flow
5. [ ] Test portal access for existing subscribers
6. [ ] Verify cancellation works correctly
7. [ ] Verify payment method update works

## Implementation Order

1. **Immediate (5 minutes)**
   - Fix button handler (1 line)
   - Remove debug logs (15 lines)
   - Deploy fix

2. **Then (2 minutes)**
   - Configure portal using chosen option
   - Test portal features

3. **Optional Later**
   - Add "Manage Subscription" button in account settings
   - Customize portal branding if desired

## Total Time Investment

- Bug fix and cleanup: 5 minutes
- Portal configuration: 2 minutes
- Testing: 5 minutes
- **Total: 12 minutes**

## Decision Recommendation

For a one-time setup with visual confirmation, use **Option A (Dashboard)**.
For repeatable deployment across environments, use **Option B (API)**.

Both options achieve the same result. Choose based on your workflow preference, not complexity.

---

*Generated: 2025-09-28*