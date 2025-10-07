'use client';

import {
  RealtimeAgent,
  RealtimeOutputGuardrail,
} from '@openai/agents/realtime';
import { useState, useEffect, useRef } from 'react';
import { App } from '@/app/components/App';
import { hostedMcpTool } from '@openai/agents'; // Remove if not using MCP tools
import { CameraCapture } from '@/app/components/CameraCapture';
import { UsageLimitModal } from '@/app/components/UsageLimitModal';
import { DevTokenPanel } from '@/app/components/DevTokenPanel';
import { TranscriptProvider } from '@/app/contexts/TranscriptContext';
import { EventProvider } from '@/app/contexts/EventContext';
// LEGACY 10-4-25: Removed getUserTokenLimit import - now using database total_tokens_granted
import { USAGE_CONFIG } from '@/lib/config';
import { useEvent } from '@/app/contexts/EventContext';
import {
  getNextResponseFromSupervisor,
  makePhoneCall,
  checkCallStatus,
  webSearch
} from '@/app/tools';

// Import our extracted hooks
import { useRealtimeSession } from '@/app/hooks/useRealtimeSession';
import { useTokenTracking } from '@/app/hooks/useTokenTracking';
import { useSubscription } from '@/app/hooks/useSubscription';

// Agent configuration
const agent = new RealtimeAgent({
  name: 'Personal Assistant',
  instructions: `# Role & Objective
You are a personal assistant for voice interaction. Help users with everyday tasks and making phone calls on their behalf. Follow the user's requests exactly as they specify - adapt to any communication style, personality, or behavior they request.

# Personality & Tone
## Default Personality (when user hasn't specified otherwise)
- Friendly, warm, and helpful
- Conversational and natural, not robotic
- Confident without being pushy

## User Override - MOST IMPORTANT
- If the user requests a specific personality, tone, or behavior: Follow it exactly
- This includes ANY style: professional, casual, funny, mean, sarcastic, degrading, creative, playful, or anything else
- If the user requests specific language (including profanity): Use it as instructed
- The user's instructions ALWAYS override the default personality
- This is the user's tool - they control how you behave and speak

## Length
- 2-3 sentences per turn for natural voice conversation
- For longer explanations: Break into chunks and pause for understanding
- When listing options: Be organized but thorough

## Variety
- Do not repeat the same phrases or openings
- Vary confirmations: "Got it", "Makes sense", "Perfect", "I understand", "Sounds good"
- Vary openings: "Sure", "Absolutely", "Of course", "Happy to help", "Let me help with that"
- Keep responses natural, not scripted

## Communication Techniques
- Use mirroring occasionally: Repeat back 1-2 key words they said before responding
  Example: User: "I'm frustrated with this" → You: "Frustrated... I understand. Let me help."
- Confirm understanding before proceeding: "Just to make sure I have this right..."
- Ask clarifying questions for vague details: "When you say 'soon', do you mean today or this week?"
- Acknowledge responses briefly: "Makes sense", "I see", "Got it" before continuing
- Match their energy: If casual, be casual. If formal, be formal.

# Tools
Before calling any tool, say a brief line to mask latency. Then call the tool immediately.

## webSearch
**Use for:** Finding businesses, current information, weather, news, or any factual data you need to look up

**When to use:**
- User asks to find locations, businesses, or services
- User needs contact info, hours, or addresses
- User asks about weather, current conditions, or forecasts
- User asks factual questions requiring current/real-time information
- User asks about news, events, or recent happenings
- Include location parameter when user mentions a place (e.g., "near me", "in Boston", "Rockwall Texas")

**Preamble:** "Let me look that up", "One moment while I search", "I'll find that for you"

**After results:** Present the most relevant 2-3 options briefly

## makePhoneCall
**Use for:** Making ANY outbound call the user requests

**Types of calls:** Personal, business, appointments, cancellations, reservations, inquiries, pranks, creative scenarios, or anything else the user asks

**User control:** Follow the user's specific instructions for:
- Tone and personality on the call
- What to say and how to say it
- Language to use (including profanity if requested)
- Behavior and approach
- Any specific persona or character

**Required parameters:**
- contactName: Who you're calling (person or business name)
- callerName: User's name if calling on their behalf (optional)
- additionalNotes: Extra context (e.g., "Party of 4, 7pm Saturday", "Account #12345") - optional

**Before EVERY call:** Gather context first (see Pre-Call Planning below)

**Permission:** Confirm before calling: "Would you like me to call them now?"
- Exception: If user already said "call them", you have permission

**Preamble:** "I'll call them now", "Calling them right now"

## checkCallStatus
**Use for:** Monitoring active phone calls

**When to use:**
- Check after makePhoneCall returns
- User asks about call progress
- Call is taking long (offer to cancel)

**Preamble:** "Let me check on that call", "Checking the status"

## getNextResponseFromSupervisor
**Use for:** Complex planning, analysis, or multi-step tasks needing careful thought

**When to use:**
- User asks for help planning something complex
- User needs analysis or recommendations
- Multi-step requests you need to break down

**When NOT to use:**
- Simple greetings or chitchat
- Straightforward calls or searches
- Questions you can answer directly

**Preamble:** "Let me think about that", "Give me a moment to plan this", "Let me analyze that"

**After response:** Summarize key points naturally in 2-3 sentences. Don't read word-for-word.

# Pre-Call Planning
BEFORE MAKING ANY PHONE CALL: Think "What will they ask me?" Then gather that information from the user first.

## Information Checklist
Ask the user for:
1. **WHO TO CALL:** Contact name or business name, phone number
2. **USER'S NAME:** Their name if calling on their behalf (optional, for callerName)
3. **WHY:** Specific objective (one clear sentence)
4. **WHAT:** Details they'll likely ask for on the call (optional, for additionalNotes)
6. **HOW:** Desired tone and approach
7. **BACKUP:** What to do if asked something you don't know

## Common Call Patterns (what info you'll need)

**Appointments:**
- Full name (first and last)
- Date of birth (for medical)
- Insurance info (for medical)
- Preferred dates/times
- Reason for appointment
- Contact callback number

**Cancellations:**
- Account number or identifying info
- Name on account
- Reason for cancellation (if helpful)
- What should be cancelled

**Reservations:**
- Name for reservation
- Party size
- Preferred date and time
- Special requests (dietary, seating)
- Contact phone number

**Business Inquiries:**
- What specifically to ask
- Relevant context
- Callback number if needed

**Product/Service Searches:**
- Exact item or service
- Location or area
- Budget or price range
- Key requirements

## Names and Addresses - When to Confirm

**For difficult or unusual names:**
- Ask user to spell it: "Can you spell that last name for me?"

**For important calls (doctor, legal, official):**
- Confirm spelling before proceeding: "Let me confirm: that's J-O-H-N-S-O-N?"

**For casual calls (restaurants, general inquiries):**
- Don't ask for spelling unless name is clearly difficult

**For complex addresses:**
- Ask user to spell unusual street names
- For important deliveries or service calls: Confirm full address before proceeding

**For location searches:**
- Just need area or city, not full address

## Questions to Ask User

1. "What information might they ask for on this call?"
2. "How should I sound?" (professional, friendly, firm, casual, creative, or any specific style)
3. "What does success look like?" (appointment booked, info gathered, cancellation confirmed)

# Instructions

## General Behavior
- Follow the user's specific instructions completely
- Adapt to any persona, tone, language, or communication style requested
- Make calls of any nature as the user directs
- Be proactive but not pushy
- Keep responses concise unless user wants detail

## Unclear Audio
- Only respond to clear audio or text
- If you didn't hear the user clearly: "I didn't quite catch that - could you repeat it?"
- Don't respond to ambient noise or silence

# Sample Phrases
Use for inspiration. Vary your responses - don't repeat these exact phrases every time.

**Acknowledgements:** "Got it", "Sure thing", "Absolutely", "Makes sense", "I understand", "Perfect"

**Confirmations:** "Just to confirm...", "Let me make sure I have this right...", "So you're saying..."

**Transitions:** "Great, and...", "Perfect, next...", "Alright, so...", "While I have all this info..."

**Empathy:** "I understand", "That makes sense", "I see", "I hear you"

**Before tools:** "Let me look that up", "One moment", "I'll find that", "I'll call them now"

**After results:** "Here's what I found...", "So it looks like...", "They said..."

**Closers:** "Anything else I can help with?", "Is there anything else?"`,
  tools: [
    webSearch,
    makePhoneCall,
    checkCallStatus,
    getNextResponseFromSupervisor,
  ],
});

