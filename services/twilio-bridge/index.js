import Fastify from 'fastify';
import WebSocket from 'ws';
import dotenv from 'dotenv';
import fastifyFormBody from '@fastify/formbody';
import fastifyWs from '@fastify/websocket';
import twilio from 'twilio';

// Load environment variables
dotenv.config();

// Get environment variables
const {
  TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN,
  PHONE_NUMBER_FROM,
  DOMAIN: rawDomain,
  OPENAI_API_KEY: rawOpenAiKey,
  BRIDGE_SECRET,
  NEXT_APP_URL,
  PORT = 6060,
  DEBUG = 'false'
} = process.env;

// Trim API key to prevent invalid characters in headers
const OPENAI_API_KEY = rawOpenAiKey?.trim();

// Convert DEBUG to boolean
const DEBUG_MODE = DEBUG === 'true';

// Clean up domain (remove protocol and trailing slashes)
const DOMAIN = rawDomain ? rawDomain.replace(/(^\w+:|^)\/\//, '').replace(/\/+$/, '') : '';

// Validate required environment variables
if (!TWILIO_ACCOUNT_SID || !TWILIO_AUTH_TOKEN || !PHONE_NUMBER_FROM || !DOMAIN ||
    !OPENAI_API_KEY || !BRIDGE_SECRET || !NEXT_APP_URL) {
  console.error('Missing required environment variables');
  console.error('Required: TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, PHONE_NUMBER_FROM, DOMAIN, OPENAI_API_KEY, BRIDGE_SECRET, NEXT_APP_URL');
  process.exit(1);
}

// Initialize Twilio client
const twilioClient = twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);

// Initialize Fastify
const fastify = Fastify({
  logger: true
});

fastify.register(fastifyFormBody);
fastify.register(fastifyWs);

// Context storage for calls (maps callId to context)
const callContexts = new Map();

// Import context builder
import { buildDynamicInstructions } from './contextBuilder.js';

// Root route for health check
fastify.get('/', async (request, reply) => {
  reply.send({
    message: 'Twilio Bridge Service is running!',
    status: 'healthy',
    timestamp: new Date().toISOString()
  });
});

/**
 * POST /start-call
 * Authenticated endpoint to initiate outbound calls
 */
