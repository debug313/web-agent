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
    │(Rate    │    │  │Fastify  │  │Context│ │
    │ Limits) │    │  │WebSocket│  │Inject │ │
    └─────────┘    │  └─────────┘  └───────┘ │
                   └──────────┬───────────────┘
                              │
                        ┌─────▼──────┐
                        │   Twilio   │
                        │ Phone API  │
                        └────────────┘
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

## Database Schema

```sql
-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "vector"; -- For future AI memory

-- User profiles (extends Supabase auth.users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  subscription_tier TEXT DEFAULT 'free' CHECK (subscription_tier IN ('free', 'starter', 'pro')),
  stripe_customer_id TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Wallet for credit balance
CREATE TABLE wallets (
  user_id UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  credit_cents INTEGER DEFAULT 500, -- $5.00 in cents
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  CHECK (credit_cents >= 0)
);

-- Usage ledger for detailed tracking
CREATE TABLE usage_ledger (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  call_id UUID,
  type TEXT NOT NULL CHECK (type IN ('realtime_sec', 'twilio_min', 'search', 'credit_purchase', 'subscription_credit')),
  quantity DECIMAL(10,2) NOT NULL,
  unit_price_cents INTEGER NOT NULL,
  total_cents INTEGER NOT NULL,
  description TEXT,
  occurred_at TIMESTAMPTZ DEFAULT NOW(),
  INDEX idx_usage_user_time (user_id, occurred_at DESC)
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
  released_at TIMESTAMPTZ,
  UNIQUE(user_id, status) WHERE status = 'active' -- One active number per user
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
  cost_cents INTEGER,
  summary TEXT, -- AI-generated, no PII
  transcript_url TEXT, -- Optional S3/R2 link
  metadata JSONB DEFAULT '{}',
  INDEX idx_calls_user_time (user_id, started_at DESC)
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

-- Webhook idempotency tracking
CREATE TABLE webhook_events (
  idempotency_key TEXT PRIMARY KEY,
  processed_at TIMESTAMPTZ DEFAULT NOW(),
  payload JSONB,
  source TEXT -- 'stripe' or 'twilio'
);

-- Future: AI Memory (with vector embeddings)
CREATE TABLE memory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  embedding vector(1536), -- OpenAI ada-002
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ, -- Auto-cleanup
  INDEX idx_memory_user (user_id, created_at DESC)
);

-- Enable Row Level Security on all tables
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE usage_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE memory_items ENABLE ROW LEVEL SECURITY;

-- RLS Policies (users can only see their own data)
CREATE POLICY "Users can view own profile" ON profiles
  FOR ALL USING (auth.uid() = id);

CREATE POLICY "Users can view own wallet" ON wallets
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can view own usage" ON usage_ledger
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can view own phone numbers" ON phone_numbers
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can view own calls" ON calls
  FOR SELECT USING (auth.uid() = user_id);

-- Stored procedures for atomic operations
CREATE OR REPLACE FUNCTION deduct_credits(
  p_user_id UUID,
  p_amount_cents INTEGER,
  p_description TEXT
) RETURNS BOOLEAN AS $$
DECLARE
  v_current_balance INTEGER;
BEGIN
  -- Get current balance with lock
  SELECT credit_cents INTO v_current_balance
  FROM wallets
  WHERE user_id = p_user_id
  FOR UPDATE;

  -- Check sufficient funds
  IF v_current_balance < p_amount_cents THEN
    RETURN FALSE;
  END IF;

  -- Deduct credits
  UPDATE wallets
  SET credit_cents = credit_cents - p_amount_cents,
      updated_at = NOW()
  WHERE user_id = p_user_id;

  -- Log to ledger
  INSERT INTO usage_ledger (user_id, type, quantity, unit_price_cents, total_cents, description)
  VALUES (p_user_id, 'usage', 1, p_amount_cents, p_amount_cents, p_description);

  RETURN TRUE;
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

// 3. API route protection
export async function middleware(request: NextRequest) {
  const { user } = await validateSession(request);
  if (!user && request.nextUrl.pathname.startsWith('/api/')) {
    return new Response('Unauthorized', { status: 401 });
  }
}
```

