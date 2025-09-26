# Twilio Bridge Service

This service bridges Twilio phone calls to OpenAI's Realtime API, enabling AI-powered phone conversations.

## Architecture

```
Phone Call -> Twilio -> WebSocket -> Bridge Service -> OpenAI Realtime API
                                          |
                                          v
                                    Context Injection
                                    Audio Bridging
                                    Transcript Collection
```

## Setup

### 1. Install Dependencies

```bash
npm install
```

### 2. Configure Environment Variables

Create a `.env` file with the following variables:

```env
# Twilio Configuration
TWILIO_ACCOUNT_SID=your_account_sid
TWILIO_AUTH_TOKEN=your_auth_token
PHONE_NUMBER_FROM=+1234567890

# Domain Configuration (Railway provides this)
DOMAIN=your-railway-domain.up.railway.app
# PORT is automatically set by Railway, no need to configure

# OpenAI Configuration
OPENAI_API_KEY=sk-your-openai-key

# Security
BRIDGE_SECRET=your-strong-secret-here

# Integration
NEXT_APP_URL=https://your-app.vercel.app

# Development (optional)
DEBUG=true
```

**Required variables:**
- `TWILIO_ACCOUNT_SID` - Your Twilio account SID
- `TWILIO_AUTH_TOKEN` - Your Twilio auth token
- `PHONE_NUMBER_FROM` - Your Twilio phone number (E.164 format)
- `DOMAIN` - Your public domain (for ngrok: subdomain.ngrok.app)
- `OPENAI_API_KEY` - Your OpenAI API key with Realtime access
- `BRIDGE_SECRET` - Shared secret with Next.js app
- `NEXT_APP_URL` - URL of your Next.js application

**Railway-managed variables:**
- `PORT` - Automatically set by Railway, do not override
- `DEBUG` - Enable verbose logging (default: false)

### 3. Railway Deployment Configuration

The bridge service is deployed on Railway:

1. Railway automatically provides the PORT environment variable
2. Configure your Railway domain in the service settings
3. Set the DOMAIN environment variable to your Railway URL (without https://)
4. All other environment variables should be configured in Railway's dashboard

### 4. Deployment

The service is automatically deployed via Railway:

1. **Push to GitHub** - Commit changes to the repository
2. **Railway auto-deploys** - Railway detects changes and redeploys
3. **Verify deployment** - Check Railway dashboard for deployment status

The service runs `npm start` automatically in production.

## How It Works

### 1. Call Initiation
- Next.js app calls `/start-call` with context and phone number
- Bridge validates authentication via `X-Bridge-Secret` header
- Twilio initiates outbound call with WebSocket media stream

### 2. Context Injection
- When call connects, bridge creates OpenAI Realtime session
- Injects conversation history and objectives into session instructions
- This happens at the critical "line 257" (session.update)

### 3. Audio Bridging
- Receives audio from phone via Twilio WebSocket
- Forwards to OpenAI as `input_audio_buffer.append`
- Receives OpenAI responses as `response.output_audio.delta`
- Sends back to phone via Twilio media events

### 4. Transcript Collection
- Captures all conversation items during call
- User input transcription is enabled in OpenAI session config
- On call end, sends transcript to Next.js via webhook
- Next.js updates call status and stores results

### 5. Webhook Payload
When a call ends, the bridge sends this payload to Next.js:

```json
{
  "callId": "call_123",
  "status": "completed",
  "transcript": "[JSON string of raw conversation items]",
  "conversation": [
    {
      "type": "user_transcript",
      "timestamp": "2023-...",
      "speaker": "user",
      "text": "Hello, I'd like to order pizza"
    },
    {
      "type": "assistant_transcript",
      "timestamp": "2023-...",
      "speaker": "assistant",
      "text": "Hello! What type of pizza would you like?"
    }
  ],
  "summary": "User called to order pizza. Restaurant took order for large pepperoni."
}

## API Endpoints

### POST /start-call
Initiates an outbound call.

**Headers:**
- `X-Bridge-Secret`: Authentication secret

**Body:**
```json
{
  "callId": "call_123",
  "to": "+14155551234",
  "context": {
    "phoneNumber": "+14155551234",
    "businessName": "Pizza Place",
    "userObjective": "Check if they have gluten-free options",
    "specificQuestions": ["Do you have gluten-free pizza?"],
    "conversationHistory": "user: Find pizza places...",
    "persona": { "style": "professional" }
  }
}
```

### POST /cancel-call
Cancels an active call.

**Headers:**
- `X-Bridge-Secret`: Authentication secret

**Body:**
```json
{
  "callId": "call_123"
}
```

### WebSocket /media-stream
Handles real-time audio streaming. Used internally by Twilio.

## Security

- All endpoints require `X-Bridge-Secret` authentication
- Secrets should never be committed to version control
- Use strong, random secrets in production
- Keep OpenAI API key secure and rotate regularly

## Troubleshooting

### "Unauthorized" errors
- Check that `BRIDGE_SECRET` matches between Next.js and bridge
- Verify headers are being sent correctly

### No audio
- Ensure `DOMAIN` is set correctly (no https://)
- Check ngrok is running and forwarding to correct port
- Verify Twilio phone number has Voice capability

### Call fails immediately
- Check phone number format (must be E.164: +1234567890)
- Verify Twilio credentials are correct
- Check if number is verified in Twilio (for trial accounts)

## Production Deployment

### DO NOT deploy to Vercel
This service requires WebSocket support and persistent connections.

### Currently deployed on Railway
Railway provides excellent WebSocket support for the bridge service.

Alternative platforms:
- Render
- Fly.io
- AWS EC2/ECS
- Any VPS with Node.js support

### Production Checklist
- [ ] Use HTTPS/WSS in production
- [ ] Set strong BRIDGE_SECRET
- [ ] Configure proper domain (not ngrok)
- [ ] Set up monitoring and logging
- [ ] Implement rate limiting
- [ ] Add health checks
- [ ] Set up error alerting

## Production Environment

The bridge service runs in production on Railway with:
- Automatic SSL/TLS termination
- WebSocket support for real-time audio
- Environment variables managed through Railway dashboard
- Automatic restarts on failure
- Structured logging (JSON format)
- Rate limiting implemented
- Secure authentication via BRIDGE_SECRET

## License

[Your License]