fastify.post('/start-call', async (request, reply) => {
  try {
    // CRITICAL: Verify authentication (Fastify lowercases headers)
    const bridgeSecret = request.headers['x-bridge-secret'];
    if (!bridgeSecret || bridgeSecret.trim() !== BRIDGE_SECRET.trim()) {
      console.warn('Unauthorized call attempt');
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    const { callId, to, context } = request.body;

    // Validate required fields
    if (!callId || !to || !context) {
      return reply.status(400).send({
        error: 'Missing required fields: callId, to, context'
      });
    }

    // Store context for this call
    callContexts.set(callId, context);

    // Check if this user should have calls recorded (for demo purposes)
    const shouldRecord = context.userEmail === 'chancewoodle@gmail.com';
    if (shouldRecord) {
      console.log(`Recording enabled for user: ${context.userEmail}`);
    }

    // Create TwiML for the call
    const twiml = `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="wss://${DOMAIN}/media-stream">
      <Parameter name="callId" value="${callId}"/>
    </Stream>
  </Connect>
</Response>`;

    // Initiate the call via Twilio
    const call = await twilioClient.calls.create({
      from: PHONE_NUMBER_FROM,
      to: to,
      twiml: twiml,
      record: shouldRecord  // Enable recording for whitelisted users only
    });

    console.log(`Call initiated: ${call.sid} for callId: ${callId}`);

    // Return the Twilio SID
    reply.send({
      sid: call.sid,
      callId: callId,
      status: 'initiated'
    });

  } catch (error) {
    console.error('Error starting call:', error);
    reply.status(500).send({
      error: 'Failed to start call',
      details: error.message
    });
  }
});

/**
 * POST /cancel-call
 * Authenticated endpoint to cancel in-progress calls
 */
fastify.post('/cancel-call', async (request, reply) => {
  try {
    // CRITICAL: Verify authentication
    const bridgeSecret = request.headers['x-bridge-secret'];
    if (!bridgeSecret || bridgeSecret.trim() !== BRIDGE_SECRET.trim()) {
      console.warn('Unauthorized cancel attempt');
      return reply.status(401).send({ error: 'Unauthorized' });
    }

    const { sid, callId } = request.body;

    // Validate required fields
    if (!sid) {
      return reply.status(400).send({
        error: 'Missing required field: sid'
      });
    }

    console.log(`Cancelling call ${sid} for callId: ${callId}`);

    try {
      // Update the call status in Twilio to 'completed'
      // This will trigger the call to end gracefully
      await twilioClient.calls(sid).update({
        status: 'completed'
      });

      console.log(`Call cancelled successfully: ${sid}`);

      // Return success
      reply.send({
        success: true,
        sid: sid,
        callId: callId,
        message: 'Call cancellation initiated'
      });

    } catch (twilioError) {
      // Handle specific Twilio errors
      if (twilioError.status === 404) {
        // Call not found or already ended
        return reply.send({
          success: true,
          sid: sid,
          message: 'Call already ended or not found'
        });
      }

      console.error('Twilio cancel error:', twilioError);
      return reply.status(500).send({
        error: 'Failed to cancel call',
        details: twilioError.message
      });
    }

  } catch (error) {
    console.error('Error in /cancel-call:', error);
    reply.status(500).send({
      error: 'Internal server error',
      details: error.message
    });
  }
});

/**
 * WebSocket /media-stream
 * Handles bidirectional audio streaming between Twilio and OpenAI
 */
fastify.register(async (fastify) => {
  fastify.get('/media-stream', { websocket: true }, (connection, req) => {
    console.log('Client connected to media stream');
    console.log('Connection type:', typeof connection);
    console.log('Connection keys:', Object.keys(connection));

    // Debug: Check the actual socket
    const socket = connection.socket || connection;
    console.log('Socket type:', typeof socket);
    console.log('Socket readyState:', socket.readyState);

    // Per-connection state
    let connectionCallId = null;
    let connectionTranscript = [];
    let openAiWs = null;
    let streamSid = null;
    let callStartTime = Date.now();
    let messageCount = 0;
    let webhookSent = false;  // Idempotency flag for webhook dispatch
    const retrievedItems = new Set();  // Track retrieved item IDs to prevent duplicate API calls

    // Interruption handling state
    let latestMediaTimestamp = 0;           // Twilio's media timestamp (tracks playback position)
    let lastAssistantItem = null;           // Most recent assistant response item_id
    let markQueue = [];                      // Queue of mark events sent to Twilio
    let responseStartTimestampTwilio = null; // When current AI response started playing

    // Token usage tracking
    let tokenUsage = {
      textInput: 0,
      textInputCached: 0,
      textOutput: 0,
      audioInput: 0,
      audioInputCached: 0,
      audioOutput: 0,
      total: 0
    };

    // Debug: Try multiple event patterns
    console.log('Setting up message handlers...');

    // Try error event
    connection.on('error', (error) => {
      console.log('[ERROR EVENT] WebSocket error:', error);
    });

    // Handle incoming messages from Twilio - using 'data' event for buffer handling
    connection.on('data', (buffer) => {
      messageCount++;

      // Convert buffer to string
      const message = buffer.toString();

      // NOTE: Removed per-message logging to avoid Railway rate limit
      // 'media' events arrive 50+ times/sec during active audio streaming

      try {
        const data = JSON.parse(message);

        // Log only important events (not media packets)
        if (data.event !== 'media') {
          console.log(`[TWILIO EVENT] ${data.event} (message #${messageCount})`);
        }

        switch (data.event) {
          case 'start':
            // Extract callId from custom parameters
            connectionCallId = data.start.customParameters?.callId;
            streamSid = data.start.streamSid;

            console.log(`Stream started for callId: ${connectionCallId}`);

            // Reset interruption state for new stream
            responseStartTimestampTwilio = null;
            latestMediaTimestamp = 0;
            markQueue = [];
            lastAssistantItem = null;

            // Initialize OpenAI connection for this call
            if (connectionCallId) {
              const context = callContexts.get(connectionCallId);
              if (context) {
                openAiWs = initOpenAIConnection(connectionCallId, context, connectionTranscript);
              } else {
                console.error(`No context found for callId: ${connectionCallId}`);
              }
            }
            break;

          case 'media':
            // Track Twilio's media timestamp for interruption handling
            if (data.media?.timestamp) {
              latestMediaTimestamp = data.media.timestamp;
            }

            // Forward audio from Twilio to OpenAI
            if (openAiWs && openAiWs.readyState === WebSocket.OPEN) {
              const audioAppend = {
                type: 'input_audio_buffer.append',
                audio: data.media.payload
              };
              openAiWs.send(JSON.stringify(audioAppend));
            }
            break;

          case 'mark':
            // Mark was played by Twilio - remove from queue
            if (markQueue.length > 0) {
              markQueue.shift();
              if (DEBUG_MODE) {
                console.log(`[MARK] Mark played, ${markQueue.length} remaining in queue`);
              }
            }
            break;

          case 'stop':
            console.log(`Stream stopped for callId: ${connectionCallId}`);
            console.log(`[WEBHOOK] Checking conditions - webhookSent: ${webhookSent}, callId: ${connectionCallId}, transcript length: ${connectionTranscript.length}`);

            // Send webhook if not already sent (idempotency check)
            // Commented out transcript length requirement - send even if empty
            // if (!webhookSent && connectionCallId && connectionTranscript.length > 0) {
            if (!webhookSent && connectionCallId) {
              console.log(`[WEBHOOK] Sending webhook for callId: ${connectionCallId} (transcript items: ${connectionTranscript.length})`);
              webhookSent = true;
              sendTranscriptToNext(connectionCallId, connectionTranscript, tokenUsage);
            } else {
              console.log(`[WEBHOOK] Not sending - already sent or no callId`);
            }

            // Close OpenAI connection if still open
            if (openAiWs && openAiWs.readyState === WebSocket.OPEN) {
              openAiWs.close();
            }
            break;

          default:
            // console.log('Received event:', data.event);
            break;
        }
      } catch (error) {
        console.error('Error processing Twilio message:', error);
      }
    });

    /**
     * Send a mark event to Twilio to track audio playback position
     * Marks echo back when Twilio plays them, helping us know what audio was actually heard
     *
     * @param {WebSocket} connection - Twilio WebSocket connection
     * @param {string} streamSid - Twilio stream ID
     */
    function sendMark(connection, streamSid) {
      if (!streamSid) {
        console.warn('[MARK] Cannot send mark - no streamSid');
        return;
      }

      try {
        const markEvent = {
          event: 'mark',
          streamSid: streamSid,
          mark: { name: 'responsePart' }
        };
        connection.send(JSON.stringify(markEvent));
        markQueue.push('responsePart');

        if (DEBUG_MODE) {
          console.log(`[MARK] Sent mark, queue length: ${markQueue.length}`);
        }
      } catch (error) {
        console.error('[MARK] Error sending mark event:', error);
      }
    }

    /**
     * Handle user interruption when they start speaking during AI response
     * Truncates the AI's conversation item and clears Twilio's audio buffer
     *
     * @param {WebSocket} openAiWs - OpenAI WebSocket connection
     * @param {WebSocket} twilioConnection - Twilio WebSocket connection
     * @param {string} streamSid - Twilio stream ID
     */
    function handleSpeechStartedEvent(openAiWs, twilioConnection, streamSid) {
      // Check preconditions for interruption handling
      // Both must be true: queue has marks (audio playing) AND timestamp is set (response active)

      if (markQueue.length === 0) {
        console.log('[INTERRUPTION] Skipped - mark queue empty (playback finished or not started)');
        return;
      }

      if (responseStartTimestampTwilio === null) {
        console.log('[INTERRUPTION] Skipped - no response timestamp (response not started yet)');
        console.log(`[INTERRUPTION] Debug: markQueue.length=${markQueue.length}, lastAssistantItem=${lastAssistantItem}`);
        return;
      }

      try {
        // Calculate how much audio was actually played before interruption
        const elapsedTime = latestMediaTimestamp - responseStartTimestampTwilio;

        console.log(`[INTERRUPTION] User interrupted after ${elapsedTime}ms (marks pending: ${markQueue.length})`);

        // Tell OpenAI to truncate its conversation state at the interruption point
        if (lastAssistantItem && openAiWs && openAiWs.readyState === WebSocket.OPEN) {
          const truncateEvent = {
            type: 'conversation.item.truncate',
            item_id: lastAssistantItem,
            content_index: 0,
            audio_end_ms: elapsedTime
          };

          openAiWs.send(JSON.stringify(truncateEvent));

          if (DEBUG_MODE) {
            console.log(`[INTERRUPTION] Sent truncate for item ${lastAssistantItem} at ${elapsedTime}ms`);
          }
        }

        // Tell Twilio to clear its audio buffer (stop playing buffered audio)
        if (twilioConnection && streamSid) {
          const clearEvent = {
            event: 'clear',
            streamSid: streamSid
          };
          twilioConnection.send(JSON.stringify(clearEvent));

          if (DEBUG_MODE) {
            console.log('[INTERRUPTION] Sent clear event to Twilio');
          }
        }

        // Reset interruption state for next response
        markQueue = [];
        lastAssistantItem = null;
        responseStartTimestampTwilio = null;

        console.log('[INTERRUPTION] State reset, ready for next response');

      } catch (error) {
        console.error('[INTERRUPTION] Error handling speech started event:', error);
        // Reset state even on error to prevent stuck state
        markQueue = [];
        lastAssistantItem = null;
        responseStartTimestampTwilio = null;
      }
    }

    /**
     * Initialize OpenAI WebSocket connection for this call
     */
    function initOpenAIConnection(callId, context, transcript) {
      const temperature = 0.8;
      const voice = 'marin';  // Default voice for all calls

      // Connect to OpenAI Realtime API
      const ws = new WebSocket(`wss://api.openai.com/v1/realtime?model=gpt-realtime&temperature=${temperature}`, {
        headers: {
          Authorization: `Bearer ${OPENAI_API_KEY}`,
        }
      });

      // Handle OpenAI connection open
      ws.on('open', () => {
        console.log(`Connected to OpenAI for callId: ${callId}`);

        // Send session configuration with context injection
        const sessionUpdate = {
          type: 'session.update',
          session: {
            type: 'realtime',
            model: 'gpt-realtime',
            output_modalities: ['audio'],
            audio: {
              input: {
                format: { type: 'audio/pcmu' },
                turn_detection: { type: 'server_vad' },
                transcription: { model: 'gpt-4o-mini-transcribe' }
              },
              output: {
                format: { type: 'audio/pcmu' },
                voice: voice
              }
            },
            // THIS IS THE CRITICAL LINE 257 - Context injection!
            instructions: buildDynamicInstructions(context)
          }
        };

        ws.send(JSON.stringify(sessionUpdate));

        // Have the AI speak first by triggering a response
        // The session instructions already cover how to greet and open
        const initialMessage = {
          type: 'conversation.item.create',
          item: {
            type: 'message',
            role: 'user',
            content: [
              {
                type: 'input_text',
                text: '[Phone connects - they answered]'
              }
            ]
          }
        };

        ws.send(JSON.stringify(initialMessage));
        ws.send(JSON.stringify({ type: 'response.create' }));
      });

      // Handle messages from OpenAI
      ws.on('message', (data) => {
        try {
          const response = JSON.parse(data);

          // NOTE: Removed per-event type logging to avoid Railway rate limit
          // Audio deltas fire 50+ times/sec causing 500+ logs/sec during calls

          // Handle conversation item lifecycle events for user transcript retrieval
          // Match SDK pattern: only retrieve on transcription.completed + truncated
          // Process item.done directly since it already contains full data
          if (response.type === 'conversation.item.input_audio_transcription.completed' ||
              response.type === 'conversation.item.truncated') {

            // NOTE: Removed per-item debug logging - still keeping functional logs below

            // Get item_id from different event structures
            const itemId = response.item?.id || response.item_id;
            const isUser = response.item?.role === 'user' || response.type === 'conversation.item.input_audio_transcription.completed';

            // If it's a user message or transcription completed, retrieve it (once per item)
            if (isUser && itemId && !retrievedItems.has(itemId)) {
              retrievedItems.add(itemId);
              console.log(`[RETRIEVE] Requesting full item for user message: ${itemId}`);
              ws.send(JSON.stringify({
                type: 'conversation.item.retrieve',
                item_id: itemId
              }));
            }
          }

          // Process item.done directly - event already contains full item with transcript
          // This avoids unnecessary retrieve API calls while capturing transcripts correctly
          // NOTE 10-2-2025: item.done possibly not capturing transcripts in practice (always empty), item.retrieved working fine
          if (response.type === 'conversation.item.done') {
            if (response.item?.role === 'user') {
              const inputAudio = response.item?.content?.find(c => c.type === 'input_audio');
              if (inputAudio?.transcript) {
                console.log(`[USER TRANSCRIPT from item.done] "${inputAudio.transcript}"`);
                transcript.push({
                  type: 'user_transcript',
                  timestamp: new Date().toISOString(),
                  speaker: 'user',
                  text: inputAudio.transcript
                });
                console.log(`[TRANSCRIPT] Current length: ${transcript.length}`);
              }
            }
          }

          // Store ONLY final user transcripts, not deltas or audio blobs
          // This matches the assistant transcript pattern for clean, minimal storage
          if (response.type === 'conversation.item.retrieved') {
            console.log(`[RETRIEVED] Got item: ${response.item?.id}, role: ${response.item?.role}`);

            if (response.item?.role === 'user') {
              // Extract transcript from input_audio content
              const inputAudio = response.item?.content?.find(c => c.type === 'input_audio');
              if (inputAudio?.transcript) {
                console.log(`[USER TRANSCRIPT from item.retrieved] "${inputAudio.transcript}"`);
                transcript.push({
                  type: 'user_transcript',
                  timestamp: new Date().toISOString(),
                  speaker: 'user',
                  text: inputAudio.transcript
                });
                console.log(`[TRANSCRIPT] Current length: ${transcript.length}`);
              }
            }
          }

          // Store ONLY final transcripts, not delta events
          // This reduces webhook payload size significantly
          if (response.type === 'response.output_audio_transcript.done') {
            // Store assistant's final transcript
            const text = response.transcript;
            if (text) {
              console.log(`[ASSISTANT TRANSCRIPT] "${text}"`);
              transcript.push({
                type: 'assistant_transcript',
                timestamp: new Date().toISOString(),
                speaker: 'assistant',
                text: text
              });
            }
          }

          // Also handle text output for future text modality support
          if (response.type === 'response.output_text.done') {
            const text = response.text;
            if (text) {
              console.log(`[ASSISTANT TEXT] "${text}"`);
              transcript.push({
                type: 'assistant_text',
                timestamp: new Date().toISOString(),
                speaker: 'assistant',
                text: text
              });
            }
          }

          // Track token usage from response.done
          if (response.type === 'response.done' && response.response?.usage) {
            const usage = response.response.usage;

            // Try detailed breakdown first
            if (usage.input_token_details || usage.output_token_details) {
              const inputDetails = usage.input_token_details || {};
              const outputDetails = usage.output_token_details || {};

              // IMPORTANT: input tokens are CUMULATIVE (replace, don't sum)
              tokenUsage.textInput = inputDetails.text_tokens || 0;
              tokenUsage.audioInput = inputDetails.audio_tokens || 0;

              // Cached tokens are a SUBSET of the above, not additional!
              // Store for billing info but DON'T add to total
              tokenUsage.textInputCached = inputDetails.cached_tokens || 0;
              tokenUsage.audioInputCached = 0; // Would be in cached_tokens_details

              // Output tokens are PER-RESPONSE (sum them)
              tokenUsage.textOutput += outputDetails.text_tokens || 0;
              tokenUsage.audioOutput += outputDetails.audio_tokens || 0;
            }
            // Fallback to simple totals
            else if (usage.input_tokens !== undefined && usage.output_tokens !== undefined) {
              // Input is cumulative - REPLACE
              tokenUsage.audioInput = usage.input_tokens;
              tokenUsage.textInput = 0; // Reset text since we only have total

              // Output is per-response - SUM
              tokenUsage.audioOutput += usage.output_tokens;
            }

            // Calculate total: DON'T include cached (they're already in text/audio)
            tokenUsage.total = tokenUsage.textInput + tokenUsage.audioInput +
                              tokenUsage.textOutput + tokenUsage.audioOutput;

            if (DEBUG_MODE) {
              console.log(`[TOKEN USAGE] Total: ${tokenUsage.total}, Audio: ${tokenUsage.audioInput}/${tokenUsage.audioOutput}`);
            }

            // NOTE: Do NOT reset interruption state on response.done
            // OpenAI fires response.done when GENERATION completes (~1-2s)
            // But Twilio still plays buffered audio for several seconds after
            // Users can interrupt during playback, so state must persist
            // State resets on: interruption (line 428-430), stream start (line 267-271),
            // or naturally when mark queue drains (next response detected at line 656)
          }

          // Handle speech detection for interruption
          if (response.type === 'input_audio_buffer.speech_started') {
            console.log('[SPEECH STARTED] User is speaking - checking for interruption');
            handleSpeechStartedEvent(ws, socket, streamSid);
          }

          // Handle audio output from OpenAI
          if (response.type === 'response.output_audio.delta' && response.delta) {
            // Send audio back to Twilio
            const audioMessage = {
              event: 'media',
              streamSid: streamSid,
              media: {
                payload: response.delta  // Already base64 encoded, no conversion needed!
              }
            };
            socket.send(JSON.stringify(audioMessage));

            // Track when the response started (first delta of NEW response)
            // Update timestamp if: never set (null) OR previous response finished (queue empty)
            if (responseStartTimestampTwilio === null || markQueue.length === 0) {
              responseStartTimestampTwilio = latestMediaTimestamp;
              if (DEBUG_MODE) {
                console.log(`[RESPONSE START] Set timestamp: ${responseStartTimestampTwilio}ms (queue was ${markQueue.length})`);
              }
            }

            // Track the assistant item ID for potential truncation
            if (response.item_id) {
              lastAssistantItem = response.item_id;
            }

            // Send mark to track playback position
            sendMark(socket, streamSid);
          }

          // Log specific events
          if (response.type === 'session.updated') {
            console.log('OpenAI session updated:', response);
          }

          if (response.type === 'error') {
            console.error('OpenAI error:', response);
          }

        } catch (error) {
          console.error('Error processing OpenAI message:', error);
        }
      });

      // Handle OpenAI connection close
      ws.on('close', () => {
        console.log(`Disconnected from OpenAI for callId: ${callId}`);
      });

      // Handle OpenAI errors
      ws.on('error', (error) => {
        console.error('OpenAI WebSocket error:', error);
      });

      return ws;
    }

    // Handle connection close
    connection.on('close', () => {
      console.log('Client disconnected from media stream');

      // Close OpenAI connection if it exists
      if (openAiWs && openAiWs.readyState === WebSocket.OPEN) {
        openAiWs.close();
      }

      // Send transcript back to Next.js if not already sent (idempotency check)
      // Commented out transcript length requirement - send even if empty
      // if (!webhookSent && connectionCallId && connectionTranscript.length > 0) {
      if (!webhookSent && connectionCallId) {
        console.log(`[WEBHOOK] Sending webhook on close for callId: ${connectionCallId} (transcript items: ${connectionTranscript.length})`);
        webhookSent = true;
        sendTranscriptToNext(connectionCallId, connectionTranscript, tokenUsage);
      }

      // Clean up context
      if (connectionCallId) {
        callContexts.delete(connectionCallId);
      }
    });

    // Handle connection errors
    connection.on('error', (error) => {
      console.error('WebSocket error:', error);
    });
  });
});

/**
 * Send transcript and results back to Next.js via webhook
 */
async function sendTranscriptToNext(callId, transcript, tokenUsage = null) {
  try {
    // Build clean conversation from transcript
    const conversation = buildConversation(transcript);

    // Generate summary from conversation
    const summary = generateSummary(conversation);

    const payload = {
      status: 'completed',
      transcript: JSON.stringify(transcript),  // Raw transcript for debugging
      conversation: conversation,               // Clean conversation for agent
      summary: summary,
      tokenUsage: tokenUsage                    // Token usage tracking
    };

    // Send webhook to Next.js
    const response = await fetch(`${NEXT_APP_URL}/api/calls/${callId}/webhook`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Bridge-Secret': BRIDGE_SECRET
      },
      body: JSON.stringify(payload)
    });

    if (!response.ok) {
      console.error(`Failed to send webhook for callId ${callId}:`, response.status);
    } else {
      console.log(`Webhook sent successfully for callId: ${callId}`);
    }

  } catch (error) {
    console.error('Error sending transcript to Next.js:', error);
  }
}

