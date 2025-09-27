# Usage Tracking Recommendations for MVP
Date: September 27, 2025
Author: Claude Code Assistant

## Executive Summary
Current implementation uses simple time-based tracking (30s anonymous, 60s authenticated). For accurate billing based on actual API usage, we need to implement token-based tracking leveraging OpenAI's built-in usage metrics. This report provides implementation recommendations for tracking usage across three distinct services: WebRTC Realtime Agent, Twilio phone calls, and Twilio's Realtime Agent.

## Current State Analysis

### What We Have Now
- **Time-based tracking**: Simple seconds counter stored in localStorage (anonymous) and Supabase (authenticated)
- **WebRTC connection**: Main agent using OpenAI Agents SDK with RealtimeSession
- **Twilio bridge**: WebSocket connection to OpenAI Realtime API for phone calls
- **No token tracking**: Currently no implementation of actual API usage metrics

### Why Change Is Needed
- OpenAI charges per token for audio/text, not connection time
- Silence periods aren't charged, making time-based limits inaccurate
- Different usage patterns between voice chat and phone calls
- Need visibility into actual costs per user

## OpenAI Realtime API Usage Tracking

### Available Metrics from `response.done` Event
```javascript
{
  type: "response.done",
  response: {
    usage: {
      total_tokens: 1234,
      input_tokens: 456,
      output_tokens: 778,
      input_tokens_details: {
        text_tokens: 123,
        audio_tokens: 333,
        cached_tokens: 50
      },
      output_tokens_details: {
        text_tokens: 278,
        audio_tokens: 500
      }
    }
  }
}
```

### Pricing Structure (as of 2025)
- **Text Input**: $5 per 1M tokens ($2.50 cached)
- **Text Output**: $20 per 1M tokens
- **Audio Input**: $100 per 1M tokens ($20 cached) (~$0.06/min)
- **Audio Output**: $200 per 1M tokens (~$0.24/min)

## Implementation Recommendations

### 1. WebRTC Realtime Agent (Browser)

**Current Gap**: OpenAI Agents SDK has built-in usage tracking but we're not capturing it.

**Implementation Steps**:
```typescript
// In src/app/page.tsx, add usage tracking
session.current = new RealtimeSession(agent, {
  // existing config
});

// Add usage tracking listener
session.current.on('usage_update', (usage) => {
  // Track cumulative usage
  const usageData = {
    input_tokens: usage.inputTokens,
    output_tokens: usage.outputTokens,
    input_details: usage.inputTokensDetails,
    output_details: usage.outputTokensDetails,
    timestamp: new Date().toISOString()
  };

  // Save periodically to database
  saveUsageToDatabase(usageData);
});

// Access current usage anytime
const currentUsage = session.current.usage;
```

**Security Consideration**: Since WebRTC runs client-side, implement server-side verification:
- Store ephemeral token -> user mapping server-side
- Validate usage updates with checksum or signature
- Consider rate limiting usage updates

### 2. Twilio Phone Calls (WebSocket)

**Current Gap**: No usage tracking in Twilio bridge service.

**Implementation Steps**:
```javascript
// In services/twilio-bridge/index.js
// Track OpenAI usage from response.done events

ws.on('message', (data) => {
  const response = JSON.parse(data);

  if (response.type === 'response.done' && response.response?.usage) {
    const usage = response.response.usage;

    // Store usage for this call
    const callUsage = {
      call_id: connectionCallId,
      input_tokens: usage.input_tokens,
      output_tokens: usage.output_tokens,
      text_tokens: usage.input_tokens_details?.text_tokens || 0,
      audio_tokens: usage.input_tokens_details?.audio_tokens || 0,
      timestamp: new Date().toISOString()
    };

    // Send to Next.js API along with transcript
    // Include in webhook payload
  }
});
```

### 3. Database Schema Updates

