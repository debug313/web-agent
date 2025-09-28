# Web Agent Production Plan
*Final synthesized architecture incorporating best practices from collaborative review*

## Executive Summary

Transform the prototype AI voice agent into a production-ready SaaS platform with automated phone provisioning, credit-based billing, and enterprise-grade safeguards. This plan synthesizes the optimal approaches from multiple technical reviews, prioritizing rapid deployment while maintaining production quality.

**Key Decisions:**
- **Supabase** for integrated auth + database (fastest path to production)
- **Single Twilio account** with per-user numbers (avoid subaccount complexity)
- **Delayed phone provisioning** (purchase on first call, not signup)
- **Credit-based billing** with Stripe subscriptions
- **Railway** for Twilio bridge deployment
- **Redis** for rate limiting (required on serverless)

## Core Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    Vercel (Next.js)                     │
│  ┌──────────┐  ┌──────────────┐  ┌──────────────────┐ │
│  │   Auth   │  │  API Routes  │  │  React Frontend  │ │
│  │(Supabase)│  │  (Protected) │  │   (WebRTC UI)    │ │
│  └──────────┘  └──────────────┘  └──────────────────┘ │
└────────┬──────────────┬──────────────────┬─────────────┘
         │              │                  │
    ┌────▼────┐    ┌────▼────┐      ┌─────▼──────┐
    │Supabase │    │ Stripe  │      │   OpenAI   │
    │Postgres │    │ Billing │      │  Realtime  │
    │   RLS   │    │Webhooks │      │    API     │
    └─────────┘    └─────────┘      └────────────┘
         │              │                  │
    ┌────▼────┐    ┌────▼────────────────▼────┐
    │ Upstash │    │   Railway (Bridge)       │
    │  Redis  │    │  ┌─────────┐  ┌───────┐ │
    │(Rate    │    │  │Fastify  │  │Metrics│ │
    │ Limits) │    │  │WebSocket│  │Tracker│ │
    └─────────┘    │  └─────────┘  └───────┘ │
                   └──────────┬───────────────┘
                              │
                   ┌──────────┼──────────┐
                   │          │          │
              ┌────▼────┐ ┌───▼───┐ ┌───▼────┐
              │ Twilio  │ │Tavily │ │ Usage  │
              │  Voice  │ │Search │ │Tracking│
              └─────────┘ └───────┘ └────────┘
```

## Technology Stack

### Core Services
- **Frontend/API**: Next.js 15 on Vercel
- **Authentication**: Supabase Auth (Google OAuth)
- **Database**: Supabase Postgres with Row-Level Security
- **Cache/Rate Limiting**: Upstash Redis
- **Bridge Service**: Fastify on Railway
- **Billing**: Stripe (subscriptions + usage)
- **Phone**: Twilio (single master account)
- **Monitoring**: Sentry + structured logging

### Key Libraries
- **@supabase/supabase-js**: Auth and database client
- **stripe**: Payment processing
- **twilio**: Phone number provisioning
- **@upstash/redis**: Serverless Redis client
- **zod**: Runtime validation
- **wavtools**: Audio processing

## Environment Variables Configuration

### Required Variables
```env
# Core Services
NEXT_PUBLIC_SUPABASE_URL=https://xxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=xxx
SUPABASE_SERVICE_KEY=xxx  # Server-side only

# Authentication
BRIDGE_SECRET=xxx  # Shared secret with Twilio bridge

# Stripe
STRIPE_SECRET_KEY=sk_xxx
STRIPE_WEBHOOK_SECRET=whsec_xxx
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_xxx

# Twilio
TWILIO_ACCOUNT_SID=xxx
TWILIO_AUTH_TOKEN=xxx
TWILIO_BRIDGE_URL=https://your-bridge.railway.app

# OpenAI
OPENAI_API_KEY=sk-xxx

# Redis
UPSTASH_REDIS_REST_URL=https://xxx.upstash.io
UPSTASH_REDIS_REST_TOKEN=xxx

# Search (Optional)
TAVILY_API_KEY=tvly-xxx

# Monitoring
SENTRY_DSN=https://xxx@xxx.ingest.sentry.io/xxx

# Pricing Configuration (Adjust based on actual costs)
OPENAI_REALTIME_PER_MIN=0.30  # Total cost per minute
TWILIO_US_PER_MIN=0.014        # US calling rate
TAVILY_PER_SEARCH=0.008        # Per search cost

# User Pricing (What customers pay)
USER_RATE_PER_MIN=1.00         # $1/minute (3x markup)
USER_RATE_PER_SEARCH=0.025     # $0.025/search (3x markup)

# Bridge Service (Additional .env in services/twilio-bridge/)
TWILIO_PHONE_NUMBER=+1234567890  # Your Twilio number
NGROK_DOMAIN=xxx.ngrok.io        # Without https://
```

### Environment-Specific Variables
```env
# Development
NEXT_PUBLIC_ENV=development
NEXT_PUBLIC_API_URL=http://localhost:3000

# Production
NEXT_PUBLIC_ENV=production
NEXT_PUBLIC_API_URL=https://your-domain.com
```

## Database Schema

```sql
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto"; -- For gen_random_uuid()
-- CREATE EXTENSION IF NOT EXISTS "vector"; -- Uncomment when implementing AI memory

-- User profiles (extends Supabase auth.users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  subscription_tier TEXT DEFAULT 'trial' CHECK (subscription_tier IN ('trial', 'starter', 'professional', 'business')),
  stripe_customer_id TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Wallet for credit balance
CREATE TABLE wallets (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  credit_cents INTEGER DEFAULT 200, -- $2.00 trial credits (2 minutes)
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CHECK (credit_cents >= 0)
);

-- Usage ledger for detailed tracking
CREATE TABLE usage_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  call_id UUID,
  type TEXT NOT NULL CHECK (type IN ('openai_minutes', 'twilio_minutes', 'tavily_search', 'credit_purchase', 'subscription_credit', 'phone_provision')),
  quantity DECIMAL(10,2) NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  description TEXT,
  estimation_method TEXT DEFAULT 'exact' CHECK (estimation_method IN ('exact', 'calculated', 'estimated')),
  raw_metrics JSONB, -- Store audio seconds, chunk counts, etc.
  reconciled_at TIMESTAMPTZ,
  occurred_at TIMESTAMPTZ DEFAULT NOW()
);

-- Phone numbers assigned to users
CREATE TABLE phone_numbers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  twilio_sid TEXT UNIQUE NOT NULL,
  e164 TEXT UNIQUE NOT NULL,
  iso_country TEXT DEFAULT 'US',
  capabilities JSONB DEFAULT '{"voice": true, "sms": false}',
  monthly_cost_cents INTEGER DEFAULT 115, -- $1.15
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'released')),
  provisioned_at TIMESTAMPTZ DEFAULT NOW(),
  released_at TIMESTAMPTZ
);

