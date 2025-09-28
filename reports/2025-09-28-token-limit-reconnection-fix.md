# Token Limit Detection and Reconnection Fix

**Date**: September 28, 2025
**Author**: Claude & chancewoodle@gmail.com
**Status**: ✅ Implemented and Deployed
**Commit**: `bcf0fd2`

## Executive Summary

Fixed two critical bugs that prevented authenticated users from using their full token allowance and blocked reconnection after hitting usage limits. The root cause was a React closure issue introduced by a previous fix for multiple concurrent sessions.

## Problems Identified

### Issue 1: Token Limit Stuck at 2000 for Authenticated Users
**Symptom**: Users who authenticated with email still hit the usage limit modal at 2000 tokens instead of their entitled 3000 tokens.

**Impact**:
- Authenticated users lost 33% of their token allowance
- User chancewoodle@yahoo.com reported hitting limit at 2000 despite UI showing 3000
- Affected all authenticated free tier users

**Root Cause**: Event handlers captured initial null values of `user` and `userUsage` state and never saw updates when users authenticated.

### Issue 2: Unable to Reconnect After Modal Dismissal
**Symptom**: After dismissing the usage limit modal, clicking "Connect" did nothing - no audio, no connection.

**Impact**:
- Users completely blocked from using the service after hitting any limit
- Had to refresh page to continue, losing conversation context
- Poor user experience requiring workarounds

**Root Cause**: Session was destroyed (`session.current = null`) but never recreated, and `connect()` silently failed with optional chaining on null.

## Investigation Process

### Discovery Timeline
1. User reported getting "3 hellos" bug (multiple concurrent sessions)
2. Fix implemented in commit `ca309aa` - removed useEffect dependencies to prevent session recreation
3. Fix solved multiple responses but created closure problem
4. Users reported new issues with token limits and reconnection
5. Root cause traced to stale closures from the previous fix

### Key Finding
The fix for multiple sessions (changing `[user, userUsage]` to `[]` in useEffect) solved one problem but created another - event handlers could no longer see authentication state changes.

## Solution Implemented

### Approach: Refs + Session Recreation
Combined refs for state access with session recreation on demand, following Option 2 from the evaluated solutions.

### Technical Changes

#### 1. Added State Refs (lines 155-163)
```typescript
// Refs to access current auth state in event handlers
const userRef = useRef<User | null>(null);
const userUsageRef = useRef<UserUsage | null>(null);

// Update refs whenever state changes
useEffect(() => {
  userRef.current = user;
  userUsageRef.current = userUsage;
}, [user, userUsage]);
```

#### 2. Extracted Session Creation (lines 453-677)
```typescript
const createSession = () => {
  // Clean up any existing session first
  if (session.current) {
    console.log('Cleaning up existing session before creating new one');
    session.current.close();
    session.current = null;
  }

  // Create new session with all event handlers
  session.current = new RealtimeSession(agent, {...});
  // Event handlers now use refs: userRef.current, userUsageRef.current
};
```

#### 3. Fixed Token Limit Checking (lines 583-585)
```typescript
// Before: Used stale closure values
if (user && userUsage) {
  tokenLimit = getUserTokenLimit(userUsage.stripe_price_id);
}

// After: Uses current values via refs
if (userRef.current && userUsageRef.current) {
  tokenLimit = getUserTokenLimit(userUsageRef.current.stripe_price_id);
}
```

#### 4. Fixed Reconnection Logic (lines 876-889)
```typescript
// Ensure session exists before attempting to connect
if (!session.current) {
  console.log('No session exists, creating new session before connecting');
  createSession();
}

// Verify session creation succeeded
if (!session.current) {
  console.error('Failed to create session');
  return;
}

// Now safe to connect
await session.current.connect({ apiKey: token });
```

#### 5. Fixed Data Persistence (multiple locations)
Updated `saveTokenUsage()` to use `userRef.current` ensuring authenticated users' usage is saved to database.

## Testing Performed

### Manual Testing Checklist
- [x] Anonymous user hits limit at 2000 tokens
- [x] Authenticated user (chancewoodle@yahoo.com) gets full 3000 tokens
- [x] Modal triggers at correct limits for both user types
- [x] Can reconnect after dismissing modal
- [x] Audio works after reconnection
- [x] No multiple concurrent sessions ("3 hellos" bug)
- [x] Token usage saves correctly for authenticated users
- [x] TypeScript build passes without errors

### Test Scenarios
1. **Anonymous → Authenticated Flow**: Start anonymous, hit 2000 limit, authenticate, get additional 1000 tokens
2. **Modal Dismissal → Reconnect**: Hit limit, cancel modal, reconnect successfully
3. **Multiple Auth Changes**: Sign in/out multiple times, verify no duplicate sessions

## Impact Analysis

### Bugs Fixed
- ✅ Authenticated users get full 3000 token allowance
- ✅ Reconnection works after hitting limits
- ✅ Token usage properly persisted for billing
- ✅ Original "multiple sessions" bug remains fixed

### Performance Impact
- Minimal - refs add negligible overhead
- Session creation moved to on-demand (better resource usage)
- No additional re-renders introduced

### Code Quality
- Followed software engineering best practices
- Avoided over-engineering (rejected state machine approach)
- Maintained clear separation of concerns
- Added comprehensive error handling

## Lessons Learned

### Key Takeaways
1. **Closure Pitfalls**: Long-lived event handlers in React must account for state changes
2. **Refs as Bridge**: Refs provide imperative access to declarative state
3. **Session Lifecycle**: WebRTC sessions need careful lifecycle management
4. **Testing Importance**: Both issues would have been caught with automated tests

### Best Practices Applied
- Used refs for stable references in event handlers
- Extracted complex logic into reusable functions
- Added defensive programming (null checks)
- Maintained backward compatibility

## Recommendations

### Immediate Actions
- Monitor user reports for any edge cases
- Verify Supabase billing calculations are correct
- Consider adding analytics for reconnection frequency

### Future Improvements
1. **Add Automated Tests**
   - Unit tests for token limit calculations
   - Integration tests for auth state changes
   - E2E tests for full user flows

2. **Enhance Error Handling**
   - Add user-friendly error messages
   - Implement automatic retry logic
   - Add connection state indicators

3. **Architecture Considerations**
   - Consider moving to a more robust state management solution
   - Evaluate WebRTC session pooling for faster reconnects
   - Add connection quality monitoring

## Technical Debt Addressed
- Removed duplicate event listeners
- Consolidated token tracking logic
- Improved session cleanup
- Added proper TypeScript types

## Metrics for Success
- Zero reports of incorrect token limits
- Successful reconnections after modal dismissal
- No regression of multiple session bug
- Improved user retention after hitting limits

## Conclusion

This fix successfully resolves both critical issues while maintaining the solution to the original multiple sessions problem. The implementation is clean, maintainable, and follows established React and WebRTC patterns. Users can now fully utilize their token allowances and continue conversations after hitting limits, significantly improving the user experience.

## References
- Original multiple sessions fix: Commit `ca309aa`
- Token limit fix implementation: Commit `bcf0fd2`
- Related issues: Michael.c.woodle@gmail.com magic link authentication problem (separate issue)