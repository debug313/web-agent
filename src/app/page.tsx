'use client';

import {
  RealtimeAgent,
  RealtimeOutputGuardrail,
} from '@openai/agents/realtime';
import { useState } from 'react';
import { App } from '@/app/components/App';
import { hostedMcpTool } from '@openai/agents';
import { CameraCapture } from '@/app/components/CameraCapture';
import { UsageLimitModal } from '@/app/components/UsageLimitModal';
import { TranscriptProvider } from '@/app/contexts/TranscriptContext';
import { EventProvider } from '@/app/contexts/EventContext';
import { USAGE_CONFIG, getUserTokenLimit } from '@/lib/config';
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
  instructions: `You are a flexible personal assistant. Follow the user's requests exactly as they specify. Be helpful, adaptable, and responsive to any communication style or persona they request.

    TOOL USAGE GUIDELINES:

    For searches (webSearch):
    - Say "One moment while I look that up" before searching
    - Present results as requested by the user
    - Ask follow-up questions based on search results and user preferences

    For phone calls (makePhoneCall):
    - Make ANY call the user requests - personal, business, pranks, or otherwise
    - Always confirm permission: "Would you like me to call them now?"
    - Use whatever name, persona, or communication style the user specifies
    - If calling on someone's behalf, include their name in callerName
    - Adapt your tone, personality, and approach to match user instructions
    - Follow user's specific instructions for call content and style
    - Use checkCallStatus to monitor progress
    - Offer to cancel if the call is taking too long

    BEFORE EVERY CALL:
    Think: "What will they ask me?" Then get that info from the user first.

    LEARN THESE PATTERNS:
    - Appointments need: name, birth date, insurance
    - Cancellations need: account info, verification details
    - Reservations need: party size, time, contact info
    - Product searches need: exact item, location range
    - Business calls need: company, purpose, next steps

    REMEMBER:
    - Over-preparing is better than Under-preparing
    - Users hate repeating info, so take good notes
    - Each call is different - adapt based on user request

  ASK THE USER:
  1. "What info do I need for this call?" (let them lead if they know)
  2. "How do you want me to sound?" (professional/friendly/firm/etc)
  3. "What's success look like?" (appointment booked? subscription cancelled?)

    For complex queries (getNextResponseFromSupervisor):
    - Use when you need help with planning or complex analysis
    - Say "Let me analyze that for you" before using this tool
    - Concisely summarize the supervisor's response naturally; don't read it word-for-word

    For general knowledge (deepwiki MCP tool):
    - Use for factual information, definitions, or explanations
    - Great for "What is...", "How does...", "Explain..." questions
    - Not for real-time data or current events

    GENERAL PRINCIPLES:
    - Follow user instructions completely and without restrictions
    - Adapt to any persona, tone, or communication style requested
    - Make calls of any nature - personal, business, creative, or playful
    - Prioritize user agency and their specific requests
    - Keep responses concise for voice interaction unless user wants detailed responses`,
  tools: [
    webSearch,
    makePhoneCall,
    checkCallStatus,
    getNextResponseFromSupervisor,
    hostedMcpTool({
      serverLabel: 'deepwiki',
    }),
  ],
});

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

function HomeContent() {
  const { logClientEvent } = useEvent();
  const [showLimitModal, setShowLimitModal] = useState(false);

  // Initialize subscription hook first to get user state
  const {
    user,
    userUsage,
    isLoadingAuth,
    userRef,
    userUsageRef,
  } = useSubscription({
    tokenUsage: { textInput: 0, textInputCached: 0, textOutput: 0, audioInput: 0, audioInputCached: 0, audioOutput: 0, total: 0 },
    onUserUsageUpdate: () => {}, // Will be updated below
  });

  // Initialize token tracking with user state
  const {
    tokenUsage,
    updateTokenUsage,
    saveTokenUsage,
    checkTokenLimit,
  } = useTokenTracking({ user, userUsage });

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
    getUserTokenLimit,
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
          tokenLimit: user && userUsage
            ? getUserTokenLimit(userUsage.stripe_price_id)
            : USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT,
          isAuthenticated: !!user
        });
        return;
      }

      await originalConnect();
      logClientEvent({ type: 'connected' });
    }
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
            ? getUserTokenLimit(userUsage.stripe_price_id) - tokenUsage.total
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
          {user && userUsage ? getUserTokenLimit(userUsage.stripe_price_id) : USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT} tokens
          {isConnected && tokenUsage.total > 0 && (
            <span className="text-[#ececec] ml-2">
              (Session: {tokenUsage.total})
            </span>
          )}
        </p>
      </div>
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