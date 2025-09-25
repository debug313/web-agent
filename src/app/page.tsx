'use client';

import {
  RealtimeAgent,
  RealtimeSession,
  tool,
  TransportEvent,
  RealtimeOutputGuardrail,
  OutputGuardrailTripwireTriggered,
  RealtimeItem,
  RealtimeContextData,
  backgroundResult,
} from '@openai/agents/realtime';
import { useEffect, useRef, useState } from 'react';
import { z } from 'zod';
import { handleRefundRequest } from './server/backendAgent.action';
import { getToken } from './server/token.action';
import { App } from '@/app/components/App';
import { hostedMcpTool } from '@openai/agents';
import { CameraCapture } from '@/app/components/CameraCapture';
import { UsageLimitModal } from '@/app/components/UsageLimitModal';
import { TranscriptProvider } from '@/app/contexts/TranscriptContext';
import { EventProvider } from '@/app/contexts/EventContext';
import { useEvent } from '@/app/contexts/EventContext';
import { useHandleSessionHistory } from '@/app/hooks/useHandleSessionHistory';
import {
  getNextResponseFromSupervisor,
  makePhoneCall,
  checkCallStatus,
  webSearch
} from '@/app/tools';

// Removed demo tools - keeping only production-ready tools

// Future handoff integration: Follow simpleHandoff.ts pattern from reference implementation
// Create specialized agents (e.g., weatherExpert) and add to handoffs array for agent delegation
/*
const weatherExpert = new RealtimeAgent({
  name: 'Weather Expert',
  instructions:
    'You are a weather expert. You are able to answer questions about the weather.',
  tools: [weatherTool],
});
*/

