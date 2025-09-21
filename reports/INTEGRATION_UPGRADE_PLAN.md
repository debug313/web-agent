### Integration Upgrade Plan: Bring web-agent (realtime-next demo) to reference-implementation\openai-realtime-agents Parity (Lean, Exact, Verified)

This plan upgrades our current repository to match the essential capabilities of `reference-implementations/openai-realtime-agents` while preserving our strengths (newer Agents SDK, MCP, camera, WebSocket PCM). It lists precise file copy sources, exact destination paths, and concrete edit points.

Scope focuses on: multi-agent scenarios and handoffs, supervisor-as-tool via `/api/responses`, transcript/event observability, codec/PTT controls for WebRTC, and optional moderation guardrails. It avoids overengineering (no custom handoff router, no hot-swapping beyond reconnects, no heavy config managers).

Repository roots used below:
- Current repo root: `./` (web-agent)
- Reference repo root: `./reference-implementations/openai-realtime-agents`

We verified all referenced files and APIs against the current codebase and the reference as checked into this workspace at the time of writing.

---

## 0) Pre-checks (Required)

- Confirm path alias exists (it does): `tsconfig.json` → `compilerOptions.paths["@/*"] = ["./src/*"]`.
- Ensure Node/Next versions align with our app (we are on Next 15.4.7). Do NOT change SDK versions; we remain on `@openai/agents@^0.1.3`.
- Keep our token bootstrap using server action (client secrets with MCP) for WebRTC/WebSocket pages. Add `/api/responses` only; do not change `/api/session` unless explicitly needed.

Deployment notes:
- The Twilio media‑stream bridge must NOT run on Vercel serverless. Host it separately (Fly.io/Render/Railway/EC2/Docker). The Next.js app can run on Vercel.
- For Vercel, if any route requires Node APIs, ensure Node runtime (e.g., in `src/app/api/responses/route.ts` add `export const runtime = 'nodejs'`).

---

## 1) Add shared types required by reference contexts/UI

Why: reference contexts and Events UI import `@/app/types`. Our repo lacks this module.

Create new file copied from reference (unchanged except import path alias):
- From: `reference-implementations/openai-realtime-agents/src/app/types.ts`
- To: `src/app/types.ts`

Notes:
- This file defines `SessionStatus`, `TranscriptItem`, `LoggedEvent`, moderation types, and a Zod schema used by guardrails. It is safe to copy verbatim.

---

## 2) Port Transcript/Event contexts and Events UI (observability)

Add the two providers and Events component used by the reference UI.

Copy files:
- From: `reference-implementations/openai-realtime-agents/src/app/contexts/EventContext.tsx`
  To:   `src/app/contexts/EventContext.tsx`

- From: `reference-implementations/openai-realtime-agents/src/app/contexts/TranscriptContext.tsx`
  To:   `src/app/contexts/TranscriptContext.tsx`

- From: `reference-implementations/openai-realtime-agents/src/app/components/Events.tsx`
  To:   `src/app/components/Events.tsx`

Optional helper (improves transcript fidelity):
- From: `reference-implementations/openai-realtime-agents/src/app/hooks/useHandleSessionHistory.ts`
  To:   `src/app/hooks/useHandleSessionHistory.ts`

Integration (WebRTC page):
- File: `src/app/page.tsx`
  - Wrap the returned tree with `TranscriptProvider` and `EventProvider` from `@/app/contexts/*` exactly as in the reference `src/app/page.tsx` does.
  - Replace (or augment) our custom events list with calls to `useEvent().logServerEvent` on `transport_event` and other server-side events, and `useEvent().logClientEvent` when we send client events.
  - Optionally render the new `Events` pane beside transcript/history. If keeping our existing `App` component layout, you may embed `<Events isExpanded={true} />` in a right-side column.

Reference evidence for usage:
- Providers composition in reference: `reference-implementations/openai-realtime-agents/src/app/page.tsx`.
- Events UI contract: `reference-implementations/openai-realtime-agents/src/app/components/Events.tsx`.

---

## 3) Add `/api/responses` proxy endpoint (supervisor support)

Why: Supervisor is implemented as a tool that calls OpenAI Responses API via a server-side proxy.

Copy file verbatim:
- From: `reference-implementations/openai-realtime-agents/src/app/api/responses/route.ts`
- To:   `src/app/api/responses/route.ts`