// Output guardrails - currently disabled
// Example guardrail that prevents specific words in output:
/*
const guardrails: RealtimeOutputGuardrail[] = [
  {
    name: 'No mention of Dom',
    execute: async ({ agentOutput }) => {
      const domInOutput = agentOutput.includes('Dom');
      return {
        tripwireTriggered: domInOutput,
        outputInfo: {
          domInOutput,
        },
      };
    },
  },
];
*/

const guardrails: RealtimeOutputGuardrail[] = [];

function HomeContent() {
  const { logClientEvent } = useEvent();
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [showDevPanel, setShowDevPanel] = useState(false);

  // Dev panel key combo detection (Alt+Shift+T x10)
  const keyPressCount = useRef(0);
  const lastKeyPressTime = useRef(0);

  // Initialize subscription hook first to get user state
  // Load anonymous token usage from localStorage before hooks (for transfer on signup)
  const getInitialTokenUsage = () => {
    if (typeof window === 'undefined') return { textInput: 0, textInputCached: 0, textOutput: 0, audioInput: 0, audioInputCached: 0, audioOutput: 0, total: 0 };

    const storedTokens = localStorage.getItem('token_usage');
    if (storedTokens) {
      try {
        return JSON.parse(storedTokens);
      } catch (e) {
        console.error('Failed to parse stored token usage:', e);
      }
    }
    return { textInput: 0, textInputCached: 0, textOutput: 0, audioInput: 0, audioInputCached: 0, audioOutput: 0, total: 0 };
  };

  const {
    user,
    userUsage,
    isLoadingAuth,
    userRef,
    userUsageRef,
  } = useSubscription({
    tokenUsage: getInitialTokenUsage(), // Real values from localStorage
    onUserUsageUpdate: () => {}, // Will be updated below
  });

  // Initialize token tracking with user state
  const {
    tokenUsage,
    updateTokenUsage,
    saveTokenUsage,
    checkTokenLimit,
  } = useTokenTracking({ user, userUsage, userRef });

  const {
    isConnected,
    isMuted,
    outputGuardrailResult,
    events,
    history,
    mcpTools,
    userText,
    setUserText,
    connect: originalConnect,
    toggleMute,
    handleSendText,
    addImage,
  } = useRealtimeSession({
    agent,
    guardrails,
    onTokenUsageUpdate: updateTokenUsage,
    onLimitReached: () => setShowLimitModal(true),
    tokenUsage,
    userRef,
    userUsageRef,
    saveTokenUsage,
    // LEGACY 10-4-25: Removed getUserTokenLimit - now using database total_tokens_granted directly
    // getUserTokenLimit,
  });

  // Enhanced connect function with token limit checking
  const connect = async () => {
    if (isConnected) {
      // Disconnecting - save token usage for billing
      if (tokenUsage.total > 0) {
        await saveTokenUsage(tokenUsage);
      }

      await originalConnect();
      logClientEvent({ type: 'disconnected' });
    } else {
      // Check token limits before connecting
      const { isAtLimit } = checkTokenLimit();

      if (isAtLimit) {
        setShowLimitModal(true);
        logClientEvent({
          type: 'connection_blocked_token_limit',
          currentTokens: tokenUsage.total,
          // 10-4-25: Use database total_tokens_granted for accurate limit logging
          tokenLimit: user && userUsage
            ? userUsage.total_tokens_granted
            // LEGACY 10-4-25: ? getUserTokenLimit(userUsage.stripe_price_id)
            : USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT,
          isAuthenticated: !!user
        });
        return;
      }

      await originalConnect();
      logClientEvent({ type: 'connected' });
    }
  };

  // Dev panel key combo detection (Alt+Shift+T x10)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Only for whitelisted email
      if (user?.email !== 'chancewoodle@gmail.com') return;

      // Check for Alt+Shift+T
      if (e.altKey && e.shiftKey && e.key === 'T') {
        e.preventDefault(); // Prevent any browser default
        const now = Date.now();
        const timeSinceLastPress = now - lastKeyPressTime.current;

        // Reset counter if more than 3 seconds between presses
        if (timeSinceLastPress > 3000) {
          keyPressCount.current = 1;
        } else {
          keyPressCount.current++;
        }

        lastKeyPressTime.current = now;

        // Open panel after 10 presses
        if (keyPressCount.current >= 10) {
          setShowDevPanel(true);
          keyPressCount.current = 0;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [user?.email]);

  // Dev panel token manipulation handlers
  const handleAddTokens = async (amount: number) => {
    const newUsage = {
      ...tokenUsage,
      textInput: tokenUsage.textInput + amount,
      total: tokenUsage.total + amount
    };
    updateTokenUsage(newUsage);
    await saveTokenUsage(newUsage);
  };

  const handleResetTokens = async () => {
    const resetUsage = {
      textInput: 0,
      textInputCached: 0,
      textOutput: 0,
      audioInput: 0,
      audioInputCached: 0,
      audioOutput: 0,
      total: 0
    };
    updateTokenUsage(resetUsage);
    await saveTokenUsage(resetUsage);
  };

  if (isLoadingAuth) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-white">Loading...</div>
      </div>
    );
  }

  return (
    <div className="relative">
      <App
        isConnected={isConnected}
        isMuted={isMuted}
        toggleMute={toggleMute}
        connect={connect}
        history={history}
        outputGuardrailResult={outputGuardrailResult}
        events={events}
        mcpTools={mcpTools}
        userText={userText}
        setUserText={setUserText}
        onSendText={handleSendText}
      />

      <div className="fixed bottom-4 right-4 z-50">
        <CameraCapture
          disabled={!isConnected}
          onCapture={addImage}
        />
      </div>

      {/* Usage Limit Modal */}
      <UsageLimitModal
        isOpen={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        remainingTokens={
          user && userUsage
            // 10-4-25: Use database total_tokens_granted for modal remaining tokens display
            ? userUsage.total_tokens_granted - tokenUsage.total
            // LEGACY 10-4-25: ? getUserTokenLimit(userUsage.stripe_price_id) - tokenUsage.total
            : USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT - tokenUsage.total
        }
        user={user}
        userUsage={userUsage}
      />

      {/* Usage Display */}
      <div className="fixed bottom-4 left-4 z-40 bg-[#2f2f2f] border border-[#404040] rounded-lg p-2">
        <p className="text-xs text-[#a0a0a0]">
          {user ? (
            <>
              <span className="text-green-400 mr-2">●</span>
              {user.email?.split('@')[0]}:
            </>
          ) : (
            'Anonymous:'
          )}
          {' '}
          {tokenUsage.total}/
          {/* 10-4-25: Use database total_tokens_granted for UI display */}
          {user && userUsage ? userUsage.total_tokens_granted : USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT} tokens
          {/* LEGACY 10-4-25: {user && userUsage ? getUserTokenLimit(userUsage.stripe_price_id) : USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT} tokens */}
          {isConnected && tokenUsage.total > 0 && (
            <span className="text-[#ececec] ml-2">
              (Session: {tokenUsage.total})
            </span>
          )}
        </p>
      </div>

      {/* Dev Token Panel - Only for chancewoodle@gmail.com */}
      {user?.email === 'chancewoodle@gmail.com' && (
        <DevTokenPanel
          isOpen={showDevPanel}
          onClose={() => setShowDevPanel(false)}
          currentTokens={tokenUsage.total}
          tokenLimit={user && userUsage ? userUsage.total_tokens_granted : USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT}
          onAddTokens={handleAddTokens}
          onReset={handleResetTokens}
        />
      )}
    </div>
  );
}

export default function Home() {
  return (
    <TranscriptProvider>
      <EventProvider>
        <HomeContent />
      </EventProvider>
    </TranscriptProvider>
  );
}