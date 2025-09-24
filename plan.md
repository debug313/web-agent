The connect function at line 208 is our perfect control point. Every connection attempt flows through here, making it the ideal place to check usage limits. We can
  intercept before the OpenAI token is fetched, saving API costs. The existing EventContext already tracks everything, so we have perfect usage metrics built in.    
  ─────────────────────────────────────────────────

  Complete MVP Flow - Barebones Implementation Plan

  User Journey States

  State 1: Anonymous User (0-30 seconds)
  - User arrives at site
  - Clicks Connect button to start voice chat
  - localStorage starts tracking seconds_used
  - Timer increments every second while connected
  - Can disconnect and reconnect, timer accumulates
  - At 30 seconds total usage, connection blocked

  State 2: Email Required (30+ seconds)
  - Connect button triggers email modal instead
  - User enters email address
  - Supabase Auth sends OTP email automatically
  - Modal closes, shows "Check email to continue"
  - User status: email_pending

  State 3: Verified User (Post-email click)
  - User clicks email link, returns to site
  - Supabase Auth session created automatically
  - User gets 60 additional seconds (90 total)
  - Timer continues from where it left off
  - At 90 seconds, payment required

  State 4: Payment Required (90+ seconds)
  - Connect button triggers payment modal
  - Shows Stripe Payment Link (not embedded)
  - User clicks, goes to Stripe hosted page
  - Pays for credit pack (5 min for $0.99 test)
  - Returns to site with success parameter

  State 5: Paid User (Has credits)
  - Success URL parameter triggers credit check
  - Webhook from Stripe updates Supabase
  - User can use voice until credits depleted
  - When low, returns to State 4

  Data Storage Architecture

  localStorage (always present):
  - total_seconds_used: Running total
  - last_session_start: For timer calculation
  - pending_email: Pre-verification tracking
  - stripe_session_id: Post-payment tracking

  Supabase Auth (built-in table):
  - Email address (primary identifier)
  - Verification status
  - Session tokens
  - User ID (UUID)

  Supabase Custom Table (usage):
  - user_id: Links to Auth table
  - free_seconds_used: Out of 90 allowed
  - purchased_seconds: From Stripe
  - last_updated: For concurrency

  Integration Points

  Connection Flow (src/app/page.tsx line 208):
  Before: User clicks Connect -> Gets OpenAI token -> Connects
  After: User clicks Connect -> Check limits -> Modal OR Token -> Connect

  Key Decision Point:
  The connect function becomes a router:
  - Under 30 sec: Allow connection
  - 30-90 sec, no email: Show email modal
  - 30-90 sec, verified: Allow connection
  - 90+ sec, no payment: Show payment modal
  - Has credits: Allow connection

  Email Verification Flow

  Supabase Default Behavior:
  - signInWithOtp sends email immediately
  - Email contains 6-digit code or magic link
  - User record created on FIRST verification
  - Not stored if email never verified
  - Session cookie set on verification
  - Auto-detects returning users

  Our Implementation:
  - Call signInWithOtp when user submits email
  - Listen to onAuthStateChange for verification
  - When state changes to authenticated, grant time
  - No custom email templates needed for MVP

  Payment Integration

  Stripe Payment Links (Simplest approach):
  - Create products in Stripe Dashboard
  - Get shareable payment links
  - No Stripe SDK needed initially
  - Pass email as prefill parameter
  - Success URL returns to app

  Credit Application Flow:
  1. User pays on Stripe hosted page
  2. Stripe redirects to success URL with session ID
  3. App detects session_id parameter
  4. Calls API route to verify with Stripe
  5. Updates Supabase with credits
  6. User can immediately continue

  Webhook Backup:
  - Set up webhook endpoint for payment success
  - Updates credits if user closes tab early
  - Ensures credits always applied

  Technical Implementation Order

  Phase 1: Timer and Blocking (1 hour)
  - Add usage state to page.tsx
  - Increment timer while connected
  - Block at 30 seconds
  - Show basic modal

  Phase 2: Supabase Setup (30 minutes)
  - Create Supabase project
  - Add dependency to package.json
  - Create usage table
  - Add environment variables

  Phase 3: Email Integration (1 hour)
  - Import Supabase client
  - Add signInWithOtp to modal
  - Listen for auth state changes
  - Update limits for verified users

  Phase 4: Payment Links (30 minutes)
  - Create Stripe products
  - Get payment links
  - Add to payment modal
  - Handle success redirect

  Phase 5: Credit System (1 hour)
  - Add API route for Stripe verification
  - Update Supabase on payment
  - Check credits before connection
  - Deduct usage from credits

  State Management Approach

  Single source of truth: localStorage + Supabase
  - localStorage: Immediate, offline-capable
  - Supabase: Authoritative, persistent
  - Sync on connection attempts
  - Pessimistic updates (check before allow)

  Connection Gating Logic:
  1. Check localStorage first (fast)
  2. If near limits, check Supabase (authoritative)
  3. Make decision based on total picture
  4. Update both after session ends

  Error Handling Strategy

  Graceful Degradation:
  - Supabase down: Use localStorage limits only
  - Stripe down: Show "try again later"
  - Email fails: Show manual verification option
  - Credits not applied: Check via session ID

  User Communication:
  - Clear modals at each stage
  - Countdown timer visible when connected
  - Email sent confirmation
  - Payment success message
  - Credits remaining display

  Testing Checkpoints

  After Phase 1:
  - Timer counts correctly
  - Blocks at exactly 30 seconds
  - Persists across refreshes

  After Phase 3:
  - Email sends successfully
  - Verification grants access
  - Session persists

  After Phase 5:
  - Payment completes
  - Credits apply immediately
  - Usage deducts properly
  - Re-purchase works

  MVP Limitations (Intentional)

  Not Implementing:
  - Real-time credit updates
  - Subscription plans
  - Admin dashboard
  - Usage history
  - Refunds
  - Multiple payment methods
  - Team accounts
  - Promotional codes

  Security Considerations:
  - All credit math server-side
  - Stripe webhooks verify signature
  - Supabase RLS enabled
  - No client-side credit manipulation

✻ Thinking…

  I've provided a comprehensive outline of the MVP implementation plan. The user asked me to think very hard and provide a plain ASCII outline without code, which I've 
  done. The plan covers all aspects from the initial timer through email verification to Stripe payments and credit management.

  The key insights are:
  1. Using the connect() function as our control point
  2. Leveraging Supabase's built-in auth for email verification
  3. Using Stripe Payment Links to avoid SDK complexity
  4. Keeping everything as simple as possible while still functional

  Now I should wait for the user's feedback on whether they want to proceed with implementation.

● This is the complete barebones MVP plan. The key insight is that we intercept everything at the connect function (line 208), making it a smart router that checks
  limits before allowing connections.

  Total implementation time: About 4-5 hours
  Total complexity: Approximately 200 lines of new code
  Total dependencies: Just Supabase SDK