Environment:
- Uses `process.env.OPENAI_API_KEY` (already used in our server action). Ensure it is set.

---

## 4) Implement Supervisor-as-Tool (function-call loop)

Why: The reference supervisor is a tool that posts to `/api/responses`, iterates function calls, and returns final text for the realtime agent to read verbatim.

Create new tool module (adapted from reference supervisorAgent):
- New file: `src/app/tools/supervisor.ts`

Authoritative source and patterns to copy:
- Function-call loop and fetch: `reference-implementations/openai-realtime-agents/src/app/agentConfigs/chatSupervisor/supervisorAgent.ts` (functions `fetchResponsesMessage`, `handleToolCalls`, and tool export `getNextResponseFromSupervisor`).

Implementation specifics:
- Export a tool named `getNextResponseFromSupervisor` that:
  - Accepts an input object with a string field, e.g. `relevantContextFromLastUserMessage`.
  - Reads `details?.context?.history` (array of realtime history items) if available.
  - POSTs to `/api/responses` with `model: 'gpt-4.1'`, a `system` message containing instructions, a `user` message with conversation history and the `relevantContextFromLastUserMessage`, and `tools` as defined in the reference file (`supervisorAgentTools`).
  - Iteratively handles `function_call` outputs by appending `function_call` and `function_call_output` items, then re-calling `/api/responses` until a final text is available.
  - Returns a simple object (e.g., `{ nextResponse: string }`) so the chat agent can read it directly.

Add the supervisor tool to our WebRTC agent:
- File: `src/app/page.tsx`
  - Import the tool: `import { getNextResponseFromSupervisor } from '@/app/tools/supervisor';`
  - Add to the main agent `tools: [ ..., getNextResponseFromSupervisor, ... ]`.
  - In agent instructions, optionally add a brief note modeling the chat-supervisor behavior: e.g., “For non-trivial queries, call getNextResponseFromSupervisor after acknowledging the user (e.g., ‘One moment’) and then read the returned text verbatim.”

Optional: add to WebSocket page agent (`src/app/websocket/page.tsx`) similarly.

---

## 5) Multi-agent scenarios and handoffs (simple, declarative)

Why: Handoffs in the reference are defined via `handoffs: RealtimeAgent[]`. No router is required. Root agent is determined by array order on connect.

Copy minimal scenario example:
- From: `reference-implementations/openai-realtime-agents/src/app/agentConfigs/simpleHandoff.ts`
- To:   `src/app/agentConfigs/simpleHandoff.ts`

Create scenario registry (simple object map):
- New file: `src/app/agentConfigs/index.ts`
  - Export a `Record<string, RealtimeAgent[]>`, e.g. `{ simpleHandoff: simpleHandoffScenario }`.
  - Export `defaultAgentSetKey = 'simpleHandoff'`.

Wire selection (Option A – minimal):
- In `src/app/page.tsx`, read `const params = useSearchParams(); const agentConfig = params.get('agentConfig') || 'simpleHandoff';`
- Choose agents from the registry by key; reorder to put the selected agent first before connecting (see reference `App.tsx` lines 207–214 for reorder pattern).
- On dropdown change, update `?agentConfig=` in URL and `window.location.replace(url)` to reload.

Wire selection (Option B – separate scenarios page):
- Create a new page `src/app/scenarios/page.tsx` that mirrors the reference header controls and wraps our connection logic, leaving the existing `src/app/page.tsx` unchanged.

Reference evidence:
- Scenario map: `reference-implementations/openai-realtime-agents/src/app/agentConfigs/index.ts`
- Root selection + reconnect: `reference-implementations/openai-realtime-agents/src/app/App.tsx` lines 197–229, 328–344.

---

## 6) Codec selection (WebRTC only) and PTT

Copy codec helpers:
- From: `reference-implementations/openai-realtime-agents/src/app/lib/codecUtils.ts`
- To:   `src/app/lib/codecUtils.ts`

WebRTC connect path update (in `src/app/page.tsx`):
- Import: `import { OpenAIRealtimeWebRTC } from '@openai/agents/realtime';`
- Import: `import { audioFormatForCodec, applyCodecPreferences } from '@/app/lib/codecUtils';`
- Read codec from URL: `const searchParams = useSearchParams(); const urlCodec = searchParams.get('codec') || 'opus';`
- When constructing `new RealtimeSession(...)`, pass `transport: new OpenAIRealtimeWebRTC({ changePeerConnection: async (pc) => { applyCodecPreferences(pc, urlCodec); return pc; } })` and set `config.inputAudioFormat`/`config.outputAudioFormat` to `audioFormatForCodec(urlCodec)` for parity.

