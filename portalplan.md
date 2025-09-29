 File: src/app/components/UsageLimitModal.tsx

  For Basic tier users (lines 245-289), add a "Manage Subscription" link:
  // After line 275 (Upgrade to Pro button)
  <button
    onClick={handleCustomerPortal}
    className="w-full mt-2 text-sm text-[#a0a0a0] hover:text-[#ececec] underline"
  >
    Manage existing subscription
  </button>

  For Pro tier users (lines 222-244), add subscription management:
  // After line 232 (coming soon message)
  <Button
    onClick={handleCustomerPortal}
    variant="outline"
    className="w-full mb-4 text-[#ececec]"
  >
    Manage Subscription
  </Button>

  Critical Issue Found

  The Stripe initialization is commented out! (lines 44-47 in checkout/route.ts)

  This needs to be uncommented or the portal won't work:
  // Lines 44-47 and 213-216 are commented "FOR TESTING"
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: '2025-08-27.basil',
  });

  Considerations & Options

  1. Portal Configuration Method

  Dashboard (Recommended):
  - Pros: Visual, immediate, no deployment needed
  - Cons: Manual, not in version control

  API Script:
  - Pros: Repeatable, version controlled
  - Cons: Needs script creation, API calls

  2. Return URL Decision

  Current: process.env.NEXT_PUBLIC_APP_URL || req.headers.get('origin')

  Options:
  - Keep dynamic (works for preview deployments)
  - Hardcode production URL (simpler)
  - Add query param for context (/?from=portal)

  3. Stripe Initialization Issue

  The commented code suggests testing mode. Options:
  - Uncomment for production
  - Add feature flag (STRIPE_ENABLED=true)
  - Keep manual toggle for development

  4. UI Placement Strategy

  Current plan (Option B): Add to modal when users hit limits

  Benefits:
  - Contextual - appears when relevant
  - Minimal UI changes
  - Reuses existing handleCustomerPortal function

  Alternative locations:
  - Bottom-left with usage display
  - Top-right account menu (doesn't exist yet)
  - New settings page (over-engineering for MVP)

  Security Considerations

  ✅ Good: Portal sessions are created server-side with auth token
  ✅ Good: Customer ID validated against authenticated user
  ✅ Good: 15-minute session expiry (Stripe default)
  ✅ Good: Return URL uses environment variable

  ⚠️ Issue: No rate limiting on portal session creation (could add to existing rate       
  limiter)

  Minimal Implementation Path

  1. Configure Portal (2 min):
    - Use Dashboard for MVP
    - Enable: invoices, payment update, cancel
    - Disable: customer update, plan switching
  2. Fix Stripe Init (1 min):
    - Uncomment lines in checkout/route.ts
    - Or add environment check
  3. Add UI Buttons (5 min):
    - "Manage Subscription" for Pro users
    - Small link for Basic users under upgrade button
    - Both call existing handleCustomerPortal()
  4. Test Flow (5 min):
    - Portal opens correctly
    - Return URL works
    - Features enabled as expected

  Why This Approach

  1. Follows existing patterns: Reuses handleCustomerPortal() function
  2. Minimal changes: ~10 lines of JSX, 4 lines uncommented
  3. No new dependencies: Everything already exists
  4. Contextual UX: Appears when users need it (at limits)
  5. Safe fallback: Portal configuration can start manually, automate later

  What We're NOT Doing

  - ❌ Creating new pages or components
  - ❌ Adding complex state management
  - ❌ Building custom cancellation flows
  - ❌ Implementing plan switching logic
  - ❌ Creating portal configuration tracking

  This keeps it truly MVP while solving the immediate need for subscription
  management.