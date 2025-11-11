'use client';

import {
  RealtimeAgent,
  RealtimeOutputGuardrail,
  RealtimeItem,
} from '@openai/agents/realtime';
import { useState, useRef, useEffect, useCallback, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { App } from '@/app/components/App';
import { supabase } from '@/lib/supabase';
import { initDebugMode, debugLog } from '@/lib/debug';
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

## Language
- Always speak English by default
- Only switch to another language if the user explicitly asks (e.g., "speak Spanish", "habla español")
- If unsure what language to use, ask the user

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

**Location parameter:**
- INCLUDE location when: User mentions a place ("in Boston", "near me", "Rockwall Texas") OR query needs location context (weather, local businesses)
- OMIT location when: Global queries (news, facts, general information that isn't location-specific)
- If query needs location but user didn't provide one: Ask the user for their location first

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
  const router = useRouter();
  const searchParams = useSearchParams();
  const { logClientEvent } = useEvent();
  const [showLimitModal, setShowLimitModal] = useState(false);
  const [showDevPanel, setShowDevPanel] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  const [showDebugButton, setShowDebugButton] = useState(false);
  const [showCameraModal, setShowCameraModal] = useState(false);
  const [currentChatSessionId, setCurrentChatSessionId] = useState<string | null>(null);
  const [initialMessages, setInitialMessages] = useState<RealtimeItem[] | null>(null);
  const [shouldAutoConnect, setShouldAutoConnect] = useState(false);

  // Title click detection (10 clicks in 3 seconds for debug button + dev panel)
  const titleClickCount = useRef(0);
  const lastTitleClickTime = useRef(0);

  // Initialize subscription hook first to get user state
  // LEGACY 2025-10-18: Anonymous users no longer supported - localStorage loading disabled
  // Load anonymous token usage from localStorage before hooks (for transfer on signup)
  // const getInitialTokenUsage = () => {
  //   if (typeof window === 'undefined') return { textInput: 0, textInputCached: 0, textOutput: 0, audioInput: 0, audioInputCached: 0, audioOutput: 0, total: 0 };
  //
  //   const storedTokens = localStorage.getItem('token_usage');
  //   if (storedTokens) {
  //     try {
  //       return JSON.parse(storedTokens);
  //     } catch (e) {
  //       console.error('Failed to parse stored token usage:', e);
  //     }
  //   }
  //   return { textInput: 0, textInputCached: 0, textOutput: 0, audioInput: 0, audioInputCached: 0, audioOutput: 0, total: 0 };
  // };

  const {
    user,
    userUsage,
    isLoadingAuth,
    userRef,
    userUsageRef,
  } = useSubscription({
    tokenUsage: { textInput: 0, textInputCached: 0, textOutput: 0, audioInput: 0, audioInputCached: 0, audioOutput: 0, total: 0 }, // Start fresh - no localStorage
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
    initialMessages: initialMessages || undefined,
    // LEGACY 10-4-25: Removed getUserTokenLimit - now using database total_tokens_granted directly
    // getUserTokenLimit,
  });

  // Chat session management helpers
  // Memoized to prevent connect function from recreating on every render
  const createChatSession = useCallback(async (userId: string): Promise<string> => {
    // TODO: TEMPORARY YC DEMO BYPASS - DELETE AFTER YC APPLICATION REVIEW
    // Skip database session creation for demo users
    if (userId.startsWith('demo-user-')) {
      debugLog('[DEMO] Skipping chat session creation for demo user');
      return 'demo-session-' + Date.now();
    }
    // END YC DEMO BYPASS

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      throw new Error('No session available');
    }

    const response = await fetch('/api/chat-sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`
      },
      body: JSON.stringify({ userId })
    });
    const { id } = await response.json();
    return id;
  }, []); // Empty deps - pure function, only uses parameters and stable imports

  const saveChatSession = useCallback(async (sessionId: string | null, messages: RealtimeItem[]) => {
    if (!sessionId || messages.length === 0) return;

    // TODO: TEMPORARY YC DEMO BYPASS - DELETE AFTER YC APPLICATION REVIEW
    // Skip saving chat sessions for demo users
    if (sessionId.startsWith('demo-session-')) {
      debugLog('[DEMO] Skipping chat session save for demo user');
      return;
    }
    // END YC DEMO BYPASS

    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      console.error('No session available - cannot save chat session');
      return;
    }

    await fetch('/api/chat-sessions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session.access_token}`
      },
      body: JSON.stringify({ sessionId, messages })
    });
  }, []); // Empty deps - pure function, only uses parameters and stable imports

  // Enhanced connect function with token limit checking and chat session management
  // Wrapped in useCallback to prevent recreation on every render
  const connect = useCallback(async () => {
    const callId = Math.random().toString(36).substring(7);
    debugLog(`[PAGE-CONNECT-${callId}] Called`, {
      isConnected,
      hasInitialMessages: !!initialMessages,
      initialMessagesLength: initialMessages?.length,
      currentChatSessionId
    });

    if (isConnected) {
      // Disconnecting - save token usage and chat history
      debugLog('[CONNECT] Disconnecting - saving state');
      if (tokenUsage.total > 0) {
        await saveTokenUsage(tokenUsage);
      }

      // Save chat session if there are messages
      if (history && history.length > 0 && user) {
        await saveChatSession(currentChatSessionId, history);
      }

      await originalConnect();
      logClientEvent({ type: 'disconnected' });
      debugLog('[CONNECT] Disconnected');
    } else {
      debugLog('[CONNECT] Connecting - checking auth and limits');

      // AUTH GATE 2025-10-18: Require email before connecting
      if (!user) {
        debugLog('[CONNECT] Blocked - no user authentication');
        setShowLimitModal(true);  // Show "Sign in to use Agent Alex" modal
        logClientEvent({
          type: 'connection_blocked_auth_required',
          message: 'User must authenticate before connecting'
        });
        return;  // Block connection
      }

      // Check token limits before connecting
      const { isAtLimit } = checkTokenLimit();

      if (isAtLimit) {
        debugLog('[CONNECT] Blocked - token limit reached');
        setShowLimitModal(true);
        logClientEvent({
          type: 'connection_blocked_token_limit',
          currentTokens: tokenUsage.total,
          // 10-4-25: Use database total_tokens_granted for accurate limit logging
          tokenLimit: user && userUsage
            ? userUsage.total_tokens_granted
            // LEGACY 10-4-25: ? getUserTokenLimit(userUsage.stripe_price_id)
            : USAGE_CONFIG.TOTAL_FREE_TOKENS,  // Changed from ANONYMOUS_TOKEN_LIMIT
          isAuthenticated: !!user
        });
        return;
      }

      // Create new chat session
      debugLog('[CONNECT] Creating new chat session');
      const sessionId = await createChatSession(user.id);
      setCurrentChatSessionId(sessionId);
      debugLog('[CONNECT] Created session ID:', sessionId);

      debugLog('[CONNECT] Calling originalConnect()');
      await originalConnect();
      logClientEvent({ type: 'connected', chatSessionId: sessionId });
      debugLog('[CONNECT] Connected successfully');
    }
  }, [
    isConnected,
    initialMessages,
    currentChatSessionId,
    tokenUsage,
    saveTokenUsage,
    history,
    user,
    saveChatSession,
    originalConnect,
    logClientEvent,
    checkTokenLimit,
    userUsage,
    createChatSession
  ]);

  // Track when originalConnect function reference changes (for debugging)
  useEffect(() => {
    const ref = Math.random().toString(36).substring(7);
    debugLog(`[ORIGINAL-CONNECT-REF-${ref}] originalConnect function reference changed/created`);
    return () => {
      debugLog(`[ORIGINAL-CONNECT-REF-${ref}] originalConnect function reference cleanup`);
    };
  }, [originalConnect]);

  // Track when connect function reference changes (for debugging)
  useEffect(() => {
    const connectRef = Math.random().toString(36).substring(7);
    debugLog(`[CONNECT-REF-${connectRef}] connect function reference changed/created`);
    return () => {
      debugLog(`[CONNECT-REF-${connectRef}] connect function reference cleanup`);
    };
  }, [connect]);

  // Initialize debug mode from URL parameter
  useEffect(() => {
    initDebugMode();
  }, []);

  // Resume session from query parameter
  useEffect(() => {
    const resumeId = searchParams.get('resume');
    debugLog('[RESUME] Effect triggered', { resumeId, hasUser: !!user });

    if (resumeId && user) {
      // Fetch session data
      const fetchSession = async () => {
        try {
          debugLog('[RESUME] Fetching session data for ID:', resumeId);
          const { data: { session: authSession } } = await supabase.auth.getSession();
          if (!authSession) {
            debugLog('[RESUME] No auth session, aborting');
            return;
          }

          const response = await fetch(`/api/chat-sessions/${resumeId}`, {
            headers: {
              'Authorization': `Bearer ${authSession.access_token}`
            }
          });

          if (response.ok) {
            const data = await response.json();
            debugLog('[RESUME] Session data loaded', {
              messageCount: data.messages?.length || 0,
              hasMessages: !!data.messages
            });
            setInitialMessages(data.messages || []);
            setShouldAutoConnect(true);
            debugLog('[RESUME] Set shouldAutoConnect=true, cleaning URL');
            // Clean URL
            router.replace('/');
            logClientEvent({
              type: 'resume_session_loaded',
              sessionId: resumeId,
              messageCount: data.messages?.length || 0
            });
          } else {
            debugLog('[RESUME] Failed to fetch session, status:', response.status);
          }
        } catch (error) {
          console.error('Failed to load session for resume:', error);
          logClientEvent({
            type: 'resume_session_failed',
            sessionId: resumeId,
            error: error instanceof Error ? error.message : String(error)
          });
        }
      };

      fetchSession();
    }
  }, [searchParams, user, router, logClientEvent]);

  // Auto-connect after loading resume messages
  useEffect(() => {
    const effectId = Math.random().toString(36).substring(7);
    debugLog(`[AUTO-CONNECT-${effectId}] Effect triggered`, {
      shouldAutoConnect,
      hasInitialMessages: !!initialMessages,
      initialMessagesLength: initialMessages?.length,
      isConnected,
      hasUser: !!user,
      willAutoConnect: shouldAutoConnect && initialMessages && user
    });

    if (shouldAutoConnect && initialMessages && user) {
      debugLog(`[AUTO-CONNECT-${effectId}] ========== RESUME FLOW START ==========`);
      debugLog(`[AUTO-CONNECT-${effectId}] Timestamp:`, Date.now());
      setShouldAutoConnect(false);
      debugLog(`[AUTO-CONNECT-${effectId}] Set shouldAutoConnect=false to prevent re-trigger`);

      const resumeWithCleanup = async () => {
        debugLog(`[AUTO-CONNECT-${effectId}] resumeWithCleanup function started`);

        // DEFENSIVE: If still connected, force full disconnect first
        debugLog(`[AUTO-CONNECT-${effectId}] Checking if already connected:`, isConnected);
        if (isConnected) {
          debugLog(`[AUTO-CONNECT-${effectId}] DEFENSIVE DISCONNECT - Still connected, forcing disconnect before resume`);
          debugLog(`[AUTO-CONNECT-${effectId}] Calling connect() to trigger disconnect path (isConnected=true)`);
          const startTime = Date.now();

          await connect(); // Disconnect (isConnected=true branch)

          const disconnectTime = Date.now() - startTime;
          debugLog(`[AUTO-CONNECT-${effectId}] Disconnect completed in`, disconnectTime, 'ms');
          debugLog(`[AUTO-CONNECT-${effectId}] Waiting 200ms for WebRTC cleanup...`);

          await new Promise(resolve => setTimeout(resolve, 200)); // Wait for cleanup

          debugLog(`[AUTO-CONNECT-${effectId}] 200ms wait complete, total time since disconnect:`, Date.now() - startTime, 'ms');
        } else {
          debugLog(`[AUTO-CONNECT-${effectId}] Not connected, skipping defensive disconnect`);
        }

        // Now connect fresh
        debugLog(`[AUTO-CONNECT-${effectId}] ========== CONNECTING FRESH SESSION ==========`);
        debugLog(`[AUTO-CONNECT-${effectId}] Timestamp before connect:`, Date.now());
        debugLog(`[AUTO-CONNECT-${effectId}] Connecting with initialMessages count:`, initialMessages.length);
        debugLog(`[AUTO-CONNECT-${effectId}] isConnected state before connect:`, isConnected);

        const connectStartTime = Date.now();
        await connect();
        const connectTime = Date.now() - connectStartTime;

        debugLog(`[AUTO-CONNECT-${effectId}] Connect completed in`, connectTime, 'ms');
        debugLog(`[AUTO-CONNECT-${effectId}] ========== RESUME FLOW END ==========`);
      };

      debugLog(`[AUTO-CONNECT-${effectId}] Starting resumeWithCleanup async function`);
      resumeWithCleanup().catch((error) => {
        debugLog(`[AUTO-CONNECT-${effectId}] ERROR in resumeWithCleanup:`, error);
      });
    } else {
      debugLog(`[AUTO-CONNECT-${effectId}] Conditions not met for auto-connect`);
    }

    return () => {
      debugLog(`[AUTO-CONNECT-${effectId}] Effect cleanup called`);
    };
  }, [shouldAutoConnect, initialMessages, isConnected, user, connect]);

  // Title click handler (10 clicks in 3 seconds for debug button + dev panel)
  const handleTitleClick = () => {
    const now = Date.now();
    const timeSinceLastClick = now - lastTitleClickTime.current;

    // Reset counter if more than 3 seconds between clicks
    if (timeSinceLastClick > 3000) {
      titleClickCount.current = 1;
    } else {
      titleClickCount.current++;
    }

    lastTitleClickTime.current = now;

    // After 10 clicks: Show debug button for everyone, dev panel only for whitelisted
    if (titleClickCount.current >= 10) {
      setShowDebugButton(true);

      // Dev panel only for whitelisted email
      if (user?.email === 'chancewoodle@gmail.com') {
        setShowDevPanel(true);
      }

      titleClickCount.current = 0;
    }
  };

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

  // Save chat history on tab close or refresh
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (history && history.length > 0 && user && currentChatSessionId) {
        // Use sendBeacon for reliable save on page unload
        const payload = JSON.stringify({
          sessionId: currentChatSessionId,
          messages: history
        });
        navigator.sendBeacon('/api/chat-sessions', payload);
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [history, user, currentChatSessionId]);

  // Menu handlers
  const handleHistoryClick = () => {
    router.push('/history');
  };

  const handleNewChat = async () => {
    // Disconnect current session if connected
    if (isConnected) {
      await connect(); // This will trigger disconnect logic
    }
    // Clear session ID to start fresh
    setCurrentChatSessionId(null);
  };

  if (isLoadingAuth) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-white">Loading...</div>
      </div>
    );
  }

  // Format token display string
  const tokenDisplayString = user ? (
    `${user.email?.split('@')[0]}: ${tokenUsage.total}/${user && userUsage ? userUsage.total_tokens_granted : USAGE_CONFIG.TOTAL_FREE_TOKENS}`
  ) : (
    `Not signed in`  // No anonymous users - must sign in
  );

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
        showDebug={showDebug}
        showDebugButton={showDebugButton}
        onTitleClick={handleTitleClick}
        onCameraClick={() => setShowCameraModal(true)}
        onHistoryClick={handleHistoryClick}
        onNewChat={handleNewChat}
        tokenDisplay={tokenDisplayString}
      />

      {/* Camera Modal */}
      {showCameraModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80">
          <div className="relative bg-[#1a1a1a] rounded-lg max-w-2xl w-full mx-4">
            <button
              onClick={() => setShowCameraModal(false)}
              className="absolute top-4 right-4 z-10 p-2 rounded-full bg-[#2f2f2f] hover:bg-[#3a3a3a] transition-colors"
            >
              <svg className="w-5 h-5 text-[#ececec]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <CameraCapture
              disabled={!isConnected}
              onCapture={addImage}
            />
          </div>
        </div>
      )}

      {/* Usage Limit Modal */}
      <UsageLimitModal
        isOpen={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        remainingTokens={
          user && userUsage
            // 10-4-25: Use database total_tokens_granted for modal remaining tokens display
            ? userUsage.total_tokens_granted - tokenUsage.total
            // LEGACY 10-4-25: ? getUserTokenLimit(userUsage.stripe_price_id) - tokenUsage.total
            : USAGE_CONFIG.TOTAL_FREE_TOKENS - tokenUsage.total  // Changed from ANONYMOUS_TOKEN_LIMIT
        }
        user={user}
        userUsage={userUsage}
      />

      {/* Dev Token Panel - Only for chancewoodle@gmail.com */}
      {user?.email === 'chancewoodle@gmail.com' && (
        <DevTokenPanel
          isOpen={showDevPanel}
          onClose={() => setShowDevPanel(false)}
          currentTokens={tokenUsage.total}
          tokenLimit={user && userUsage ? userUsage.total_tokens_granted : USAGE_CONFIG.TOTAL_FREE_TOKENS}  // Changed from ANONYMOUS_TOKEN_LIMIT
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
        <Suspense fallback={<div className="flex items-center justify-center min-h-screen"><div className="text-white">Loading...</div></div>}>
          <HomeContent />
        </Suspense>
      </EventProvider>
    </TranscriptProvider>
  );
}