Optional PTT controls:
- Copy (or adapt) `reference-implementations/openai-realtime-agents/src/app/components/BottomToolbar.tsx` → `src/app/components/BottomToolbar.tsx`, and add handlers similar to reference `handleTalkButtonDown/Up` (send `input_audio_buffer.clear` / `commit` and `response.create`).
- If you retain our `src/components/App.tsx`, add a simple checkbox + “Talk” button wired to those client events; following the reference event names is important for server VAD behavior.

Reference evidence:
- WebRTC codec patch + formats: `reference-implementations/openai-realtime-agents/src/app/hooks/useRealtimeSession.ts` lines 126–147.
- BottomToolbar props and behaviors: `reference-implementations/openai-realtime-agents/src/app/components/BottomToolbar.tsx`.

Notes:
- Do NOT attempt codec selection for the WebSocket PCM page; that path already runs at 24 kHz PCM via `wavtools` and is intentionally separate.

---

## 7) Optional: Moderation guardrails parity

Copy guardrail factory:
- From: `reference-implementations/openai-realtime-agents/src/app/agentConfigs/guardrails.ts`
- To:   `src/app/agentConfigs/guardrails.ts`

Use:
- Create a guardrail using `createModerationGuardrail('YourCompanyName')` and include it in the `outputGuardrails` array when creating `RealtimeSession(...)` in `src/app/page.tsx`.
- The guardrail calls `/api/responses` and parses a Zod-validated result (depends on `src/app/types.ts` added in step 1).

Reference evidence:
- Guardrail factory: `reference-implementations/openai-realtime-agents/src/app/agentConfigs/guardrails.ts`.
- Injection in connect options (reference): `src/app/App.tsx` lines 215–225.

---

## 8) Keep and integrate our strengths (no regressions)

- MCP servers pre-injection in ephemeral token creation (keep as-is):
  - File: `src/app/server/token.action.tsx` (verified adding MCP tools in request body).
- Camera/Image capture (keep as-is):
  - `src/components/CameraCapture.tsx` and usage in `src/app/page.tsx` and `src/app/websocket/page.tsx` remain unchanged; continue calling `session.current.addImage(dataUrl, { triggerResponse: false })`.
- WebSocket PCM page (keep as-is):
  - File: `src/app/websocket/page.tsx` (24 kHz PCM in/out with `wavtools`). Do not change transport/audio handling here.

---

## 9) Exact edit points (summary)

- New files to add (copy from reference unless otherwise noted):
  - `src/app/types.ts`
  - `src/app/contexts/EventContext.tsx`
  - `src/app/contexts/TranscriptContext.tsx`
  - `src/app/components/Events.tsx`
  - `src/app/hooks/useHandleSessionHistory.ts` (optional)
  - `src/app/api/responses/route.ts`
  - `src/app/agentConfigs/simpleHandoff.ts`
  - `src/app/agentConfigs/index.ts` (new, authored by us)
  - `src/app/lib/codecUtils.ts`
  - `src/app/tools/supervisor.ts` (new, authored by us; copy patterns from reference `supervisorAgent.ts`)
  - `src/app/agentConfigs/guardrails.ts` (optional)
  - `src/app/components/BottomToolbar.tsx` (optional)

- Files to edit:
  - `src/app/page.tsx`
    - Wrap UI with `TranscriptProvider` + `EventProvider`.
    - Add supervisor tool to agent `tools`.
    - Log transport/client events to `EventContext` if using `Events` component.
    - Add codec selection support for WebRTC (OpenAIRealtimeWebRTC + `applyCodecPreferences` + audio formats).
    - Optionally add scenario handling via `?agentConfig=` and reorder agents.
  - `src/components/App.tsx`
    - Optionally render `<Events isExpanded={true} />` in a right-side column, or add a toggle as per reference.

---

## 10) Acceptance tests

