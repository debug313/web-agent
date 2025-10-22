# Multiple Voices Bug - Fix Report

**Date:** 2025-10-21
**Status:** FIXED
**Commits:** 9a5ade5, 93c5940

---

## Summary

The multiple voices bug that occurred when resuming chat sessions has been successfully fixed. The root cause was a race condition allowing concurrent connection attempts, resulting in multiple WebRTC sessions and overlapping audio streams.

---

## Root Cause Analysis

### The Problem
When users resumed a chat session from history, multiple AI voices would play simultaneously. Analysis of production logs revealed:

1. **Unstable function references** - Functions recreated on every render
2. **No connection locking** - Multiple concurrent `session.connect()` calls
3. **Auto-connect effect re-triggering** - Dependencies changing caused duplicate executions

### Log Evidence (Original Bug)
```
Line 1: Cannot close a closed AudioContext
Line 108: Realtime connection already in progress
Lines 211-350: Multiple repeated session errors
Lines 351-490: WebRTC data channel is not connected errors
```

The logs showed multiple concurrent connection attempts trying to:
- Close the same AudioContext twice
- Create overlapping WebRTC sessions
- Result in multiple audio receiver tracks playing simultaneously

---

## The Winning Fix

### What Actually Fixed It

**1. Connection Lock (useRealtimeSession.ts:99-100)**
```typescript
const isConnectingRef = useRef(false);
```

Inside the connect function:
- Checks `isConnectingRef.current` before connecting
- Blocks duplicate attempts with early return
- Clears lock on success or error

**This was the critical fix** - it prevents the exact scenario from the logs where multiple connections start simultaneously.

**2. Memoized connect Function (useRealtimeSession.ts:470)**
```typescript
const connect = useCallback(async () => {
  // Connection logic
}, [isConnected]);
```

Prevents the function from recreating unnecessarily, reducing triggers of dependent effects.

**3. Memoized Callbacks Throughout**
- `useTokenTracking`: saveTokenUsage, updateTokenUsage, checkTokenLimit
- `EventContext`: logClientEvent, logServerEvent, logHistoryItem

Stabilizes function references to prevent cascading recreations.

---

## Test Results

### Before Fix (logs.md original):
- Error: "Cannot close a closed AudioContext"
- Error: "Realtime connection already in progress"
- Multiple session error cascades
- Multiple WebRTC data channel errors

### After Fix (logs.md latest):
- ✅ Zero "Cannot close closed AudioContext" errors
- ✅ Zero "Connection already in progress" errors
- ✅ Zero session error cascades
- ✅ Zero WebRTC errors
- ✅ Resume flow completes with single execution
- ✅ Connection lock logs show proper acquisition/release

### Resume Flow Evidence:
```
Line 165: [AUTO-CONNECT-w860br] RESUME FLOW START
Line 167: Set shouldAutoConnect=false to prevent re-trigger
Line 207: [AUTO-CONNECT-w860br] RESUME FLOW END
```
**Only ONE execution** - no duplicates!

---

## Opinion on Previous Code Changes

### Keep All Previous Changes

**Recommendation: Do NOT remove previous fixes**

While the connection lock was the critical fix, the other changes provide defense-in-depth:

#### 1. Enhanced WebRTC Cleanup (forceFullDisconnect)
**Keep:** This stops both sender AND receiver tracks, which was missing before.

**Why:** Even if connection lock prevents duplicates during connection, we still need proper cleanup on disconnect. The receiver track cleanup is critical for stopping audio playback.

**Code:** `useRealtimeSession.ts:102-191`

#### 2. Stale Callback Closure Fixes (callbacksRef)
**Keep:** Consolidating callbacks into a ref prevents stale closures.

**Why:** Event handlers registered at mount need access to latest callbacks. Without this, we could have bugs where handlers use old versions of callbacks.

**Code:** `useRealtimeSession.ts:73-94`

#### 3. Defensive Disconnect in Resume Flow
**Keep:** Checks if already connected before auto-connecting.

**Why:** Adds another layer of safety. If somehow a connection exists when resuming, this ensures it's cleaned up first.

**Code:** `page.tsx:565-577`

#### 4. Memoization Throughout
**Keep:** All useCallback wrappings.

**Why:** Reduces unnecessary renders and effect triggers. Improves performance and makes dependency arrays more stable.

**Files:** All hooks and EventContext

### Why Defense-in-Depth Matters

The bug was caused by a **cascade of issues**:
1. Unstable functions → effect re-triggers
2. No connection lock → concurrent attempts
3. Incomplete cleanup → tracks keep playing

Fixing just ONE issue might work 99% of the time, but the combination ensures:
- **Connection lock** blocks concurrent attempts (primary fix)
- **Memoization** reduces re-triggers (reduces opportunity for race)
- **shouldAutoConnect flag** prevents resume re-execution (backup protection)
- **Enhanced cleanup** ensures tracks stop (handles any edge cases)

