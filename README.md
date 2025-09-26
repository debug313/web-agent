# Web Agent

AI-powered voice agent that makes phone calls and searches the web using OpenAI's Agents SDK and Realtime API.

## Features

- Voice Conversations: Chat with AI using WebRTC voice
- Outbound Phone Calls: AI agent calls businesses and contacts
- Web Search: Find businesses with addresses and phone numbers
- Call Transcripts: Full conversation history and summaries
- Mobile-First UI: ChatGPT-style interface that works on any device
- Usage Tracking: Authentication with usage limits and tracking
- MCP Integration: Knowledge tools via Model Context Protocol

## Architecture

```
Browser (WebRTC) <-> Next.js App <-> Twilio Bridge <-> OpenAI Realtime API
                        |                |
                        v                v
                   Tavily Search      OpenAI Agents SDK
                        |                |
                        v                v
                   Supabase Auth    MCP Tools (deepwiki)
```

## Quick Start

### 1. Clone and Install

```bash
git clone <repository-url>
cd web-agent
npm install
```

### 2. Configure Environment

Create `.env.local`:

```env
# OpenAI (required)
OPENAI_API_KEY=sk-...

# Supabase (required for authentication and usage tracking)
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key

# Twilio Bridge (required for phone calls)
BRIDGE_SECRET=your-strong-secret-here
TWILIO_BRIDGE_URL=https://your-bridge-domain.com

# Search (optional - enables web search)
SEARCH_PROVIDER=tavily
TAVILY_API_KEY=tvly-...

# Supervisor Model (optional)
SUPERVISOR_MODEL=gpt-4.1
```

### 3. Set Up Twilio Bridge

The bridge service handles phone calls:

```bash
cd services/twilio-bridge
npm install
cp .env.example .env  # Configure Twilio credentials
npm start
```

See `services/twilio-bridge/README.md` for detailed setup.

### 4. Run the App

```bash
npm run dev
```

Your app will be available at your Vercel URL. Click "Connect" to start talking.

## Usage

- Voice Chat: Click "Connect" and speak naturally
- Make Calls: Say "Call [business]" or "Call +1234567890"
- Web Search: Say "Find pizza places near me"
- Ask Questions: Say "What is [topic]" to use MCP knowledge tools
- Complex Planning: Say "Help me plan..." to use supervisor tool
- Authentication: Enter email for magic link authentication to get extended usage
- Usage Tracking: Monitor your voice time usage in the bottom-left display

## Project Structure

- `src/app/` - Next.js app with API routes and components
- `src/app/tools/` - Realtime agent tools (webSearch, phoneCall, supervisor)
- `src/lib/calls/` - Phone call management and registry
- `src/lib/search/` - Web search integration
- `src/lib/supabase.ts` - Authentication and usage tracking
- `src/contexts/` - React contexts for events and transcripts
- `services/twilio-bridge/` - Separate Node.js service for Twilio

## Development

Both the Next.js app and Twilio bridge must run simultaneously:

```bash
# Terminal 1: Main app
npm run dev

# Terminal 2: Bridge service
cd services/twilio-bridge && npm run dev

# Terminal 3: Public tunnel (ngrok)
ngrok http 6060
```

Update `TWILIO_BRIDGE_URL` with your ngrok domain.

## Deployment

- Main App: Deployed on Vercel at https://web-agent-one.vercel.app/
- Twilio Bridge: Deployed on Railway (WebSocket support required)
- Database: Supabase for authentication and usage tracking

See `CLAUDE.md` for deployment management commands.

## License

MIT