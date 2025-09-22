# Phone Call Integration

## Overview

This library manages AI-powered outbound phone calls through the Twilio bridge service. The AI agent can call businesses, ask questions, and return conversation summaries.

## How It Works

```
Browser → makePhoneCall tool → /api/calls API → Twilio Bridge → Phone Call
                                     ↓
                           Call Registry (tracks status)
                                     ↓
                           Webhook (receives results)
```

## Components

### Types (`types.ts`)
- `CallContext`: Call configuration and context
- `CallRecord`: Call state tracking and results
- `CallSummary`: Simplified summary for UI display

### Call Registry (`registry.ts`)
- In-memory call storage and tracking
- Maps Twilio SIDs to internal call IDs
- Automatic cleanup after 24 hours
- CRUD operations and statistics

### Context Builder (`contextBuilder.ts`)
- `buildDynamicInstructions()`: Creates OpenAI session instructions
- `buildInitialGreeting()`: Generates opening message
- `generateCallSummary()`: Creates call summaries

## Call Flow

1. **Initiation**: User says "Call [business]" or "Call +1234567890"
2. **Context Building**: System builds instructions with conversation history
3. **API Call**: `/api/calls/start` creates call record and contacts bridge
4. **Bridge Handling**: Twilio bridge makes call and manages audio
5. **Status Updates**: Webhook receives status and transcript
6. **Summary**: Call summary presented to user

## Call Status Transitions

- `pending` → `calling` → `in_progress` → `completed`/`failed`/`no_answer`

## Usage

The system is integrated via the `makePhoneCall` tool in the Realtime agent:

```typescript
// Automatically called when user says "call..."
{
  phoneNumber: '+14155551234',
  businessName: 'Pizza Palace',
  userObjective: 'Ask about gluten-free options',
  specificQuestions: ['Do you have gluten-free pizza?'],
  conversationHistory: 'Previous chat context...'
}
```

## Environment Setup

Required in `.env.local`:

```env
BRIDGE_SECRET=your-strong-secret-here
TWILIO_BRIDGE_URL=https://your-bridge-domain.com
```

## API Endpoints

- `POST /api/calls/start` - Start new call
- `GET /api/calls/[id]` - Get call status
- `POST /api/calls/[id]/webhook` - Receive bridge updates
- `POST /api/calls/[id]/cancel` - Cancel active call

## Security

- E.164 phone number validation
- Bridge authentication via shared secret
- Rate limiting on call initiation
- Webhook signature verification

## Testing

```bash
npx tsx src/lib/calls/registry.test.ts
```