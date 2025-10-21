# Multiple AI Voices Bug - Debugging Report

**Date:** 2025-10-21
**Issue:** Multiple AI voices playing simultaneously after resuming a chat session
**Status:** Under investigation with comprehensive logging added

---

## Executive Summary

When resuming a chat session from history, multiple AI voices can be heard speaking simultaneously. Normal connect/disconnect works fine, but the resume flow triggers the bug. This report documents all attempted fixes and provides guidance for analyzing debug logs.

---

## All Changes Made (Chronological)

### 1. Initial Resume Feature Implementation (Pre-existing)
**Files:** `src/app/page.tsx`, `src/app/hooks/useRealtimeSession.ts`
- Added chat session resume functionality
- Auto-connect effect with defensive disconnect logic
- 200ms wait for WebRTC cleanup

### 2. Code Reorganization for React Dependencies (2025-10-21)
**File:** `src/app/page.tsx`
**Changes:**
- Moved `createChatSession`, `saveChatSession`, and `connect` functions before auto-connect effect
- Fixed "Block-scoped variable used before its declaration" error
- Added `connect` to auto-connect effect dependencies array

**Goal:** Satisfy React hooks exhaustive-deps rule and fix declaration order

### 3. Enhanced WebRTC Cleanup - forceFullDisconnect() (2025-10-21)
**File:** `src/app/hooks/useRealtimeSession.ts`
**Changes:**
- Created `forceFullDisconnect()` helper function (line 99-191)
- Stops ALL WebRTC tracks (both sender AND receiver)
- SDK's `close()` only stops sender tracks (microphone), not receiver tracks (speaker)
- Nullifies `session.current` after disconnect
- Applied to all disconnect paths:
  - Manual disconnect button
  - Component unmount cleanup
  - Token limit reached
  - Auto-connect defensive disconnect

**Goal:** Fix audio continuing to play after disconnect by stopping receiver tracks

**Result:** Issue persists - audio still heard after resume

### 4. Stale Callback Closures Fix (2025-10-21, different agent)
**File:** `src/app/hooks/useRealtimeSession.ts`, `src/app/hooks/useHandleSessionHistory.ts`
**Changes:**
- Consolidated all mutable callbacks into single `callbacksRef`
- Fixed stale handler closures by synchronizing ref on every render

**Goal:** Ensure event handlers use latest callback implementations

**Result:** Fixed callback issues but did NOT fix multiple voices bug (separate issue)

### 5. Comprehensive Debug Logging (2025-10-21, current)
**Files:** `src/app/hooks/useRealtimeSession.ts`, `src/app/page.tsx`
**Changes:**
- Added extensive logging to `forceFullDisconnect()` function
- Added timing and state tracking to auto-connect flow
- Added WebRTC connection state logging to `connect()` function

**Goal:** Capture detailed information about what's happening during resume flow

---

## How to Test and Capture Logs

### Prerequisites
Enable debug mode by adding query parameter: `?debug=2025-secure-debug`

Example: `https://your-app.com/?debug=2025-secure-debug`

### Test Scenario

1. **Normal Connect/Disconnect (Should Work)**
   - Open app
   - Click "Connect"
   - Talk to agent
   - Click "Disconnect"
   - Verify single voice only

2. **Resume Flow (Bug Reproduces Here)**
   - Open app
   - Click "Connect"
   - Have a brief conversation
   - Navigate to "Chat History"
   - Click on the session
   - Click "Resume Chat"
   - **BUG**: Multiple AI voices heard when agent responds

### Console Log Sections to Capture

When the bug occurs, save the complete console output. The logs are organized with clear markers:

---

## What to Look For in Console Logs

### Critical Indicators

#### 1. **peerConnection is NULL During Disconnect**
```
[DISCONNECT] peerConnection exists: false
[DISCONNECT] CRITICAL: peerConnection is NULL - cannot stop tracks!
```

**Meaning:** `forceFullDisconnect()` was called but WebRTC connection wasn't established yet or was already torn down. Audio tracks were NOT stopped.

