# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a Next.js 15.4.7 application implementing an OpenAI Realtime API voice agent with WebRTC and WebSocket transports. The project is actively being upgraded to match reference implementation patterns while preserving unique features like MCP (Model Context Protocol) tool integration and camera capture.

## Essential Commands

```bash
# Development
npm run dev              # Start dev server with Turbopack on http://localhost:3000
npm run build            # Production build
npm run build-check      # TypeScript validation without emit
npm run lint            # Run Next.js linter

# Environment Setup
# Add OPENAI_API_KEY to .env.local before running
```

### Code Styling and Communication Preferences
- **IMPORTANT** ONLY USE PLAIN ASCII text in all code, comments, and communication
- **IMPORTANT** NEVER use emojis or special symbols (check marks, X's, etc) in any code, comments, or communication with the user

### Software Engineering Best Practices
- SOLID

## Architecture & Key Design Patterns

### Transport Architecture
The app supports two distinct transport methods:
- **WebRTC** (`src/app/page.tsx`): Primary method using `OpenAIRealtimeWebRTC` with native browser audio
- **WebSocket** (`src/app/websocket/page.tsx`): Alternative using PCM audio at 24kHz via `wavtools`

### MCP Tool Integration
The app uses MCP servers for external tools, configured during ephemeral token creation:
- Token generation: `src/app/server/token.action.tsx`
- Pre-configured MCP servers: `deepwiki` and `dnd`
- Tools require user approval (`require_approval: 'always'`)

### Agent Tool Pattern
Tools follow a specific pattern using `@openai/agents` SDK:
```typescript
const toolName = tool({
  name: 'name',
  description: 'description',
  parameters: z.object({ ... }), // Zod schema
  execute: async (params, details) => {
    // Can use backgroundResult() for non-blocking execution
    // Access history via details?.context?.history
  }
});
```

### Integration Upgrade Strategy
The project follows `INTEGRATION_UPGRADE_PLAN.md` for systematic upgrades:
1. **Phase 1**: Add types, contexts (EventContext, TranscriptContext), basic supervisor
2. **Phase 2**: Multi-agent scenarios, `/api/responses` proxy for supervisor
3. **Phase 3**: Codec selection, PTT controls (deferred)
4. **Phase 4**: Twilio telephony integration (future)

### Critical Implementation Notes

#### Preserve These Patterns
- MCP token flow in `token.action.tsx` - do NOT modify
- WebSocket page uses fixed 24kHz PCM - do NOT apply codec changes
- Camera capture integration remains unchanged
- Server actions use `'use server'` directive

#### When Adding Features
- New contexts go in `src/app/contexts/`
- New tools go in `src/app/tools/` or inline in page components
- API routes go in `src/app/api/[route]/route.ts`
- Reference implementations in `reference-implementation/` are for guidance only - copy patterns, not code wholesale

#### Supervisor Pattern
The supervisor tool pattern (to be implemented):
- Calls `/api/responses` proxy endpoint
- Iterates function calls until final response
- Returns text for realtime agent to read verbatim
- Model should be `gpt-4o-mini` or `gpt-4` for supervisor

### Component Structure

The main UI component (`src/components/App.tsx`) handles:
- Connection status display
- Mute/unmute controls
- History/transcript display
- Events panel (right side)
- MCP tools list
- Camera capture integration

### Known CSS Issues Fixed
- User transcript text: Changed `text-stone--900` to `text-stone-900` in `TextMessage.tsx`
- Events panel JSON: Added `[&_pre]:text-gray-900` for proper contrast

## Reference Implementation Notes

Reference code is in `reference-implementation/openai-realtime-agents/`:
- Use as pattern guide, not direct copy source
- Key patterns: EventContext, TranscriptContext, supervisor tools
- Reference uses different SDK patterns - adapt carefully

## Development Workflow

1. Keep dev server running during changes - Hot reload works well
2. Test changes incrementally - One feature at a time
3. Check browser console for WebRTC/WebSocket errors
4. Events panel shows all transport events for debugging

## Environment Variables

Required in `.env.local`:
```
OPENAI_API_KEY=sk-...
```

Optional for future features:
```
TWILIO_ACCOUNT_SID=...
TWILIO_AUTH_TOKEN=...
```

## Current Status

- Basic voice agent working (WebRTC and WebSocket)
- MCP tools integrated (deepwiki, dnd)
- Camera capture functional
- Basic guardrails implemented
- Integration upgrade in progress (Phase 1)
- Supervisor pattern pending
- Multi-agent scenarios pending
- Twilio telephony future