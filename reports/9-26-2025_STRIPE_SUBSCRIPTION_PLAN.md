# Stripe Subscription Integration Plan

## Executive Summary

This document outlines a minimal, MVP-appropriate subscription system for the web-agent voice chat application. The plan reuses existing usage tracking infrastructure, requires minimal database changes, and leverages Stripe Checkout + Customer Portal for a 3-4 hour implementation.

## Current State Analysis

### Existing Infrastructure
- **Database**: `user_usage` table tracking usage with `free_seconds_used` and `total_seconds_granted`
- **Authentication**: Supabase magic link sign-in triggered at usage limit
- **Usage Tracking**: Real-time tracking with 5-second periodic saves
- **Flow**: 30s anonymous → Email for +30s → Total 60s for authenticated users

### Key Files
- `src/app/page.tsx`: Main usage tracking and limit enforcement
- `src/app/components/UsageLimitModal.tsx`: Email sign-in modal
- `src/lib/supabase.ts`: Database types and client

### Hardcoded Values to Fix
- `USAGE_LIMIT = 30` in page.tsx:136
- `total_seconds_granted: 60` in page.tsx:171
- Modal text mentioning "30-second" limits

## Subscription Flow Design

### User Journey
1. **Free Trial** (configurable, default 60s total)
   - Anonymous: 30s
   - After email: Additional 30s

2. **Subscription Trigger**
   - User exhausts all 60 seconds
   - Must be authenticated (has email)
   - Modal shows subscription tiers

3. **Payment Flow**
   - Choose tier (Basic/Pro)
   - Redirect to Stripe Checkout
   - Payment processed by Stripe
   - Webhook updates database
   - User returns with new minutes

4. **Monthly Renewal**
   - Stripe handles automatically
   - Webhook resets usage counter
   - No grace period (MVP simplicity)

## Database Migration

### Minimal Changes (2 columns + 1 rename)

```sql
-- Rename misleading field
ALTER TABLE user_usage
RENAME COLUMN free_seconds_used TO seconds_used;

-- Add subscription fields
ALTER TABLE user_usage ADD COLUMN
  subscription_status TEXT DEFAULT 'free',  -- 'free', 'active', 'cancelled'
  stripe_customer_id TEXT;
```

### Why This Approach
- Reuses existing usage tracking logic
- `seconds_used` now tracks all usage (free + paid)
- `total_seconds_granted` determines limit based on subscription
- Minimal code changes required

## Configuration System

### Environment Variables

```env
# Usage Limits (easily adjustable)
NEXT_PUBLIC_ANONYMOUS_LIMIT=30        # Seconds for anonymous users
NEXT_PUBLIC_EMAIL_BONUS=30            # Additional seconds after email
NEXT_PUBLIC_BASIC_TIER_SECONDS=1800   # 30 minutes/month
NEXT_PUBLIC_PRO_TIER_SECONDS=3600     # 60 minutes/month

# Stripe Configuration
STRIPE_SECRET_KEY=sk_test_...         # Test key for development
STRIPE_WEBHOOK_SECRET=whsec_...       # From Stripe CLI or Dashboard
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...

# Stripe Price IDs (different for test/production)
STRIPE_BASIC_PRICE_ID=price_test_basic_daily    # $1/day for testing
STRIPE_PRO_PRICE_ID=price_test_pro_daily        # $2/day for testing
# Production would use monthly prices
```

### Configuration Module

```typescript
// src/lib/config.ts
export const USAGE_CONFIG = {
  ANONYMOUS_LIMIT: Number(process.env.NEXT_PUBLIC_ANONYMOUS_LIMIT || 30),
  EMAIL_BONUS: Number(process.env.NEXT_PUBLIC_EMAIL_BONUS || 30),
  BASIC_TIER_SECONDS: Number(process.env.NEXT_PUBLIC_BASIC_SECONDS || 1800),
  PRO_TIER_SECONDS: Number(process.env.NEXT_PUBLIC_PRO_SECONDS || 3600),
};

export const STRIPE_CONFIG = {
  BASIC_PRICE_ID: process.env.STRIPE_BASIC_PRICE_ID!,
  PRO_PRICE_ID: process.env.STRIPE_PRO_PRICE_ID!,
  PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY!,
};
```

## Implementation Components

### 1. Update UsageLimitModal

**Location**: `src/app/components/UsageLimitModal.tsx`

**Changes**:
1. Add subscription tier selection after email verification
2. Show tiers only when user has exhausted all free minutes
3. Add "Choose Plan" button that calls checkout API

**Trigger Logic**:
```typescript
const showSubscriptionOptions =
  user &&                          // Must be authenticated
  userUsage &&                     // Has usage record
  userUsage.seconds_used >= userUsage.total_seconds_granted && // Used all minutes
  userUsage.subscription_status === 'free'; // No active subscription
```

### 2. API Routes

#### `/api/subscription/checkout` (NEW)

**Purpose**: Creates Stripe Checkout session

**Implementation**:
```typescript
// Validate user is authenticated
// Create Stripe checkout session with:
// - Price ID based on selected tier
// - Customer email from Supabase
// - Success/cancel URLs
// - Metadata with user_id for webhook processing
// Return checkout URL for redirect
```

**Security**:
- Require authenticated user
- Rate limit to prevent spam
- Validate tier selection

#### `/api/stripe/webhook` (NEW)

**Purpose**: Handles Stripe events