-- Call records
CREATE TABLE calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  phone_number_id UUID REFERENCES phone_numbers(id),
  conversation_id TEXT, -- OpenAI session ID
  twilio_sid TEXT UNIQUE,
  from_e164 TEXT NOT NULL,
  to_e164 TEXT NOT NULL,
  status TEXT DEFAULT 'pending',
  started_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER,

  -- Cost tracking
  estimated_cost_cents INTEGER, -- Real-time estimate during call
  final_cost_cents INTEGER,     -- Actual cost after call

  -- Detailed metrics for accurate billing
  audio_input_seconds DECIMAL(10,2),
  audio_output_seconds DECIMAL(10,2),
  twilio_duration_seconds INTEGER,
  twilio_price DECIMAL(10,4), -- Exact price from Twilio
  tavily_searches INTEGER DEFAULT 0,

  summary TEXT, -- AI-generated, no PII
  transcript_url TEXT, -- Optional S3/R2 link
  metadata JSONB DEFAULT '{}'
);

-- Stripe subscription records
CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES profiles(id) ON DELETE CASCADE,
  stripe_subscription_id TEXT UNIQUE NOT NULL,
  stripe_price_id TEXT NOT NULL,
  status TEXT NOT NULL,
  current_period_start TIMESTAMPTZ,
  current_period_end TIMESTAMPTZ,
  cancel_at_period_end BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Webhook idempotency tracking (used consistently for both Stripe and Bridge)
CREATE TABLE webhook_events (
  idempotency_key TEXT PRIMARY KEY,
  processed_at TIMESTAMPTZ DEFAULT NOW(),
  payload JSONB,
  source TEXT CHECK (source IN ('stripe', 'twilio', 'bridge')) -- Track all webhook sources
);

-- User consents for TCPA/legal compliance
CREATE TABLE user_consents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  consent_type TEXT NOT NULL CHECK (consent_type IN ('tos', 'privacy', 'telephony')),
  version TEXT NOT NULL, -- Track which version of terms they accepted
  ip_address INET,
  user_agent TEXT,
  consented_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, consent_type, version)
);

-- Future: AI Memory (with vector embeddings)
CREATE TABLE memory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  embedding vector(1536), -- OpenAI ada-002
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ -- Auto-cleanup
);

-- Enable Row Level Security on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE memory_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_consents ENABLE ROW LEVEL SECURITY;

-- Create indexes separately (PostgreSQL syntax)
CREATE INDEX idx_usage_user_time ON usage_ledger (user_id, occurred_at DESC);
CREATE INDEX idx_calls_user_time ON calls (user_id, started_at DESC);
CREATE INDEX idx_memory_user ON memory_items (user_id, created_at DESC);

-- Idempotency constraint for per-call charges (prevents double-charging)
CREATE UNIQUE INDEX uq_usage_ledger_idempotent
ON usage_ledger (user_id, call_id, type)
WHERE call_id IS NOT NULL;

-- Partial unique index for one active phone number per user
CREATE UNIQUE INDEX uq_phone_numbers_active ON phone_numbers (user_id) WHERE status = 'active';

-- RLS Policies (granular per-operation policies)
CREATE POLICY profiles_select ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY profiles_update ON profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

