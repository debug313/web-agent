# Call Status Webhook Issue - Resolution

## Issue Description

Phone calls initiated via the Twilio bridge complete successfully, but the Next.js application continues showing "calling" status indefinitely. The call registry never receives completion updates.

## Root Cause

The Twilio bridge service (Railway) was missing critical environment variables needed to send webhook callbacks to the Next.js application (Vercel).

When a call completes, the bridge attempts to POST call results to:
```
${NEXT_APP_URL}/api/calls/${callId}/webhook
```

Without `NEXT_APP_URL` configured, the webhook request either fails or goes to the wrong destination.

## Architecture Overview

```
Twilio Call Completes
    |
    v
Bridge Service (Railway)
    |
    v
POST /api/calls/${callId}/webhook
    |
    v
Next.js API Route (Vercel)
    |
    v
Call Registry Update
    |
    v
UI Shows "completed"
```

## Solution

Set the following environment variables in Railway dashboard for the `web-agent` service:

```bash
NEXT_APP_URL=https://web-agent-one.vercel.app
BRIDGE_SECRET=BRIDGE_SECRET_REDACTED
```

After setting these variables, redeploy the Railway service for changes to take effect.

## Code References

### Webhook Sender (Twilio Bridge)
Location: `services/twilio-bridge/index.js:572-602`

The bridge sends completion data to Next.js after processing the call transcript:

```javascript
async function sendTranscriptToNext(callId, transcript, tokenUsage = null) {
  const payload = {
    status: 'completed',
    transcript: JSON.stringify(transcript),
    conversation: conversation,
    summary: summary,
    tokenUsage: tokenUsage
  };

  const response = await fetch(`${NEXT_APP_URL}/api/calls/${callId}/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Bridge-Secret': BRIDGE_SECRET
    },
    body: JSON.stringify(payload)
  });
}
```

### Webhook Receiver (Next.js)
Location: `src/app/api/calls/[id]/webhook/route.ts`

The Next.js endpoint receives webhook callbacks and updates the in-memory call registry:

```typescript
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // Verify bridge secret
  const bridgeSecret = request.headers.get('x-bridge-secret');
  if (bridgeSecret !== process.env.BRIDGE_SECRET) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  // Update call registry
  const updates = {
    status: payload.status,
    transcript: payload.transcript,
    // ... other fields
  };

  callRegistry.update(id, updates);
}
```

### Call Registry
Location: `src/lib/calls/registry.ts`

In-memory registry that tracks active call state. Must receive webhook updates to reflect completion:

```typescript
class CallRegistry {
  update(callId: string, updates: Partial<CallRecord>): boolean {
    const call = this.calls.get(callId);
    if (!call) return false;

    Object.assign(call, updates);
    if (updates.status === 'completed' || updates.status === 'failed') {
      call.endTime = Date.now();
    }
    return true;
  }
}
```

## Environment Variable Comparison

### Local .env Files (Not Used by Railway)
Files: `.env.local`, `services/twilio-bridge/.env`

These files are for local development only. Railway deployments do NOT read these files.

### Railway Environment Variables (Production)
Set via Railway Dashboard > Project > Variables

These variables are injected at runtime into the deployed container. This is the ONLY way to configure the production bridge service.

## Verification Steps

After applying the fix:

1. Make a test phone call through the application
2. Complete the call (hang up after conversation)
3. Check Railway logs for webhook activity:
   - Should see: "Sending transcript to Next.js for callId: call_xxx"
   - Should see: "Webhook sent successfully" (or error details if it fails)
4. Check Next.js application - call status should update to "completed"
5. View call transcript/summary in UI

## Related Issues

- Missing environment variables is a common "works locally, fails in production" bug
- Railway CLI access requires local service link (`railway link`) which wasn't configured
- Railway dashboard provides direct access to logs and variables without CLI setup

## Date Resolved

2025-01-30

## Contributors

Michael Woodle, Claude Code