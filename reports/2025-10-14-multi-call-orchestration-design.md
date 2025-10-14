# Multi-Call Orchestration Implementation Design

**Date**: 2025-10-14
**Status**: Design Proposal
**Objective**: Enable long-running tasks that orchestrate multiple phone calls in parallel

---

## Problem Statement

Current system handles one phone call at a time. Users must wait for completion and manually initiate the next call. Target capability:

```
User: "Call these 5 restaurants and compare gluten-free menu options"
Agent: Executes all 5 calls in parallel, synthesizes results, presents comparison
```

**Business Value**: Transforms product from convenience tool ($20/month) to automation platform ($200/month enterprise tier).

---

## Reference Implementation

**Modeling**: OpenAI Agents SDK `financial-research-agent/manager.ts`

**Pattern**: Plan -> Execute (Parallel) -> Synthesize -> Report

**Key Code Structure**:
```typescript
class FinancialResearchManager {
  async run(query) {
    searchPlan = await this.planSearches(query);          // Step 1
    searchResults = await this.performSearches(searchPlan); // Step 2 (parallel)
    report = await this.writeReport(query, searchResults);  // Step 3
    verification = await this.verifyReport(report);         // Step 4
  }

  async performSearches(searchPlan) {
    await Promise.all(
      searchPlan.searches.map(async (item, i) => {
        result = await this.search(item);
        results[i] = result;
        console.log(`${numCompleted}/${total} completed`);
      })
    );
  }
}
```

**Why This Pattern**:
- Proven in production SDK examples
- Handles parallel execution cleanly
- Progress tracking built-in
- Structured workflow (plan, execute, synthesize)
- Database persistence for long-running tasks

---

## Approach 1: Manager Class with Database Backing (RECOMMENDED)

**Reference**: `financial-research-agent/manager.ts` + database persistence

**Pseudocode**:

```typescript
// NEW FILE: src/lib/orchestration/MultiCallManager.ts
class MultiCallManager {
  async createTask(objective, calls[], userContext) {
    taskId = generateId();

    INSERT INTO orchestration_tasks {
      id: taskId,
      status: 'planning',
      total_calls: calls.length,
      calls: calls
    };

    return taskId;
  }

  async run(taskId) {
    task = LOAD_FROM_DB(taskId);
    UPDATE status = 'executing';

    // PARALLEL EXECUTION (like financial-research-agent)
    results = await Promise.all(
      task.calls.map(async (callSpec, index) => {
        callId = await POST('/api/calls/start', callSpec);
        result = await pollUntilComplete(callId);

        UPDATE orchestration_tasks
        SET completed_calls = completed_calls + 1
        WHERE id = taskId;

        return result;
      })
    );

    // SYNTHESIS (like financial-research-agent)
    UPDATE status = 'synthesizing';
    summary = await this.synthesizeResults(results);

    UPDATE status = 'completed', summary = summary;
  }

  async synthesizeResults(results[]) {
    // Use OpenAI Agent to synthesize
    agent = new Agent({
      name: 'ResultSynthesizer',
      instructions: 'Compare and summarize phone call results',
      model: 'gpt-4o'
    });

    return await runner.run(agent, JSON.stringify(results));
  }
}

// NEW FILE: src/app/tools/orchestration.ts
const orchestrateMultiCall = tool({
  name: 'orchestrateMultiCall',
  description: 'Execute multiple phone calls to accomplish a goal',
  parameters: z.object({
    objective: z.string(),
    calls: z.array(z.object({
      phoneNumber: z.string(),
      questions: z.array(z.string())
    })),
    synthesisStrategy: z.enum(['compare', 'aggregate', 'first_match'])
  }),
  execute: async (params, details) => {
    manager = new MultiCallManager();
    taskId = await manager.createTask(params, details.context);

    // Start async (don't await)
    manager.run(taskId).catch(console.error);

    return backgroundResult({
      taskId: taskId,
      message: `Starting ${params.calls.length} calls`,
      estimatedTime: `${params.calls.length * 2} minutes`
    });
  }
});

const checkTaskStatus = tool({
  name: 'checkTaskStatus',
  parameters: z.object({ taskId: z.string() }),
  execute: async ({ taskId }) => {
    task = SELECT * FROM orchestration_tasks WHERE id = taskId;
    return {
      status: task.status,
      progress: `${task.completed_calls}/${task.total_calls}`,
      results: task.results,
      summary: task.summary
    };
  }
});
```