**This is the smoking gun** if audio continues after this log.

---

#### 2. **Tracks Not Stopping Properly**
```
[DISCONNECT] Receiver 0: readyState BEFORE=live
[DISCONNECT] Receiver 0: readyState AFTER=live
[DISCONNECT] WARNING: Receiver track 0 did not end properly!
```

**Meaning:** Called `track.stop()` but track didn't transition to 'ended' state. Audio may still be playing.

---

#### 3. **Defensive Disconnect Skipped**
```
[AUTO-CONNECT] Checking if already connected: false
[AUTO-CONNECT] Not connected, skipping defensive disconnect
```

**Meaning:** Auto-connect thought there was no active connection, so it didn't call disconnect. But there MAY have been an active WebRTC connection that wasn't tracked by `isConnected` state.

---

#### 4. **Timing Analysis**
Look for these patterns:

```
[AUTO-CONNECT] Timestamp: 1729525600000
[AUTO-CONNECT] Disconnect completed in 5 ms
[AUTO-CONNECT] Waiting 200ms for WebRTC cleanup...
[AUTO-CONNECT] 200ms wait complete, total time since disconnect: 205 ms
[AUTO-CONNECT] Timestamp before connect: 1729525600205
[CONNECT] session.current.connect() succeeded in 450 ms
```

**What to check:**
- If disconnect completes in < 10ms: Likely didn't do much work (peerConnection was null)
- If connect succeeds in < 100ms: Very fast, might indicate connection was already partially established
- Total time from disconnect to new connect: Should be > 200ms

---

#### 5. **Multiple Sessions Created**
Search logs for:
```
Creating RealtimeSession (once on mount)
```

**Count how many times this appears.** Should only be once per component mount.

If you see it multiple times in quick succession (< 1 second apart), there are multiple component instances or remounts happening.

---

#### 6. **WebRTC Connection States After Connect**
```
[CONNECT] WebRTC peerConnection established
[CONNECT] peerConnection.connectionState: connected
[CONNECT] peerConnection.iceConnectionState: connected
[CONNECT] peerConnection.signalingState: stable
```

**Expected states for healthy connection:**
- `connectionState`: "connected"
- `iceConnectionState`: "connected" or "completed"
- `signalingState`: "stable"

**Warning states:**
- `connectionState`: "connecting" (still negotiating)
- `iceConnectionState`: "checking" (still finding route)
- `connectionState`: "closed" or "failed" (dead connection)

---

#### 7. **Session Creation vs WebRTC Initialization Timing**
```
Creating RealtimeSession (once on mount)
[CONNECT] CONNECT PATH - isConnected=false, establishing connection
[CONNECT] Calling session.current.connect()...
[CONNECT] session.current.connect() succeeded in 450 ms
[CONNECT] peerConnection.connectionState: connected
```

**Timeline to verify:**
1. Session created first
2. Then `connect()` called
3. Then peerConnection appears
4. Then states transition to "connected"

If peerConnection exists BEFORE calling `connect()`, something is wrong.

---

### Log Sequence for Normal Resume (What We WANT to See)