**Events to handle**:
1. `checkout.session.completed` - New subscription
2. `invoice.payment_succeeded` - Monthly renewal
3. `customer.subscription.deleted` - Cancellation

**Implementation**:
```typescript
// Verify Stripe webhook signature
// Parse event type
// Extract customer_id and metadata
// Update user_usage table:
// - Set subscription_status = 'active'
// - Update total_seconds_granted based on tier
// - Store stripe_customer_id
// - Reset seconds_used on renewal
```

**Security**:
- Verify Stripe webhook signature
- Idempotency handling
- Error logging

### 3. Update Main Page Logic

**Location**: `src/app/page.tsx`

**Changes**:
1. Replace hardcoded limits with config values
2. Update limit calculation logic
3. Handle subscription status in UI

```typescript
// Old
const USAGE_LIMIT = 30;

// New
import { USAGE_CONFIG } from '@/lib/config';
const USAGE_LIMIT = USAGE_CONFIG.ANONYMOUS_LIMIT;
```

### 4. Customer Portal Integration

**Purpose**: Allow users to manage subscriptions

**Implementation**:
- Add "Manage Subscription" button for subscribed users
- Create `/api/subscription/portal` endpoint
- Redirect to Stripe Customer Portal

## Testing Strategy

### 1. Stripe Test Mode Setup

1. Create test products in Stripe Dashboard:
   - "Test Basic" - $1/day (for quick testing)
   - "Test Pro" - $2/day

2. Use test cards:
   - `4242 4242 4242 4242` - Success
   - `4000 0000 0000 0341` - Fails after attach

### 2. Test Clocks for Subscription Lifecycle

```bash
# Stripe Dashboard → Developers → Test clocks
# Create clock → Attach to test customer
# Advance time by days → See subscription behavior
# Test renewals without waiting
```

### 3. Local Webhook Testing

```bash
# Install Stripe CLI
stripe listen --forward-to localhost:3000/api/stripe/webhook

# This provides webhook secret for local testing
# Copy to .env.local as STRIPE_WEBHOOK_SECRET
```

### 4. Test Scenarios

1. **New Subscription**:
   - Use 60 seconds → See subscription modal
   - Complete payment → Verify minutes added

2. **Monthly Renewal** (with Test Clock):
   - Advance clock 1 month
   - Verify webhook fires
   - Check usage reset to 0

3. **Cancellation**:
   - Cancel via Customer Portal
   - Verify subscription_status = 'cancelled'
   - Check access removed

## Deployment Checklist

### Phase 1: Database Migration
- [ ] Run migration to add columns and rename field
- [ ] Update TypeScript types in `src/lib/supabase.ts`

### Phase 2: Configuration
- [ ] Add environment variables to `.env.local`
- [ ] Create `src/lib/config.ts`
- [ ] Update hardcoded values to use config

### Phase 3: Stripe Setup
- [ ] Create products in Stripe Dashboard (test mode)
- [ ] Configure webhook endpoint in Stripe
- [ ] Add API keys to environment

### Phase 4: Code Implementation
- [ ] Create `/api/subscription/checkout` route
- [ ] Create `/api/stripe/webhook` route
- [ ] Update `UsageLimitModal` component
- [ ] Update `page.tsx` limit logic
- [ ] Add Customer Portal link

### Phase 5: Testing
- [ ] Test full subscription flow
- [ ] Verify webhook handling
- [ ] Test with Test Clocks
- [ ] Verify usage tracking

### Phase 6: Production
- [ ] Create production products in Stripe
- [ ] Update environment variables in Vercel
- [ ] Configure production webhook URL
- [ ] Deploy and monitor

## Error Handling

### No Grace Period (MVP)
- Subscription ends → Immediate access cutoff
- Clear message: "Subscription expired. Renew to continue."
- One-click renewal via Customer Portal

### Failed Payments
- Stripe retries automatically
- After final failure, subscription cancelled
- Webhook updates status to 'cancelled'

### Edge Cases Not Handled (MVP)
- Proration on plan changes
- Refunds
- Free trial periods
- Coupon codes
- Multiple subscriptions

## Success Metrics

1. **Implementation Time**: 3-4 hours
2. **Database Changes**: 2 columns + 1 rename
3. **New API Routes**: 2 (checkout + webhook)
4. **UI Changes**: 1 modal update
5. **Code Reuse**: 95% of existing logic unchanged

## Future Enhancements (Post-MVP)

1. **Usage Analytics**: Track patterns for pricing optimization
2. **Grace Period**: 3-day buffer for failed payments
3. **Annual Plans**: Discount for yearly subscriptions
4. **Team Plans**: Multiple users under one subscription
5. **Usage Warnings**: Alert at 80% usage
6. **Overage Charges**: Pay-per-minute after limit

## Security Considerations

1. **Webhook Validation**: Always verify Stripe signature
2. **User Verification**: Match Stripe email to Supabase user
3. **Rate Limiting**: Prevent checkout spam
4. **Idempotency**: Handle duplicate webhooks gracefully
5. **Error Logging**: Track failures for debugging

## Summary

This plan provides a minimal, production-ready subscription system that:
- Reuses existing usage tracking (minimal refactoring)
- Leverages Stripe's hosted UI (no custom payment forms)
- Uses environment variables for easy testing/adjustment
- Follows established codebase patterns
- Can be implemented in 3-4 hours

The key insight is that we're not changing HOW we track usage, just WHAT the limits are based on subscription status. This minimizes risk and complexity while delivering full subscription functionality.