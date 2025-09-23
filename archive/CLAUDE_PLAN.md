# Web Agent MVP Architecture Proposal

## Executive Summary

Transform the current prototype into a production-ready SaaS platform with authentication, billing, and automated phone number provisioning. The architecture prioritizes rapid deployment, cost efficiency, and scalability.

## Current State Analysis

### Existing Infrastructure
- **Frontend**: Next.js app with WebRTC voice chat (Vercel-ready)
- **Bridge Service**: Node.js WebSocket server for Twilio integration
- **Storage**: In-memory only (no persistence)
- **Auth**: None
- **Database**: None
- **Billing**: None

### Key Challenges
1. No user management or authentication
2. Shared Twilio phone number for all users
3. No conversation persistence
4. No billing or usage tracking
5. Bridge service requires separate deployment

## Recommended MVP Stack

### 1. Authentication & Database: **Supabase**
**Why Supabase over alternatives:**
- **Integrated solution**: Auth + PostgreSQL + Realtime + Storage
- **Cost**: $25/month includes auth for 100,000 MAU (vs. Clerk at $25/user/month after 10k)
- **Google OAuth**: Built-in support with simple configuration
- **Row-level security**: Perfect for multi-tenant SaaS
- **Vector embeddings**: pgvector included for future AI memory features
- **Stripe webhooks**: Well-documented integration patterns

### 2. Billing & Payments: **Stripe**
**Implementation approach:**
- **Credit-based system**: Users purchase credits, not subscriptions
- **Pricing tiers**:
  - Free: $5 initial credits
  - Starter: $19.99/month (auto-renew)
  - Pro: $59.99/month
  - Pay-as-you-go: $0.10/minute overage
- **Webhook integration**: Sync with Supabase for credit updates

### 3. Bridge Deployment: **Railway**
**Why Railway over Render/Fly.io:**
- **WebSocket support**: First-class support for persistent connections
- **Pricing**: Usage-based (~$5-10/month for bridge service)
- **Environment sync**: Easy env var management across services
- **Logs**: Excellent real-time logging for debugging
- **Deployment**: Simple GitHub integration

### 4. Phone Number Management: **Twilio Subaccounts**
**Architecture:**
- Each user gets a Twilio subaccount (isolation + billing)
- Programmatic phone number provisioning on signup
- Numbers cost ~$1.15/month (pass-through to user)
- Regulatory compliance handled per subaccount

## Database Schema

```sql
-- Users table (managed by Supabase Auth)
-- Extends auth.users with profile data

-- User profiles
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id),
  email TEXT UNIQUE NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  credits_remaining DECIMAL(10,2) DEFAULT 5.00,
  subscription_tier TEXT DEFAULT 'free',
  stripe_customer_id TEXT UNIQUE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Phone numbers assigned to users
CREATE TABLE phone_numbers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  phone_number TEXT UNIQUE NOT NULL,
  twilio_sid TEXT UNIQUE,
  twilio_subaccount_sid TEXT,
  friendly_name TEXT,
  capabilities JSONB, -- voice, sms, mms flags
  monthly_cost DECIMAL(10,2),
  status TEXT DEFAULT 'active', -- active, suspended, released
  provisioned_at TIMESTAMPTZ DEFAULT NOW()
);

-- Conversation sessions
CREATE TABLE conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  session_id TEXT UNIQUE NOT NULL, -- OpenAI session ID
  started_at TIMESTAMPTZ DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  duration_seconds INTEGER,
  credits_used DECIMAL(10,2),
  metadata JSONB -- model, voice, etc.
);

-- Phone calls made
CREATE TABLE calls (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  conversation_id UUID REFERENCES conversations(id),
  phone_number_id UUID REFERENCES phone_numbers(id),
  call_sid TEXT UNIQUE,
  to_number TEXT NOT NULL,
  from_number TEXT NOT NULL,
  duration_seconds INTEGER,
  credits_used DECIMAL(10,2),
  status TEXT,
  transcript JSONB,
  summary TEXT,
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ
);

-- Credit transactions
CREATE TABLE credit_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  amount DECIMAL(10,2) NOT NULL, -- positive for credits, negative for usage
  balance_after DECIMAL(10,2) NOT NULL,
  type TEXT NOT NULL, -- purchase, usage, bonus, refund
  description TEXT,
  stripe_payment_id TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Conversation memory (future feature)
CREATE TABLE memory_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  content TEXT NOT NULL,
  embedding vector(1536), -- OpenAI ada-002 embeddings
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE phone_numbers ENABLE ROW LEVEL SECURITY;
ALTER TABLE conversations ENABLE ROW LEVEL SECURITY;
ALTER TABLE calls ENABLE ROW LEVEL SECURITY;
ALTER TABLE credit_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE memory_items ENABLE ROW LEVEL SECURITY;
```