**Database Schema**:
```sql
CREATE TABLE orchestration_tasks (
  id text PRIMARY KEY,
  user_id uuid REFERENCES auth.users(id),
  status text CHECK (status IN ('planning', 'executing', 'synthesizing', 'completed', 'failed')),
  objective text,
  total_calls integer,
  completed_calls integer DEFAULT 0,
  calls jsonb,
  results jsonb,
  summary text,
  created_at timestamptz DEFAULT now()
);
```

**Flow**:
```
1. User: "Call 5 restaurants about gluten-free"
2. Realtime Agent: orchestrateMultiCall() -> returns taskId
3. Realtime Agent: "I'm calling 5 restaurants. Task ID: task_123"
4. Manager: Executes in background (Promise.all)
5. User (later): "Check on my task"
6. Realtime Agent: checkTaskStatus(task_123)
7. Realtime Agent: "3 of 5 complete. Restaurant A has gluten-free..."
```

**Components Modified**:
- NEW: `src/lib/orchestration/MultiCallManager.ts`
- NEW: `src/app/tools/orchestration.ts`
- NEW: `supabase/migrations/xxx_orchestration_tasks.sql`
- MODIFY: `src/app/tools/index.ts` (export new tools)
- NO CHANGE: Twilio bridge, realtime hooks, existing phone call flow

**Differences from Reference**:
- **Added**: Database persistence (reference uses memory only)
- **Added**: backgroundResult for non-blocking realtime
- **Added**: checkTaskStatus tool for progress queries
- **Same**: Promise.all for parallel execution
- **Same**: Synthesis with Agent
- **Same**: Progress tracking pattern

**Pros**:
- Proven pattern from OpenAI SDK
- Parallel execution (5x faster than sequential)
- Database-backed (survives disconnects)
- Non-blocking realtime session
- Progress tracking via checkTaskStatus

**Cons**:
- Polling for progress (not real-time streaming)
- May timeout on Vercel for very long tasks (10+ calls)

**Development**: 4-5 days

---

## Approach 2: Supervisor-Based Orchestration

**Reference**: Current `src/app/tools/supervisor.ts` + Manager pattern

**Pseudocode**:

```typescript
// MODIFY: src/app/tools/supervisor.ts
const supervisorAgentTools = [
  {
    type: "function",
    name: "orchestrateCalls",
    description: "Execute multiple phone calls",
    parameters: { objective, calls[] }
  },
  {
    type: "function",
    name: "checkOrchestrationProgress",
    parameters: { taskId }
  }
];

function getToolResponse(fName, args) {
  switch (fName) {
    case "orchestrateCalls":
      manager = new MultiCallManager();
      taskId = await manager.createTask(args);
      manager.run(taskId); // async, don't await
      return { taskId, message: "Task started" };

    case "checkOrchestrationProgress":
      task = SELECT * FROM orchestration_tasks WHERE id = args.taskId;
      return {
        progress: `${task.completed}/${task.total}`,
        results: task.results
      };
  }
}
```

**Flow**:
```
1. User: "Call 5 restaurants about gluten-free"
2. Realtime Agent: getNextResponseFromSupervisor()
3. Supervisor: Plans strategy, calls orchestrateCalls tool
4. Tool: Creates task, starts Manager
5. Supervisor: Returns "I'm calling 5 restaurants now. Task ID: task_123"
6. Realtime Agent: Speaks supervisor's response
7. User (later): "How's my task?"
8. Realtime Agent: getNextResponseFromSupervisor()
9. Supervisor: Calls checkOrchestrationProgress, returns summary
```

**Differences from Reference**:
- **Added**: Supervisor wraps Manager (extra layer)
- **Same**: Manager uses same pattern as Approach 1
- **Different**: Planning happens in Supervisor, not Manager

**Pros**:
- Supervisor handles planning AND execution
- Consistent with existing architecture
- Natural conversation flow

**Cons**:
- Supervisor invoked twice (planning + progress check)
- More expensive (extra LLM calls)
- Less direct than dedicated tools

**Development**: 3-4 days

---

## Approach 3: Simple Sequential (MVP Fast Path)

**Reference**: None (simplest possible implementation)

**Pseudocode**:

```typescript
const orchestrateMultiCall = tool({
  execute: async (params) => {
    results = [];

    // SEQUENTIAL, NOT PARALLEL
    for (callSpec of params.calls) {
      SPEAK("Calling restaurant ${i+1} of ${total}");

      callId = await POST('/api/calls/start', callSpec);
      result = await pollUntilComplete(callId); // BLOCKS
      results.push(result);

      SPEAK("Call complete: ${result.summary}");
    }

    summary = await synthesize(results);
    return summary; // NOT backgroundResult - blocks session
  }
});
```

**Flow**:
```
1. User: "Call 5 restaurants"
2. Realtime Agent: orchestrateMultiCall() [BLOCKS SESSION]
3. Agent: "Calling restaurant 1 of 5..."
4. [2 minutes pass]
5. Agent: "Restaurant 1 complete. Calling restaurant 2..."
6. [10 minutes total]
7. Agent: "All complete. Restaurant A has gluten-free, B doesn't..."
```

**Differences from Reference**:
- **No parallel execution** (sequential loop instead of Promise.all)
- **No database** (in-memory only)
- **Blocking** (session waits for completion)
- **Simpler** (70% less code)

**Pros**:
- Fastest to implement (2-3 days)
- No new infrastructure
- Easy to debug
- Can speak progress live

