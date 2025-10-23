'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import {
  RealtimeAgent,
  RealtimeSession,
  TransportEvent,
  OutputGuardrailTripwireTriggered,
  RealtimeItem,
  RealtimeOutputGuardrail,
} from '@openai/agents/realtime';
import { getToken } from '../server/token.action';
import { useEvent } from '@/app/contexts/EventContext';
import { useHandleSessionHistory } from '@/app/hooks/useHandleSessionHistory';
import { USAGE_CONFIG } from '@/lib/config';
import { debugLog } from '@/lib/debug';
import type { TokenUsage } from '@/app/hooks/useTokenTracking';
import type { User } from '@supabase/supabase-js';
import type { UserUsage } from '@/lib/supabase';

interface UseRealtimeSessionProps {
  agent: RealtimeAgent;
  guardrails: RealtimeOutputGuardrail[];
  onTokenUsageUpdate?: (event: TokenUsage) => void;
  onLimitReached?: () => void;
  tokenUsage?: TokenUsage;
  userRef?: React.MutableRefObject<User | null>;
  userUsageRef?: React.MutableRefObject<UserUsage | null>;
  saveTokenUsage?: (usage: TokenUsage) => void;
  initialMessages?: RealtimeItem[];
  // LEGACY 10-4-25: No longer needed - using database total_tokens_granted directly
  // getUserTokenLimit?: (priceId: string | null) => number;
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
  initialMessages,
  // LEGACY 10-4-25: Removed - now using userUsageRef.current.total_tokens_granted
  // getUserTokenLimit,
}: UseRealtimeSessionProps) {
  // Using 'any' for session metadata to match OpenAI reference implementation pattern
  // The SDK manages internal session state that we don't need to specify
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const session = useRef<RealtimeSession<any> | null>(null);
  const { logServerEvent, logClientEvent, logHistoryItem } = useEvent();
  const sessionHistoryHandlers = useHandleSessionHistory();

  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  // Using 'any' for guardrail metadata following OpenAI reference implementation
  // The guardrail metadata shape varies based on the specific guardrail implementation
  const [outputGuardrailResult, setOutputGuardrailResult] =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    useState<OutputGuardrailTripwireTriggered<any> | null>(null);
  const [events, setEvents] = useState<TransportEvent[]>([]);
  // Initialize history with previous messages for resume feature (displays immediately in UI)
  const [history, setHistory] = useState<RealtimeItem[]>(initialMessages || []);
  const [mcpTools, setMcpTools] = useState<string[]>([]);
  const [userText, setUserText] = useState<string>('');

  // Ref to access current token usage in event handlers (prevents closure issues)
  const tokenUsageRef = useRef(tokenUsage);
  useEffect(() => {
    tokenUsageRef.current = tokenUsage;
  }, [tokenUsage]);

  // Consolidated ref for all mutable callbacks (prevents stale closures)
  const callbacksRef = useRef({
    onTokenUsageUpdate,
    onLimitReached,
    saveTokenUsage,
    logServerEvent,
    logClientEvent,
    logHistoryItem,
  });

  // Keep callbacks ref synchronized with latest values
  useEffect(() => {
    callbacksRef.current = {
      onTokenUsageUpdate,
      onLimitReached,
      saveTokenUsage,
      logServerEvent,
      logClientEvent,
      logHistoryItem,
    };
  }, [onTokenUsageUpdate, onLimitReached, saveTokenUsage,
      logServerEvent, logClientEvent, logHistoryItem]);

  // Track whether initial messages have been loaded (for resume feature)
  const initialMessagesLoadedRef = useRef(false);

  // Reset the loaded flag when initialMessages changes (for multiple resume operations)
  useEffect(() => {
    initialMessagesLoadedRef.current = false;
    debugLog('[RESUME] Reset initialMessagesLoadedRef due to initialMessages change', {
      hasInitialMessages: !!initialMessages,
      messageCount: initialMessages?.length || 0
    });
  }, [initialMessages]);

  // Connection lock to prevent concurrent connection attempts
  const isConnectingRef = useRef(false);

  // Enhanced disconnect function that fully cleans up WebRTC resources
  // Stops ALL tracks (sender AND receiver) and nullifies session reference
  const forceFullDisconnect = () => {
    debugLog('========== FORCE FULL DISCONNECT START ==========');
    debugLog('[DISCONNECT] Timestamp:', Date.now());

    if (!session.current) {
      debugLog('[DISCONNECT] ERROR: session.current is NULL - nothing to disconnect');
      debugLog('========== FORCE FULL DISCONNECT END (EARLY EXIT) ==========');
      return;
    }

    debugLog('[DISCONNECT] session.current EXISTS');

    // Access underlying WebRTC peer connection
    // Using any because connectionState structure isn't fully typed
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const connectionState = (session.current as any)?.connectionState;
    debugLog('[DISCONNECT] connectionState exists:', !!connectionState);

    if (!connectionState) {
      debugLog('[DISCONNECT] WARNING: No connectionState found on session - WebRTC may not be initialized');
    }

    const peerConnection = connectionState?.peerConnection;
    debugLog('[DISCONNECT] peerConnection exists:', !!peerConnection);

    if (peerConnection) {
      debugLog('[DISCONNECT] peerConnection.connectionState:', peerConnection.connectionState);
      debugLog('[DISCONNECT] peerConnection.iceConnectionState:', peerConnection.iceConnectionState);
      debugLog('[DISCONNECT] peerConnection.signalingState:', peerConnection.signalingState);

      // Stop ALL sender tracks (microphone input)
      const senders = peerConnection.getSenders();
      debugLog('[DISCONNECT] Found', senders.length, 'sender track(s)');

      senders.forEach((sender: RTCRtpSender, index: number) => {
        if (sender.track) {
          debugLog(`[DISCONNECT] Sender ${index}: kind=${sender.track.kind}, readyState BEFORE=${sender.track.readyState}`);
          try {
            sender.track.stop();
            debugLog(`[DISCONNECT] Sender ${index}: readyState AFTER=${sender.track.readyState}`);
            if (sender.track.readyState !== 'ended') {
              debugLog(`[DISCONNECT] WARNING: Sender track ${index} did not end properly!`);
            }
          } catch (error) {
            debugLog(`[DISCONNECT] ERROR stopping sender track ${index}:`, error);
          }
        } else {
          debugLog(`[DISCONNECT] Sender ${index}: No track attached`);
        }
      });

      // Stop ALL receiver tracks (speaker output) - THIS IS CRITICAL
      // The SDK's close() doesn't do this, causing audio to continue playing
      const receivers = peerConnection.getReceivers();
      debugLog('[DISCONNECT] Found', receivers.length, 'receiver track(s)');

      receivers.forEach((receiver: RTCRtpReceiver, index: number) => {
        if (receiver.track) {
          debugLog(`[DISCONNECT] Receiver ${index}: kind=${receiver.track.kind}, readyState BEFORE=${receiver.track.readyState}`);
          try {
            receiver.track.stop();
            debugLog(`[DISCONNECT] Receiver ${index}: readyState AFTER=${receiver.track.readyState}`);
            if (receiver.track.readyState !== 'ended') {
              debugLog(`[DISCONNECT] WARNING: Receiver track ${index} did not end properly!`);
            }
          } catch (error) {
            debugLog(`[DISCONNECT] ERROR stopping receiver track ${index}:`, error);
          }
        } else {
          debugLog(`[DISCONNECT] Receiver ${index}: No track attached`);
        }
      });
    } else {
      debugLog('[DISCONNECT] CRITICAL: peerConnection is NULL - cannot stop tracks!');
      debugLog('[DISCONNECT] This means WebRTC connection was never established or already torn down');
    }

    // Close the session (closes transport/data channels)
    try {
      debugLog('[DISCONNECT] Calling session.current.close()');
      session.current.close();
      debugLog('[DISCONNECT] session.current.close() succeeded');
    } catch (error) {
      debugLog('[DISCONNECT] ERROR calling session.current.close():', error);
    }

    // DO NOT nullify session here - it should persist across connect/disconnect cycles
    // Per OpenAI SDK pattern: session object and event handlers persist, only WebRTC connection closes
    // Session will only be nullified on component unmount (see cleanup function)
    debugLog('[DISCONNECT] session.current.close() complete - session object persists for reconnection');
    debugLog('========== FORCE FULL DISCONNECT END (COMPLETE) ==========');
  };

  // Initialize session once on mount with all event handlers
  // Following OpenAI SDK pattern: create session once, reuse across connect/disconnect cycles
  useEffect(() => {
    debugLog('Creating RealtimeSession (once on mount)');
    session.current = new RealtimeSession(agent, {
      model: 'gpt-realtime',
      outputGuardrails: guardrails,
      outputGuardrailSettings: {
        debounceTextLength: 200,
      },
    });

    // Register all event handlers once - they persist across connect/disconnect cycles
    session.current.on('transport_event', (event: TransportEvent) => {
      setEvents((events) => [...events, event]);
      // Log to EventContext as well
      callbacksRef.current.logServerEvent(event as Record<string, unknown>);

      // Handle token usage tracking
      // Type for OpenAI response usage metrics
      type ResponseUsage = {
        input_tokens?: number;
        output_tokens?: number;
        total_tokens?: number;
        input_token_details?: {
          text_tokens?: number;
          audio_tokens?: number;
          cached_tokens?: number;
        };
        output_token_details?: {
          text_tokens?: number;
          audio_tokens?: number;
        };
      };

      const evt = event as { type?: string; response?: { usage?: ResponseUsage } };
      if (evt.type === 'response.done' && evt.response?.usage) {
        const usage = evt.response.usage;

        // VERIFICATION LOGGING - Log raw event data
        debugLog('========== TOKEN VERIFICATION ==========');
        debugLog('Raw response.done event usage:', {
          input_tokens: usage.input_tokens,
          output_tokens: usage.output_tokens,
          total_tokens: usage.total_tokens,
          input_token_details: usage.input_token_details,
          output_token_details: usage.output_token_details
        });

        // Get current tokens from ref to avoid closure issues
        const currentTokens = tokenUsageRef.current || { textInput: 0, textInputCached: 0, textOutput: 0, audioInput: 0, audioInputCached: 0, audioOutput: 0, total: 0 };
        const updated: TokenUsage = { ...currentTokens, total: 0 } as TokenUsage;

        // Log previous state for comparison
        debugLog('Previous tracked state:', {
          textInput: currentTokens.textInput,
          audioInput: currentTokens.audioInput,
          textOutput: currentTokens.textOutput,
          audioOutput: currentTokens.audioOutput,
          total: currentTokens.total
        });

        // Try to use detailed breakdown first (note: singular, not plural!)
        if (usage.input_token_details || usage.output_token_details) {
          const inputDetails = usage.input_token_details || {};
          const outputDetails = usage.output_token_details || {};

          // IMPORTANT: input tokens are CUMULATIVE (replace, don't sum)
          // These values represent the total context size at this point
          updated.textInput = inputDetails.text_tokens || 0;
          updated.audioInput = inputDetails.audio_tokens || 0;

          // Cached tokens are a SUBSET of the above, not additional!
          // Store them for billing info (80% cheaper) but DON'T add to total
          updated.textInputCached = inputDetails.cached_tokens || 0;
          updated.audioInputCached = 0; // Will be in cached_tokens_details if available

          // Output tokens are PER-RESPONSE (sum them)
          updated.textOutput = currentTokens.textOutput + (outputDetails.text_tokens || 0);
          updated.audioOutput = currentTokens.audioOutput + (outputDetails.audio_tokens || 0);

          debugLog('Using DETAILED breakdown');
        }
        // Fallback to simple totals if details aren't available
        else if (usage.input_tokens !== undefined && usage.output_tokens !== undefined) {
          // For voice chat, attribute all tokens to audio
          // IMPORTANT: input_tokens is CUMULATIVE - it's the total context size
          updated.audioInput = usage.input_tokens;  // REPLACE, don't add

          // output_tokens is PER-RESPONSE - sum all outputs
          updated.audioOutput = currentTokens.audioOutput + usage.output_tokens;  // SUM

          debugLog('Using SIMPLE totals (WebRTC typical)');
        }

        // Calculate total: text + audio for both input and output
        // DON'T include cached tokens - they're already counted in text/audio tokens!
        updated.total = updated.textInput + updated.audioInput +  // Input (cumulative)
                       updated.textOutput + updated.audioOutput;  // Output (summed)

        // VERIFICATION - Compare our calculation with OpenAI's total
        debugLog('Updated tracked state:', {
          textInput: updated.textInput,
          audioInput: updated.audioInput,
          textOutput: updated.textOutput,
          audioOutput: updated.audioOutput,
          cachedTokens: updated.textInputCached + updated.audioInputCached,
          calculatedTotal: updated.total
        });

        // Cross-check: For simple events, our total should match
        if (usage.input_tokens !== undefined && usage.output_tokens !== undefined) {
          const expectedTotal = usage.input_tokens + currentTokens.audioOutput + usage.output_tokens;
          debugLog('VERIFICATION CHECK:');
          debugLog(`  OpenAI reports: ${usage.total_tokens || 'N/A'} total tokens`);
          debugLog(`  Our calculation: ${updated.total} total tokens`);
          debugLog(`  Expected (input + all outputs): ${expectedTotal}`);

          if (usage.total_tokens && Math.abs(usage.total_tokens - updated.total) > 5) {
            console.warn('WARNING: Token mismatch detected! Difference:', usage.total_tokens - updated.total);
          } else {
            debugLog('✓ Token tracking verified - matches OpenAI!');
          }
        }

        debugLog('========================================');

        // Update token usage via callback
        if (callbacksRef.current.onTokenUsageUpdate) {
          callbacksRef.current.onTokenUsageUpdate(updated);
        }

        // Save periodically (every 100 tokens) or when crossing threshold
        const prevThreshold = Math.floor((tokenUsageRef.current?.total || 0) / 100);
        const newThreshold = Math.floor(updated.total / 100);

        if (updated.total > 0 && newThreshold > prevThreshold) {
          if (callbacksRef.current.saveTokenUsage) {
            callbacksRef.current.saveTokenUsage(updated);
          }
        }

        // Check token limits and disconnect if exceeded
        // Use refs to get current auth state
        let tokenLimit = USAGE_CONFIG.TOTAL_FREE_TOKENS;  // Default for email users (3000)
        if (userRef?.current && userUsageRef?.current) {
          // 10-4-25: Use database total_tokens_granted as single source of truth
          // This ensures consistent limits across all environments (preview/production)
          // Database value is set by webhook based on subscription tier and environment
          tokenLimit = userUsageRef.current.total_tokens_granted;

          // LEGACY 10-4-25: Previously calculated from env vars, caused environment mismatch
          // tokenLimit = getUserTokenLimit(userUsageRef.current.stripe_price_id);
        }
        // LEGACY 2025-10-18: Anonymous users no longer supported
        // let tokenLimit = USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT;  // Default for anonymous users

        if (updated.total >= tokenLimit) {
          // Disconnect and show modal
          setTimeout(() => {
            forceFullDisconnect();
            setIsConnected(false);
            if (callbacksRef.current.onLimitReached) {
              callbacksRef.current.onLimitReached();
            }

            // Save final token usage
            if (callbacksRef.current.saveTokenUsage) {
              callbacksRef.current.saveTokenUsage(updated);
            }

            callbacksRef.current.logClientEvent({
              type: 'token_limit_reached',
              totalTokens: updated.total,
              tokenLimit,
              isAuthenticated: !!userRef?.current
            });
          }, 100);  // Small delay to ensure state updates complete
        }
      }
    });

    session.current.on('mcp_tools_changed', (tools) => {
      setMcpTools(tools.map((t) => t.name));
      callbacksRef.current.logServerEvent({ type: 'mcp_tools_changed', tools: tools.map(t => ({ name: t.name, description: t.description })) });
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
        history.forEach(item => callbacksRef.current.logHistoryItem(item));
      }
    });

    // Wire up additional session history handlers
    session.current.on('history_added', sessionHistoryHandlers.current.handleHistoryAdded);
    session.current.on('agent_tool_start', sessionHistoryHandlers.current.handleAgentToolStart);
    session.current.on('agent_tool_end', sessionHistoryHandlers.current.handleAgentToolEnd);

    // Add missing event handlers
    session.current.on('error', (error) => {
      console.error('Session error:', error);
      callbacksRef.current.logServerEvent({ type: 'error', error: error instanceof Error ? error.message : String(error) });
    });

    session.current.on('audio_interrupted', () => {
      callbacksRef.current.logServerEvent({ type: 'audio_interrupted' });
    });

    session.current.on(
      'tool_approval_requested',
      (_context, _agent, approvalRequest) => {
        callbacksRef.current.logServerEvent({
          type: 'tool_approval_requested',
          tool: approvalRequest.approvalItem.rawItem.name,
          arguments: approvalRequest.approvalItem.rawItem.arguments,
        });

        const approved = window.confirm(
          `Approve tool call: ${approvalRequest.approvalItem.rawItem.name}?`,
        );

        if (approved) {
          session.current?.approve(approvalRequest.approvalItem);
          callbacksRef.current.logClientEvent({ type: 'tool_approved', tool: approvalRequest.approvalItem.rawItem.name });
        } else {
          session.current?.reject(approvalRequest.approvalItem);
          callbacksRef.current.logClientEvent({ type: 'tool_rejected', tool: approvalRequest.approvalItem.rawItem.name });
        }
      },
    );

    // Cleanup function to close session on unmount
    return () => {
      // Reset flag so resume works on remount
      initialMessagesLoadedRef.current = false;

      // Use enhanced cleanup to stop all WebRTC tracks
      debugLog('Cleaning up RealtimeSession on unmount');
      forceFullDisconnect();

      // Nullify session reference on unmount for garbage collection
      // This is the ONLY place where session should be nullified
      session.current = null;
      debugLog('Session nullified on unmount - component cleanup complete');
    };
  }, []);  // Empty dependencies - session created once on mount, handlers never re-registered

  // Connect/disconnect function
  // Following SDK pattern: reuse same session, don't recreate on disconnect
  // Memoized to prevent recreation on every render and ensure stable reference
  const connect = useCallback(async () => {
    debugLog('[CONNECT] ========== CONNECT FUNCTION CALLED ==========');
    debugLog('[CONNECT] Timestamp:', Date.now());
    debugLog('[CONNECT] isConnected state:', isConnected);
    debugLog('[CONNECT] session.current exists:', !!session.current);
    debugLog('[CONNECT] isConnectingRef.current:', isConnectingRef.current);

    if (isConnected) {
      // Disconnect: fully clean up WebRTC resources
      debugLog('[CONNECT] DISCONNECT PATH - isConnected=true, calling forceFullDisconnect()');
      const startTime = Date.now();

      // Clear connection lock before disconnect
      isConnectingRef.current = false;
      debugLog('[CONNECT] Cleared isConnectingRef before disconnect');

      forceFullDisconnect();

      const disconnectTime = Date.now() - startTime;
      debugLog('[CONNECT] forceFullDisconnect() completed in', disconnectTime, 'ms');
      debugLog('[CONNECT] Setting isConnected to false');

      setIsConnected(false);
      callbacksRef.current.logClientEvent({ type: 'disconnected' });
      debugLog('[CONNECT] ========== DISCONNECT COMPLETE ==========');
    } else {
      // CONNECTION LOCK: Prevent concurrent connection attempts
      if (isConnectingRef.current) {
        debugLog('[CONNECT] BLOCKED - Connection already in progress!');
        debugLog('[CONNECT] Ignoring duplicate connection attempt');
        console.warn('Connection already in progress. Ignoring duplicate attempt.');
        return;
      }

      // Set connection lock
      isConnectingRef.current = true;
      debugLog('[CONNECT] Set isConnectingRef=true - connection lock acquired');

      // Connect: session already exists from mount, just connect it
      debugLog('[CONNECT] CONNECT PATH - isConnected=false, establishing connection');
      debugLog('[CONNECT] Getting OpenAI token...');

      const tokenStart = Date.now();
      const token = await getToken();
      const tokenTime = Date.now() - tokenStart;

      debugLog('[CONNECT] Token retrieved in', tokenTime, 'ms');
      debugLog('[CONNECT] Calling session.current.connect()...');

      const connectStart = Date.now();

      try {
        await session.current?.connect({
          apiKey: token,
        });

        const connectTime = Date.now() - connectStart;
        debugLog('[CONNECT] session.current.connect() succeeded in', connectTime, 'ms');

        // Inject initial messages for resume feature (only once after connection)
        if (initialMessages && initialMessages.length > 0 && !initialMessagesLoadedRef.current) {
          initialMessagesLoadedRef.current = true;
          debugLog(`[CONNECT] Injecting ${initialMessages.length} previous messages for context`);

          // Filter to only message items (SDK ignores function_call items for context)
          const messagesOnly = initialMessages.filter(item => item.type === 'message');

          if (messagesOnly.length > 0) {
            session.current?.updateHistory(messagesOnly);
            debugLog('[CONNECT] Successfully injected', messagesOnly.length, 'messages into session context');
            callbacksRef.current.logClientEvent({
              type: 'session_resumed',
              messageCount: messagesOnly.length,
              totalItems: initialMessages.length
            });
          }
        }

        debugLog('[CONNECT] Setting isConnected to true');

        setIsConnected(true);
        callbacksRef.current.logServerEvent({
          type: 'connection_established',
          model: 'gpt-realtime'
        });

        // Log WebRTC connection state after successful connect
        // Using any because connectionState structure isn't fully typed
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const connectionState = (session.current as any)?.connectionState;
        const peerConnection = connectionState?.peerConnection;

        if (peerConnection) {
          debugLog('[CONNECT] WebRTC peerConnection established');
          debugLog('[CONNECT] peerConnection.connectionState:', peerConnection.connectionState);
          debugLog('[CONNECT] peerConnection.iceConnectionState:', peerConnection.iceConnectionState);
          debugLog('[CONNECT] peerConnection.signalingState:', peerConnection.signalingState);
        } else {
          debugLog('[CONNECT] WARNING: peerConnection not found after successful connect!');
        }

        // Clear connection lock after successful connect
        isConnectingRef.current = false;
        debugLog('[CONNECT] Cleared isConnectingRef after successful connect');
        debugLog('[CONNECT] ========== CONNECT COMPLETE ==========');
      } catch (error) {
        const connectTime = Date.now() - connectStart;
        debugLog('[CONNECT] session.current.connect() FAILED after', connectTime, 'ms');
        debugLog('[CONNECT] Error:', error);

        console.error('Failed to connect:', error);
        callbacksRef.current.logServerEvent({
          type: 'connection_error',
          error: error instanceof Error ? error.message : String(error)
        });

        // Clear connection lock after error
        isConnectingRef.current = false;
        debugLog('[CONNECT] Cleared isConnectingRef after error');
        debugLog('[CONNECT] ========== CONNECT FAILED ==========');
      }
    }
  }, [isConnected, initialMessages]); // Depends on isConnected state and initialMessages for resume feature

  // Mute/unmute function
  const toggleMute = async () => {
    if (isMuted) {
      await session.current?.mute(false);
      setIsMuted(false);
      callbacksRef.current.logClientEvent({ type: 'unmuted' });

      // Diagnostic logging for audio track state after unmute
      setTimeout(() => {
        // Access the underlying WebRTC peer connection
        // Using any because connectionState structure isn't fully typed
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const connectionState = (session.current as any)?.connectionState;
        const peerConnection = connectionState?.peerConnection;
        const audioSender = peerConnection?.getSenders().find((s: RTCRtpSender) => s.track?.kind === 'audio');

        callbacksRef.current.logClientEvent({
          type: 'audio_track_diagnostic',
          action: 'after_unmute',
          trackExists: !!audioSender?.track,
          trackEnabled: audioSender?.track?.enabled,
          trackReadyState: audioSender?.track?.readyState, // 'live' or 'ended'
          trackMuted: audioSender?.track?.muted, // browser-level mute
          peerConnectionState: peerConnection?.connectionState,
          iceConnectionState: peerConnection?.iceConnectionState,
        });
      }, 500); // Small delay to let state settle
    } else {
      await session.current?.mute(true);
      setIsMuted(true);
      callbacksRef.current.logClientEvent({ type: 'muted' });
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
    callbacksRef.current.logClientEvent({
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

    // Session ref for direct access if needed
    sessionRef: session,
  };
}