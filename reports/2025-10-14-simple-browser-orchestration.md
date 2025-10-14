# Simple Browser-Based Multi-Call Orchestration

**Date**: 2025-10-14
**Status**: Simplest v1 Approach
**Key Insight**: Tools execute in browser - no serverless timeout issues

---

## Verified Facts

**Where tools execute:**
- page.tsx line 1: `'use client'` - browser context
- page.tsx line 236: `tools: [makePhoneCall, checkCallStatus, ...]` - array passed to RealtimeAgent
- phoneCall.ts line 172: `await fetch('/api/calls/start')` - browser fetch call

**Result**: Tool execution runs in browser, NOT on Vercel serverless

**What this means:**
- Browser can run loops indefinitely (no timeout)
- Manager class would run in browser
- API routes only do brief work (insert/query DB, start calls)
- Twilio Bridge (Railway) handles actual calls

---

## Simplest v1: Browser-Only Orchestration

**Requirements:**
- Active connection (tab stays open) - already decided
- Parallel execution (Promise.all)
- Poll for completion
- Synthesize results

**Pseudocode:**

```typescript
// NEW TOOL: orchestrateMultiCall
// Runs in browser - no timeout
export const orchestrateMultiCall = tool({
  name: 'orchestrateMultiCall',
  parameters: z.object({
    calls: z.array(z.object({
      phoneNumber: z.string(),
      contactName: z.string(),
      questions: z.array(z.string())
    })),
    objective: z.string()
  }),
  execute: async (params) => {
    // Tell user immediately
    const msg = `Calling ${params.calls.length} numbers. Stay connected.`;

    // Execute all in parallel (browser has no timeout)
    const results = await Promise.all(
      params.calls.map(async (callSpec) => {
        // 1. Start call via existing API
        const startResp = await fetch('/api/calls/start', {
          method: 'POST',
          body: JSON.stringify({
            phoneNumber: callSpec.phoneNumber,
            contactName: callSpec.contactName,
            userObjective: params.objective,
            specificQuestions: callSpec.questions,
            conversationHistory: getHistory() // From realtime context
          })
        });

        const { callId } = await startResp.json();

        // 2. Poll until complete (browser can wait forever)
        while (true) {
          await sleep(5000); // 5 second intervals

          const statusResp = await fetch(`/api/calls/${callId}`);
          const status = await statusResp.json();

          if (status.status === 'completed') {
            return {
              phoneNumber: callSpec.phoneNumber,
              contactName: callSpec.contactName,
              summary: status.summary,
              answers: status.answers
            };
          }

          if (status.status === 'failed') {
            return {
              phoneNumber: callSpec.phoneNumber,
              contactName: callSpec.contactName,
              error: status.error
            };
          }

          // Still in progress - keep polling
        }
      })
    );

    // 3. Synthesize via existing /api/responses
    const synthesisResp = await fetch('/api/responses', {
      method: 'POST',
      body: JSON.stringify({
        input: [{
          type: 'message',
          role: 'user',
          content: `Synthesize these call results:\n${JSON.stringify(results)}`
        }]
      })
    });

    const synthesis = await synthesisResp.json();
    const summary = extractTextFromResponse(synthesis);

    // 4. Return final summary
    return {
      message: summary,
      callsCompleted: results.filter(r => !r.error).length,
      callsFailed: results.filter(r => r.error).length,
      results: results
    };
  }
});

// Helper - wait N milliseconds
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}
```

---

## What Gets Reused

**Existing infrastructure (no changes needed):**
- POST `/api/calls/start` - creates call record, triggers bridge
- GET `/api/calls/[id]` - returns call status/results
- POST `/api/responses` - synthesis via OpenAI
- Twilio Bridge (Railway) - handles actual calls
- Database phone_calls table - stores individual results

**Existing tools:**
- makePhoneCall already uses backgroundResult
- checkCallStatus already polls
- Just copy polling pattern into new tool

---

## What's NOT Needed for v1

**No database orchestration_tasks table:**
- Everything in browser memory
- If tab closes, task lost (acceptable for v1)

**No Manager class:**
- Just inline Promise.all in tool
- ~80 lines total instead of 500

**No webhooks:**
- Poll existing `/api/calls/[id]` endpoint
- Already implemented and working

**No reconnection logic:**
- Require active connection (already decided)
- Add later if users complain

**No progress UI:**
- Just poll in browser
- Could add console.log for progress
- Agent can speak "3 of 5 complete..." via realtime

---

## Development Timeline

**Total: 1-2 days**

**Day 1 (4-6 hours):**
- Copy makePhoneCall tool structure
- Add Promise.all loop
- Add polling logic
- Add synthesis call
- Test with 2 calls

**Day 2 (2-4 hours):**
- Test with 5 calls
- Handle error cases (failed calls)
- Polish agent instructions
- Deploy to production

**Files to create:**
- `src/app/tools/orchestration.ts` (~80 lines)

**Files to modify:**
- `src/app/tools/index.ts` (export new tool)
- `src/app/page.tsx` (add tool to array)

---

## Comparison to Original Design

**Original Approach 1 (from context.md):**
- Manager class (~200 lines)
- Database table (orchestration_tasks)
- Multiple API endpoints
- Reconnection logic
- Timeline: 4-5 days

**This Approach (Browser-Only):**
- Inline tool logic (~80 lines)
- No database changes
- Reuse existing APIs
- No reconnection (v1)
- Timeline: 1-2 days

**Trade-offs:**
- Lost: Persistence across sessions
- Lost: Task history/retrieval
- Gained: 3x faster development
- Gained: Simpler architecture
- Gained: No serverless timeout concerns

---

## When to Add Complexity

**Add database persistence (v2) if:**
- Users frequently disconnect during tasks
- Users request task history
- Need to support reconnection

**Add Manager class (v2) if:**
- Need more sophisticated orchestration
- Want to extract business logic from tool
- Adding features like retry, scheduling, etc.

**For now:** Ship simplest version, validate demand

---

## Example Usage

```
User: "Call these 5 restaurants and ask if they have gluten-free options"

Agent: [calls orchestrateMultiCall tool]

Tool executes:
  - Starts 5 calls in parallel via POST /api/calls/start
  - Polls each GET /api/calls/[id] every 5 seconds
  - All 5 calls complete (~2-4 minutes)
  - Synthesizes results via POST /api/responses
  - Returns summary

Agent: "I called all 5 restaurants. 3 have gluten-free options: Restaurant A has a full gluten-free menu, Restaurant B has gluten-free pasta, Restaurant C has gluten-free pizza. Restaurants D and E don't have dedicated gluten-free options."
```

---

## Bottom Line

**The other agent is correct:**
- Tools run in browser
- No serverless timeout issues
- Simplest v1: inline Promise.all + polling
- 1-2 days instead of 4-5 days
- Add database/Manager later if needed