**Multiple layers = more robust solution**

---

## Known Performance Issue (Non-Critical)

### Function Recreation Still Occurring

The logs show functions still recreating frequently:
```
[ORIGINAL-CONNECT-REF-yp40v] cleanup
[ORIGINAL-CONNECT-REF-cjjlsb] created
[CONNECT-REF-y2f5yh] cleanup
[CONNECT-REF-h6gd05] created
```

**Why this happens:**
- `connect` in useRealtimeSession depends on `[isConnected]`
- `isConnected` toggles on every connect/disconnect
- Causes cascade of recreations

**Why bug doesn't occur despite this:**
1. Connection lock blocks duplicates
2. shouldAutoConnect flag prevents re-execution
3. Only performance overhead, not functional bug

**Future optimization:** Could investigate making `isConnected` less trigger-happy, but **not critical** since bug is fixed.

---

## Next Steps - New Issue Investigation

### Problem Report
After disconnect and reconnect:
1. Agent does not hear user (audio input not working)
2. Cannot input text and send (text input not working)
3. Previous messages remain on screen
4. Connection appears successful but communication broken

### Investigation Plan

#### 1. Check Audio Input Tracks
**Hypothesis:** Sender tracks not being recreated on reconnect

**What to check:**
- After disconnect, are sender tracks properly stopped?
- After reconnect, are new sender tracks created?
- Is microphone permission still granted after reconnect?

**Where to look:**
- `useRealtimeSession.ts:forceFullDisconnect()` - Are we nullifying tracks we need to recreate?
- WebRTC getSenders() after reconnect - Do sender tracks exist?

#### 2. Check Session State After Reconnect
**Hypothesis:** Session exists but not properly initialized

**What to check:**
- Is `session.current` null after disconnect? (line 188: `session.current = null`)
- Are we trying to connect with null session?
- Is session recreated on reconnect?

**Where to look:**
- `useRealtimeSession.ts:193-204` - Session created once on mount
- After disconnect, session is nullified (line 188)
- On reconnect, is session recreated or still null?

#### 3. Check Input Component State
**Hypothesis:** Input disabled state not updating after reconnect

**What to check:**
- Is text input disabled when `isConnected=true`?
- Does `isConnected` state properly update?
- Is there a condition preventing input when messages exist?

**Where to look:**
- Main input component - check disabled attribute
- Check if `isConnected` state is true after reconnect
- Check if `initialMessages` is interfering

#### 4. Enable Debug Mode and Capture Logs
**Action items:**
1. Connect to agent (works)
2. Talk to agent (works)
3. Disconnect
4. Reconnect
5. Try to talk - capture full console logs
6. Try to type text - capture what happens

**Look for:**
- Errors about microphone permissions
- Errors about session.sendMessage
- Warnings about tracks or peerConnection
- State mismatches (isConnected vs actual connection)

#### 5. Check Session Lifecycle Pattern
**Hypothesis:** Session created once on mount, reused across connects - but we're nullifying it!

**The Issue:**
```typescript
// Line 193: Session created ONCE on mount
session.current = new RealtimeSession(...)

// Line 188: Session NULLIFIED on disconnect
session.current = null;

// Reconnect: session.current is still NULL!
```

**Expected behavior per OpenAI pattern:**
- Session created once
- Reused across connect/disconnect cycles
- Should NOT be nullified

**Our code violates this:** We nullify session on disconnect, breaking the pattern.

**Potential fix needed:**
- Remove `session.current = null` from forceFullDisconnect
- Only nullify on unmount, not on disconnect
- Session should persist across connect/disconnect cycles

---

## Recommended Investigation Priority

### Priority 1: Session Nullification Bug
**Most Likely Cause:** We're setting `session.current = null` on disconnect (line 188), but session should persist across reconnects per OpenAI SDK pattern.

**Quick test:**
1. Remove line 188: `session.current = null;` from forceFullDisconnect
2. Test disconnect/reconnect
3. Check if audio and text input work

### Priority 2: Debug Logging
Enable debug mode during disconnect/reconnect cycle and examine:
- Session state before/after disconnect
- Session state before/after reconnect
- Sender track state
- Input component state

### Priority 3: Microphone Permissions
Check if browser is asking for mic permission again after reconnect.

---

## Conclusion

The multiple voices bug is **fixed** thanks to the combination of:
1. Connection lock (primary fix)
2. Function memoization (reduces triggers)
3. Enhanced cleanup (stops all tracks)
4. shouldAutoConnect flag (prevents re-execution)

All previous code changes should be **kept** as they provide defense-in-depth.

The new disconnect/reconnect issue likely stems from **session nullification** violating the OpenAI SDK pattern where sessions should persist across connect/disconnect cycles.

Next investigation should focus on the session lifecycle and whether nullifying `session.current` on disconnect is breaking reconnection functionality.
