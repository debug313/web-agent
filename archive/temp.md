 Critical Discovery: How to Track Usage Accurately

  After exploring the codebase thoroughly, I've discovered the exact mechanics of how the system works and what needs to be tracked for accurate, profitable
  billing.

  ★ Insight ─────────────────────────────────────
  The OpenAI SDK provides specific events for actual activity (not just connection). We can track history_added events to know when real conversation is    
  happening, not just when someone clicks "Connect".
  ─────────────────────────────────────────────────

  The Architecture Reality Check

  What Actually Happens:

  1. Browser Voice Chat (src/app/page.tsx):
    - User clicks Connect → WebRTC connection established
    - User speaks → history_added event with role="user"
    - Assistant responds → history_added event with role="assistant"
    - Tools used → agent_tool_start/end events
  2. Phone Calls (src/app/tools/phoneCall.ts line 204):
    - Uses backgroundResult - runs concurrently with main agent
    - Spins up SEPARATE OpenAI instance in Twilio bridge
    - User can keep talking to main agent while call happens
    - This means DOUBLE COSTS during phone calls
  3. Current Bridge (services/twilio-bridge/index.js):
    - Does NOT implement chunk counting yet
    - Only tracks start/end times
    - No granular audio metrics

  The Billing Solution: Activity-Based Tracking

  Core Principle: Track Activity Windows, Not Connection Time

  // Simple activity-based billing
  interface ActivityWindow {
    sessionId: string;
    userId: string;
    type: 'voice_chat' | 'phone_call';

    // Activity tracking
    lastActivityAt: Date;
    activitySeconds: number;  // Accumulated active time
    idleSeconds: number;      // Time since last activity

    // Cost tracking
    voiceChatMinutes: number;
    phoneCallMinutes: number; // Tracked separately!
    searchCount: number;
    imageCount: number;

    estimatedCost: number;
    finalCost?: number;
  }

  class SimpleBillingTracker {
    private windows = new Map<string, ActivityWindow>();
    private IDLE_TIMEOUT = 30; // 30 seconds of silence = stop billing

    // Hook into OpenAI events
    setupEventListeners(session: RealtimeSession) {
      // Track actual conversation activity
      session.on('history_added', (item) => {
        if (item.type === 'message') {
          this.markActivity(session.id, 'conversation');
        }
      });

      // Track tool usage
      session.on('agent_tool_start', (details, agent, tool) => {
        this.markActivity(session.id, 'tool_use');

        // Track specific tools
        if (tool.name === 'webSearch') {
          this.incrementSearch(session.id);
        } else if (tool.name === 'makePhoneCall') {
          // Start tracking phone call as SEPARATE session
          this.startPhoneCallWindow(session.id, tool.arguments.phoneNumber);
        }
      });

      // Track image processing
      session.on('image_added', () => {
        this.markActivity(session.id, 'image');
        this.incrementImage(session.id);
      });
    }

    markActivity(sessionId: string, activityType: string) {
      const window = this.windows.get(sessionId);
      if (!window) return;

      const now = Date.now();
      const timeSinceLastActivity = (now - window.lastActivityAt.getTime()) / 1000;

      // If it's been idle, don't count that time
      if (timeSinceLastActivity > this.IDLE_TIMEOUT) {
        // They were idle - restart billing from now
        window.idleSeconds += timeSinceLastActivity;
      } else {
        // Active conversation - count this time
        window.activitySeconds += timeSinceLastActivity;
      }

      window.lastActivityAt = new Date(now);
    }

    calculateCost(window: ActivityWindow): number {
      // Only charge for ACTIVE minutes
      const activeMinutes = window.activitySeconds / 60;

      // Base voice chat cost
      let cost = Math.ceil(activeMinutes * 50); // 50 cents/min

      // Add search costs
      cost += window.searchCount * 3; // 3 cents per search

      // Add image costs
      cost += window.imageCount * 10; // 10 cents per image

      // Phone calls billed separately (see below)

      return cost;
    }
  }

  The Phone Call Billing Challenge

  Here's the critical issue: Phone calls run TWO OpenAI instances simultaneously:

  // What ACTUALLY happens during a phone call:
  // 1. Main browser agent keeps running (user can still talk)
  // 2. Bridge starts SECOND agent for phone call
  // 3. Both consume OpenAI credits simultaneously!

  class PhoneCallBilling {
    handlePhoneCall(mainSessionId: string, phoneNumber: string) {
      // Option 1: PAUSE main session billing (simpler, less accurate)
      this.pauseSession(mainSessionId);
      const phoneSessionId = this.startPhoneSession(phoneNumber);

      // Option 2: DOUBLE RATE during phone calls (more accurate)
      this.setSessionRate(mainSessionId, 'concurrent_with_phone');
      const phoneSessionId = this.startPhoneSession(phoneNumber);

      // Option 3: Track separately and add together (most accurate)
      // Keep main session at normal rate
      // Add phone session as separate charge
      const phoneSessionId = this.startPhoneSession(phoneNumber);

      // I recommend Option 3 for accuracy
    }
  }

  Recommended Implementation (Simple & Accurate)

  1. Event-Driven Activity Tracking

  // In your API routes
  export async function POST(req: Request) {
    const { event, sessionId, data } = await req.json();

    switch(event) {
      case 'session.started':
        // Don't start billing yet!
        await kv.set(`session:${sessionId}`, {
          startedAt: Date.now(),
          status: 'connected_idle',
          cost: 0
        });
        break;

      case 'conversation.activity':
        // NOW start/continue billing
        const session = await kv.get(`session:${sessionId}`);
        if (session.status === 'connected_idle') {
          session.status = 'active';
          session.firstActivityAt = Date.now();
        }
        session.lastActivityAt = Date.now();
        session.cost = calculateCostForDuration(session);
        await kv.set(`session:${sessionId}`, session);
        break;

      case 'session.idle':
        // Stop accumulating charges after 30s idle
        const session = await kv.get(`session:${sessionId}`);
        session.status = 'idle';
        await kv.set(`session:${sessionId}`, session);
        break;
    }
  }

  2. Simplified Pricing Model

  const SIMPLE_PRICING = {
    // Activity-based (not connection-based)
    voice_chat_active: 50,     // 50¢/min when talking
    voice_chat_idle: 0,         // Free when silent

    // Phone calls cost MORE (two agents!)
    phone_call: 150,            // $1.50/min (covers both agents)

    // Per-use charges
    web_search: 3,              // 3¢ per search
    image_analysis: 10,         // 10¢ per image

    // Minimum charge
    minimum_session: 10,        // 10¢ minimum per session
  };

  3. User Experience

  // Show CLEAR billing status
  interface BillingDisplay {
    status: 'connected' | 'active' | 'idle' | 'phone_call';
    currentRate: string;  // "50¢/min" or "FREE (idle)" or "$1.50/min (phone)"
    sessionCost: string;  // "$0.73"
    balance: string;      // "$9.27 remaining"
  }

  // Real-time updates
  <div className="billing-status">
    {status === 'idle' && <span className="text-green">FREE (idle)</span>}
    {status === 'active' && <span className="text-yellow">50¢/min (active)</span>}
    {status === 'phone_call' && <span className="text-red">$1.50/min (phone call)</span>}
  </div>

  Critical Decision: How to Handle Concurrent Phone Calls

  Since phone calls run in background, you have three options:

  Option A: Simple Addition (Recommended for MVP)

  // Bill both sessions independently
  mainSession: 50¢/min (if user keeps talking)
  phoneSession: 100¢/min (separate charge)
  Total during overlap: 150¢/min

  Option B: Pause Main Session

  // Suspend main session billing during phone calls
  if (phoneCallActive) {
    mainSession: PAUSED
    phoneSession: 100¢/min
  }

  Option C: Single Higher Rate

  // Charge higher rate during phone calls
  if (phoneCallActive) {
    mainSession: 150¢/min (includes phone)
    phoneSession: (included)
  }

  I recommend Option A - it's the most transparent and accurate.

  ★ Insight ─────────────────────────────────────
  The key to profitable billing is tracking ACTIVITY not CONNECTION. With 30-second idle timeout, you only charge when users are actually using the service,     
  making it fair while ensuring profitability.
  ─────────────────────────────────────────────────

  Implementation Steps (5 Days Total)

  Day 1: Add Activity Tracking

  - Modify page.tsx to send activity events
  - Track conversation, tool, and image events
  - Store in Vercel KV with timestamps

  Day 2: Implement Billing Logic

  - Activity window calculator
  - Idle timeout detection
  - Cost accumulation

  Day 3: Add Payment Flow

  - Stripe Checkout integration
  - $10 minimum deposit
  - Balance management

  Day 4: Phone Call Handling

  - Separate session tracking for calls
  - Concurrent billing logic
  - Clear UI indicators

  Day 5: Testing & Polish

  - Test all edge cases
  - Add billing history
  - Clear cost displays

  This approach is simple, accurate, and profitable without overengineering. You're only billing for actual usage, which users will appreciate, while
  ensuring you cover your costs with healthy margins.

> what is vercel KV? would this mean we keep in memory for sessions, no redis, no supabase? how do we handle new users signing up and track what account goes    
  with what, do we just use one phone number and share it between users for simplicity? How do I ensure calls don't get mixed up? ultrathink