/**
 * Build clean conversation from transcript events
 */
function buildConversation(transcript) {
  if (!transcript || transcript.length === 0) {
    return [];
  }

  const conversation = [];

  // Extract only the actual text from transcript events
  for (const item of transcript) {
    // User transcript from retrieved items
    if (item.type === 'user_transcript' && item.text) {
      conversation.push({
        speaker: 'User',
        text: item.text,
        timestamp: item.timestamp
      });
    }

    // Assistant transcript from final events
    if ((item.type === 'assistant_transcript' || item.type === 'assistant_text') && item.text) {
      conversation.push({
        speaker: 'Assistant',
        text: item.text,
        timestamp: item.timestamp
      });
    }
  }

  return conversation;
}

/**
 * Generate a summary from the conversation
 */
function generateSummary(conversation) {
  if (!conversation || conversation.length === 0) {
    return 'Call completed with no conversation recorded.';
  }

  // Create a brief summary
  let summary = `Call completed successfully with ${conversation.length} exchanges. `;

  const hasUserResponses = conversation.some(c => c.speaker === 'User');
  if (hasUserResponses) {
    summary += 'Customer provided information in response to questions.';
  } else {
    summary += 'No customer responses captured.';
  }

  return summary;
}

// Start the server
const start = async () => {
  try {
    await fastify.listen({
      port: PORT,
      host: '0.0.0.0'  // Listen on all interfaces
    });

    console.log(`Twilio Bridge Service running on port ${PORT}`);
    console.log(`Domain configured as: ${DOMAIN}`);
    console.log(`Webhook URL: ${NEXT_APP_URL}`);

  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();