**Add usage_tracking table**:
```sql
CREATE TABLE usage_tracking (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id),
  session_id TEXT NOT NULL,
  service_type TEXT NOT NULL, -- 'webrtc_agent', 'twilio_call', 'twilio_realtime'
  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  text_input_tokens INTEGER DEFAULT 0,
  text_output_tokens INTEGER DEFAULT 0,
  audio_input_tokens INTEGER DEFAULT 0,
  audio_output_tokens INTEGER DEFAULT 0,
  cached_tokens INTEGER DEFAULT 0,
  estimated_cost DECIMAL(10, 6), -- Calculated cost in USD
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  metadata JSONB -- Additional tracking data
);

-- Index for efficient queries
CREATE INDEX idx_usage_tracking_user_created ON usage_tracking(user_id, created_at);
CREATE INDEX idx_usage_tracking_session ON usage_tracking(session_id);
```

**Update user_usage table**:
```sql
ALTER TABLE user_usage ADD COLUMN IF NOT EXISTS total_tokens_used INTEGER DEFAULT 0;
ALTER TABLE user_usage ADD COLUMN IF NOT EXISTS total_cost_usd DECIMAL(10, 4) DEFAULT 0.00;
ALTER TABLE user_usage ADD COLUMN IF NOT EXISTS tokens_granted INTEGER DEFAULT 100000; -- Instead of seconds
```

### 4. MVP Implementation Priority

**Phase 1 (Immediate)**:
1. Track token usage from WebRTC RealtimeSession
2. Store aggregated usage per session
3. Display token usage instead of time in UI
4. Set token-based limits (e.g., 10K tokens free, 100K tokens basic, 500K tokens pro)

**Phase 2 (Next Sprint)**:
1. Add Twilio call usage tracking
2. Implement cost calculation based on token types
3. Add usage analytics dashboard
4. Implement usage alerts/warnings

**Phase 3 (Future)**:
1. Real-time usage display during sessions
2. Detailed breakdown by service type
3. Usage prediction based on patterns
4. Automated tier recommendations

### 5. WebRTC vs WebSocket Usage Tracking

| Aspect | WebRTC (Client) | WebSocket (Server) |
|--------|-----------------|-------------------|
| **Usage Capture** | Via SDK events client-side | Direct from API responses |
| **Security** | Requires validation | Fully server-controlled |
| **Latency** | ~50-150ms | ~200-500ms |
| **Implementation** | session.usage property | Parse response.done events |
| **Trust Level** | Low (client-reported) | High (server-captured) |
| **Best For** | Browser voice chat | Server-side integrations |

### 6. Simple MVP Code Changes

**Update src/app/page.tsx**:
```typescript
// Replace time-based tracking with token tracking
useEffect(() => {
  if (!session.current) return;

  const handleUsageUpdate = (usage: Usage) => {
    const totalTokens = usage.inputTokens + usage.outputTokens;

    // Update local state
    setTokensUsed(prev => prev + totalTokens);

    // Save to database every 1000 tokens
    if (totalTokens % 1000 === 0) {
      saveTokenUsage(totalTokens);
    }
  };

  session.current.on('usage_update', handleUsageUpdate);

  return () => {
    session.current.off('usage_update', handleUsageUpdate);
  };
}, [session.current]);
```

**Add API endpoint src/app/api/usage/track/route.ts**:
```typescript
export async function POST(req: NextRequest) {
  const { tokens, sessionId, serviceType } = await req.json();

  // Validate and store usage
  const { data, error } = await supabase
    .from('usage_tracking')
    .insert({
      user_id: userId,
      session_id: sessionId,
      service_type: serviceType,
      input_tokens: tokens.input,
      output_tokens: tokens.output,
      estimated_cost: calculateCost(tokens)
    });

  // Update user's total usage
  await supabase
    .from('user_usage')
    .update({
      total_tokens_used: supabase.raw('total_tokens_used + ?', [tokens.total])
    })
    .eq('user_id', userId);
}
```

