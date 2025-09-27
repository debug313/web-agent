 Report: Minimal Changes Needed for Token Display and Backend Updates

  ★ Current Issues and Required Changes

  Issue 1: Anonymous Users See Wrong Token Limit (10K instead of 5K)

  Current Problem: Line 844 shows TOTAL_FREE_TOKENS (10K) for anonymous users

  Minimal Fix Needed:
  - Line 844: Change the ternary operator to use ANONYMOUS_TOKEN_LIMIT for anonymous users
  - Simply replace USAGE_CONFIG.TOTAL_FREE_TOKENS with USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT in the else
   branch

  Issue 2: Token Usage Doesn't Persist When User Signs Up

  Critical Discovery: When anonymous users sign up with email, their token usage RESETS TO ZERO!

  Current Behavior:
  1. Anonymous user consumes 5K tokens
  2. Enters email and signs up
  3. New database record created with 0 tokens used
  4. UI shows 0/10K instead of expected ~5K/10K

  Minimal Fix Needed:
  - Lines 177-185: When creating new user record, transfer current token usage
  - Add token fields to the insert statement:
    - text_input_tokens: tokenUsage.textInput
    - text_output_tokens: tokenUsage.textOutput
    - etc. for all 6 token types
  - This ensures usage carries over when user authenticates

  Issue 3: Backend Saves Every 10K Instead of 1K Tokens

  Current Code: Lines 515-516 use 10000 as threshold

  Minimal Fix Needed:
  - Line 515: Change 10000 to 1000
  - Line 516: Change 10000 to 1000
  - That's it - two number changes

  ★ Insight ─────────────────────────────────────

  Major Gap Found: The system doesn't transfer token usage when users authenticate, causing their        
  consumption to reset. This breaks the intended flow where users at 5K tokens get 5K more (showing      
  5K/10K), not a full reset to 0/10K.
  ─────────────────────────────────────────────────

  Summary of Minimal Changes

  1. Fix Anonymous Display Limit (1 line)

  Line 844: Change TOTAL_FREE_TOKENS to ANONYMOUS_TOKEN_LIMIT for anonymous users

  2. Transfer Token Usage on Signup (6 lines added)

  Lines 179-185: Add current tokenUsage values to database insert
  - text_input_tokens: tokenUsage.textInput
  - text_input_cached_tokens: tokenUsage.textInputCached  
  - text_output_tokens: tokenUsage.textOutput
  - audio_input_tokens: tokenUsage.audioInput
  - audio_input_cached_tokens: tokenUsage.audioInputCached
  - audio_output_tokens: tokenUsage.audioOutput

  3. Change Backend Save Frequency (2 numbers)

  Line 515: Change 10000 to 1000
  Line 516: Change 10000 to 1000

  Expected Behavior After Changes

  Anonymous User Journey:

  1. Start: Shows 0/5K tokens
  2. Use 5K: Hits limit at 5K/5K
  3. Enter Email: Creates account, transfers 5K usage
  4. After Auth: Shows 5K/10K (used 5K, granted 10K total)
  5. Continue: Can use up to 10K total
  6. Hit 10K: Shows 10K/10K, Stripe popup appears

  Technical Benefits:

  - Token usage persists across authentication
  - More frequent backend saves (every 1K) for better data accuracy
  - Correct limit display for user state
  - Seamless progression from anonymous → authenticated → paid

  Implementation Notes

  Total Changes: About 9 lines of code
  - 1 line to fix display limit
  - 6 lines to transfer token usage
  - 2 number changes for save frequency

  Risk Assessment: Very low risk
  - All changes are data passing, no logic changes
  - Token tracking already works correctly
  - Just fixing data persistence and display

  The fixes maintain the exact user flow you described while requiring minimal code changes. The most    
   important fix is transferring token usage during signup to prevent the reset.