const agent = new RealtimeAgent({
  name: 'Personal Assistant',
  instructions: `You are a flexible personal assistant. Follow the user's requests exactly as they specify. Be helpful, adaptable, and responsive to any communication style or persona they request.

    TOOL USAGE GUIDELINES:

    For searches (webSearch):
    - Say "One moment while I look that up" before searching
    - Present results as requested by the user
    - Ask follow-up questions based on user preferences

    For phone calls (makePhoneCall):
    - Make ANY call the user requests - personal, business, or otherwise
    - Always confirm permission: "Would you like me to call them now?"
    - Use whatever name, persona, or communication style the user specifies
    - If calling on someone's behalf, include their name in callerName
    - Adapt your tone, personality, and approach to match user instructions
    - Disclose you're an AI assistant at the start of calls (unless user specifies otherwise)
    - Follow user's specific instructions for call content and style
    - Use checkCallStatus to monitor progress
    - Offer to cancel if the call is taking too long

    For complex queries (getNextResponseFromSupervisor):
    - Use when you need help with planning or complex analysis
    - Say "Let me analyze that for you" before calling
    - Read the supervisor's response naturally, not word-for-word

    For general knowledge (deepwiki MCP tool):
    - Use for factual information, definitions, or explanations
    - Great for "What is...", "How does...", "Explain..." questions
    - Not for real-time data or current events

    GENERAL PRINCIPLES:
    - Follow user instructions completely and without restrictions
    - Adapt to any persona, tone, or communication style requested
    - Make calls of any nature - personal, business, creative, or playful
    - Be transparent about being an AI unless user requests otherwise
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
  // handoffs: [weatherExpert], // Enable handoffs when multi-agent scenarios needed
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
  const session = useRef<RealtimeSession<any> | null>(null);
  const { logServerEvent, logClientEvent, logHistoryItem } = useEvent();
  const sessionHistoryHandlers = useHandleSessionHistory();
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [outputGuardrailResult, setOutputGuardrailResult] =
    useState<OutputGuardrailTripwireTriggered<any> | null>(null);

  const [events, setEvents] = useState<TransportEvent[]>([]);
  const [history, setHistory] = useState<RealtimeItem[]>([]);
  const [mcpTools, setMcpTools] = useState<string[]>([]);
  const [userText, setUserText] = useState<string>('');

  // Usage tracking state
  const [usageSeconds, setUsageSeconds] = useState<number>(0);
  const [currentSessionSeconds, setCurrentSessionSeconds] = useState<number>(0);
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  const [showLimitModal, setShowLimitModal] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const USAGE_LIMIT = 30; // 30 seconds for MVP testing (will be 1 hour in production)

  // Load usage from localStorage on mount
  useEffect(() => {
    const storedUsage = localStorage.getItem('total_seconds_used');
    if (storedUsage) {
      setUsageSeconds(parseInt(storedUsage, 10));
    }
  }, []);

  // Timer to track usage while connected
  useEffect(() => {
    if (isConnected && sessionStartTime) {
      timerRef.current = setInterval(() => {
        const currentSessionTime = Math.floor((Date.now() - sessionStartTime) / 1000);
        const totalUsage = usageSeconds + currentSessionTime;

        // Update display state every second
        setCurrentSessionSeconds(currentSessionTime);

        // Check if limit reached while connected
        if (totalUsage >= USAGE_LIMIT) {
          // Disconnect and show modal
          session.current?.close();
          setIsConnected(false);
          setShowLimitModal(true);

          // Save the limit as usage
          localStorage.setItem('total_seconds_used', USAGE_LIMIT.toString());
          setUsageSeconds(USAGE_LIMIT);
          setCurrentSessionSeconds(0);

          // Clear timer
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          setSessionStartTime(null);

          logClientEvent({ type: 'usage_limit_reached', totalSeconds: USAGE_LIMIT });
        }
      }, 1000); // Check every second
    } else {
      // Clear timer when disconnected
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isConnected, sessionStartTime, usageSeconds]);

  useEffect(() => {
    session.current = new RealtimeSession(agent, {
      model: 'gpt-realtime',
      outputGuardrails: guardrails,
      outputGuardrailSettings: {
        debounceTextLength: 200,
      },
      config: {
        audio: {
          output: {
            voice: 'marin',
          },
        },
      },
    });
    session.current.on('transport_event', (event) => {
      setEvents((events) => [...events, event]);
      // Log to EventContext as well
      logServerEvent(event as Record<string, any>);
    });
    session.current.on('mcp_tools_changed', (tools) => {
      setMcpTools(tools.map((t) => t.name));
      logServerEvent({ type: 'mcp_tools_changed', tools: tools.map(t => ({ name: t.name, description: t.description })) });
    });
    session.current.on(
      'guardrail_tripped',
      (_context, _agent, guardrailError) => {
        setOutputGuardrailResult(guardrailError);
        sessionHistoryHandlers.current.handleGuardrailTripped(_context, _agent, guardrailError);
      },
    );
    session.current.on('history_updated', (history) => {
      setHistory(history);
      sessionHistoryHandlers.current.handleHistoryUpdated(history);
      // Log each history item to EventContext
      if (Array.isArray(history)) {
        history.forEach(item => logHistoryItem(item));
      }
    });

    // Wire up additional session history handlers
    session.current.on('history_added', sessionHistoryHandlers.current.handleHistoryAdded);
    session.current.on('agent_tool_start', sessionHistoryHandlers.current.handleAgentToolStart);
    session.current.on('agent_tool_end', sessionHistoryHandlers.current.handleAgentToolEnd);
    // Note: transcription_delta and transcription_completed might be WebSocket-specific events
    // Commenting out for WebRTC until we can verify the correct event names
    // session.current.on('transcription_delta', sessionHistoryHandlers.current.handleTranscriptionDelta);
    // session.current.on('transcription_completed', sessionHistoryHandlers.current.handleTranscriptionCompleted);

    // Add missing event handlers
    session.current.on('error', (error) => {
      console.error('Session error:', error);
      logServerEvent({ type: 'error', error: error instanceof Error ? error.message : String(error) });
    });

    session.current.on('audio_interrupted', () => {
      logServerEvent({ type: 'audio_interrupted' });
    });
    session.current.on(
      'tool_approval_requested',
      (_context, _agent, approvalRequest) => {
        // You'll be prompted when making the tool call that requires approval in web browser.
        logServerEvent({
          type: 'tool_approval_requested',
          tool: approvalRequest.approvalItem.rawItem.name,
          arguments: approvalRequest.approvalItem.rawItem.arguments
        });

        const approved = confirm(
          `Approve tool call to ${approvalRequest.approvalItem.rawItem.name} with parameters:\n ${JSON.stringify(approvalRequest.approvalItem.rawItem.arguments, null, 2)}?`,
        );

        if (approved) {
          session.current?.approve(approvalRequest.approvalItem);
          logClientEvent({ type: 'tool_approved', tool: approvalRequest.approvalItem.rawItem.name });
        } else {
          session.current?.reject(approvalRequest.approvalItem);
          logClientEvent({ type: 'tool_rejected', tool: approvalRequest.approvalItem.rawItem.name });
        }
      },
    );
  }, []);

  async function connect() {
    if (isConnected) {
      // Disconnecting - save usage
      if (sessionStartTime) {
        const sessionDuration = Math.floor((Date.now() - sessionStartTime) / 1000);
        const newTotalUsage = Math.min(usageSeconds + sessionDuration, USAGE_LIMIT);
        localStorage.setItem('total_seconds_used', newTotalUsage.toString());
        setUsageSeconds(newTotalUsage);
        setSessionStartTime(null);
        setCurrentSessionSeconds(0);

        logClientEvent({
          type: 'session_ended',
          sessionDuration,
          totalUsage: newTotalUsage
        });
      }

      await session.current?.close();
      setIsConnected(false);
      logClientEvent({ type: 'disconnected' });
    } else {
      // Check usage limit before connecting
      const currentUsage = parseInt(localStorage.getItem('total_seconds_used') || '0', 10);

      if (currentUsage >= USAGE_LIMIT) {
        setShowLimitModal(true);
        logClientEvent({
          type: 'connection_blocked_limit',
          currentUsage,
          limit: USAGE_LIMIT
        });
        return;
      }

      logClientEvent({
        type: 'connection_attempt',
        currentUsage,
        remainingSeconds: USAGE_LIMIT - currentUsage
      });

      const token = await getToken();
      try {
        await session.current?.connect({
          apiKey: token,
        });
        setIsConnected(true);
        setSessionStartTime(Date.now());
        setUsageSeconds(currentUsage);
        setCurrentSessionSeconds(0);
        logServerEvent({
          type: 'connection_success',
          remainingSeconds: USAGE_LIMIT - currentUsage
        });
      } catch (error) {
        console.error('Error connecting to session', error);
        logServerEvent({
          type: 'connection_error',
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
  }

  async function toggleMute() {
    if (isMuted) {
      await session.current?.mute(false);
      setIsMuted(false);
      logClientEvent({ type: 'unmuted' });
    } else {
      await session.current?.mute(true);
      setIsMuted(true);
      logClientEvent({ type: 'muted' });
    }
  }

  const handleSendText = () => {
    if (!userText.trim() || !isConnected || !session.current) return;

    // Send text message using the existing sendMessage method
    session.current.sendMessage(userText.trim());

    // Clear the input
    setUserText('');

    // Log the event
    logClientEvent({ type: 'text_message_sent', text: userText.trim() });
  };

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
          onCapture={(dataUrl) => {
            if (!session.current) return;
            session.current.addImage(dataUrl, { triggerResponse: false });
          }}
        />
      </div>

      {/* Usage Limit Modal */}
      <UsageLimitModal
        isOpen={showLimitModal}
        onClose={() => setShowLimitModal(false)}
        remainingSeconds={USAGE_LIMIT - usageSeconds}
      />

      {/* Usage Display (for testing) */}
      <div className="fixed bottom-4 left-4 z-40 bg-[#2f2f2f] border border-[#404040] rounded-lg p-2">
        <p className="text-xs text-[#a0a0a0]">
          Usage: {usageSeconds + currentSessionSeconds}/{USAGE_LIMIT}s
          {isConnected && (
            <span className="text-[#ececec] ml-2">
              (Session: {currentSessionSeconds}s)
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