## Cost Estimation Formula

```typescript
function calculateCost(usage: TokenUsage): number {
  const costs = {
    text_input: 5 / 1_000_000,     // $5 per 1M
    text_output: 20 / 1_000_000,   // $20 per 1M
    audio_input: 100 / 1_000_000,  // $100 per 1M
    audio_output: 200 / 1_000_000, // $200 per 1M
    cached_input: 2.5 / 1_000_000  // $2.50 per 1M
  };

  return (
    usage.text_input * costs.text_input +
    usage.text_output * costs.text_output +
    usage.audio_input * costs.audio_input +
    usage.audio_output * costs.audio_output +
    usage.cached * costs.cached_input
  );
}
```

## Security Recommendations

1. **Never trust client-reported usage as final**
   - Use for real-time display only
   - Verify with server-side logs or OpenAI usage API

2. **Implement rate limiting**
   - Max tokens per minute
   - Max API calls per session
   - Automatic disconnection on anomalies

3. **Use ephemeral tokens for WebRTC**
   - Short-lived tokens (5-15 minutes)
   - Server tracks token->user mapping
   - Rotate tokens during long sessions

4. **Audit trail**
   - Log all usage updates with timestamps
   - Track session start/end times
   - Monitor for usage spikes

## Monitoring and Alerts

```typescript
// Set up usage alerts
const USAGE_THRESHOLDS = {
  warning: 0.8,  // 80% of limit
  critical: 0.95 // 95% of limit
};

function checkUsageThresholds(user: User, currentUsage: number) {
  const percentUsed = currentUsage / user.tokens_granted;

  if (percentUsed >= USAGE_THRESHOLDS.critical) {
    // Disconnect and notify
    disconnectUser('Usage limit approaching');
    sendUsageAlert(user, 'critical');
  } else if (percentUsed >= USAGE_THRESHOLDS.warning) {
    // Warn user in UI
    showUsageWarning('80% of usage limit reached');
  }
}
```

## Recommendations Summary

### For MVP (Immediate Implementation)
1. **Focus on WebRTC agent token tracking** using OpenAI Agents SDK's built-in usage property
2. **Replace time-based limits with token-based limits** (more accurate for billing)
3. **Store session-level usage** in new usage_tracking table
4. **Display tokens used** instead of seconds in UI

### Why This Approach
- Leverages existing SDK capabilities (minimal code changes)
- More accurate billing model (pay for actual usage, not silence)
- Scales better (heavy users pay more, light users pay less)
- Aligns with OpenAI's pricing model

### Implementation Effort
- **Small**: 2-3 days to implement basic token tracking
- **Medium**: 1 week for full usage tracking across all services
- **Comprehensive**: 2-3 weeks for complete billing system with analytics

### Next Steps
1. Update database schema with usage_tracking table
2. Modify RealtimeSession setup to capture usage events
3. Create API endpoint for usage tracking
4. Update UI to show tokens instead of seconds
5. Test with different usage patterns

## Appendix: Quick Reference

### Token to Time Approximations
- **Audio**: ~1,667 tokens per second
- **1 minute of audio input**: ~100K tokens (~$0.06)
- **1 minute of audio output**: ~100K tokens (~$0.24)
- **Average 5-minute conversation**: ~1M tokens (~$1.50)

### Suggested Tier Limits (Tokens)
- **Free**: 50,000 tokens (~30 seconds audio or ~10K words text)
- **Basic ($10/mo)**: 1,000,000 tokens (~10 minutes audio)
- **Pro ($25/mo)**: 3,000,000 tokens (~30 minutes audio)

### API Response Structure
- WebRTC: Access via `session.usage` property
- WebSocket: Parse `response.done` events
- Both provide same token metrics
- Update database asynchronously to avoid blocking

This approach provides accurate usage tracking while maintaining good user experience and preparing for scalable billing implementation.