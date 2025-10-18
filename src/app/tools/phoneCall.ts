import { RealtimeItem, tool, backgroundResult } from '@openai/agents/realtime';
import { z } from 'zod';
import { supabase } from '@/lib/supabase';

/**
 * Phone call tools for the Realtime agent
 * These tools enable AI-powered outbound calls with context passing
 */

// Schema for makePhoneCall tool
const makePhoneCallSchema = z.object({
  phoneNumber: z.string().describe('Phone number in E.164 format (e.g., +14155551234)'),
  contactName: z.string().nullable().describe('Name of the person or business being called (optional)'),
  objective: z.string().describe('The purpose of the call - what information to gather'),
  questions: z.array(z.string()).describe('Specific questions to ask during the call'),
  callerName: z.string().nullable().describe('Name of the person on whose behalf you are calling'),
  additionalNotes: z.string().max(500).nullable().describe('Additional context (e.g., "Party of 4, Saturday 7pm" or "Account #12345")')
});

// Type inference from Zod schema
type MakePhoneCallParams = z.infer<typeof makePhoneCallSchema>;

/**
 * Tool to initiate an outbound phone call
 * Passes conversation context to the phone session
 */
export const makePhoneCall = tool({
  name: 'makePhoneCall',
  description: 'Make an outbound phone call to gather information. Requires user permission.',
  parameters: makePhoneCallSchema,
  execute: async (params: MakePhoneCallParams, details?: unknown) => {
    try {
      // Extract conversation history from the realtime session
      const context = details as { context?: { history?: RealtimeItem[]; logClientEvent?: (event: unknown) => void } } | undefined;
      const history: RealtimeItem[] = context?.context?.history || [];

      // Optional: Log to EventContext if available
      const logEvent = context?.context?.logClientEvent;

      // Check for empty history (possible race condition)
      if (history.length === 0) {
        console.error('makePhoneCall: Empty history array - possible race condition');
        if (logEvent) {
          logEvent({
            type: 'phone_call.error',
            error: 'Empty conversation history',
            message: 'No history items available - this may indicate a race condition'
          });
        }
      }

      // Get recent conversation context (last 10 messages)
      const messageHistory = history
        .filter(item => item.type === 'message')
        .slice(-10)  // Last 10 messages only
        .map(item => {
          const messageItem = item as { content?: unknown; role?: string };
          const content = messageItem.content;
          const role = messageItem.role;
          let messageText = '';

          if (Array.isArray(content)) {
            // Include ALL text content types for complete history
            messageText = content
              .filter((c: unknown) => {
                const contentItem = c as { type?: string };
                return contentItem.type === 'input_text' ||
                  contentItem.type === 'output_text' ||
                  contentItem.type === 'input_audio' ||
                  contentItem.type === 'output_audio';
              })
              .map((c: unknown) => {
                const contentItem = c as { type?: string; text?: string; transcript?: string };
                // Text types use .text property
                if (contentItem.type === 'input_text' || contentItem.type === 'output_text') {
                  return contentItem.text || '';
                }
                // Audio types use .transcript property
                if (contentItem.type === 'input_audio' || contentItem.type === 'output_audio') {
                  return contentItem.transcript || '';
                }
                return '';
              })
              .join(' ')
              .trim();
          } else if (typeof content === 'string') {
            messageText = content;
          } else if (content && typeof content === 'object') {
            // Handle single content objects
            const contentObj = content as { text?: string; transcript?: string };
            if (contentObj.text) messageText = contentObj.text;
            else if (contentObj.transcript) messageText = contentObj.transcript;
            else messageText = JSON.stringify(content);
          } else {
            messageText = JSON.stringify(content);
          }

          // Truncate individual messages if too long (max 2000 chars per message)
          if (messageText.length > 2000) {
            messageText = messageText.substring(0, 1997) + '...';
          }

          return messageText ? `${role}: ${messageText}` : '';
        })
        .filter(msg => msg.length > 0)  // Remove empty messages
        .join('\n');

      // Process the conversation history
      let conversationHistory = messageHistory.trim();

      // FAIL FAST: No fallback - if empty, it's a bug we need to know about
      if (!conversationHistory) {
        const errorDetails = {
          historyLength: history.length,
          messageCount: history.filter(item => item.type === 'message').length,
          objective: params.objective,
          phoneNumber: params.phoneNumber
        };

        console.error('makePhoneCall: No conversation history available', errorDetails);

        if (logEvent) {
          logEvent({
            type: 'phone_call.error',
            error: 'No conversation history available',
            details: errorDetails
          });
        }

        // Return clear error - no silent fallbacks!
        return {
          error: 'Cannot make phone call: No conversation context available',
          reason: 'The conversation history is empty. This usually indicates a race condition or an upstream bug.',
          debug: errorDetails
        };
      }

      // Final truncation to ensure we don't exceed API limits (max 10,000 chars)
      if (conversationHistory.length > 9900) {
        const originalLength = conversationHistory.length;  // Store original length BEFORE truncating
        conversationHistory = conversationHistory.substring(0, 9897) + '...';
        if (logEvent) {
          logEvent({
            type: 'phone_call.warning',
            warning: 'Conversation history truncated',
            originalLength: originalLength,  // Now logs the actual original length
            truncatedLength: conversationHistory.length
          });
        }
      }

      if (logEvent) {
        logEvent({
          type: 'phone_call.start',
          phoneNumber: params.phoneNumber,
          contactName: params.contactName,
          objective: params.objective
        });
      }

      // Prepare the request payload
      const payload = {
        phoneNumber: params.phoneNumber,
        userObjective: params.objective,
        specificQuestions: params.questions,
        contactName: params.contactName,
        conversationHistory: conversationHistory,  // Now guaranteed to be non-empty
        callerName: params.callerName,
        additionalNotes: params.additionalNotes
      };

      // Get auth session for API request
      const { data: { session } } = await supabase.auth.getSession();

      // Make the API call to start the phone call
      const response = await fetch('/api/calls/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(session ? { 'Authorization': `Bearer ${session.access_token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const error = await response.text();
        console.error('Failed to start call:', error);

        if (logEvent) {
          logEvent({
            type: 'phone_call.error',
            error: error
          });
        }

        return {
          error: 'Failed to initiate the call. Please try again.',
          details: error
        };
      }

      const result = await response.json();

      if (logEvent) {
        logEvent({
          type: 'phone_call.initiated',
          callId: result.callId,
          sid: result.sid,  // Log Twilio SID for debugging
          status: result.status
        });
      }

      // Return immediately with backgroundResult to avoid blocking
      return backgroundResult({
        callId: result.callId,
        sid: result.sid,  // Include Twilio SID for tracking
        status: result.status,
        message: result.message || `Calling ${params.contactName || params.phoneNumber}. I\'ll check the status shortly.`
      });

    } catch (error) {
      console.error('Error in makePhoneCall tool:', error);
      return {
        error: 'An unexpected error occurred while initiating the call.',
        details: error instanceof Error ? error.message : String(error)
      };
    }
  },
  // Set to true if you want user approval before making calls
  needsApproval: true
});