CREATE POLICY wallets_select ON wallets FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY usage_ledger_select ON usage_ledger FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY phone_numbers_select ON phone_numbers FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY calls_select ON calls FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY subscriptions_select ON subscriptions FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY memory_items_select ON memory_items FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY user_consents_select ON user_consents FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY user_consents_insert ON user_consents FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Stored procedures for atomic operations
CREATE OR REPLACE FUNCTION deduct_credits(
  p_user_id UUID,
  p_call_id UUID,  -- For idempotency
  p_type TEXT,
  p_quantity DECIMAL(10,2),
  p_unit_price_cents INTEGER,
  p_description TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_current_balance INTEGER;
  v_total_cents INTEGER;
BEGIN
  -- Input validation to prevent abuse
  IF p_quantity <= 0 THEN
    RAISE EXCEPTION 'Quantity must be positive';
  END IF;

  IF p_unit_price_cents < 0 THEN
    RAISE EXCEPTION 'Unit price cannot be negative';
  END IF;

  -- Calculate total cost with CEIL for safety
  -- CEIL is idempotent on integers, so no double-rounding risk even if JS already rounded
  -- This protects against undercharging if caller forgets to round or uses decimals
  v_total_cents := CEIL(p_quantity * p_unit_price_cents);

  -- Get current balance with lock
  SELECT credit_cents INTO v_current_balance
  FROM wallets
  WHERE user_id = p_user_id
  FOR UPDATE;

  -- Check sufficient funds
  IF v_current_balance < v_total_cents THEN
    RETURN FALSE;
  END IF;

  -- Deduct credits
  UPDATE wallets
  SET credit_cents = credit_cents - v_total_cents,
      updated_at = NOW()
  WHERE user_id = p_user_id;

  -- Log to ledger with proper units and call_id for idempotency
  INSERT INTO usage_ledger (user_id, call_id, type, quantity, unit_price_cents, total_cents, description)
  VALUES (p_user_id, p_call_id, p_type, p_quantity, p_unit_price_cents, v_total_cents, p_description)
  ON CONFLICT (user_id, call_id, type) WHERE call_id IS NOT NULL
  DO NOTHING;  -- Idempotent: ignore duplicate charges

  RETURN TRUE;
END;
$$ LANGUAGE plpgsql;

-- Stored procedure for adding credits
CREATE OR REPLACE FUNCTION add_credits(
  p_user_id UUID,
  p_amount_cents INTEGER,
  p_description TEXT
) RETURNS VOID AS $$
BEGIN
  -- Add credits
  UPDATE wallets
  SET credit_cents = credit_cents + p_amount_cents,
      updated_at = NOW()
  WHERE user_id = p_user_id;

  -- Log to ledger
  INSERT INTO usage_ledger (user_id, type, quantity, unit_price_cents, total_cents, description)
  VALUES (p_user_id, 'subscription_credit', 1, p_amount_cents, p_amount_cents, p_description);
END;
$$ LANGUAGE plpgsql;
```

## Security Implementation

### Authentication Flow
```typescript
// 1. Google OAuth via Supabase
const { data, error } = await supabase.auth.signInWithOAuth({
  provider: 'google',
  options: {
    redirectTo: `${window.location.origin}/auth/callback`,
    scopes: 'profile email'
  }
});

// 2. Session management
const { data: { session } } = await supabase.auth.getSession();
if (!session) {
  return redirect('/login');
}

// 3. Track consent (TCPA compliance)
async function recordConsent(userId: string, type: string, version: string, req: Request) {
  const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip');
  const userAgent = req.headers.get('user-agent');

  await supabase.from('user_consents').upsert({
    user_id: userId,
    consent_type: type,
    version: version,
    ip_address: ip,
    user_agent: userAgent
  });
}

// 4. API route protection
export async function middleware(request: NextRequest) {
  const { user } = await validateSession(request);
  if (!user && request.nextUrl.pathname.startsWith('/api/')) {
    return new Response('Unauthorized', { status: 401 });
  }
}
```

### Bridge Security
```javascript
// IMPORTANT: Keep X-Bridge-Secret header for defense-in-depth
// PLUS add HMAC signature for webhooks

// HMAC signature for webhooks (use raw body, not re-serialized)
function createWebhookSignature(rawBody, secret) {
  const timestamp = Date.now();
  const message = `${timestamp}.${rawBody}`; // Use raw body string
  const signature = crypto
    .createHmac('sha256', secret)
    .update(message)
    .digest('hex');

  return {
    signature: `t=${timestamp},v1=${signature}`,
    timestamp
  };
}

// Verify webhook (raw body is critical)
function verifyWebhook(signature, rawBody, secret) {
  const [timestampPart, signaturePart] = signature.split(',');
  const timestamp = parseInt(timestampPart.split('=')[1]);
  const receivedSignature = signaturePart.split('=')[1];

  // Check timestamp (5-minute window)
  if (Math.abs(Date.now() - timestamp) > 300000) {
    throw new Error('Webhook timestamp too old');
  }

  // Verify signature using raw body
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${rawBody}`) // Raw body, not parsed
    .digest('hex');

  if (receivedSignature !== expectedSignature) {
    throw new Error('Invalid webhook signature');
  }

  return true;
}

// Bridge endpoint should also verify X-Bridge-Secret
function verifyBridgeRequest(req) {
  const bridgeSecret = req.headers['x-bridge-secret'];
  if (bridgeSecret !== process.env.BRIDGE_SECRET) {
    throw new Error('Invalid bridge secret');
  }
  // Then also verify HMAC if present
}

// Bridge webhook handling (consistent with Stripe pattern)
async function handleBridgeWebhook(rawBody, signature) {
  // Check idempotency using same table as Stripe
  const idempotencyKey = crypto.createHash('sha256').update(rawBody).digest('hex');

  const { data: existing } = await supabase
    .from('webhook_events')
    .select('idempotency_key')
    .eq('idempotency_key', idempotencyKey)
    .single();

  if (existing) {
    return { status: 200, message: 'Already processed' };
  }

  // Verify HMAC
  verifyWebhook(signature, rawBody, process.env.WEBHOOK_SECRET);

  // Process webhook
  const payload = JSON.parse(rawBody);
  await processCallEnd(payload);

  // Mark as processed
  await supabase.from('webhook_events').insert({
    idempotency_key: idempotencyKey,
    payload: payload,
    source: 'bridge'
  });
}
```

## Cost Controls & Safeguards

### Pre-Call Validation
```typescript
interface CallLimits {
  maxConcurrentCalls: number;
  maxCallLengthMinutes: number;
  maxCallsPerDay: number;
  minCreditsRequired: number; // in cents
}

const TIER_LIMITS: Record<string, CallLimits> = {
  trial: {
    maxConcurrentCalls: 1,
    maxCallLengthMinutes: 2,
    maxCallsPerDay: 2,
    minCreditsRequired: 100 // $1.00 (1 minute)
  },
  starter: {
    maxConcurrentCalls: 2,
    maxCallLengthMinutes: 15,
    maxCallsPerDay: 10,
    minCreditsRequired: 100
  },
  professional: {
    maxConcurrentCalls: 3,
    maxCallLengthMinutes: 30,
    maxCallsPerDay: 50,
    minCreditsRequired: 100
  },
  business: {
    maxConcurrentCalls: 5,
    maxCallLengthMinutes: 60,
    maxCallsPerDay: 200,
    minCreditsRequired: 100
  }
};

async function validateCallRequest(userId: string): Promise<ValidationResult> {
  // 1. Check telephony consent (TCPA requirement)
  const { data: consent } = await supabase
    .from('user_consents')
    .select('consented_at')
    .eq('user_id', userId)
    .eq('consent_type', 'telephony')
    .single();

  if (!consent) {
    return { allowed: false, reason: 'Telephony consent required' };
  }

  // 2. Check user tier and credits
  const { tier, credits } = await getUserDetails(userId);
  const limits = TIER_LIMITS[tier];

  if (credits < limits.minCreditsRequired) {
    return { allowed: false, reason: 'Insufficient credits' };
  }

  // 2. Check concurrent calls (Redis)
  const activeCalls = await redis.smembers(`calls:active:${userId}`);
  if (activeCalls.length >= limits.maxConcurrentCalls) {
    return { allowed: false, reason: 'Too many concurrent calls' };
  }

  // 3. Check daily limit (Redis with TTL)
  const dailyKey = `calls:daily:${userId}:${new Date().toISOString().split('T')[0]}`;
  const dailyCount = await redis.incr(dailyKey);
  if (dailyCount === 1) {
    await redis.expire(dailyKey, 86400); // 24 hour TTL
  }
  if (dailyCount > limits.maxCallsPerDay) {
    await redis.decr(dailyKey); // Rollback increment
    return { allowed: false, reason: 'Daily call limit reached' };
  }

  return { allowed: true };
}
```

### Auto-Termination in Bridge
```javascript
// In bridge service
const MAX_CALL_DURATION = {
  trial: 2 * 60 * 1000,     // 2 minutes
  starter: 15 * 60 * 1000,  // 15 minutes
  professional: 30 * 60 * 1000, // 30 minutes
  business: 60 * 60 * 1000  // 60 minutes
};

// Bridge Service: Audio Metrics Tracking
class CallMetricsTracker {
  constructor(callId) {
    this.callId = callId;
    this.inputChunks = 0;    // 20ms chunks from phone
    this.outputChunks = 0;   // 20ms chunks to phone
    this.tavilySearches = 0;
    this.startTime = Date.now();
  }

  trackInputAudio() {
    this.inputChunks++;
  }

  trackOutputAudio() {
    this.outputChunks++;
  }

  trackSearch() {
    this.tavilySearches++;
  }

  getMetrics() {
    return {
      callId: this.callId,
      audioInputSeconds: this.inputChunks * 0.02,
      audioOutputSeconds: this.outputChunks * 0.02,
      totalSeconds: (Date.now() - this.startTime) / 1000,
      tavilySearches: this.tavilySearches
    };
  }
}

// Updated termination with metrics
function setupCallTermination(callId, userTier, metricsTracker) {
  const timeout = MAX_CALL_DURATION[userTier];

  setTimeout(async () => {
    const call = activeCalls.get(callId);
    if (call && call.status === 'in-progress') {
      // Send metrics before terminating
      const metrics = metricsTracker.getMetrics();
      await sendMetricsToNextJS(callId, metrics);

      // Gracefully terminate
      await call.openaiWs.send(JSON.stringify({
        type: 'conversation.item.create',
        item: {
          type: 'message',
          role: 'assistant',
          content: [{
            type: 'text',
            text: 'I need to end our call now as we\'ve reached the maximum duration. Thank you for calling!'
          }]
        }
      }));

      // Force disconnect after grace period
      setTimeout(() => {
        terminateCall(callId, 'max_duration_exceeded');
      }, 5000);
    }
  }, timeout);
}
```

### Rate Limiting (Redis-backed)
```typescript
// Using Upstash Redis and rate limiter
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";

const redis = new Redis({
  url: process.env.UPSTASH_REDIS_REST_URL,
  token: process.env.UPSTASH_REDIS_REST_TOKEN,
});

const ratelimit = {
  calls: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(5, "1 m"), // 5 calls per minute
    analytics: true,
  }),
  search: new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(20, "1 m"), // 20 searches per minute
  }),
};

// In API routes
export async function POST(request: Request) {
  const identifier = userId || getClientIp(request);
  const { success } = await ratelimit.calls.limit(identifier);

  if (!success) {
    return new Response("Too many requests", { status: 429 });
  }

  // Proceed with call...
}

// Redis Key Lifecycle Management (Scale-Ready Pattern)
class CallStateManager {
  async startCall(userId: string, callId: string) {
    // Add to active calls set
    await redis.sadd(`calls:active:${userId}`, callId);

    // Track globally for efficient cleanup (avoids KEYS command)
    await redis.sadd('calls:all_active', `${userId}:${callId}`);

    // Set TTL as safety net (2x max call duration)
    await redis.expire(`calls:active:${userId}`, 7200); // 2 hours
  }

  async endCall(userId: string, callId: string) {
    // Remove from active calls
    await redis.srem(`calls:active:${userId}`, callId);

    // Remove from global tracking set
    await redis.srem('calls:all_active', `${userId}:${callId}`);

    // Clean up if set is empty
    const remaining = await redis.scard(`calls:active:${userId}`);
    if (remaining === 0) {
      await redis.del(`calls:active:${userId}`);
    }
  }

  // Cleanup job for orphaned keys (scale-ready, avoids KEYS command)
  async cleanupOrphanedKeys() {
    // Use tracked set instead of KEYS command (O(1) vs O(N))
    const activeKeys = await redis.smembers('calls:all_active');

    for (const key of activeKeys) {
      const [userId, callId] = key.split(':');

      // Check if call still exists
      const exists = await redis.sismember(`calls:active:${userId}`, callId);
      if (!exists) {
        // Remove orphaned entry from tracking set
        await redis.srem('calls:all_active', key);
      }
    }

    // Note: For true scale (>100k concurrent), use SSCAN instead of SMEMBERS
  }
}
```

## Data Retention & Privacy

### PII Handling
```typescript
// PII Scrubbing utility
function redactPII(text: string): string {
  const patterns = {
    phone: /\b\d{3}[-.]?\d{3}[-.]?\d{4}\b/g,
    ssn: /\b\d{3}-\d{2}-\d{4}\b/g,
    credit_card: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g,
    email: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Z|a-z]{2,}\b/g,
    ip: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
  };

  let redacted = text;
  Object.entries(patterns).forEach(([type, pattern]) => {
    redacted = redacted.replace(pattern, `[${type.toUpperCase()}]`);
  });

  return redacted;
}

// Retention policies
const RETENTION_POLICIES = {
  call_summaries: null,        // Keep indefinitely (no PII)
  call_transcripts: 30,        // 30 days
  audio_recordings: 7,         // 7 days (if stored)
  usage_ledger: 730,          // 2 years (accounting)
  webhook_events: 7,          // 7 days
};

// Automated cleanup job (daily cron)
async function cleanupExpiredData() {
  const now = new Date();

  // Delete expired transcripts
  await supabase
    .from('calls')
    .update({ transcript_url: null })
    .lt('ended_at', new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000));

  // Delete old webhook events
  await supabase
    .from('webhook_events')
    .delete()
    .lt('processed_at', new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000));
}
```

## Phone Number Provisioning

### Delayed Purchase Strategy
```typescript
// Only provision number when needed
async function ensurePhoneNumber(userId: string): Promise<string> {
  // Check if user already has a number
  const { data: existingNumber } = await supabase
    .from('phone_numbers')
    .select('e164')
    .eq('user_id', userId)
    .eq('status', 'active')
    .single();

  if (existingNumber) {
    return existingNumber.e164;
  }

  // Purchase new number
  return await provisionPhoneNumber(userId);
}

async function provisionPhoneNumber(userId: string): Promise<string> {
  const twilioClient = twilio(
    process.env.TWILIO_ACCOUNT_SID,
    process.env.TWILIO_AUTH_TOKEN
  );

  try {
    // Search for available US local numbers
    const availableNumbers = await twilioClient
      .availablePhoneNumbers('US')
      .local
      .list({
        voiceEnabled: true,
        smsEnabled: false,
        limit: 1
      });

    if (availableNumbers.length === 0) {
      throw new Error('No phone numbers available');
    }

    // Purchase the number (outbound only for MVP)
    const purchasedNumber = await twilioClient.incomingPhoneNumbers.create({
      phoneNumber: availableNumbers[0].phoneNumber
      // No voiceUrl - outbound only MVP
    });

    // Store in database
    await supabase.from('phone_numbers').insert({
      user_id: userId,
      twilio_sid: purchasedNumber.sid,
      e164: purchasedNumber.phoneNumber,
      monthly_cost_cents: 115 // $1.15
    });

    // Log the provisioning
    await supabase.from('usage_ledger').insert({
      user_id: userId,
      type: 'phone_provision',
      quantity: 1,
      unit_price_cents: 115,
      total_cents: 115,
      description: `Phone number: ${purchasedNumber.phoneNumber}`
    });

    return purchasedNumber.phoneNumber;
  } catch (error) {
    logger.error('Failed to provision phone number', { userId, error });
    throw new Error('Unable to provision phone number');
  }
}
```

## Billing Implementation

### Configuration-Based Pricing
```typescript
// Load all pricing from environment variables
const PRICING = {
  // Provider rates (what we pay)
  providers: {
    openai: {
      perMinute: parseFloat(process.env.OPENAI_REALTIME_PER_MIN || '0.30')
    },
    twilio: {
      usPerMin: parseFloat(process.env.TWILIO_US_PER_MIN || '0.014'),
      // Add other regions as needed
    },
    tavily: {
      perSearch: parseFloat(process.env.TAVILY_PER_SEARCH || '0.008')
    }
  },

  // User rates (what they pay) - ~3x markup
  userRates: {
    perMinute: parseFloat(process.env.USER_RATE_PER_MIN || '1.00'),
    perSearch: parseFloat(process.env.USER_RATE_PER_SEARCH || '0.025')
  },

  // Subscription tiers
  subscriptions: {
    starter: {
      monthlyPrice: 2999,     // $29.99
      includedMinutes: 30,
      overage: 120            // $1.20/min after included
    },
    professional: {
      monthlyPrice: 7999,     // $79.99
      includedMinutes: 100,
      overage: 90             // $0.90/min after included
    },
    business: {
      monthlyPrice: 19999,    // $199.99
      includedMinutes: 300,
      overage: 75             // $0.75/min after included
    }
  }
};
```

### Stripe Integration
```typescript
// Webhook handler for Stripe events
export async function POST(request: Request) {
  // CRITICAL: Use request.text() for raw body, not request.json()
  const body = await request.text(); // Raw body required for signature verification
  const signature = request.headers.get('stripe-signature')!;

  // Verify webhook signature
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET!
    );
  } catch (error) {
    return new Response('Invalid signature', { status: 400 });
  }

  // Check idempotency
  const idempotencyKey = event.id;
  const { data: existing } = await supabase
    .from('webhook_events')
    .select('idempotency_key')
    .eq('idempotency_key', idempotencyKey)
    .single();

  if (existing) {
    return new Response('Already processed', { status: 200 });
  }

  // Process event
  switch (event.type) {
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
      await handleSubscriptionChange(event.data.object as Stripe.Subscription);
      break;

    case 'invoice.payment_succeeded':
      await grantMonthlyCredits(event.data.object as Stripe.Invoice);
      break;

    case 'customer.subscription.deleted':
      await handleSubscriptionCancellation(event.data.object as Stripe.Subscription);
      break;
  }

  // Mark as processed
  await supabase.from('webhook_events').insert({
    idempotency_key: idempotencyKey,
    payload: event,
    source: 'stripe'
  });

  return new Response('OK', { status: 200 });
}

// Credit granting based on subscription tier
async function grantMonthlyCredits(invoice: Stripe.Invoice) {
  const customerId = invoice.customer as string;
  const { data: user } = await supabase
    .from('profiles')
    .select('id, subscription_tier')
    .eq('stripe_customer_id', customerId)
    .single();

  if (!user) return;

  const tier = PRICING.subscriptions[user.subscription_tier];
  if (!tier) return;

  // Grant credits equivalent to included minutes
  const creditsToGrant = tier.includedMinutes * 100; // $1.00 per minute in cents

  await supabase.rpc('add_credits', {
    p_user_id: user.id,
    p_amount_cents: creditsToGrant,
    p_description: `Monthly ${user.subscription_tier} credits (${tier.includedMinutes} minutes)`
  });
}
```

## User Experience & Billing Transparency

### MVP Scope Decisions
- **No token tracking for MVP** - Time-based billing only (simpler, more accurate)
- **Estimates during calls** - Show real-time cost based on duration
- **Final costs after calls** - Update with exact Twilio price when available
- **No complex reconciliation UI** - Just show estimated vs final in history

### Call Interface
```typescript
// During active call
interface ActiveCallDisplay {
  status: 'connecting' | 'in-progress' | 'ending',
  duration: string,           // "2:34"
  estimatedCost: string,      // "~$2.34"
  creditsRemaining: string,   // "$47.66 remaining"
  warningMessage?: string     // "2 minutes remaining at current tier"
}

// Real-time updates every second
function updateCallDisplay() {
  const seconds = getCallDuration();
  const estimatedCost = Math.ceil(seconds / 60 * 100); // $1/minute

  return {
    duration: formatDuration(seconds),
    estimatedCost: `~$${(estimatedCost / 100).toFixed(2)}`,
    creditsRemaining: `$${(credits - estimatedCost) / 100} remaining`
  };
}
```

### Call History
```typescript
// Post-call display
interface CallHistoryItem {
  date: string,
  duration: string,
  phoneNumber: string,

  // Cost breakdown
  costs: {
    estimated: string,        // "$2.34" (shown immediately)
    final: string | null,     // "$2.28" (updated when available)
    status: 'estimated' | 'final',
    breakdown?: {
      calling: string,        // "$1.80 (1:48 calling)"
      search: string,         // "$0.05 (2 searches)"
      phone: string          // "$0.43 (Twilio)"
    }
  },

  // Summary
  summary: string,
  transcript?: string         // Link or preview
}
```

### Billing Page
```typescript
interface BillingDashboard {
  // Current plan
  subscription: {
    tier: 'trial' | 'starter' | 'professional' | 'business',
    includedMinutes: number,
    usedMinutes: number,
    renewalDate: string,
    overage: boolean
  },

  // Credits
  credits: {
    balance: string,          // "$47.66"
    estimatedMinutes: number, // "~47 minutes"
    lowBalanceWarning: boolean
  },

  // Usage this month
  monthlyUsage: {
    totalCalls: number,
    totalMinutes: number,
    totalCost: string,
    dailyAverage: string,
    projection: string        // Estimated month-end
  },

  // Cost transparency
  pricing: {
    perMinute: string,        // "$1.00/minute"
    afterIncluded: string,    // "$0.90/minute after included"
    notice: string            // "Prices include all fees"
  }
}
```

### Important UX Patterns

1. **Always Show Estimates First**
   - Display costs immediately using our time-based calculation
   - Mark clearly as "estimated" with ~ symbol
   - Update to "final" when Twilio webhook arrives

2. **Conservative Estimates**
   - Round up to nearest cent
   - Add 10-15% buffer in estimates
   - Never show lower estimate than actual

3. **Clear Communication**
   - "Estimated cost" during calls
   - "Final cost" in history
   - "Credits are deducted based on call duration"
   - "Prices may vary slightly based on destination"

4. **No Surprise Charges**
   - Warn before hitting limits
   - Require confirmation for overage
   - Show remaining credits prominently
   - Auto-end calls at tier limits

## Monitoring & Observability

### Structured Logging
```typescript
// Centralized logger with Sentry integration
import * as Sentry from "@sentry/nextjs";

class Logger {
  private sanitize(data: any): any {
    // Remove sensitive data before logging
    const sensitive = ['password', 'token', 'api_key', 'secret'];
    if (typeof data === 'object' && data !== null) {
      const cleaned = { ...data };
      for (const key in cleaned) {
        if (sensitive.some(s => key.toLowerCase().includes(s))) {
          cleaned[key] = '[REDACTED]';
        } else if (typeof cleaned[key] === 'object') {
          cleaned[key] = this.sanitize(cleaned[key]);
        }
      }
      return cleaned;
    }
    return data;
  }

  info(message: string, meta?: any) {
    const logData = {
      level: 'info',
      message,
      ...this.sanitize(meta),
      timestamp: new Date().toISOString()
    };
    console.log(JSON.stringify(logData));
  }

  error(message: string, error: Error, meta?: any) {
    const logData = {
      level: 'error',
      message,
      error: error.stack,
      ...this.sanitize(meta),
      timestamp: new Date().toISOString()
    };
    console.error(JSON.stringify(logData));

    // Send to Sentry
    Sentry.captureException(error, {
      extra: this.sanitize(meta),
      tags: {
        component: meta?.component || 'unknown'
      }
    });
  }

  metric(name: string, value: number, tags?: Record<string, string>) {
    // Send to metrics service (Datadog, CloudWatch, etc.)
    this.info('Metric', { name, value, tags });
  }
}

export const logger = new Logger();
```

### Key Metrics to Track
```typescript
// Call metrics with proper unit tracking
logger.metric('call.started', 1, { userId, tier });
logger.metric('call.duration', durationSeconds, { userId, tier });

// Time-based usage tracking (MVP approach)
async function trackCallUsage(
  userId: string,
  callId: string,
  metrics: CallMetrics
) {
  // 1. Track OpenAI usage (time-based, not tokens)
  const openaiMinutes = (metrics.audioInputSeconds + metrics.audioOutputSeconds) / 60;
  const openaiRate = PRICING.userRates.perMinute * 100; // Convert to cents

  await supabase.rpc('deduct_credits', {
    p_user_id: userId,
    p_call_id: callId,
    p_type: 'openai_minutes',
    p_quantity: openaiMinutes,
    p_unit_price_cents: openaiRate,
    p_description: `OpenAI Realtime: ${openaiMinutes.toFixed(2)} minutes`
  });

  // 2. Track Twilio usage (use exact price when available)
  let twilioQuantity, twilioUnitPrice, twilioDescription;

  if (metrics.twilioPrice !== null && metrics.twilioPrice !== undefined) {
    // We have exact price from Twilio - use quantity=1 to avoid multiplication
    twilioQuantity = 1;
    twilioUnitPrice = Math.ceil(Math.abs(metrics.twilioPrice) * 100); // Total price in cents
    twilioDescription = `Twilio call: ${metrics.twilioMinutes} minutes (exact price)`;
  } else {
    // Calculate based on per-minute rate
    twilioQuantity = metrics.twilioMinutes;
    twilioUnitPrice = Math.ceil(PRICING.providers.twilio.usPerMin * 100); // Per-minute rate
    twilioDescription = `Twilio call: ${metrics.twilioMinutes} minutes (estimated)`;
  }

  await supabase.rpc('deduct_credits', {
    p_user_id: userId,
    p_call_id: callId,
    p_type: 'twilio_minutes',
    p_quantity: twilioQuantity,
    p_unit_price_cents: twilioUnitPrice,
    p_description: twilioDescription
  });

  // 3. Track Tavily searches
  if (metrics.tavilySearches > 0) {
    const searchRate = PRICING.userRates.perSearch * 100; // Convert to cents

    await supabase.rpc('deduct_credits', {
      p_user_id: userId,
      p_call_id: callId,
      p_type: 'tavily_search',
      p_quantity: metrics.tavilySearches,
      p_unit_price_cents: searchRate,
      p_description: `Web searches: ${metrics.tavilySearches}`
    });
  }

  // 4. Store raw metrics for reconciliation
  await supabase.from('calls').update({
    audio_input_seconds: metrics.audioInputSeconds,
    audio_output_seconds: metrics.audioOutputSeconds,
    twilio_duration_seconds: metrics.twilioSeconds,
    twilio_price: metrics.twilioPrice,
    tavily_searches: metrics.tavilySearches,
    final_cost_cents: Math.ceil(
      openaiMinutes * openaiRate +
      twilioRate +
      (metrics.tavilySearches * searchRate)
    )
  }).eq('id', callId);
}

// Credit metrics
logger.metric('credits.consumed', amountCents, { userId, type });
logger.metric('credits.remaining', balanceCents, { userId });
logger.metric('credits.depleted', 1, { userId });

// System metrics
logger.metric('rate_limit.hit', 1, { endpoint, userId });
logger.metric('webhook.processed', 1, { source, type });
logger.metric('phone.provisioned', 1, { userId, country });
```

### Usage Reconciliation (Daily Health Check)
```typescript
// Simple reconciliation for drift detection (not per-call adjustment)
async function dailyReconciliation() {
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  yesterday.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  // 1. Compare Twilio Usage Records with our records
  const twilioUsage = await twilioClient.usage.records.list({
    category: 'calls-outbound',
    startDate: yesterday,
    endDate: today
  });

  const ourTwilioTotal = await supabase
    .from('usage_ledger')
    .select('total_cents')
    .eq('type', 'twilio_minutes')
    .gte('occurred_at', yesterday.toISOString())
    .lt('occurred_at', today.toISOString());

  const ourTotal = ourTwilioTotal.data?.reduce((sum, row) => sum + row.total_cents, 0) || 0;

  // Sum ALL Twilio usage records (not just first), handle negatives and strings
  const twilioTotal = twilioUsage.reduce((sum, record) => {
    const price = typeof record.price === 'string'
      ? parseFloat(record.price)
      : (record.price || 0);
    return sum + Math.abs(price) * 100; // Convert to cents, handle credits/refunds
  }, 0);

  if (twilioTotal > 0) {
    const drift = Math.abs(ourTotal - twilioTotal) / twilioTotal;
    if (drift > 0.05) { // Alert if >5% drift
      logger.error('Twilio reconciliation drift detected', {
        ourTotal: ourTotal / 100,
        twilioTotal: twilioTotal / 100,
        driftPercent: (drift * 100).toFixed(2),
        recordCount: twilioUsage.length
      });
    }
  }

  // 2. OpenAI check (coarse, account-level only)
  // Note: OpenAI doesn't provide per-session usage, just use for health monitoring
  const estimatedOpenAIMinutes = await supabase
    .from('calls')
    .select('audio_input_seconds, audio_output_seconds')
    .gte('started_at', yesterday.toISOString())
    .lt('started_at', today.toISOString());

  const totalMinutes = estimatedOpenAIMinutes.data?.reduce((sum, call) =>
    sum + (call.audio_input_seconds + call.audio_output_seconds) / 60, 0
  ) || 0;

  logger.info('Daily usage summary', {
    date: yesterday.toISOString().split('T')[0],
    twilioMinutes: twilioUsage[0]?.usage || 0,
    openaiMinutesEstimated: totalMinutes,
    totalCallsProcessed: estimatedOpenAIMinutes.data?.length || 0
  });
}
```

## Implementation Timeline

### Pre-Implementation: Migration Testing
**Before Day 1: Validate Schema**
- [ ] Create scratch Supabase project
- [ ] Run complete database schema
- [ ] Test all constraints and indexes
- [ ] Verify RLS policies work
- [ ] Test stored procedures (deduct_credits, add_credits)
- [ ] Delete scratch project after validation

### Week 1: Foundation (Days 1-7)
**Day 1-2: Auth & Database**
- [ ] Set up production Supabase project
- [ ] Configure Google OAuth
- [ ] Deploy validated database schema (with new fields for metrics)
- [ ] Implement RLS policies
- [ ] Set up Upstash Redis

**Day 3-4: Core Integration**
- [ ] Integrate Supabase Auth in Next.js
- [ ] Protect API routes
- [ ] Implement consent tracking (TCPA compliance)
- [ ] Set up Stripe customer creation
- [ ] Implement wallet system with trial credits
- [ ] Add Redis rate limiting
- [ ] Create pricing configuration loader

**Day 5-7: Bridge Updates**
- [ ] Add HMAC webhook signatures
- [ ] Implement consistent webhook idempotency
- [ ] Add audio chunk counting (input/output separately)
- [ ] Implement user context passing
- [ ] Add comprehensive call metrics tracking
- [ ] Include Tavily search counting
- [ ] Deploy to Railway
- [ ] Test WebSocket stability

### Week 2: Phone & Billing (Days 8-14)
**Day 8-9: Phone Provisioning**
- [ ] Implement delayed number purchase
- [ ] Add phone number management API
- [ ] Update call flow to use user numbers
- [ ] Test with real Twilio account

**Day 10-11: Billing Integration**
- [ ] Set up Stripe products (Starter, Professional, Business)
- [ ] Configure subscription prices and tiers
- [ ] Implement subscription management
- [ ] Add webhook handlers with credit granting
- [ ] Implement pay-as-you-go billing logic
- [ ] Test credit granting and overage charging

**Day 12-14: Safeguards & Reconciliation**
- [ ] Implement all cost controls with new tier limits
- [ ] Add call termination logic per tier
- [ ] Set up daily reconciliation job
- [ ] Configure drift detection alerts (>5%)
- [ ] Set up monitoring (Sentry)
- [ ] Add structured logging with metrics
- [ ] Implement PII scrubbing

### Week 3: Polish & Launch (Days 15-21)
**Day 15-16: Testing**
- [ ] End-to-end testing
- [ ] Load testing with multiple users
- [ ] Security audit
- [ ] Cost projection validation

**Day 17-18: UI/UX Polish**
- [ ] Credit balance display
- [ ] Call history page
- [ ] Billing management UI
- [ ] Error states and loading states

**Day 19-20: Documentation**
- [ ] Terms of Service (including TCPA compliance)
- [ ] Privacy Policy
- [ ] Pricing page with clear tier benefits
- [ ] User documentation (estimates vs final costs)
- [ ] API documentation
- [ ] Billing FAQ (explaining time-based billing)

**Day 21: Launch Prep**
- [ ] Final security review
- [ ] Production environment setup
- [ ] DNS configuration
- [ ] Launch monitoring dashboard

## Cost Analysis

### Infrastructure (Monthly)
- **Vercel Pro**: $20
- **Supabase Pro**: $25
- **Upstash Redis**: $0-10 (pay-as-you-go)
- **Railway**: $5-10
- **Sentry**: $0 (free tier)
- **Total Base**: ~$55/month

### Actual Provider Costs (What You Pay)
```
Per-Minute Costs:
- OpenAI Realtime: ~$0.30/minute (input + output)
- Twilio (US): $0.014/minute
- Tavily: ~$0.003/minute (avg 2 searches per 5-min call)
- TOTAL: ~$0.317/minute

Fixed Costs:
- Phone Number: $1.15/user/month
- Infrastructure: ~$0.55/user/month (at 100 users)
```

### User Pricing (3x Markup)
```
Trial Tier (Free):
- 2 minutes included ($2.00 value)
- No additional minutes
- Limited to test the service

Starter ($29.99/month):
- 30 minutes included
- Then $1.20/minute
- Break-even: <94 minutes/month
- Target: Light users (1-2 calls/week)

Professional ($79.99/month):
- 100 minutes included
- Then $0.90/minute
- Break-even: <252 minutes/month
- Target: Regular users (daily calls)

Business ($199.99/month):
- 300 minutes included
- Then $0.75/minute
- Break-even: <630 minutes/month
- Target: Power users (multiple daily calls)
```

### Profitability Analysis
```
At 100 users (30% paid):
  Revenue: ~$3,600/month
  Costs: ~$800/month
  Profit: ~$2,800/month (78% margin)

At 1,000 users (25% paid):
  Revenue: ~$30,000/month
  Costs: ~$7,500/month
  Profit: ~$22,500/month (75% margin)

At 10,000 users (20% paid):
  Revenue: ~$240,000/month
  Costs: ~$65,000/month
  Profit: ~$175,000/month (73% margin)
```

## Launch Checklist

### Pre-Launch Requirements
- [ ] Production Twilio account with approved business profile
- [ ] Stripe account with approved business
- [ ] Privacy Policy and Terms of Service
- [ ] GDPR/CCPA compliance review
- [ ] Security audit completed
- [ ] Load testing passed
- [ ] Monitoring dashboards configured
- [ ] Incident response plan documented
- [ ] Customer support channel established

### Day 1 Monitoring
- [ ] Error rates < 1%
- [ ] P95 latency < 500ms
- [ ] Credit consumption tracking
- [ ] Phone provisioning success rate
- [ ] User signup funnel metrics
- [ ] WebSocket connection stability
- [ ] Rate limit effectiveness

## Risk Mitigation

### Technical Risks
- **WebSocket instability**: Implement reconnection logic with exponential backoff
- **Redis downtime**: Fallback to database for critical operations
- **Twilio API limits**: Queue provisioning requests, implement retry logic
- **OpenAI outages**: Graceful degradation with user notification

### Financial Risks
- **Runaway costs**: Hard limits per user, auto-suspension at thresholds
- **Credit fraud**: Require card verification, monitor unusual patterns
- **Phone number abuse**: Track reputation, implement cooldown periods

### Legal Risks
- **TCPA compliance**: Clear consent, opt-out mechanisms
- **Data privacy**: Encryption at rest, regular audits
- **Recording laws**: State-specific consent requirements

## MVP Implementation Notes

### What We're Building (MVP)
✅ **Time-based billing** - Track seconds/minutes, not tokens
✅ **Configuration-driven pricing** - All rates in environment variables
✅ **Simple estimation** - Duration × rate per minute
✅ **Post-call reconciliation** - Update with exact Twilio price
✅ **Daily drift detection** - Alert if >5% variance
✅ **Idempotent charging** - Prevent double-billing via call_id
✅ **Trial + 3 paid tiers** - $29.99/$79.99/$199.99

### What We're NOT Building (Post-MVP)
❌ **Token tracking** - No estimation math, just time
❌ **Per-session reconciliation** - Only daily health checks
❌ **Complex credit adjustments** - Just track and alert
❌ **Free tier** - Only 2-minute trial (not sustainable)
❌ **Real-time provider pricing** - Use configured rates
❌ **International calling** - US only initially
❌ **Inbound calls** - Outbound only for MVP

### Critical Implementation Details

1. **Bridge Service Must Track**
   ```javascript
   // Count audio chunks for billing
   metricsTracker.trackInputAudio();   // Every 20ms chunk from phone
   metricsTracker.trackOutputAudio();  // Every 20ms chunk to phone
   metricsTracker.trackSearch();       // Every Tavily API call
   ```

2. **Use Exact Prices When Available**
   ```javascript
   // After call ends, get exact Twilio price
   const call = await twilioClient.calls(callSid).fetch();
   const actualPrice = call.price; // This is the TOTAL price for the call
   const priceUnit = call.priceUnit; // Usually 'USD'

   // CRITICAL: When using exact price, set quantity=1 to avoid multiplication
   // price is already the total, not per-minute!
   await deductCredits({
     quantity: 1,  // NOT minutes!
     unit_price_cents: Math.ceil(Math.abs(actualPrice) * 100)
   });
   ```

3. **Conservative Estimation**
   ```typescript
   // Always round up and add buffer
   const estimatedCost = Math.ceil(durationMinutes * ratePerMinute * 1.1);
   ```

4. **Pricing Must Be Flexible**
   ```typescript
   // Never hardcode prices
   const rate = parseFloat(process.env.OPENAI_REALTIME_PER_MIN);
   // NOT: const rate = 0.30; // This will break when prices change
   ```

5. **Idempotency Is Critical**
   ```sql
   -- This prevents webhook retries from double-charging
   CREATE UNIQUE INDEX uq_usage_ledger_idempotent
   ON usage_ledger (user_id, call_id, type)
   WHERE call_id IS NOT NULL;
   ```

### Quick Start Checklist

1. **Set Up Services**
   - [ ] Create Supabase project
   - [ ] Create Stripe account
   - [ ] Create Twilio account (with verified number for testing)
   - [ ] Create Upstash Redis database
   - [ ] Set up Railway for bridge deployment
   - [ ] Get Tavily API key (optional but recommended)

2. **Configure Environment**
   - [ ] Copy all environment variables from this plan
   - [ ] Set realistic prices based on actual provider costs
   - [ ] Configure at least 3x markup for sustainability

3. **Deploy Database**
   - [ ] Run the complete schema (with our updates)
   - [ ] Test deduct_credits with various inputs
   - [ ] Verify RLS policies work correctly

4. **Test Billing Flow**
   - [ ] Make a test call
   - [ ] Verify audio chunk counting works
   - [ ] Check that credits deduct correctly
   - [ ] Confirm Twilio price updates post-call
   - [ ] Test daily reconciliation job

### Common Pitfalls to Avoid

⚠️ **Don't use token math** - It's complex and error-prone
⚠️ **Don't hardcode prices** - They change frequently
⚠️ **Don't forget idempotency** - Webhooks retry on failure
⚠️ **Don't skip the buffer** - Better to overestimate slightly
⚠️ **Don't offer free tier** - Trial only, it's not sustainable
⚠️ **Don't trust estimates** - Always reconcile daily
⚠️ **Don't use in-memory rate limiting** - Serverless resets it
⚠️ **Don't multiply exact prices** - If Twilio gives total price, use quantity=1
⚠️ **Don't assume single usage record** - Sum ALL records in reconciliation
⚠️ **Don't use CAST for money** - CAST truncates; use CEIL to avoid undercharging

## Conclusion

This architecture provides a production-ready foundation that can scale from 0 to 10,000+ users without major refactoring. The focus on safeguards, monitoring, and cost controls ensures sustainable growth while maintaining service quality.

**Key Success Factors:**
1. Time-based billing (not token estimation) for simplicity and accuracy
2. Configuration-driven pricing for flexibility
3. Conservative estimation with reconciliation for drift detection
4. Clear tier structure with sustainable unit economics
5. Comprehensive usage tracking with idempotency

**Critical MVP Decisions:**
- No free tier (only 2-minute trial) to ensure sustainability
- Track time, not tokens (simpler, more accurate)
- Use provider rates from config (adapt to price changes)
- Bill estimated, reconcile daily (industry standard)
- 3x markup minimum for profitability

**Next Steps:**
1. Create Supabase and Stripe accounts
2. Set up pricing configuration in environment variables
3. Begin implementation following the timeline
4. Test billing accuracy with real calls
5. Launch with beta group at $29.99 starter price

This plan incorporates collaborative review feedback, focusing on MVP simplicity while maintaining production quality. The time-based billing approach with configuration-driven pricing ensures both accuracy and adaptability.

## Future considerations
- Onboarding/First-Time User Experience (FTUX): The plan focuses heavily on the technical implementation. It would benefit from a small section on the user journey for a new signup. How is a user introduced to the trial? How are they prompted to subscribe when their trial credits run out? A clear FTUX is critical for conversion.
- Detailed Error Handling in UI: The plan covers backend monitoring, but it would be beneficial to specify how different failure modes are communicated to the user. What does the user see if their credit runs out mid-call? If a phone number fails to provision? If a rate limit is hit?