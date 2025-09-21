# Twilio Phone Call Integration - Phase 1 Complete

## Overview

This directory contains the foundation components for Twilio outbound calling integration, implementing Phase 1 of the updated plan.

## Components Implemented

### 1. Type Definitions (`types.ts`)
- `CallContext`: Stores call configuration and context
- `CallRecord`: Tracks call state and results
- `CallSummary`: Simplified summary for passing between sessions

### 2. Call Registry (`registry.ts`)
- In-memory storage using Map (MVP approach)
- Supports CRUD operations for call records
- Maps Twilio SIDs to internal IDs
- Automatic cleanup of old records (24-hour retention)
- Statistics tracking

### 3. Context Builder (`contextBuilder.ts`)
- `buildDynamicInstructions()`: Creates OpenAI session instructions
- `buildInitialGreeting()`: Generates the opening message
- `generateCallSummary()`: Creates call summaries (MVP version)

### 4. Environment Configuration (`.env.local`)
- Added `BRIDGE_SECRET` for authentication
- Added `TWILIO_BRIDGE_URL` for bridge service location
- Removed direct Twilio credentials (they go in bridge service)

## Architecture

```
RealtimeAgent (Browser)
    ↓
makePhoneCall tool (Phase 3)
    ↓
/api/calls/start (Phase 2)
    ↓
CallRegistry (Phase 1) <- You are here
    ↓
Twilio Bridge (Phase 4)
```

## Usage (Future Phases)

```typescript
import { callRegistry, buildDynamicInstructions } from '@/lib/calls';

// Create a new call
const callId = callRegistry.create({
  phoneNumber: '+14155551234',
  userObjective: 'Get restaurant hours',
  specificQuestions: ['What time do you open?'],
  conversationHistory: 'Previous chat context...'
});

// Build instructions for OpenAI
const instructions = buildDynamicInstructions(context);

// Update call status
callRegistry.update(callId, { status: 'calling' });

// Get call results
const call = callRegistry.get(callId);
```

## Next Steps

### Phase 2: API Routes
- [ ] `/api/calls/start/route.ts` - Initiate calls
- [ ] `/api/calls/[id]/route.ts` - Poll status
- [ ] `/api/calls/[id]/webhook/route.ts` - Receive updates

### Phase 3: Phone Call Tools
- [ ] `makePhoneCall` tool for RealtimeAgent
- [ ] `checkCallStatus` tool for polling

### Phase 4: Twilio Bridge Service
- [ ] Separate Node.js service
- [ ] WebSocket handling
- [ ] Audio proxying between Twilio and OpenAI

## Testing

Run the simple test:
```bash
npx tsx src/lib/calls/registry.test.ts
```

## Security Notes

1. **BRIDGE_SECRET**: Must be strong and shared between Next.js and bridge
2. **Phone Validation**: E.164 format enforced
3. **Rate Limiting**: Will be added in Phase 2
4. **Authorization**: isNumberAllowed() commented for development

## SOLID Principles Applied

- **Single Responsibility**: Each module has one clear purpose
- **Open/Closed**: CallContext extensible via optional fields
- **Liskov Substitution**: Registry can be swapped for Redis later
- **Interface Segregation**: Separate types for different concerns
- **Dependency Inversion**: Components depend on interfaces, not implementations