**Cons**:
- Blocks realtime session (user can't interrupt)
- Sequential = SLOW (5 calls = 10+ minutes)
- Lost progress if disconnect
- Poor UX for long tasks

**Development**: 2-3 days

---

## Approach 4: Server-Sent Events Streaming

**Reference**: Manager pattern + Next.js SSE

**Pseudocode**:

```typescript
// Realtime tool
const orchestrateMultiCall = tool({
  execute: async (params) => {
    taskId = await createTask(params);

    return backgroundResult({
      taskId,
      streamUrl: `/api/tasks/${taskId}/stream`
    });
  }
});

// NEW FILE: src/app/api/tasks/[id]/stream/route.ts
export async function GET(req) {
  const stream = new TransformStream();
  const writer = stream.writable.getWriter();

  async function sendUpdates() {
    while (true) {
      task = SELECT * FROM orchestration_tasks WHERE id = taskId;

      // Send SSE event
      writer.write(`data: ${JSON.stringify({
        completed: task.completed_calls,
        total: task.total_calls,
        latestResult: task.results.last()
      })}\n\n`);

      if (task.status === 'completed') break;

      await sleep(1000);
    }
    writer.close();
  }

  sendUpdates();

  return new Response(stream.readable, {
    headers: { 'Content-Type': 'text/event-stream' }
  });
}

// Browser: EventSource connection
const eventSource = new EventSource(`/api/tasks/${taskId}/stream`);
eventSource.onmessage = (event) => {
  progress = JSON.parse(event.data);
  updateProgressBar(progress);
  // Optionally: Trigger realtime agent to speak update
};
```

**Flow**:
```
1. User: "Call 5 restaurants"
2. Realtime: orchestrateMultiCall() -> taskId + streamUrl
3. Browser: Opens EventSource to /api/tasks/{id}/stream
4. Manager: Starts parallel execution
5. [Every 1 second]
   SSE: Sends progress update
   Browser: Updates progress bar
   Realtime: Can speak "3 of 5 complete..."
6. Completion: SSE sends final summary
```

**Differences from Reference**:
- **Added**: SSE streaming (real-time progress)
- **Added**: Browser EventSource integration
- **Same**: Manager pattern (Promise.all)
- **More complex**: Multiple communication channels

**Pros**:
- Real-time progress (not polling)
- Visual progress bar in UI
- Non-blocking session
- Database-backed

**Cons**:
- Most complex (7-9 days)
- SSE may not work on all networks
- Need to manage EventSource lifecycle

**Development**: 7-9 days

---

## Integration Points

### What Changes

| Component | Approach 1 | Approach 2 | Approach 3 | Approach 4 |
|-----------|-----------|-----------|-----------|-----------|
| **Realtime Agent** | Add 2 tools | No change | Add 1 tool | Add 1 tool |
| **Supervisor** | No change | Modify | No change | No change |
| **New Manager Class** | Yes | Yes | No | Yes |
| **Database** | 1 new table | 1 new table | No | 1 new table |
| **API Endpoints** | 0 new | 0 new | 0 new | 1 new (SSE) |
| **Browser/UI** | No change | No change | No change | Add EventSource |
| **Twilio Bridge** | No change | No change | No change | No change |

### What Stays the Same

**ALL APPROACHES**:
- Twilio bridge (unchanged, handles individual calls)
- Existing phone call flow (`/api/calls/start`, `/api/calls/[id]`)
- Realtime session management hooks
- Token tracking system
- Database schema for `phone_calls` table

---

## Comparison Matrix

| Criteria | Approach 1<br>(Manager + DB) | Approach 2<br>(Supervisor) | Approach 3<br>(Sequential MVP) | Approach 4<br>(SSE Streaming) |
|----------|--------------------------|------------------------|---------------------------|--------------------------|
| **Development Time** | 4-5 days | 3-4 days | 2-3 days | 7-9 days |
| **Execution Speed** | Parallel (fast) | Parallel (fast) | Sequential (slow) | Parallel (fast) |
| **Progress Updates** | Polling | Polling | Live voice | Real-time SSE |
| **Reliability** | High (DB) | High (DB) | Low (in-memory) | High (DB) |
| **Complexity** | Medium | Low-Medium | Low | High |
| **Session Blocking** | No | No | Yes | No |
| **User Can Disconnect** | Yes | Yes | No | Yes |
| **SDK Alignment** | Exact match | Modified | None | Extended |
| **Cost (LLM calls)** | Low | Medium | Low | Low |

---

## Recommendation

**Ship Approach 1 (Manager Class + Database) as v1**

**Reasoning**:

1. **Proven Pattern**: Direct implementation of OpenAI SDK `financial-research-agent` pattern
2. **Right Speed**: 4-5 days is reasonable for killer feature
3. **Parallel Execution**: 5x faster than sequential
4. **Database Reliability**: Survives disconnects, user can check back anytime
5. **Non-Blocking**: Realtime session stays responsive (backgroundResult)
6. **Zero Bridge Changes**: Reuses existing phone calling infrastructure
7. **Clear Architecture**: Manager handles orchestration, bridge handles calls
8. **Upgrade Path**: Can add SSE streaming later (Approach 4) without breaking changes

**Migration Path to Approach 4** (if needed):
- Approach 1 is subset of Approach 4
- Add `/stream` endpoint later
- Keep existing polling tools for backward compatibility
- Users choose: polling (simple) or streaming (advanced)

**Why Not Others**:
- **Approach 2**: Supervisor adds complexity without proportional benefit
- **Approach 3**: Too slow for real use (10+ minutes for 5 calls)
- **Approach 4**: Over-engineering for v1, SSE adds complexity

**Success Metrics** (before investing in Approach 4):
- 10+ users create multi-call tasks
- Average task size: 5+ calls
- User feedback requests real-time progress

---

## Next Steps

1. **Week 1-2**: Implement Approach 1
   - Day 1-2: MultiCallManager class + database schema
   - Day 3: orchestrateMultiCall + checkTaskStatus tools
   - Day 4: Integration testing
   - Day 5: Production deployment

2. **Week 3**: Beta testing with select users
   - Test 3-5 call orchestrations
   - Measure completion rate, time savings
   - Gather feedback on polling vs. need for streaming

3. **Week 4+**: Based on usage data
   - If heavy usage: Build Approach 4 (SSE)
   - If light usage: Focus on other features (Gmail, Calendar)

---

## Appendix: Code Volume Estimates

**Approach 1 (Manager)**:
- `MultiCallManager.ts`: ~200 lines
- `orchestration.ts` (tools): ~100 lines
- Database migration: ~50 lines
- Tests: ~150 lines
- **Total**: ~500 lines

**Approach 2 (Supervisor)**:
- Modify `supervisor.ts`: +100 lines
- Share Manager with Approach 1: ~200 lines
- **Total**: ~300 lines (but supervisor complexity increases)

**Approach 3 (Sequential)**:
- `orchestration.ts`: ~80 lines
- **Total**: ~80 lines

**Approach 4 (SSE)**:
- Everything from Approach 1: ~500 lines
- SSE endpoint: ~100 lines
- Browser EventSource: ~50 lines
- **Total**: ~650 lines

---

**Document Version**: 1.0
**Author**: Claude Code Analysis
**Review Status**: Awaiting user approval
