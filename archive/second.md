# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

### Development Commands
```bash
# Main Next.js application
npm run dev              # Start development server with Turbopack
npm run build            # Build production application
npm run start            # Start production server
npm run lint             # Run ESLint
npm run build-check      # TypeScript type checking (tsc --noEmit)

# Twilio Bridge Service (run in separate terminal)
cd services/twilio-bridge
npm install              # Install bridge dependencies
npm run dev              # Start bridge with auto-reload
npm start                # Start bridge in production mode

# Tunnel for local development
ngrok http 6060          # Expose bridge service publicly
```

### Required Development Setup
Both services must run simultaneously for full functionality:
1. **Terminal 1**: `npm run dev` (Next.js app on port 3000)
2. **Terminal 2**: `cd services/twilio-bridge && npm run dev` (Bridge on port 6060)
3. **Terminal 3**: `ngrok http 6060` (Public tunnel for Twilio webhooks)

## Architecture

### High-Level System Design
```
Browser (WebRTC) ↔ Next.js App ↔ Twilio Bridge ↔ OpenAI Realtime API
                       ↓
                  Tavily Search API
```

### Component Architecture
- **Next.js App**: Main application with WebRTC voice interface
- **Twilio Bridge**: Separate Node.js service handling phone calls
- **OpenAI Realtime API**: Powers voice conversations and tool execution
- **Search Integration**: Tavily API for web search capabilities

### Key Directories
- `src/app/` - Next.js 15 app with API routes and React components
- `src/app/tools/` - Realtime agent tools (phone calls, search, supervisor)
- `src/lib/calls/` - Phone call management, registry, and context building
- `src/lib/search/` - Web search integration and types
- `services/twilio-bridge/` - Standalone bridge service for Twilio integration

## Environment Configuration

### Main App (.env.local)
```env
OPENAI_API_KEY=sk-proj-...                    # OpenAI API key (required)
SUPERVISOR_MODEL=gpt-4.1                      # Model for supervisor tool
BRIDGE_SECRET=your-shared-secret              # Shared with bridge service
TWILIO_BRIDGE_URL=http://localhost:6060       # Bridge service URL
SEARCH_PROVIDER=tavily                        # Web search provider
TAVILY_API_KEY=tvly-...                      # Search API key
```

### Bridge Service (services/twilio-bridge/.env)
```env
TWILIO_ACCOUNT_SID=AC...                     # Twilio credentials
TWILIO_AUTH_TOKEN=...                        # Twilio auth token
PHONE_NUMBER_FROM=+1234567890                # Twilio phone number (E.164)
DOMAIN=your-subdomain.ngrok.app              # Public domain (no protocol)
OPENAI_API_KEY=sk-proj-...                  # OpenAI API key
BRIDGE_SECRET=your-shared-secret             # Must match main app
NEXT_APP_URL=http://localhost:3000           # Main app URL
PORT=6060                                    # Bridge service port
```

## Core Integrations

### OpenAI Realtime Agent
- **Primary Agent**: `Personal Assistant` in `src/app/page.tsx:45`
- **Tools**: Phone calls, web search, supervisor consultation, MCP integration
- **Voice Model**: `gpt-realtime` with `cedar` voice
- **Transport**: WebRTC for browser-based voice interaction

### Tool System
- **Phone Calls**: `makePhoneCall`, `checkCallStatus` - Routes through Twilio Bridge
- **Web Search**: `webSearch` - Integrates with Tavily API for business search
- **Supervisor**: `getNextResponseFromSupervisor` - Advanced planning and analysis
- **MCP Integration**: `hostedMcpTool` for `deepwiki` knowledge access

### Phone Call Flow
1. User requests call via voice → `makePhoneCall` tool
2. Next.js API calls Bridge `/start-call` endpoint
3. Bridge initiates Twilio call with context injection
4. OpenAI Realtime API handles conversation via WebSocket
5. Bridge sends transcript back to Next.js via webhook
6. Call results stored in registry for status tracking

## Technical Patterns

### Context Management
- **Call Context Builder**: `src/lib/calls/contextBuilder.ts` - Builds dynamic instructions and greetings
- **Call Registry**: `src/lib/calls/registry.ts` - Singleton pattern for call state management
- **Event Context**: `src/app/contexts/EventContext.tsx` - Global event logging system
- **Transcript Context**: `src/app/contexts/TranscriptContext.tsx` - Conversation history management

### API Route Structure
- `/api/calls/start` - Initiates outbound phone calls
- `/api/calls/[id]` - Get call status and details
- `/api/calls/[id]/cancel` - Cancel active calls
- `/api/calls/[id]/webhook` - Receive bridge service callbacks
- `/api/search` - Web search proxy endpoint
- `/api/responses` - OpenAI responses API proxy for supervisor

### Security & Authentication
- **Bridge Authentication**: Shared secret via `X-Bridge-Secret` header
- **Rate Limiting**: `src/lib/rateLimit.ts` - API protection
- **Environment Isolation**: Separate configs for main app vs bridge service

## Development Notes

### TypeScript Configuration
- **Target**: ES2017 with Next.js plugin
- **Path Mapping**: `@/*` → `./src/*`
- **Strict Mode**: Enabled with incremental builds
- **Excludes**: `node_modules`, `reference-implementation`

### Testing Approach
- Test files: `src/lib/calls/registry.test.ts`
- No specific test runner configured in main package.json
- Manual testing via voice interface and phone calls

### Dependencies of Note
- `@openai/agents` - Realtime agent framework
- `wavtools` - Audio processing for WebRTC
- `uuid` - Call ID generation
- `zod` - Runtime type validation for tool parameters
- Bridge service uses Fastify with WebSocket support

### Known Limitations
- **Bridge Deployment**: Cannot deploy to Vercel (needs WebSocket support)
- **Development Dependencies**: Requires ngrok for local Twilio webhooks
- **Phone Number Requirements**: Trial accounts need verified numbers
- **Environment Synchronization**: Bridge secret must match between services

## Production Considerations

### Bridge Service Deployment
Deploy bridge to platforms supporting WebSockets:
- Railway, Render, Fly.io, AWS EC2/ECS
- Never deploy to Vercel (WebSocket limitation)
- Use HTTPS/WSS in production
- Configure proper domain (not ngrok)

### Security Checklist
- Rotate `BRIDGE_SECRET` regularly
- Secure OpenAI API keys
- Implement phone number allowlists
- Add comprehensive error tracking
- Configure rate limiting for production load