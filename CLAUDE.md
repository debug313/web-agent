# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.
Last verified: 2025-09-25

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

1. Next.js Application (Port 3000)
   - WebRTC voice chat using OpenAI Agents SDK (@openai/agents)
   - RealtimeAgent and RealtimeSession for voice interactions
   - Supabase authentication with magic link sign-in
   - Usage tracking system (30s anonymous, 60s authenticated)
   - MCP tools integration (deepwiki hosted tool)
   - Custom tools: webSearch, phoneCall, supervisor
   - Mobile-first ChatGPT-style UI
   - API routes for call management and search
   - Client-side audio handling with wavtools

2. Twilio Bridge Service (Port 6060)
   - Separate Fastify Node.js service (NOT deployed to Vercel)
   - Bridges Twilio phone calls to OpenAI Realtime API
   - WebSocket-based audio streaming
   - Context injection at session start
   - Webhook callbacks to Next.js for status updates

### Communication Flow
```
User Browser <-> Next.js App <-> Twilio Bridge <-> Phone Network
     |               |               |
     v               v               v
WebRTC Audio   OpenAI Agents SDK  OpenAI Realtime API
     |               |               |
     v               v               v
RealtimeSession  MCP Tools       WebSocket Audio
     |               |               |
     v               v               v
  Usage Tracking  Supervisor Tool  Context Injection
     |               |
     v               v
Supabase Auth    Tavily Search
```

## Critical Implementation Details

### OpenAI Agents SDK Integration
The application uses OpenAI's official Agents SDK for Realtime interactions:
- RealtimeAgent defines the main assistant with tools and instructions
- RealtimeSession manages WebRTC connections and audio streaming
- Tool integration through @openai/agents/realtime imports
- MCP tools via hostedMcpTool() for deepwiki knowledge queries
- Custom tools: webSearch, makePhoneCall, checkCallStatus, getNextResponseFromSupervisor

### Usage Tracking System
Implemented usage limits with Supabase integration:
- Anonymous users: 30 seconds (for MVP testing)
- Authenticated users: 60 seconds total usage
- Real-time tracking during active sessions
- Automatic disconnection when limits reached
- Usage transfer from localStorage to Supabase on authentication
- Live usage display in bottom-left corner

### Supabase Authentication
Magic link authentication system:
- Email-based sign-in with OTP (no password required)
- Session persistence across browser sessions
- User usage records in user_usage table
- Automatic account creation on first sign-in
- Seamless integration with usage tracking system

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
- Supabase authentication with magic link sign-in
- Usage tracking with different limits for anonymous vs authenticated users
- User session persistence in localStorage and Supabase

### Environment Variables

Required in `.env.local`:
```env
OPENAI_API_KEY=sk-...                    # OpenAI API key with Realtime access
NEXT_PUBLIC_SUPABASE_URL=https://...     # Supabase project URL
NEXT_PUBLIC_SUPABASE_ANON_KEY=...        # Supabase anonymous key
BRIDGE_SECRET=...                        # Shared secret with Twilio bridge
TWILIO_BRIDGE_URL=https://...           # Bridge service public URL

# Optional
SUPERVISOR_MODEL=gpt-4.1                # Model for supervisor tool
SEARCH_PROVIDER=tavily                   # Enable web search
TAVILY_API_KEY=tvly-...                 # Tavily API key for search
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
- Tools in `src/app/tools/` (webSearch, phoneCall, supervisor)
- Supabase client and types in `src/lib/supabase.ts`
- Usage tracking integrated into main page component

### WebRTC Audio Handling
- Client uses wavtools library for audio processing
- 24kHz PCM16 audio format for OpenAI compatibility
- RealtimeSession from OpenAI Agents SDK handles WebRTC connection
- Automatic voice activity detection (VAD) in OpenAI config
- Image capture integration for visual context
- Session cleanup on component unmount to prevent memory leaks

### Search Integration
- Tavily API for web search (when configured)
- Results injected as tool responses in conversation
- Handles business lookups with phone numbers
- MCP deepwiki tool for knowledge queries
- Supervisor tool for complex analysis and planning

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
- Verify Twilio phone number has voice capability
- Check WebSocket connection in bridge logs

### TypeScript errors
- Run `npm run build-check` to identify type issues
- OpenAI Agents SDK provides proper TypeScript types
- Some MCP tool integrations may require any types

### Call failures
- Phone numbers must be E.164 format (+1234567890)
- Trial Twilio accounts require verified numbers
- Check bridge service logs for OpenAI session errors

### Usage limit issues
- Check Supabase connection if authenticated users see incorrect limits
- Verify NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY
- Anonymous users fall back to localStorage tracking

### Authentication issues
- Magic link redirects require proper Supabase Site URL configuration
- Set Site URL to https://web-agent-one.vercel.app/ in Supabase Dashboard
- Redirect URLs should include /auth/callback for proper OAuth flow

## Dependencies to Note

- `@openai/agents`: OpenAI's official Agents SDK with Realtime API support
- `@supabase/supabase-js`: Authentication and database client
- `wavtools`: Audio processing for WebRTC
- `class-variance-authority`: UI component variants
- `zod`: Runtime type validation for tool parameters
- `fastify`: Web server for Twilio bridge service
- `next`: Next.js 15 with App Router and Turbopack

## Deployment Considerations

- Next.js app: Deploy to Vercel (currently at https://web-agent-one.vercel.app/)
- Bridge service: Deploy to Railway (WebSocket support required)
- Supabase: Configure Site URL and Redirect URLs to match Vercel domain
- Bridge requires WebSocket support and persistent connections
- Production needs proper SSL certificates (not ngrok)
- Environment variables must be configured in both Vercel and Railway