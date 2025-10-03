● Investigation Report: Issue #1 - User Treated as Anonymous

  ROOT CAUSE IDENTIFIED

  The bug is a React stale closure in useTokenTracking.ts

  Evidence:
  1. Logs show "Anonymous user - storing in localStorage only" even though user is authenticated
  2. UsageLimitModal correctly shows userEmail: 'chancewoodle@gmail.com'
  3. Database confirms user exists with active session (created 2025-10-02 23:23:16)

  The Problem:
  src/app/hooks/useTokenTracking.ts:75-98 - saveTokenUsage function:
  const saveTokenUsage = async (usage: TokenUsage) => {
    // ... logging ...
    if (!user) {  // ← BUG: Uses stale `user` from closure
      console.log('Anonymous user - storing in localStorage only');
      localStorage.setItem('token_usage', JSON.stringify(usage));
      return;
    }
    // ... save to database ...
  }

  Why it fails:
  1. useTokenTracking hook initializes when app loads - user is NULL at this point
  2. saveTokenUsage function is created with user = null in its closure
  3. Later, useSubscription loads user from Supabase and updates user state
  4. BUT saveTokenUsage still has the OLD null value because:
    - It's NOT wrapped in useCallback with [user] dependency
    - It doesn't use a ref to access current user value

  The flow:
  1. App loads → user = null
  2. useTokenTracking creates saveTokenUsage (captures user = null)
  3. useSubscription loads user data → user = {id: 'e96...', email: 'chance...'}
  4. User talks to agent, tokens accumulate
  5. saveTokenUsage called → checks captured user (still null!) → saves to localStorage

  ---
  ENVIRONMENT VARIABLES - STILL HAVE \n

  Server-side env vars (NOT fixed):
  STRIPE_BASIC_PRICE_ID="price_1SBl4AQaupB1PjY0vXQI2DEa\n"  ❌
  STRIPE_PRO_PRICE_ID="price_1SBl6RQaupB1PjY0wn8ykzuK\n"     ❌
  STRIPE_SECRET_KEY="sk_test_...7cT\n"                       ❌
  STRIPE_WEBHOOK_SECRET="whsec_...0oU\n"                     ❌

  Client-side env vars (fixed):
  NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID="price_1SBl4AQaupB1PjY0vXQI2DEa"  ✓
  NEXT_PUBLIC_STRIPE_PRO_PRICE_ID="price_1SBl6RQaupB1PjY0wn8ykzuK"     ✓
  NEXT_PUBLIC_PRO_TOKENS="4500"                                         ✓

  Impact: Webhook code uses server vars with .trim() so it works, but it's fragile.

  ---
  WHY 4500 TOKENS SHOW BUT DATABASE HAS 500K

  1. Frontend calculates limit from NEXT_PUBLIC env vars:
    - getUserTokenLimit() uses NEXT_PUBLIC_PRO_TOKENS = 4500
    - Displays "0 / 4500" correctly
  2. Backend/webhook wrote 500k to database:
    - When subscription was created, webhook ran with OLD env values (before we fixed them)
    - Or using production env values somehow
    - Database has total_tokens_granted: 500000
  3. Frontend ignores database limit value:
    - Never reads total_tokens_granted from database
    - Always calculates from NEXT_PUBLIC env vars

  ---
  THE FIXES NEEDED

  Fix 1: Stale Closure Bug (CRITICAL)
  Either:
  - A) Pass userRef to useTokenTracking and use userRef.current instead of user
  - B) Wrap saveTokenUsage in useCallback([user])
  - C) Create internal userRef in useTokenTracking

  Fix 2: Clean Server Env Vars
  Remove \n from:
  - STRIPE_BASIC_PRICE_ID
  - STRIPE_PRO_PRICE_ID
  - STRIPE_SECRET_KEY
  - STRIPE_WEBHOOK_SECRET

  Fix 3: Reset Database Token Limit
  Update chancewoodle@gmail.com to have total_tokens_granted: 4500 to match preview

  ---
  RECOMMENDATION

  Option A (Best): Pass userRef to useTokenTracking
  - page.tsx already has userRef from useSubscription
  - Just pass it to useTokenTracking and use userRef.current in saveTokenUsage
  - Mirrors the pattern already used in useRealtimeSession

  This is the intended fix mentioned in commit 875713a but never fully implemented.