// Schema for checkCallStatus tool
const checkCallStatusSchema = z.object({
  callId: z.string().describe('The ID of the call to check')
});

// Type inference from Zod schema
type CheckCallStatusParams = z.infer<typeof checkCallStatusSchema>;

/**
 * Tool to check the status of an ongoing or completed call
 */
export const checkCallStatus = tool({
  name: 'checkCallStatus',
  description: 'Check the status of a phone call and retrieve results when complete',
  parameters: checkCallStatusSchema,
  execute: async ({ callId }: CheckCallStatusParams, details?: unknown) => {
    try {
      // Optional: Log to EventContext
      const context = details as { context?: { logClientEvent?: (event: unknown) => void } } | undefined;
      const logEvent = context?.context?.logClientEvent;

      if (logEvent) {
        logEvent({
          type: 'phone_call.status_check',
          callId: callId
        });
      }

      // Poll the status endpoint
      const response = await fetch(`/api/calls/${callId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        }
      });

      if (!response.ok) {
        if (response.status === 404) {
          return {
            error: 'Call not found',
            callId: callId
          };
        }

        const error = await response.text();
        return {
          error: 'Failed to check call status',
          details: error
        };
      }

      const callData = await response.json();

      // If call is still in progress, return status update
      if (callData.status === 'calling' || callData.status === 'in-progress') {
        if (logEvent) {
          logEvent({
            type: 'phone_call.in_progress',
            callId: callId,
            status: callData.status
          });
        }

        return backgroundResult({
          callId: callId,
          sid: callData.sid,  // Include Twilio SID
          status: callData.status,
          message: 'The call is still in progress. I\'ll check again shortly.'
        });
      }

      // If call is completed, return the full results
      if (callData.status === 'completed') {
        if (logEvent) {
          logEvent({
            type: 'phone_call.completed',
            callId: callId,
            summary: callData.summary
          });
        }

        let resultMessage = `The call to ${callData.contactName || callData.phoneNumber} has been completed.`;

        if (callData.summary) {
          resultMessage += `\n\nSummary: ${callData.summary}`;
        }

        if (callData.answers && callData.answers.length > 0) {
          resultMessage += '\n\nAnswers to your questions:';
          callData.answers.forEach((qa: { question: string; answer: string }, index: number) => {
            resultMessage += `\n${index + 1}. ${qa.question}\n   Answer: ${qa.answer}`;
          });
        }

        return {
          callId: callId,
          sid: callData.sid,  // Include Twilio SID
          status: 'completed',
          message: resultMessage,
          summary: callData.summary,
          answers: callData.answers,
          transcript: callData.transcript,
          duration: callData.duration
        };
      }

      // If call failed
      if (callData.status === 'failed') {
        if (logEvent) {
          logEvent({
            type: 'phone_call.failed',
            callId: callId,
            error: callData.error
          });
        }

        return {
          callId: callId,
          sid: callData.sid,  // Include Twilio SID even for failed calls
          status: 'failed',
          message: `The call failed: ${callData.error || 'Unknown error'}`,
          error: callData.error
        };
      }

      // Unknown status
      return {
        callId: callId,
        sid: callData.sid,  // Include Twilio SID
        status: callData.status,
        message: `Call status: ${callData.status}`,
        data: callData
      };

    } catch (error) {
      console.error('Error in checkCallStatus tool:', error);
      return {
        error: 'Failed to check call status',
        details: error instanceof Error ? error.message : String(error)
      };
    }
  }
});

// Export a helper function to format call results for voice output
export function formatCallResultsForVoice(results: unknown): string {
  if (!results) return 'No results available.';

  const callResults = results as {
    status?: string;
    summary?: string;
    answers?: Array<{ question: string; answer: string }>;
    error?: string;
    message?: string;
  };

  let voiceOutput = '';

  if (callResults.status === 'completed' && callResults.summary) {
    voiceOutput = callResults.summary;

    if (callResults.answers && callResults.answers.length > 0) {
      voiceOutput += ' Here are the answers to your questions: ';
      callResults.answers.forEach((qa, index) => {
        voiceOutput += `Question ${index + 1}: ${qa.question}. Answer: ${qa.answer}. `;
      });
    }
  } else if (callResults.status === 'failed') {
    voiceOutput = `The call could not be completed. ${callResults.error || 'Please try again later.'}`;
  } else {
    voiceOutput = callResults.message || `The call is ${callResults.status}.`;
  }

  return voiceOutput;
}