## User Journey & Implementation

### 1. First Visit (Anonymous)
```typescript
// Landing page with "Try Free" button
// User can start voice chat immediately
// Track usage in localStorage
// After 2 minutes or $0.50 usage → auth prompt
```

### 2. Sign Up Flow
```typescript
async function handleSignUp() {
  // 1. Google OAuth via Supabase
  const { data: authData } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${window.location.origin}/auth/callback` }
  });

  // 2. On successful auth (in callback):
  // - Create profile with $5 credits
  // - Provision Twilio subaccount
  // - Purchase phone number
  // - Show "Setting up your agent..." UI
}
```

### 3. Phone Number Provisioning
```typescript
// API Route: /api/phone/provision
async function provisionPhoneNumber(userId: string) {
  // 1. Create Twilio subaccount
  const subaccount = await twilio.accounts.create({
    friendlyName: `User_${userId}`
  });

  // 2. Search for available local number
  const numbers = await subaccount.availablePhoneNumbers('US')
    .local.list({ limit: 1 });

  // 3. Purchase the number
  const phoneNumber = await subaccount.incomingPhoneNumbers.create({
    phoneNumber: numbers[0].phoneNumber,
    voiceUrl: `${BRIDGE_URL}/voice/${userId}`,
    voiceMethod: 'POST'
  });

  // 4. Store in database
  await supabase.from('phone_numbers').insert({
    user_id: userId,
    phone_number: phoneNumber.phoneNumber,
    twilio_sid: phoneNumber.sid,
    twilio_subaccount_sid: subaccount.sid
  });
}
```

### 4. Credit Management
```typescript
// Check credits before operations
async function checkCredits(userId: string, required: number): boolean {
  const { data } = await supabase
    .from('profiles')
    .select('credits_remaining')
    .eq('id', userId)
    .single();

  return data.credits_remaining >= required;
}

// Deduct credits after usage
async function deductCredits(userId: string, amount: number) {
  // Use Supabase RPC for atomic operation
  await supabase.rpc('deduct_credits', {
    user_id: userId,
    amount: amount
  });
}
```

## Service Communication

### Architecture Diagram
```
┌─────────────────────────────────────────────────────┐
│                   Vercel (Next.js)                  │
│  ┌────────────┐  ┌────────────┐  ┌──────────────┐ │
│  │   Auth     │  │    API     │  │   Frontend   │ │
│  │  (OAuth)   │  │   Routes   │  │   (React)    │ │
│  └────────────┘  └────────────┘  └──────────────┘ │
└─────────────┬─────────┬─────────────┬──────────────┘
              │         │             │
        ┌─────▼──┐  ┌───▼──┐    ┌────▼─────┐
        │Supabase│  │Stripe│    │  OpenAI  │
        │  Auth  │  │  API │    │ Realtime │
        │   DB   │  │      │    │   API    │
        └────────┘  └──────┘    └──────────┘
              │                       │
        ┌─────▼───────────────────────▼────┐
        │        Railway (Bridge)          │
        │  ┌──────────┐  ┌──────────────┐ │
        │  │ WebSocket│  │   Context     │ │
        │  │  Server  │  │   Injection   │ │
        │  └──────────┘  └──────────────┘ │
        └──────────────┬───────────────────┘
                       │
                ┌──────▼──────┐
                │   Twilio    │
                │  Phone API  │
                └─────────────┘