Scriptable manual tests (can be automated later):
- Connect/disconnect shows events in Logs; transcript breadcrumbs appear for agent changes and tool calls.
- Handoff: trigger a transfer between agents defined in `simpleHandoff.ts`; verify transcript shows agent breadcrumb.
- Supervisor: ask a non-trivial question; verify the realtime agent calls `getNextResponseFromSupervisor`, `/api/responses` performs function-call loop, and final textual answer is read verbatim.
- Codec/PTT: change `?codec=pcmu` and reload; verify narrow-band audio; use PTT controls to talk and release; verify server VAD behavior.
- MCP/camera: existing flows continue working; `mcp_tools_changed` events logged; image capture adds to session without breaking transcript/events.

---

## 11) Known constraints and design notes (verified)

- Handoffs are declarative (`handoffs: RealtimeAgent[]`); SDK routes, no custom router required.
- Root agent is chosen by array order at connect; to change selected agent, disconnect and reconnect with reordered array.
- Scenario and codec changes use URL param and page reload; agent selection within a scenario disconnects/reconnects without full reload.
- Supervisor is a tool that calls `/api/responses` and loops function calls before returning final text; returning `response.text` directly is incorrect.
- Keep WebSocket and WebRTC paths separate; codec selection applies to WebRTC only.
- Keep our server action for ephemeral secrets with MCP tool servers; do not mix with `/api/session` on the same page unless refactoring the token flow completely.

---

## 12) Appendix: Verified source references

- Reference contexts/UI/types
  - `reference-implementations/openai-realtime-agents/src/app/contexts/EventContext.tsx`
  - `reference-implementations/openai-realtime-agents/src/app/contexts/TranscriptContext.tsx`
  - `reference-implementations/openai-realtime-agents/src/app/components/Events.tsx`
  - `reference-implementations/openai-realtime-agents/src/app/types.ts`
  - `reference-implementations/openai-realtime-agents/src/app/hooks/useHandleSessionHistory.ts`

- Supervisor tool and Responses proxy
  - `reference-implementations/openai-realtime-agents/src/app/agentConfigs/chatSupervisor/supervisorAgent.ts`
  - `reference-implementations/openai-realtime-agents/src/app/api/responses/route.ts`

- Scenarios and handoffs
  - `reference-implementations/openai-realtime-agents/src/app/agentConfigs/simpleHandoff.ts`
  - `reference-implementations/openai-realtime-agents/src/app/agentConfigs/index.ts`

- Codec/PTT and connect logic
  - `reference-implementations/openai-realtime-agents/src/app/lib/codecUtils.ts`
  - `reference-implementations/openai-realtime-agents/src/app/hooks/useRealtimeSession.ts`
  - `reference-implementations/openai-realtime-agents/src/app/components/BottomToolbar.tsx`

- Guardrails (optional parity)
  - `reference-implementations/openai-realtime-agents/src/app/agentConfigs/guardrails.ts`

---

## 13) Execution order checklist (lean, 2–3 weeks)

Week 1
- [ ] Add `src/app/types.ts`
- [ ] Add contexts and `Events.tsx`; wrap `src/app/page.tsx` with providers
- [ ] Add scenario registry + simple handoff; show handoff works

Week 2
- [ ] Add `/api/responses/route.ts`
- [ ] Implement `src/app/tools/supervisor.ts`; add to agent.tools
- [ ] Add codec selection (WebRTC only) and optional PTT UI

Week 3
- [ ] Optional guardrail parity via `createModerationGuardrail`
- [ ] UI polish for logs/transcripts; acceptance tests; docs

This plan preserves our strengths (MCP, camera, WebSocket PCM) and adopts the reference’s proven patterns with minimal, well-scoped changes.

---

## 14) Telephony (Twilio) Integration (dedicated section)

Purpose: enable outbound calls where an AI agent speaks with a callee over PSTN and reports results back to the browser session. This requires a server-side media stream bridge that creates its own OpenAI Realtime session per call (separate from the browser’s Realtime session), plus non-blocking tool orchestration and minimal storage for transcripts.

Authoritative reference to follow: `docs/twilo-official/outbound-calls-node-openai-realtime-api-voice.md` (verified example using Fastify + WebSocket, Twilio Voice, and OpenAI Realtime WS).

### 14.1 Service: Twilio Media-Stream Bridge

