# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.
Last verified: 2025-09-24

## Core Commands

### Development
```bash
# Main Next.js app (Terminal 1)
npm run dev              # Start with Turbopack (fast refresh)
npm run build-check      # TypeScript type checking (tsc --noEmit)
npm run lint             # Next.js linting

# Twilio Bridge Service (Terminal 2) - Required for phone calls
cd services/twilio-bridge
npm run dev              # Start bridge with nodemon

# Public Tunnel (Terminal 3) - Required for Twilio callbacks
ngrok http 6060          # Creates public URL for bridge
```

### Production Build
```bash
npm run build            # Production build
npm run start            # Start production server
```

### Deployment Management (CLI)
```bash
# Uses tokens from .env.local if present:
vercel deploy --prod --token $VERCEL_TOKEN    # Deploy to Vercel
railway status                                 # Check Railway service (uses RAILWAY_TOKEN env)
```

## Architecture Overview

This is an AI voice agent system with two main components:

1. **Next.js Application** (Port 3000)
   - WebRTC voice chat using OpenAI Realtime API
   - Mobile-first ChatGPT-style UI
   - API routes for call management and search
   - Client-side audio handling with wavtools

2. **Twilio Bridge Service** (Port 6060)
   - Separate Node.js service (NOT deployed to Vercel)
   - Bridges Twilio phone calls to OpenAI Realtime API
   - WebSocket-based audio streaming
   - Context injection at session start (critical at contextBuilder.js)
   - Webhook callbacks to Next.js for status updates

### Communication Flow
```
User Browser <-> Next.js App <-> Twilio Bridge <-> Phone Network
                      |                 |
                      v                 v
                 OpenAI API        OpenAI API
                 (WebRTC)          (WebSocket)
```

## Critical Implementation Details

### Phone Call Context Injection
When initiating calls, the bridge service injects conversation context into the OpenAI session at `services/twilio-bridge/contextBuilder.js`. This includes:
- Previous conversation history from browser session
- Business information and user objectives
- Specific questions to ask
- Dynamic persona configuration

### Call Status Management
Calls progress through these states in `src/lib/calls/registry.ts`:
- `pending` -> `calling` -> `in-progress` -> `completed/failed/cancelled`
- Cancellation is a two-step process: flag setting then actual termination
- Call registry maintains in-memory state (no persistence)

### Authentication
- Twilio Bridge requires `X-Bridge-Secret` header for all API calls
- Shared secret between Next.js and bridge (`BRIDGE_SECRET` env var)
- No user authentication system currently implemented

### Environment Variables

Required in `.env.local`:
```env
OPENAI_API_KEY=sk-...              # OpenAI API key with Realtime access
BRIDGE_SECRET=...                   # Shared secret with Twilio bridge
TWILIO_BRIDGE_URL=https://...      # Bridge service public URL

# Optional
SEARCH_PROVIDER=tavily              # Enable web search
TAVILY_API_KEY=tvly-...            # Tavily API key for search
```

Bridge service requires additional Twilio credentials in `services/twilio-bridge/.env`.

## Key Patterns and Conventions

### API Routes
- All API routes use Next.js App Router (`src/app/api/`)
- Standard error response: `{ error: string, details?: any }`
- Rate limiting implemented in `src/lib/rateLimit.ts`

### Component Structure
- UI components in `src/app/components/`
- Shared UI primitives in `src/app/components/ui/`
- React contexts for event and transcript management

### WebRTC Audio Handling
- Client uses `wavtools` library for audio processing
- 24kHz PCM16 audio format for OpenAI compatibility
- Automatic voice activity detection (VAD) in OpenAI config

### Search Integration
- Tavily API for web search (when configured)
- Results injected as tool responses in conversation
- Handles business lookups with phone numbers

## Testing Approach

No automated tests currently exist. Manual testing workflow:
1. Start both services (Next.js and bridge)
2. Configure ngrok tunnel for bridge
3. Test WebRTC voice in browser
4. Test outbound calls with valid phone numbers
5. Verify webhook callbacks and transcript updates

## Common Issues and Solutions

### "Unauthorized" errors
- Verify `BRIDGE_SECRET` matches between services
- Check `X-Bridge-Secret` header in requests

### No audio in calls
- Ensure ngrok domain in bridge `.env` (without https://)
- Verify Twilio phone number has voice capability
- Check WebSocket connection in bridge logs

### TypeScript errors
- Run `npm run build-check` to identify type issues
- Common issue: Missing types for OpenAI Realtime API (uses any types)

### Call failures
- Phone numbers must be E.164 format (+1234567890)
- Trial Twilio accounts require verified numbers
- Check bridge service logs for OpenAI session errors

## Dependencies to Note

- `@openai/agents`: OpenAI's official Realtime API client
- `wavtools`: Audio processing for WebRTC
- `class-variance-authority`: UI component variants
- `zod`: Runtime type validation (not extensively used yet)

## Deployment Considerations

- Next.js app: Deploy to Vercel normally
- Bridge service: MUST deploy elsewhere (Railway, Render, Fly.io)
- Bridge requires WebSocket support and persistent connections
- Production needs proper SSL certificates (not ngrok)