```
[RESUME] Effect triggered
[AUTO-CONNECT] ========== RESUME FLOW START ==========
[AUTO-CONNECT] Checking if already connected: true
[AUTO-CONNECT] DEFENSIVE DISCONNECT - Still connected, forcing disconnect before resume
[CONNECT] ========== CONNECT FUNCTION CALLED ==========
[CONNECT] DISCONNECT PATH - isConnected=true, calling forceFullDisconnect()
[DISCONNECT] ========== FORCE FULL DISCONNECT START ==========
[DISCONNECT] session.current EXISTS
[DISCONNECT] connectionState exists: true
[DISCONNECT] peerConnection exists: true
[DISCONNECT] peerConnection.connectionState: connected
[DISCONNECT] Found 1 sender track(s)
[DISCONNECT] Sender 0: kind=audio, readyState BEFORE=live
[DISCONNECT] Sender 0: readyState AFTER=ended ✓
[DISCONNECT] Found 1 receiver track(s)
[DISCONNECT] Receiver 0: kind=audio, readyState BEFORE=live
[DISCONNECT] Receiver 0: readyState AFTER=ended ✓
[DISCONNECT] session.current.close() succeeded
[DISCONNECT] session.current set to NULL
[DISCONNECT] ========== FORCE FULL DISCONNECT END (COMPLETE) ==========
[CONNECT] forceFullDisconnect() completed in 15 ms
[CONNECT] ========== DISCONNECT COMPLETE ==========
[AUTO-CONNECT] Disconnect completed in 20 ms
[AUTO-CONNECT] Waiting 200ms for WebRTC cleanup...
[AUTO-CONNECT] 200ms wait complete, total time since disconnect: 220 ms
[AUTO-CONNECT] ========== CONNECTING FRESH SESSION ==========
[CONNECT] ========== CONNECT FUNCTION CALLED ==========
[CONNECT] CONNECT PATH - isConnected=false, establishing connection
[CONNECT] Token retrieved in 50 ms
[CONNECT] Calling session.current.connect()...
[CONNECT] session.current.connect() succeeded in 450 ms
[CONNECT] WebRTC peerConnection established
[CONNECT] peerConnection.connectionState: connected
[CONNECT] ========== CONNECT COMPLETE ==========
[AUTO-CONNECT] ========== RESUME FLOW END ==========
```

---

### Log Sequence Indicating the Bug

**Scenario 1: peerConnection NULL During Disconnect**
```
[AUTO-CONNECT] DEFENSIVE DISCONNECT - Still connected, forcing disconnect before resume
[CONNECT] DISCONNECT PATH - isConnected=true, calling forceFullDisconnect()
[DISCONNECT] ========== FORCE FULL DISCONNECT START ==========
[DISCONNECT] session.current EXISTS
[DISCONNECT] connectionState exists: false ❌
[DISCONNECT] WARNING: No connectionState found on session - WebRTC may not be initialized
[DISCONNECT] peerConnection exists: false ❌
[DISCONNECT] CRITICAL: peerConnection is NULL - cannot stop tracks! ❌
[DISCONNECT] session.current.close() succeeded
[DISCONNECT] ========== FORCE FULL DISCONNECT END (COMPLETE) ==========
... later ...
[CONNECT] session.current.connect() succeeded in 450 ms ← NEW CONNECTION
```

**Problem:** Old connection's tracks were never stopped because peerConnection was null. Now two connections exist.

---

**Scenario 2: Defensive Disconnect Skipped**
```
[AUTO-CONNECT] Checking if already connected: false ❌
[AUTO-CONNECT] Not connected, skipping defensive disconnect ❌
[AUTO-CONNECT] ========== CONNECTING FRESH SESSION ==========
[CONNECT] session.current.connect() succeeded in 450 ms ← NEW CONNECTION
```

**Problem:** `isConnected` was false, so defensive disconnect didn't run. But there MAY have been an active WebRTC connection that state didn't know about.

---

**Scenario 3: Tracks Don't Stop**
```
[DISCONNECT] Receiver 0: readyState BEFORE=live
[DISCONNECT] Receiver 0: readyState AFTER=live ❌
[DISCONNECT] WARNING: Receiver track 0 did not end properly! ❌
```

**Problem:** Called `track.stop()` but track didn't end. Browser bug or track already stopped?

---

**Scenario 4: Multiple Sessions Created**
```
Creating RealtimeSession (once on mount)
... 100ms later ...
Creating RealtimeSession (once on mount) ❌
```

**Problem:** Component mounted twice (React Strict Mode?) or multiple instances. Each creates its own WebRTC connection.

---

## Questions the Logs Will Answer

### Question 1: Is peerConnection null when forceFullDisconnect runs?
**Look for:** `[DISCONNECT] peerConnection exists: false`

**If YES:** The problem is timing - we're trying to stop tracks before WebRTC is fully initialized.