- Create a separate service (recommended): `services/twilio-bridge/`
  - `services/twilio-bridge/package.json` (Node 18+, dependencies: `fastify`, `@fastify/formbody`, `@fastify/websocket`, `ws`, `dotenv`, `twilio`)
  - `services/twilio-bridge/.env`: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `PHONE_NUMBER_FROM`, `DOMAIN`, `OPENAI_API_KEY`
  - `services/twilio-bridge/index.js`: implement the server from the Twilio doc:
    - HTTP root route to verify liveness
    - Outbound call function using `client.calls.create({ from, to, twiml })`
    - TwiML uses `<Connect><Stream url="wss://${DOMAIN}/media-stream"/></Connect>`
    - WS route `/media-stream` bridges audio between Twilio and OpenAI Realtime:
      - Opens `openAiWs = new WebSocket('wss://api.openai.com/v1/realtime?...')`
      - Sends `session.update` with PCMU input/output and `instructions` (inject context—see 14.3)
      - Proxies `response.output_audio.delta` → Twilio `media` frames, and Twilio `media` → OpenAI `input_audio_buffer.append`
      - Handles start/close events on both sockets

Local development:
- Run the bridge locally and expose via ngrok; set `.env DOMAIN` to your ngrok forwarding host (see `docs/twilo-official/outbound-calls-node-openai-realtime-api-voice.md`). Do not deploy the bridge to Vercel.

Notes:
- The bridge uses the server’s `OPENAI_API_KEY` (no ephemeral keys). This is by design and separate from the browser’s client secret flow.

### 14.2 Next API: start/poll call and store transcripts

Add two API routes to our Next app for tool consumption and UI polling:
- `src/app/api/calls/start/route.ts` (POST)
  - Body: `{ to: string, objective: string, questions?: string[], metadata?: object }`
  - Action: invokes the Twilio bridge (e.g., HTTP POST to a small endpoint you expose in the bridge, or directly via Twilio SDK from the Next route if you import the Twilio client here), returns `{ id: string, status: 'started' }` (id may be `call.sid`)
  - Persist `{ id, to, objective, questions, status: 'started', createdAt }` in a simple store (see below)

- `src/app/api/calls/[id]/route.ts` (GET)
  - Returns `{ id, status, transcript?: string, summary?: string, result?: object }`
  - Backed by an in-memory store for now; migrate to Redis/DB later

Lightweight storage (new):
- `src/lib/calls/types.ts`: define `CallRecord` shape
- `src/lib/calls/store.ts`: in-memory map with functions: `createCall`, `updateCall`, `getCall`

### 14.3 Tool contracts (non-blocking) and context handover

Add two tools in the browser agent:
- `webSearch` (if not already present): calls a server action/route, returns top results
- `makePhoneCall` (Twilio outbound):
  - Input: `{ to: string, objective: string, questions?: string[] }`
  - Behavior: POST to `/api/calls/start`; returns immediately with `{ id, status: 'started' }` using `backgroundResult` so the UI isn’t blocked
  - Context handover: Include `objective` and `questions` in the payload; the Twilio bridge injects them into the OpenAI Realtime session (bridge’s `session.update.instructions`) so the phone-side agent is briefed (e.g., "Ask if ABC is in stock and price; confirm store location")

UI polling:
- The browser polls `/api/calls/[id]` periodically and updates transcript/result in the Events/Transcript panes. On completion, synthesize a summary message to the user.

### 14.4 UI integration (optional panel)

- Add `src/app/components/CallsPanel.tsx` (optional): lists active/completed calls by `id`, status, last update, and summary; pulls from `/api/calls/[id]`. Alternatively, rely purely on `EventContext` + transcript breadcrumbs for progress.

### 14.5 Security and compliance notes

- Validate phone numbers server-side; apply rate limiting to `/api/calls/start`
- Capture consent logs and show a reminder about TCPA in UI (see Twilio doc’s warnings)
- Restrict bridge exposure (ngrok/VPC); authenticate internal endpoints if needed

### 14.6 Acceptance tests (telephony)

- Start a call to a test number; verify instructions injected (bridge logs `session.update`)
- Confirm audio proxying (Twilio `media` ↔ OpenAI `delta`) works; call ends cleanly
- Poll `/api/calls/[id]` until `status=completed`; verify transcript and summary appear in UI
- Multi‑call: trigger 3 calls sequentially; ensure the next starts after the previous completes; UI shows progressive results

### 14.7 Execution order (where this fits)

- Implement Section 1–4 (foundation: types, contexts, `/api/responses`, supervisor tool) first for observability and a defer path
- Implement Section 14 (Twilio bridge + tools + routes). This can be done in parallel, but wiring is easier after contexts exist
- Defer Sections 5–7 (multi-agent/codec/PTT/guardrails) unless needed immediately


