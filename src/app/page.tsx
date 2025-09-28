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
import { USAGE_CONFIG, getUserTokenLimit } from '@/lib/config';
import { useEvent } from '@/app/contexts/EventContext';
import { useHandleSessionHistory } from '@/app/hooks/useHandleSessionHistory';
import { supabase, type UserUsage } from '@/lib/supabase';
import type { User } from '@supabase/supabase-js';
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
  // TIMING DISABLED: const [usageSeconds, setUsageSeconds] = useState<number>(0);
  // TIMING DISABLED: const [currentSessionSeconds, setCurrentSessionSeconds] = useState<number>(0);
  // TIMING DISABLED: const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  const [showLimitModal, setShowLimitModal] = useState(false);
  // INACTIVITY TIMEOUT DISABLED: const [wasDisconnectedDueToInactivity, setWasDisconnectedDueToInactivity] = useState(false);
  // TIMING DISABLED: const timerRef = useRef<NodeJS.Timeout | null>(null);
  // INACTIVITY TIMEOUT DISABLED: const inactivityTimerRef = useRef<NodeJS.Timeout | null>(null);
  // TIMING DISABLED: const USAGE_LIMIT = USAGE_CONFIG.ANONYMOUS_LIMIT; // Configurable via environment

  // Token tracking state
  const [tokenUsage, setTokenUsage] = useState({
    textInput: 0,
    textInputCached: 0,
    textOutput: 0,
    audioInput: 0,
    audioInputCached: 0,
    audioOutput: 0,
    total: 0
  });

  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [userUsage, setUserUsage] = useState<UserUsage | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);

  // Refs to access current auth state in event handlers
  const userRef = useRef<User | null>(null);
  const userUsageRef = useRef<UserUsage | null>(null);

  // Update refs whenever state changes
  useEffect(() => {
    userRef.current = user;
    userUsageRef.current = userUsage;
  }, [user, userUsage]);

  // Function to check auth and load usage - extracted for reusability
  const checkAuthAndLoadUsage = async () => {
    setIsLoadingAuth(true);

    // Check if user is authenticated
    const { data: { user } } = await supabase.auth.getUser();

      if (user) {
        setUser(user);

        // Check if user has a usage record
        let { data: usage, error } = await supabase
          .from('user_usage')
          .select('*')
          .eq('user_id', user.id)
          .single();

        if (error && error.code === 'PGRST116') {
          // No record exists, create one
          // TIMING DISABLED: const localUsage = parseInt(localStorage.getItem('total_seconds_used') || '0', 10);

          const { data: newUsage, error: createError } = await supabase
            .from('user_usage')
            .insert({
              user_id: user.id,
              email: user.email || '',
              // TIMING DISABLED: seconds_used: localUsage, // Transfer localStorage usage
              // TIMING DISABLED: total_seconds_granted: USAGE_CONFIG.TOTAL_FREE_SECONDS, // Configurable total for authenticated users
              total_tokens_granted: USAGE_CONFIG.TOTAL_FREE_TOKENS, // Token limit for authenticated users
              // Transfer current token usage from anonymous session
              text_input_tokens: tokenUsage.textInput,
              text_input_cached_tokens: tokenUsage.textInputCached,
              text_output_tokens: tokenUsage.textOutput,
              audio_input_tokens: tokenUsage.audioInput,
              audio_input_cached_tokens: tokenUsage.audioInputCached,
              audio_output_tokens: tokenUsage.audioOutput,
            })
            .select()
            .single();

          if (!createError && newUsage) {
            setUserUsage(newUsage as UserUsage);
            // TIMING DISABLED: setUsageSeconds(newUsage.seconds_used);
            // TIMING DISABLED: Clear localStorage after transfer
            // TIMING DISABLED: localStorage.removeItem('total_seconds_used');
            // Clear token usage from localStorage after successful transfer to database
            localStorage.removeItem('token_usage');
          }
        } else if (usage) {
          setUserUsage(usage as UserUsage);
          // TIMING DISABLED: setUsageSeconds(usage.seconds_used);
          // Load token usage from database
          setTokenUsage({
            textInput: usage.text_input_tokens || 0,
            textInputCached: usage.text_input_cached_tokens || 0,
            textOutput: usage.text_output_tokens || 0,
            audioInput: usage.audio_input_tokens || 0,
            audioInputCached: usage.audio_input_cached_tokens || 0,
            audioOutput: usage.audio_output_tokens || 0,
            // Calculate total WITHOUT cached tokens (they're already included in text/audio tokens)
            total: (usage.text_input_tokens || 0) + (usage.text_output_tokens || 0) +
                   (usage.audio_input_tokens || 0) + (usage.audio_output_tokens || 0)
          });
        }
      } else {
        // TIMING DISABLED: Not authenticated, use localStorage
        // TIMING DISABLED: const storedUsage = localStorage.getItem('total_seconds_used');
        // TIMING DISABLED: if (storedUsage) {
        // TIMING DISABLED:   setUsageSeconds(parseInt(storedUsage, 10));
        // TIMING DISABLED: }
        // Load token usage from localStorage
        const storedTokens = localStorage.getItem('token_usage');
        if (storedTokens) {
          try {
            const parsed = JSON.parse(storedTokens);
            setTokenUsage(parsed);
          } catch (e) {
            console.error('Failed to parse stored token usage:', e);
          }
        }
    }

    setIsLoadingAuth(false);
  };

  // Check auth state and load usage on mount
  useEffect(() => {
    checkAuthAndLoadUsage();

    // Listen for auth state changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      async (event, session) => {
        if (event === 'SIGNED_IN' && session?.user) {
          // User just signed in, update state directly without reload
          // This prevents the flickering issue caused by reload loops
          await checkAuthAndLoadUsage();

          // Clear auth tokens from URL to prevent re-detection
          if (window.location.hash.includes('access_token')) {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        } else if (event === 'SIGNED_OUT') {
          setUser(null);
          setUserUsage(null);
          // TIMING DISABLED: Reset to localStorage
          // TIMING DISABLED: const storedUsage = localStorage.getItem('total_seconds_used') || '0';
          // TIMING DISABLED: setUsageSeconds(parseInt(storedUsage, 10));
        }
      }
    );

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  // Handle return from Stripe checkout
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const subscriptionStatus = params.get('subscription');

    if (subscriptionStatus === 'success') {
      console.log('Detected return from Stripe checkout - refreshing subscription data');

      // Clean URL immediately to prevent re-triggers
      window.history.replaceState({}, '', window.location.pathname);

      // Initial attempt to load updated data (webhook might be done already)
      checkAuthAndLoadUsage().then(() => {
        // Check if subscription was actually updated
        if (!userUsageRef.current?.stripe_price_id) {
          console.log('Subscription not updated yet, scheduling retry for webhook race condition');

          // Retry after 2 seconds if still on free tier (webhook might be processing)
          setTimeout(async () => {
            console.log('Retrying subscription data fetch');
            await checkAuthAndLoadUsage();

            // Final check after retry
            if (!userUsageRef.current?.stripe_price_id) {
              console.warn('Subscription still not updated after retry - webhook may be delayed');
            } else {
              console.log('Subscription successfully updated after retry');
            }
          }, 2000);
        } else {
          console.log('Subscription already updated on first fetch');
        }
      });
    } else if (subscriptionStatus === 'cancelled') {
      // User cancelled the checkout
      console.log('User cancelled Stripe checkout');
      // Clean URL
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, []); // Only run once on mount

  // TIMING DISABLED: Timer to track usage while connected
  /*
  TIMING DISABLED: Entire timer useEffect commented out
  useEffect(() => {
    if (isConnected && sessionStartTime) {
      timerRef.current = setInterval(async () => {
        const currentSessionTime = Math.floor((Date.now() - sessionStartTime) / 1000);
        const totalUsage = usageSeconds + currentSessionTime;

        // Determine the limit based on auth state
        const limit = user && userUsage ? userUsage.total_seconds_granted : USAGE_LIMIT;

        // Update display state every second
        setCurrentSessionSeconds(currentSessionTime);

        // Save usage every 5 seconds to prevent data loss on refresh
        if (currentSessionTime > 0 && currentSessionTime % 5 === 0) {
          // Always save to localStorage for both anonymous and authenticated users
          localStorage.setItem('total_seconds_used', totalUsage.toString());

          // For authenticated users, also update Supabase
          if (user && userUsage) {
            // Fire and forget - don't await to avoid blocking the timer
            // Use IIFE to handle async operation without blocking
            (async () => {
              try {
                const { error } = await supabase
                  .from('user_usage')
                  .update({
                    seconds_used: totalUsage,
                    updated_at: new Date().toISOString()
                  })
                  .eq('user_id', user.id);

                if (error) {
                  console.error('Failed to save usage to Supabase:', error);
                } else {
                  console.log(`Usage saved to Supabase: ${totalUsage}s at ${currentSessionTime}s`);
                }
              } catch (error) {
                console.error('Unexpected error saving usage:', error);
              }
            })();
          } else {
            console.log(`Usage saved to localStorage: ${totalUsage}s at ${currentSessionTime}s`);
          }
        }

        // Check if limit reached while connected
        if (totalUsage >= limit) {
          // Disconnect and show modal
          session.current?.close();
          setIsConnected(false);
          setShowLimitModal(true);

          // Save the usage
          if (user && userUsage) {
            // Update Supabase for authenticated users
            await supabase
              .from('user_usage')
              .update({
                seconds_used: limit,
                updated_at: new Date().toISOString()
              })
              .eq('user_id', user.id);
          } else {
            // Save to localStorage for anonymous users
            localStorage.setItem('total_seconds_used', limit.toString());
          }

          setUsageSeconds(limit);
          setCurrentSessionSeconds(0);

          // Clear timer
          if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
          }
          setSessionStartTime(null);

          logClientEvent({
            type: 'usage_limit_reached',
            totalSeconds: limit,
            isAuthenticated: !!user
          });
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
  }, [isConnected, sessionStartTime, usageSeconds, user, userUsage]);
  */

  /* INACTIVITY TIMEOUT DISABLED: Handle page visibility changes - disconnect after 30s of being hidden
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && isConnected) {
        // Page is hidden and we're connected - start inactivity timer
        console.log('Page hidden, starting 20s inactivity timer');

        inactivityTimerRef.current = setTimeout(() => {
          // Disconnect after 20 seconds of being hidden
          if (session.current && isConnected) {
            console.log('Disconnecting due to 20s of inactivity');

            // TIMING DISABLED: Save usage before disconnecting
            // TIMING DISABLED: if (sessionStartTime) {
            // TIMING DISABLED:   const sessionDuration = Math.floor((Date.now() - sessionStartTime) / 1000);
            // TIMING DISABLED:   const limit = user && userUsage ? userUsage.total_seconds_granted : USAGE_LIMIT;
            // TIMING DISABLED:   const newTotalUsage = Math.min(usageSeconds + sessionDuration, limit);
            // TIMING DISABLED:
            // TIMING DISABLED:   if (user && userUsage) {
            // TIMING DISABLED:     // Update Supabase for authenticated users
            // TIMING DISABLED:     supabase
            // TIMING DISABLED:       .from('user_usage')
            // TIMING DISABLED:       .update({
            // TIMING DISABLED:         seconds_used: newTotalUsage,
            // TIMING DISABLED:         updated_at: new Date().toISOString()
            // TIMING DISABLED:       })
            // TIMING DISABLED:       .eq('user_id', user.id);
            // TIMING DISABLED:   } else {
            // TIMING DISABLED:     // Update localStorage for anonymous users
            // TIMING DISABLED:     localStorage.setItem('total_seconds_used', newTotalUsage.toString());
            // TIMING DISABLED:   }
            // TIMING DISABLED:
            // TIMING DISABLED:   setUsageSeconds(newTotalUsage);
            // TIMING DISABLED: }

            // Disconnect and mark as inactivity disconnect
            session.current.close();
            setIsConnected(false);
            // TIMING DISABLED: setSessionStartTime(null);
            // TIMING DISABLED: setCurrentSessionSeconds(0);
            setWasDisconnectedDueToInactivity(true);

            logClientEvent({
              type: 'disconnected_inactivity',
              reason: 'Page hidden for 20 seconds'
            });
          }
        }, 20000); // 20 seconds
      } else if (!document.hidden) {
        // Page is visible again - cancel inactivity timer if running
        if (inactivityTimerRef.current) {
          console.log('Page visible again, cancelling inactivity timer');
          clearTimeout(inactivityTimerRef.current);
          inactivityTimerRef.current = null;
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      if (inactivityTimerRef.current) {
        clearTimeout(inactivityTimerRef.current);
        inactivityTimerRef.current = null;
      }
    };
  }, [isConnected, user, userUsage]); // TIMING DISABLED: removed sessionStartTime, usageSeconds from dependencies
  */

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
      config: {
        audio: {
          output: {
            voice: 'marin',
          },
        },
      },
    });
    session.current.on('transport_event', (event: any) => {
      setEvents((events) => [...events, event]);
      // Log to EventContext as well
      logServerEvent(event as Record<string, any>);

      // Handle token usage tracking (moved here from duplicate listener below)
      if (event.type === 'response.done' && event.response?.usage) {
        const usage = event.response.usage;

        // VERIFICATION LOGGING - Log raw event data
        console.log('========== TOKEN VERIFICATION ==========');
        console.log('Raw response.done event usage:', {
          input_tokens: usage.input_tokens,
          output_tokens: usage.output_tokens,
          total_tokens: usage.total_tokens,
          input_token_details: usage.input_token_details,
          output_token_details: usage.output_token_details
        });

        setTokenUsage(prev => {
          let updated = { ...prev, total: 0 };

          // Log previous state for comparison
          console.log('Previous tracked state:', {
            textInput: prev.textInput,
            audioInput: prev.audioInput,
            textOutput: prev.textOutput,
            audioOutput: prev.audioOutput,
            total: prev.total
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
            updated.textOutput = prev.textOutput + (outputDetails.text_tokens || 0);
            updated.audioOutput = prev.audioOutput + (outputDetails.audio_tokens || 0);

            console.log('Using DETAILED breakdown');
          }
          // Fallback to simple totals if details aren't available
          else if (usage.input_tokens !== undefined && usage.output_tokens !== undefined) {
            // For voice chat, attribute all tokens to audio
            // IMPORTANT: input_tokens is CUMULATIVE - it's the total context size
            updated.audioInput = usage.input_tokens;  // REPLACE, don't add

            // output_tokens is PER-RESPONSE - sum all outputs
            updated.audioOutput = prev.audioOutput + usage.output_tokens;  // SUM

            console.log('Using SIMPLE totals (WebRTC typical)');
          }

          // Calculate total: text + audio for both input and output
          // DON'T include cached tokens - they're already counted in text/audio tokens!
          updated.total = updated.textInput + updated.audioInput +  // Input (cumulative)
                         updated.textOutput + updated.audioOutput;  // Output (summed)

          // VERIFICATION - Compare our calculation with OpenAI's total
          console.log('Updated tracked state:', {
            textInput: updated.textInput,
            audioInput: updated.audioInput,
            textOutput: updated.textOutput,
            audioOutput: updated.audioOutput,
            cachedTokens: updated.textInputCached + updated.audioInputCached,
            calculatedTotal: updated.total
          });

          // Cross-check: For simple events, our total should match input + output
          if (usage.input_tokens !== undefined && usage.output_tokens !== undefined) {
            const expectedTotal = usage.input_tokens + prev.audioOutput + usage.output_tokens;
            console.log('VERIFICATION CHECK:');
            console.log(`  OpenAI reports: ${usage.total_tokens || 'N/A'} total tokens`);
            console.log(`  Our calculation: ${updated.total} total tokens`);
            console.log(`  Expected (input + all outputs): ${expectedTotal}`);

            if (usage.total_tokens && Math.abs(usage.total_tokens - updated.total) > 5) {
              console.warn('WARNING: Token mismatch detected! Difference:', usage.total_tokens - updated.total);
            } else {
              console.log('✓ Token tracking verified - matches OpenAI!');
            }
          }

          console.log('========================================');

          // Save periodically (every 100 tokens) or when crossing threshold
          const prevThreshold = Math.floor((prev.total || 0) / 100);
          const newThreshold = Math.floor(updated.total / 100);

          if (updated.total > 0 && newThreshold > prevThreshold) {
            saveTokenUsage(updated);
          }

          // Check token limits and disconnect if exceeded
          // Use refs to get current auth state
          let tokenLimit = USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT;
          if (userRef.current && userUsageRef.current) {
            tokenLimit = getUserTokenLimit(userUsageRef.current.stripe_price_id);
          }

          if (updated.total >= tokenLimit) {
            // Disconnect and show modal
            setTimeout(() => {
              session.current?.close();
              session.current = null;  // Properly null the reference after closing
              setIsConnected(false);
              setShowLimitModal(true);

              // Save final token usage
              saveTokenUsage(updated);

              logClientEvent({
                type: 'token_limit_reached',
                totalTokens: updated.total,
                tokenLimit,
                isAuthenticated: !!userRef.current
              });
            }, 100); // Small delay to ensure state updates complete
          }

          return updated;
        });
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

    // NOTE: Token usage tracking has been moved to the first transport_event listener above (line 457)
    // This duplicate listener was causing multiple sessions to respond to events
    // Having a single consolidated listener prevents duplicate event processing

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
  };  // End of createSession function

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

  // Helper function to save token usage to backend
  const saveTokenUsage = async (usage: typeof tokenUsage) => {
    // VERIFICATION LOGGING - Show what's being saved to database
    console.log('========== SAVING TOKEN USAGE ==========');
    console.log('Total tokens to save:', usage.total);
    console.log('Breakdown:');
    console.log('  Input tokens:', {
      text: usage.textInput,
      audio: usage.audioInput,
      textCached: usage.textInputCached,
      audioCached: usage.audioInputCached,
      totalInput: usage.textInput + usage.audioInput
    });
    console.log('  Output tokens:', {
      text: usage.textOutput,
      audio: usage.audioOutput,
      totalOutput: usage.textOutput + usage.audioOutput
    });

    // Verify total calculation is correct (excluding cached)
    const calculatedTotal = usage.textInput + usage.audioInput +
                           usage.textOutput + usage.audioOutput;
    const cachedTotal = usage.textInputCached + usage.audioInputCached;

    console.log('Verification:');
    console.log('  Calculated total (no cached):', calculatedTotal);
    console.log('  Stored total:', usage.total);
    console.log('  Cached tokens (not in total):', cachedTotal);

    if (calculatedTotal !== usage.total) {
      console.error('ERROR: Total mismatch!', {
        calculated: calculatedTotal,
        stored: usage.total,
        difference: usage.total - calculatedTotal
      });
    } else {
      console.log('  ✓ Total verified - cached tokens correctly excluded');
    }

    console.log('Saving for user:', userRef.current?.id || 'anonymous');
    console.log('Timestamp:', new Date().toISOString());

    // Show what's being sent to backend
    const payload = {
      userId: userRef.current?.id || null,
      tokenUsage: usage,
      timestamp: new Date().toISOString()
    };
    console.log('Payload to /api/usage/update:', payload);
    console.log('========================================');

    try {
      // Send to backend API for proper billing tracking
      const response = await fetch('/api/usage/update', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        console.error('Failed to save token usage:', await response.text());
      } else {
        console.log('✅ Token usage successfully saved to database');
      }
    } catch (error) {
      console.error('Error saving token usage:', error);
    }

    // Also save to localStorage for anonymous users as fallback
    if (!userRef.current) {
      localStorage.setItem('token_usage', JSON.stringify(usage));
    }
  };

  async function connect() {
    if (isConnected) {
      // Disconnecting - save token usage for billing
      if (tokenUsage.total > 0) {
        await saveTokenUsage(tokenUsage);
      }

      // TIMING DISABLED: Save time-based usage (legacy, keeping for backward compatibility)
      // TIMING DISABLED: if (sessionStartTime) {
      // TIMING DISABLED:   const sessionDuration = Math.floor((Date.now() - sessionStartTime) / 1000);
      // TIMING DISABLED:   const limit = user && userUsage ? userUsage.total_seconds_granted : USAGE_LIMIT;
      // TIMING DISABLED:   const newTotalUsage = Math.min(usageSeconds + sessionDuration, limit);
      // TIMING DISABLED:
      // TIMING DISABLED:   if (user && userUsage) {
      // TIMING DISABLED:     // Update Supabase for authenticated users
      // TIMING DISABLED:     await supabase
      // TIMING DISABLED:       .from('user_usage')
      // TIMING DISABLED:       .update({
      // TIMING DISABLED:         seconds_used: newTotalUsage,
      // TIMING DISABLED:         updated_at: new Date().toISOString()
      // TIMING DISABLED:       })
      // TIMING DISABLED:       .eq('user_id', user.id);
      // TIMING DISABLED:   } else {
      // TIMING DISABLED:     // Update localStorage for anonymous users
      // TIMING DISABLED:     localStorage.setItem('total_seconds_used', newTotalUsage.toString());
      // TIMING DISABLED:   }
      // TIMING DISABLED:
      // TIMING DISABLED:   setUsageSeconds(newTotalUsage);
      // TIMING DISABLED:   setSessionStartTime(null);
      // TIMING DISABLED:   setCurrentSessionSeconds(0);
      // TIMING DISABLED:
      // TIMING DISABLED:   logClientEvent({
      // TIMING DISABLED:     type: 'session_ended',
      // TIMING DISABLED:     sessionDuration,
      // TIMING DISABLED:     totalUsage: newTotalUsage,
      // TIMING DISABLED:     tokenUsage: tokenUsage.total,
      // TIMING DISABLED:     isAuthenticated: !!user
      // TIMING DISABLED:   });
      // TIMING DISABLED: }

      await session.current?.close();
      session.current = null;  // Properly null the reference after closing
      setIsConnected(false);
      logClientEvent({ type: 'disconnected' });
    } else {
      // TIMING DISABLED: Check usage limit before connecting
      // TIMING DISABLED: let currentUsage = 0;
      // TIMING DISABLED: let limit = USAGE_LIMIT;
      // TIMING DISABLED:
      // TIMING DISABLED: if (user && userUsage) {
      // TIMING DISABLED:   // Authenticated user - use Supabase data
      // TIMING DISABLED:   currentUsage = userUsage.seconds_used;
      // TIMING DISABLED:   limit = userUsage.total_seconds_granted;
      // TIMING DISABLED: } else {
      // TIMING DISABLED:   // Anonymous user - use localStorage
      // TIMING DISABLED:   currentUsage = parseInt(localStorage.getItem('total_seconds_used') || '0', 10);
      // TIMING DISABLED: }
      // TIMING DISABLED:
      // TIMING DISABLED: if (currentUsage >= limit) {
      // TIMING DISABLED:   setShowLimitModal(true);
      // TIMING DISABLED:   logClientEvent({
      // TIMING DISABLED:     type: 'connection_blocked_limit',
      // TIMING DISABLED:     currentUsage,
      // TIMING DISABLED:     limit,
      // TIMING DISABLED:     isAuthenticated: !!user
      // TIMING DISABLED:   });
      // TIMING DISABLED:   return;
      // TIMING DISABLED: }
      // TIMING DISABLED:
      // TIMING DISABLED: logClientEvent({
      // TIMING DISABLED:   type: 'connection_attempt',
      // TIMING DISABLED:   currentUsage,
      // TIMING DISABLED:   remainingSeconds: USAGE_LIMIT - currentUsage
      // TIMING DISABLED: });

      // Check token usage limit before connecting
      let currentTokens = 0;
      let tokenLimit = USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT;

      if (user && userUsage) {
        // Authenticated user - use token data from database
        currentTokens = tokenUsage.total;
        tokenLimit = getUserTokenLimit(userUsage.stripe_price_id);
      } else {
        // Anonymous user - use current session token usage
        currentTokens = tokenUsage.total;
        tokenLimit = USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT;
      }

      if (currentTokens >= tokenLimit) {
        setShowLimitModal(true);
        logClientEvent({
          type: 'connection_blocked_token_limit',
          currentTokens,
          tokenLimit,
          isAuthenticated: !!user
        });
        return;
      }

      logClientEvent({
        type: 'connection_attempt',
        currentTokens,
        remainingTokens: tokenLimit - currentTokens
      });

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
        // TIMING DISABLED: setSessionStartTime(Date.now());
        // TIMING DISABLED: setUsageSeconds(currentUsage);
        // INACTIVITY TIMEOUT DISABLED: setWasDisconnectedDueToInactivity(false); // Clear inactivity message on new connection
        // TIMING DISABLED: setCurrentSessionSeconds(0);
        logServerEvent({
          type: 'connection_success'
          // TIMING DISABLED: remainingSeconds: USAGE_LIMIT - currentUsage
        });
      } catch (error) {
        console.error('Error connecting to session', error);
        // Don't set isConnected true on error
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

      {/* INACTIVITY TIMEOUT DISABLED: Inactivity disconnect message
      {wasDisconnectedDueToInactivity && !isConnected && (
        <div className="fixed top-4 left-1/2 transform -translate-x-1/2 z-50 bg-yellow-900/90 text-yellow-100 px-6 py-3 rounded-lg shadow-lg border border-yellow-700 max-w-md text-center">
          <p className="text-sm font-medium">
            Disconnected after being away for 20 seconds.
          </p>
          <p className="text-xs mt-1 opacity-90">
            Keep the app open and visible to maintain connection.
          </p>
          <button
            onClick={() => setWasDisconnectedDueToInactivity(false)}
            className="mt-2 text-xs underline hover:no-underline"
          >
            Dismiss
          </button>
        </div>
      )}
      */}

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
        // TIMING DISABLED: remainingSeconds={
        // TIMING DISABLED:   user && userUsage
        // TIMING DISABLED:     ? userUsage.total_seconds_granted - usageSeconds
        // TIMING DISABLED:     : USAGE_LIMIT - usageSeconds
        // TIMING DISABLED: }
        remainingTokens={
          user && userUsage
            ? getUserTokenLimit(userUsage.stripe_price_id) - tokenUsage.total
            : USAGE_CONFIG.ANONYMOUS_TOKEN_LIMIT - tokenUsage.total
        }
        user={user}
        userUsage={userUsage}
      />

      {/* Usage Display (for testing) */}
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