### Bridge Security
```javascript
// HMAC signature for webhooks
function createWebhookSignature(payload, secret) {
  const timestamp = Date.now();
  const message = `${timestamp}.${JSON.stringify(payload)}`;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(message)
    .digest('hex');

  return {
    signature: `t=${timestamp},v1=${signature}`,
    timestamp
  };
}

// Verify webhook
function verifyWebhook(signature, body, secret) {
  const [timestampPart, signaturePart] = signature.split(',');
  const timestamp = parseInt(timestampPart.split('=')[1]);
  const receivedSignature = signaturePart.split('=')[1];

  // Check timestamp (5-minute window)
  if (Math.abs(Date.now() - timestamp) > 300000) {
    throw new Error('Webhook timestamp too old');
  }

  // Verify signature
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(`${timestamp}.${body}`)
    .digest('hex');

  if (receivedSignature !== expectedSignature) {
    throw new Error('Invalid webhook signature');
  }

  return true;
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
  free: {
    maxConcurrentCalls: 1,
    maxCallLengthMinutes: 5,
    maxCallsPerDay: 3,
    minCreditsRequired: 50 // $0.50
  },
  starter: {
    maxConcurrentCalls: 2,
    maxCallLengthMinutes: 15,
    maxCallsPerDay: 20,
    minCreditsRequired: 50
  },
  pro: {
    maxConcurrentCalls: 5,
    maxCallLengthMinutes: 30,
    maxCallsPerDay: 100,
    minCreditsRequired: 50
  }
};

async function validateCallRequest(userId: string): Promise<ValidationResult> {
  // 1. Check user tier and credits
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
  free: 5 * 60 * 1000,    // 5 minutes
  starter: 15 * 60 * 1000, // 15 minutes
  pro: 30 * 60 * 1000      // 30 minutes
};

function setupCallTermination(callId, userTier) {
  const timeout = MAX_CALL_DURATION[userTier];

  setTimeout(async () => {
    const call = activeCalls.get(callId);
    if (call && call.status === 'in-progress') {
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

    // Purchase the number
    const purchasedNumber = await twilioClient.incomingPhoneNumbers.create({
      phoneNumber: availableNumbers[0].phoneNumber,
      voiceUrl: `${process.env.BRIDGE_URL}/voice/inbound`, // For future inbound
      voiceMethod: 'POST'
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

### Stripe Integration
```typescript
// Webhook handler for Stripe events
export async function POST(request: Request) {
  const body = await request.text();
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

// Credit granting
async function grantMonthlyCredits(invoice: Stripe.Invoice) {
  const customerId = invoice.customer as string;
  const { data: user } = await supabase
    .from('profiles')
    .select('id, subscription_tier')
    .eq('stripe_customer_id', customerId)
    .single();

  if (!user) return;

  const creditAmounts = {
    starter: 1999,  // $19.99 in credits
    pro: 5999       // $59.99 in credits
  };

  const credits = creditAmounts[user.subscription_tier] || 0;

  if (credits > 0) {
    await supabase.rpc('add_credits', {
      p_user_id: user.id,
      p_amount_cents: credits,
      p_description: `Monthly ${user.subscription_tier} credits`
    });
  }
}
```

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
// Call metrics
logger.metric('call.started', 1, { userId, tier });
logger.metric('call.duration', durationSeconds, { userId, tier });
logger.metric('call.cost', costCents, { userId, tier });
logger.metric('call.failed', 1, { userId, reason });

// Credit metrics
logger.metric('credits.consumed', amountCents, { userId, type });
logger.metric('credits.remaining', balanceCents, { userId });
logger.metric('credits.depleted', 1, { userId });

// System metrics
logger.metric('rate_limit.hit', 1, { endpoint, userId });
logger.metric('webhook.processed', 1, { source, type });
logger.metric('phone.provisioned', 1, { userId, country });
```

## Implementation Timeline

### Week 1: Foundation (Days 1-7)
**Day 1-2: Auth & Database**
- [ ] Set up Supabase project
- [ ] Configure Google OAuth
- [ ] Create database schema
- [ ] Implement RLS policies
- [ ] Set up Upstash Redis

**Day 3-4: Core Integration**
- [ ] Integrate Supabase Auth in Next.js
- [ ] Protect API routes
- [ ] Set up Stripe customer creation
- [ ] Implement wallet system
- [ ] Add Redis rate limiting

**Day 5-7: Bridge Updates**
- [ ] Add HMAC webhook signatures
- [ ] Implement user context passing
- [ ] Add call duration tracking
- [ ] Deploy to Railway
- [ ] Test WebSocket stability

### Week 2: Phone & Billing (Days 8-14)
**Day 8-9: Phone Provisioning**
- [ ] Implement delayed number purchase
- [ ] Add phone number management API
- [ ] Update call flow to use user numbers
- [ ] Test with real Twilio account

**Day 10-11: Billing Integration**
- [ ] Set up Stripe products and prices
- [ ] Implement subscription management
- [ ] Add webhook handlers
- [ ] Test credit granting

**Day 12-14: Safeguards**
- [ ] Implement all cost controls
- [ ] Add call termination logic
- [ ] Set up monitoring (Sentry)
- [ ] Add structured logging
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
- [ ] Terms of Service
- [ ] Privacy Policy
- [ ] User documentation
- [ ] API documentation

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

### Per-User Costs
- **Twilio Phone**: $1.15/month
- **OpenAI Realtime**: ~$0.06/minute
- **Twilio Calls**: ~$0.02/minute
- **Total**: ~$0.08/minute + $1.15/month

### Break-Even Analysis
```
Free Tier: -$1.15/user/month (phone cost)
Starter ($19.99): Profitable if <240 minutes/month
Pro ($59.99): Profitable if <720 minutes/month
```

### Projected Costs at Scale
```
100 users (20% paid): ~$250/month infrastructure
1,000 users (20% paid): ~$1,500/month infrastructure
10,000 users (20% paid): ~$8,000/month infrastructure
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

## Conclusion

This architecture provides a production-ready foundation that can scale from 0 to 10,000+ users without major refactoring. The focus on safeguards, monitoring, and cost controls ensures sustainable growth while maintaining service quality.

**Key Success Factors:**
1. Start with delayed phone provisioning to optimize unit economics
2. Implement comprehensive cost controls from day one
3. Use integrated services (Supabase) for faster development
4. Add monitoring before you need it
5. Build with compliance in mind

**Next Steps:**
1. Create Supabase and Stripe accounts
2. Set up development environment
3. Begin implementation following the timeline
4. Conduct security review before launch
5. Launch with a small beta group first

This plan synthesizes the best practices from collaborative technical review, ensuring both rapid deployment and production quality.