**Fix:** Add retry logic or wait for connection to establish before allowing disconnect.

---

### Question 2: Do tracks actually stop?
**Look for:** `readyState AFTER=ended`

**If NO (still 'live'):** Browser didn't stop the track when we called `track.stop()`.

**Fix:** Add verification loop, force track to end, or investigate browser compatibility.

---

### Question 3: Is defensive disconnect being triggered?
**Look for:** `[AUTO-CONNECT] Checking if already connected: true`

**If NO (false):** React state `isConnected` doesn't match actual WebRTC connection state.

**Fix:** Track connection state in ref instead of React state, or verify state before resume.

---

### Question 4: How long does disconnect take?
**Look for:** `[AUTO-CONNECT] Disconnect completed in X ms`

**If < 10ms:** Probably didn't do any real work (peerConnection was null).

**If > 100ms:** Doing significant work, cleanup is happening.

---

### Question 5: Is 200ms enough time for cleanup?
**Look for:** Time between disconnect and reconnect.

**If connect succeeds quickly (< 100ms) after 200ms wait:** Connection might be reusing resources, not fully fresh.

---

### Question 6: Does peerConnection exist after successful connect?
**Look for:** `[CONNECT] WebRTC peerConnection established`

**If NO:** Connection succeeded but no peerConnection found - SDK internal state mismatch.

---

### Question 7: Are multiple sessions being created?
**Look for:** Count of `Creating RealtimeSession (once on mount)`

**If > 1 close together:** Component remounting or multiple instances running.

---

## Next Steps After Analyzing Logs

### If peerConnection is null during disconnect:
**Root cause:** Timing issue - disconnect called before WebRTC fully initialized

**Fix options:**
1. Add retry logic in `forceFullDisconnect()` - wait and retry if peerConnection is null
2. Don't allow disconnect during connection phase - add `isConnecting` state
3. Track connection state in ref instead of React state
4. Increase wait time from 200ms to 500ms or more

---

### If tracks don't stop properly:
**Root cause:** Browser not respecting `track.stop()` call

**Fix options:**
1. Add verification loop - keep calling `stop()` until readyState is 'ended'
2. Force-close the entire peerConnection instead of individual tracks
3. Browser compatibility issue - test in different browser

---

### If defensive disconnect is skipped:
**Root cause:** React state `isConnected` doesn't reflect actual connection state

**Fix options:**
1. Check actual peerConnection state instead of React state
2. Use ref for connection tracking instead of state
3. Always run defensive disconnect regardless of state

---

### If multiple sessions created:
**Root cause:** Component remounting or multiple instances

**Fix options:**
1. Add session tracking array to detect duplicates
2. Prevent remounting with React.memo or component structure
3. Check React Strict Mode double-mount behavior

---

## Files Modified

1. **src/app/hooks/useRealtimeSession.ts**
   - Lines 99-191: Enhanced `forceFullDisconnect()` with comprehensive logging
   - Lines 466-544: Enhanced `connect()` function with state and timing logs

2. **src/app/page.tsx**
   - Lines 542-597: Enhanced auto-connect effect with timing and state tracking

---

## How to Submit Log Report

1. Enable debug mode: `?debug=2025-secure-debug`
2. Reproduce the bug (connect → history → resume)
3. Open browser console (F12)
4. Copy ALL console output (Ctrl+A, Ctrl+C in console)
5. Save to a text file: `console-logs-YYYY-MM-DD-HH-MM.txt`
6. Look for the patterns described above
7. Share findings:
   - Was peerConnection null?
   - Did tracks stop properly?
   - What were the timings?
   - Any errors or warnings?

---

## Summary

The bug occurs specifically during the resume flow, not normal connect/disconnect. We've added comprehensive logging to track:
- Exact timing of disconnect and reconnect
- State of peerConnection at each step
- Whether tracks are actually stopping
- WebRTC connection states
- Any gaps or failures in the cleanup process

The logs will reveal the exact failure point and guide the final fix.
