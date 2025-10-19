# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Core Commands

```bash
npm run dev              # Local development with hot reload (port 3000)
npm run build-check      # TypeScript type checking
npm run lint             # Next.js linting
```

Deployment is automatic via GitHub push to main branch (Vercel + Railway).

## Development Principles

### Communication and Planning
When proposing solutions:
- Use **concise pseudo code** instead of full implementations in explanations
- Iterate with the user until perfect alignment before coding
- Ask follow-up questions to ensure your vision matches the user's vision
- Confirm approach, architecture, and key decisions before implementation
- Present trade-offs and alternatives when multiple solutions exist

Example approach:
1. Understand the requirement
2. Present pseudo code or high-level approach
3. Ask clarifying questions
4. Confirm alignment
5. Implement only after approval

### Software Engineering Best Practices
Follow these principles to maintain code quality:

**Core Principles:**
- **DRY (Don't Repeat Yourself)** - Extract duplicate logic into reusable functions
- **YAGNI (You Aren't Gonna Need It)** - Only build what's needed now, not what might be needed
- **KISS (Keep It Simple, Stupid)** - Prefer simple solutions over complex ones
- **SOLID** - Single responsibility, Open/closed, Liskov substitution, Interface segregation, Dependency inversion
- **Principle of Least Surprise** - Code should behave as users expect

**Most Important: AVOID OVER-ENGINEERING**
- Don't add abstraction layers unless they solve a current problem
- Don't build frameworks when a function will do
- Don't optimize prematurely
- Don't add features "just in case"

Example of over-engineering to avoid:
```typescript
// Bad: Over-engineered
class TokenValidatorFactory {
  createValidator(type: string): ITokenValidator { ... }
}

// Good: Simple and direct
function validateToken(token: string): boolean { ... }
```

## Architecture

AI voice agent with WebRTC voice chat and phone calling capabilities:

```
Browser <-> Next.js (Vercel) <-> OpenAI Realtime API
              |                      |
              v                      v
         Supabase Auth          Twilio Bridge (Railway)
              |                      |
              v                      v
         Stripe Billing         Phone Network
```

Key components:
- `src/app/page.tsx` - Main UI orchestrator (reduced from 1083 to 254 lines)
- `src/app/hooks/useRealtimeSession.ts` - WebRTC session management and token tracking
- `src/app/hooks/useTokenTracking.ts` - Token limits, usage tracking, and persistence
- `src/app/hooks/useSubscription.ts` - Authentication and subscription state management
- `src/app/api/stripe/webhook` - Subscription event processing
- `src/lib/config.ts` - Token limits configuration (USAGE_CONFIG)
- `services/twilio-bridge/` - Separate service for phone calls

## Critical Patterns

### Hook-Based Architecture
Core functionality split into three focused hooks for maintainability:
- useRealtimeSession: WebRTC events, session lifecycle, token event handling
- useTokenTracking: Token calculations, limit checking, database persistence
- useSubscription: Auth state, user data loading, subscription management

### State Access in Event Handlers
Long-lived WebRTC event handlers require refs to access current state:
```typescript
// Use refs for state in session event handlers
const userRef = useRef(null);
useEffect(() => { userRef.current = user; }, [user]);
// In handler: userRef.current instead of user
```

### Environment Variable Comparison
Always use .trim() when comparing Stripe price IDs:
```typescript
if (stripePriceId === process.env.NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID?.trim())
```

### Session Lifecycle
- Extract session creation to reusable function (createSession)
- Null session.current after closing to prevent stale references
- Check session exists before operations

## Type Safety Patterns

### Pragmatic Type Usage
Follow these patterns to maintain type safety without over-engineering:

```typescript
// Use Zod inference for tool parameters
export async function executeTool(args: z.infer<typeof toolArgsSchema>): Promise<ToolResult>

// Use unknown for data we process but don't control
logClientEvent: (eventObj: Record<string, unknown>) => void

// Document and suppress when any is required for SDK interop
// Using 'any' for session metadata to match OpenAI reference implementation
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const session = useRef<RealtimeSession<any> | null>(null);
```

### Type Narrowing with Unknown
When accessing properties on `unknown` types:
```typescript
// Safe property access pattern
const id = (typeof eventData.event_id === 'string' ? eventData.event_id : null) || uuidv4();
```

### When to Use Any
Only use `any` with documentation for:
- OpenAI SDK generics (`RealtimeSession<any>`, `OutputGuardrailTripwireTriggered<any>`)
- SDK methods without exported types (`openai.responses.create`)

Always prefer: specific types > unknown > documented any

### Handling Linting Warnings
**NEVER suppress warnings with eslint-disable comments.**

Warnings exist for a reason - they alert to potential issues without blocking builds.

When encountering warnings:
1. **Leave them visible** - Warnings are informational, not errors
2. **Ask the user** - If a warning seems problematic, ask how they want to handle it
3. **Fix properly** - If fixing, address the root cause (don't suppress)

Only suppress linting rules when:
- Explicitly documented as required for SDK interop (like `any` types above)
- User explicitly requests suppression

Bad: `// eslint-disable-next-line react-hooks/exhaustive-deps`
Good: Leave warning visible or fix the dependency array properly

## Console Logging

Debug logs must be gated behind the debug token system to keep production console clean.

**Pattern:**
```typescript
import { debugLog } from '@/lib/debug';

// Debug/informational logs (hidden by default)
debugLog('[AUTH DEBUG] User logged in:', user.email);

// Error logs (always visible, needed for production debugging)
console.error('Failed to load user data:', error);
console.warn('API rate limit approaching');
```

**Rules:**
- Use `debugLog()` for development/debugging information
- Use `console.error()` and `console.warn()` for production errors
- Never use `console.log()` directly (users will see it)
- Enable debug mode via URL: `?debug=2025-secure-debug`

## Token-Based Usage System

Limits defined in `src/lib/config.ts` USAGE_CONFIG object:
- Anonymous: ANONYMOUS_TOKEN_LIMIT
- Email-verified: TOTAL_FREE_TOKENS
- Basic subscription: BASIC_TIER_TOKENS
- Pro subscription: PRO_TIER_TOKENS

Token tracking includes:
- Input tokens (text + audio, with cached subset)
- Output tokens (text + audio)
- Total excludes cached tokens (already counted in input)
- Displayed in bottom-left UI

## Subscription System

### Tier Identification
- Tiers identified by stripe_price_id in user_usage table
- getUserTokenLimit() maps price_id to token limits
- Webhook updates stripe_price_id on subscription events
- Token usage resets monthly via invoice.payment_succeeded

### State Refresh After Payment
- Detect ?subscription=success query parameter
- Call checkAuthAndLoadUsage() to refresh data
- Retry after 2 seconds if webhook still processing
- Clean URL to prevent re-triggers

## Debugging with MCP Tools

### Check User Subscription
```sql
-- Use mcp__supabase__execute_sql
SELECT email, subscription_status, stripe_price_id,
       total_tokens_granted,
       (text_input_tokens + text_output_tokens +
        audio_input_tokens + audio_output_tokens) as total_used
FROM user_usage WHERE email = 'user@example.com'
```

### Verify Stripe Integration
```sql
-- Check if webhook processed correctly
SELECT stripe_customer_id, stripe_price_id, updated_at
FROM user_usage WHERE email = 'user@example.com'
```

### Monitor Token Usage
```sql
-- Detailed token breakdown
SELECT text_input_tokens, audio_input_tokens,
       text_output_tokens, audio_output_tokens,
       text_input_cached_tokens, audio_input_cached_tokens
FROM user_usage WHERE email = 'user@example.com'
```

### Check Phone Call Records
```sql
-- View recent calls with status
SELECT id, status,
       to_timestamp(start_time / 1000) as start_time,
       length(transcript) as transcript_length,
       summary, error
FROM phone_calls
ORDER BY created_at DESC
LIMIT 10;
```

## Vercel/Railway Logs

```bash
# Vercel - list works, logs times out, use API instead
vercel list --token $VERCEL_TOKEN
curl -s "https://api.vercel.com/v2/deployments/<deployment-id>/events" \
  -H "Authorization: Bearer $VERCEL_TOKEN" | head -c 10000

# Railway (may require login despite token)
export RAILWAY_TOKEN=<token> && railway logs --service web-agent

# Managing environment variables - CRITICAL: Use echo -n to prevent trailing \n
echo -n "value" | vercel env add VAR_NAME preview --token $VERCEL_TOKEN
```

## Environment Variables

Required in .env.local:
```
OPENAI_API_KEY=sk-...
NEXT_PUBLIC_SUPABASE_URL=https://...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
BRIDGE_SECRET=...
TWILIO_BRIDGE_URL=https://...

# Stripe (for subscriptions)
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_BASIC_PRICE_ID=price_...
STRIPE_PRO_PRICE_ID=price_...
NEXT_PUBLIC_STRIPE_BASIC_PRICE_ID=price_...
NEXT_PUBLIC_STRIPE_PRO_PRICE_ID=price_...

# Other
TAVILY_API_KEY=tvly-...
SUPERVISOR_MODEL=gpt-4o
```

## Common Non-Obvious Issues

### Token Limits Show Wrong Value
- Check stripe_price_id in database via MCP
- Verify env vars don't have trailing whitespace/newlines
- Confirm getUserTokenLimit uses .trim()

### Subscription Not Recognized After Payment
- checkAuthAndLoadUsage must be extractable (not trapped in useEffect)
- Webhook may have race condition - retry logic handles this
- Verify Stripe webhook endpoint is configured in Stripe dashboard

### Session Creates Multiple Responses
- Ensure single session.current instance
- Check useEffect dependencies don't recreate session on auth changes
- Verify session cleanup on unmount

## Plain ASCII Constraint

ALL communications, code, and commits must use plain ASCII only. No emojis or special Unicode characters.

## Key Files for Context

- `src/app/page.tsx` - Main UI orchestrator (refactored to 254 lines)
- `src/app/hooks/useRealtimeSession.ts` - WebRTC session and token event handling
- `src/app/hooks/useTokenTracking.ts` - Token calculations and database persistence
- `src/app/hooks/useSubscription.ts` - Authentication and subscription management
- `src/lib/config.ts` - Token limits and tier configuration
- `src/app/api/stripe/webhook/route.ts` - Subscription processing
- `src/app/api/usage/update/route.ts` - Token usage persistence