# Web Agent

AI-powered voice agent that makes phone calls and searches the web using OpenAI's Realtime API.

## Features

- **Voice Conversations**: Chat with AI using WebRTC voice
- **Outbound Phone Calls**: AI agent calls businesses and contacts
- **Web Search**: Find businesses with addresses and phone numbers
- **Call Transcripts**: Full conversation history and summaries
- **Mobile-First UI**: ChatGPT-style interface that works on any device

## Architecture

```
Browser (WebRTC) ↔ Next.js App ↔ Twilio Bridge ↔ OpenAI Realtime API
                       ↓
                  Tavily Search API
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

# Twilio Bridge (required for phone calls)
BRIDGE_SECRET=your-strong-secret-here
TWILIO_BRIDGE_URL=https://your-bridge-domain.com

# Search (optional - enables web search)
SEARCH_PROVIDER=tavily
TAVILY_API_KEY=tvly-...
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

Open http://localhost:3000 and click "Connect" to start talking.

## Usage

- **Voice Chat**: Click "Connect" and speak naturally
- **Make Calls**: Say "Call [business]" or "Call +1234567890"
- **Web Search**: Say "Find pizza places near me"
- **Check Status**: Call status updates appear automatically

## Project Structure

- `src/app/` - Next.js app with API routes and components
- `src/lib/calls/` - Phone call management and registry
- `src/lib/search/` - Web search integration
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

- **Main App**: Deployed on Vercel
- **Twilio Bridge**: Deployed on Railway (WebSocket support required)

See `CLAUDE.md` for deployment management commands.

## License

MIT