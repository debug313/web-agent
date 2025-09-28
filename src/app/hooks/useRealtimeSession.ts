'use client';

import { useEffect, useRef, useState } from 'react';
import {
  RealtimeAgent,
  RealtimeSession,
  TransportEvent,
  OutputGuardrailTripwireTriggered,
  RealtimeItem,
} from '@openai/agents/realtime';
import { getToken } from '../server/token.action';
import { useEvent } from '@/app/contexts/EventContext';
import { useHandleSessionHistory } from '@/app/hooks/useHandleSessionHistory';

interface UseRealtimeSessionProps {
  agent: RealtimeAgent;
  guardrails: any[];
  onTokenUsageUpdate?: (event: any) => void;
  onLimitReached?: () => void;
  tokenUsage?: any;
  userRef?: React.MutableRefObject<any>;
  userUsageRef?: React.MutableRefObject<any>;
  saveTokenUsage?: (usage: any) => void;
  getUserTokenLimit?: (priceId: string | null) => number;
}

export function useRealtimeSession({
  agent,
  guardrails,
  onTokenUsageUpdate,
  onLimitReached,
  tokenUsage,
  userRef,
  userUsageRef,
  saveTokenUsage,
  getUserTokenLimit,
}: UseRealtimeSessionProps) {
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

  // Ref to access current token usage in event handlers (prevents closure issues)
  const tokenUsageRef = useRef(tokenUsage);
  useEffect(() => {
    tokenUsageRef.current = tokenUsage;
  }, [tokenUsage]);

  // Function to create a new session with all event handlers
  const createSession = () => {
    // Clean up any existing session first
    if (session.current) {
      console.log('Cleaning up existing session before creating new one');
      session.current.close();
      session.current = null;
    }

    console.log('Creating new RealtimeSession');
    session.current = new RealtimeSession(agent, {
      model: 'gpt-realtime',
      outputGuardrails: guardrails,
      outputGuardrailSettings: {
        debounceTextLength: 200,
      },
    });

    session.current.on('transport_event', (event: any) => {
      setEvents((events) => [...events, event]);
      // Log to EventContext as well
      logServerEvent(event as Record<string, any>);

      // Handle token usage tracking
      if (event.type === 'response.done' && event.response?.usage) {
        const usage = event.response.usage;

        // Calculate updated token usage using ref to avoid closure issues
        const currentTokens = tokenUsageRef.current || { textInput: 0, textInputCached: 0, textOutput: 0, audioInput: 0, audioInputCached: 0, audioOutput: 0, total: 0 };
        const updated = {
          textInput: currentTokens.textInput + (usage.input_tokens || 0),
          textInputCached: currentTokens.textInputCached + (usage.input_token_details?.cached_tokens || 0),
          textOutput: currentTokens.textOutput + (usage.output_tokens || 0),
          audioInput: currentTokens.audioInput + (usage.input_token_details?.audio_tokens || 0),
          audioInputCached: currentTokens.audioInputCached + (usage.input_token_details?.cached_tokens_audio || 0),
          audioOutput: currentTokens.audioOutput + (usage.output_token_details?.audio_tokens || 0),
          total: 0, // Will be calculated below
        };

        // Calculate total excluding cached tokens (they're already included in the main counts)
        updated.total = updated.textInput + updated.textOutput + updated.audioInput + updated.audioOutput;

        // Update token usage via callback
        if (onTokenUsageUpdate) {
          onTokenUsageUpdate(updated);
        }

        console.log('Token usage updated:', updated);

        // Check token limits and disconnect if exceeded
        if (userRef?.current && userUsageRef?.current && getUserTokenLimit) {
          let tokenLimit = getUserTokenLimit(userUsageRef.current.stripe_price_id);

          if (updated.total >= tokenLimit) {
            // Disconnect and show modal
            setTimeout(() => {
              session.current?.close();
              session.current = null;  // Properly null the reference after closing
              setIsConnected(false);
              if (onLimitReached) {
                onLimitReached();
              }

              // Save final token usage
              if (saveTokenUsage) {
                saveTokenUsage(updated);
              }

              logClientEvent({
                type: 'disconnected_limit_reached',
                tokenUsage: updated.total,
                tokenLimit
              });
            }, 100);
          } else {
            // Save intermediate token usage
            if (saveTokenUsage) {
              saveTokenUsage(updated);
            }
          }
        }
      }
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
        logServerEvent({
          type: 'tool_approval_requested',
          tool: approvalRequest.approvalItem.rawItem.name,
          arguments: approvalRequest.approvalItem.rawItem.arguments,
        });

        const approved = window.confirm(
          `Approve tool call: ${approvalRequest.approvalItem.rawItem.name}?`,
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
  };

  // Initialize session on mount
  useEffect(() => {
    createSession();

    // Cleanup function to close session on unmount
    return () => {
      if (session.current) {
        console.log('Cleaning up RealtimeSession on unmount');
        session.current.close();
        session.current = null;
      }
    };
  }, []);  // No dependencies - session should only be created once on mount

  // Connect function
  const connect = async () => {
    if (isConnected) {
      await session.current?.close();
      session.current = null;  // Properly null the reference after closing
      setIsConnected(false);
      logClientEvent({ type: 'disconnected' });
    } else {
      // Ensure session exists before attempting to connect
      if (!session.current) {
        console.log('No session exists, creating new session before connecting');
        createSession();
      }

      // Check again to ensure session was created successfully
      if (!session.current) {
        console.error('Failed to create session');
        logServerEvent({
          type: 'connection_error',
          error: 'Failed to create session'
        });
        return;
      }

      const token = await getToken();
      try {
        // Now we can safely connect since session.current exists
        await session.current.connect({
          apiKey: token,
        });
        // Only set connected state on successful connection
        setIsConnected(true);
        logServerEvent({
          type: 'connection_established',
          model: 'gpt-realtime'
        });
      } catch (error) {
        console.error('Failed to connect:', error);
        logServerEvent({
          type: 'connection_error',
          error: error instanceof Error ? error.message : String(error)
        });
      }
    }
  };

  // Mute/unmute function
  const toggleMute = async () => {
    if (isMuted) {
      await session.current?.mute(false);
      setIsMuted(false);
      logClientEvent({ type: 'unmuted' });
    } else {
      await session.current?.mute(true);
      setIsMuted(true);
      logClientEvent({ type: 'muted' });
    }
  };

  // Send text message function
  const handleSendText = () => {
    if (!userText.trim() || !isConnected || !session.current) return;

    // Send text message using the existing sendMessage method
    session.current.sendMessage(userText.trim());

    // Clear the input
    setUserText('');

    // Log the event
    logClientEvent({
      type: 'text_message_sent',
      message: userText.trim()
    });
  };

  // Add image function
  const addImage = (dataUrl: string) => {
    if (!session.current) return;
    session.current.addImage(dataUrl, { triggerResponse: false });
  };

  return {
    // State
    isConnected,
    isMuted,
    outputGuardrailResult,
    events,
    history,
    mcpTools,
    userText,

    // State setters
    setUserText,

    // Actions
    connect,
    toggleMute,
    handleSendText,
    addImage,
    createSession,

    // Session ref for direct access if needed
    sessionRef: session,
  };
}