```

### Service Authentication
```javascript
// Shared secret between Next.js and Bridge
const BRIDGE_SECRET = process.env.BRIDGE_SECRET;

// Next.js → Bridge
const response = await fetch(`${BRIDGE_URL}/start-call`, {
  headers: {
    'X-Bridge-Secret': BRIDGE_SECRET,
    'X-User-Id': userId  // Pass user context
  },
  body: JSON.stringify({ to, context })
});

// Bridge → Next.js (webhook)
app.post('/api/calls/:id/webhook', (req, res) => {
  if (req.headers['x-bridge-secret'] !== BRIDGE_SECRET) {
    return res.status(401).send('Unauthorized');
  }
  // Process webhook...
});
```

## Deployment Strategy

### Phase 1: Core Infrastructure (Week 1)
1. Set up Supabase project
2. Implement Google OAuth
3. Create database schema
4. Deploy bridge to Railway
5. Basic credit system

### Phase 2: Phone Provisioning (Week 2)
1. Twilio subaccount creation
2. Automated number purchase
3. Number management UI
4. Call routing updates

### Phase 3: Billing Integration (Week 3)
1. Stripe customer creation
2. Credit purchase flow
3. Subscription management
4. Usage tracking

### Phase 4: Polish & Launch (Week 4)
1. Error handling
2. Rate limiting
3. Analytics (Posthog/Mixpanel)
4. Documentation
5. Terms of Service / Privacy Policy

## Cost Analysis

### Infrastructure Costs (Monthly)
- **Vercel**: $20 (Pro plan)
- **Supabase**: $25 (Pro plan)
- **Railway**: ~$5-10 (bridge service)
- **Total**: ~$50-55/month base

### Per-User Costs
- **Twilio Phone Number**: $1.15/month
- **OpenAI API**: ~$0.06/minute (Realtime API)
- **Twilio Calls**: ~$0.02/minute
- **Total**: ~$0.08/minute + $1.15/month

### Break-even Analysis
- Free tier: Lose ~$1.15/user (phone number cost)
- Starter ($19.99): Profit if < 240 minutes/month usage
- Pro ($59.99): Profit if < 720 minutes/month usage

## Security Considerations

1. **API Keys**: All stored in environment variables
2. **Database**: Row-level security on all tables
3. **Phone Numbers**: Regulatory compliance via Twilio
4. **Webhooks**: Authenticated with shared secrets
5. **Rate Limiting**: Implement on all public endpoints
6. **CORS**: Strict origin policies

## Alternative Options Considered

### Auth Alternatives
- **Clerk**: Better UI but 10x more expensive at scale
- **Auth0**: Enterprise-focused, overkill for MVP
- **NextAuth**: More work but free (consider for v2)

### Database Alternatives
- **Planetscale**: Good but no vector support
- **Neon**: Newer, less stable than Supabase
- **MongoDB**: Poor fit for relational data

### Bridge Deployment Alternatives
- **Render**: Good but flat $7/month minimum
- **Fly.io**: Better for global edge, overkill for single bridge
- **AWS/GCP**: More complex, harder to manage

## Next Steps

1. **Immediate Actions**:
   - Create Supabase project
   - Set up Google OAuth application
   - Create Stripe account
   - Upgrade Twilio to production account

2. **Development Priorities**:
   - Auth integration (highest priority)
   - Database schema creation
   - Credit system implementation
   - Phone provisioning API

3. **Questions to Resolve**:
   - Exact credit pricing model
   - International phone number support?
   - Memory feature timeline
   - Compliance requirements (TCPA, GDPR)

## Conclusion

This architecture provides a solid foundation for an MVP that can scale to thousands of users. The Supabase + Stripe + Railway combination offers the best balance of features, cost, and development speed. The credit-based billing model with automatic phone provisioning creates a unique, professional experience while maintaining profitability.

Total time to MVP: ~4 weeks with focused development.