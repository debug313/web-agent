import Fastify from 'fastify';
import dotenv from 'dotenv';
import fastifyFormBody from '@fastify/formbody';
import fastifyWs from '@fastify/websocket';
import twilio from 'twilio';
import { RealtimeAgent, RealtimeSession } from '@openai/agents/realtime';
import { TwilioRealtimeTransportLayer } from '@openai/agents-extensions';

// Load environment variables
dotenv.config();

// Get environment variables
const {
  TWILIO_ACCOUNT_SID,
  TWILIO_AUTH_TOKEN,
  PHONE_NUMBER_FROM,
  DOMAIN: rawDomain,
  OPENAI_API_KEY,
  BRIDGE_SECRET,
  NEXT_APP_URL,
  PORT = 6060,
  DEBUG = 'false'
} = process.env;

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
import { buildDynamicInstructions, buildInitialGreeting } from './contextBuilder.js';

// Root route for health check
fastify.get('/', async (request, reply) => {
  reply.send({
    message: 'Twilio Bridge Service is running! (SDK-based implementation)',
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
      twiml: twiml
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
 * SDK-based implementation using TwilioRealtimeTransportLayer
 * Handles bidirectional audio streaming with automatic interruption handling
 */
fastify.register(async (fastify) => {
  fastify.get('/media-stream', { websocket: true }, async (connection, req) => {
    console.log('[SDK] Client connected to media stream');

    // Per-connection state
    let connectionCallId = null;
    let connectionTranscript = [];
    let webhookSent = false;  // Idempotency flag for webhook dispatch
    let session = null;
    let callStartTime = Date.now();

    // Token usage tracking (will be extracted from session.usage at end)
    let tokenUsage = {
      textInput: 0,
      textInputCached: 0,
      textOutput: 0,
      audioInput: 0,
      audioInputCached: 0,
      audioOutput: 0,
      total: 0
    };

    // CRITICAL FIX: Extract raw WebSocket from Fastify wrapper
    // TwilioRealtimeTransportLayer expects Node's ws WebSocket, not Fastify's wrapper
    const rawSocket = connection.socket || connection;

    // CRITICAL: Create Twilio transport layer IMMEDIATELY
    // Per SDK docs: "Speed is the name of the game... create your TwilioRealtimeTransportLayer
    // instance as soon as you have a reference to the WebSocket connection"
    // Transport MUST be created before start event fires to capture streamSid
    let twilioTransport;

    try {
      twilioTransport = new TwilioRealtimeTransportLayer({
        twilioWebSocket: rawSocket,
      });

    // Extract callId from Twilio start event (in parallel with transport initialization)
    // Both our listener AND the transport will receive the start event
    // Transport extracts streamSid, we extract callId
    await new Promise((resolve) => {
      const startHandler = (message) => {
        try {
          const data = JSON.parse(message.toString());
          if (data.event === 'start') {
            connectionCallId = data.start.customParameters?.callId;
            console.log(`[SDK] Extracted callId from Twilio start: ${connectionCallId}`);
            rawSocket.removeListener('message', startHandler);
            resolve();
          }
        } catch (error) {
          console.error('[SDK] Error parsing Twilio start message:', error);
        }
      };

      // Listen for the first start message from Twilio
      rawSocket.on('message', startHandler);

      // Timeout after 5 seconds
      setTimeout(() => {
        rawSocket.removeListener('message', startHandler);
        console.warn('[SDK] Timeout waiting for Twilio start message');
        resolve();
      }, 5000);
    });

    // Get context for this call
    const context = connectionCallId ? callContexts.get(connectionCallId) : null;

    if (!context) {
      console.error(`[SDK] No context found for callId: ${connectionCallId}`);
      // Continue anyway with default context to avoid breaking the call
    }

      // Listen for Twilio events for logging and webhook triggering
      twilioTransport.on('*', (event) => {
        if (event.type === 'twilio_message') {
          const twilioMsg = event.message;

          // Log non-media events
          if (twilioMsg.event !== 'media' && twilioMsg.event !== 'mark') {
            console.log(`[SDK] Twilio event: ${twilioMsg.event}`);
          }

          // Handle stream stop event for webhook
          if (twilioMsg.event === 'stop') {
            console.log(`[SDK] Stream stopped for callId: ${connectionCallId}`);
            console.log(`[WEBHOOK] Checking conditions - webhookSent: ${webhookSent}, callId: ${connectionCallId}, transcript length: ${connectionTranscript.length}`);

            if (!webhookSent && connectionCallId) {
              console.log(`[WEBHOOK] Sending webhook for callId: ${connectionCallId} (transcript items: ${connectionTranscript.length})`);
              webhookSent = true;
              sendTranscriptToNext(connectionCallId, connectionTranscript, tokenUsage);
            } else {
              console.log(`[WEBHOOK] Not sending - already sent or no callId`);
            }
          }
        }
      });

      // Create agent with dynamic instructions based on call context
      const agent = new RealtimeAgent({
        name: 'Phone Assistant',
        instructions: context ? buildDynamicInstructions(context) : 'You are a helpful AI assistant.',
      });

      // Create session with Twilio transport
      session = new RealtimeSession(agent, {
        transport: twilioTransport,
        model: 'gpt-realtime',
        config: {
          audio: {
            output: {
              voice: 'marin'  // Default voice for all calls
            }
          },
          transcription: {
            model: 'gpt-4o-mini-transcribe'
          }
        }
      });

      // CRITICAL: Handle errors to prevent crashes
      // Without this, unhandled errors crash the entire service and end the call
      session.on('error', (error) => {
        console.error('[SDK] Session error:', error);
        // Log but don't crash - allow call to continue if possible
      });

      // Listen for history updates to extract transcripts
      // This fires when conversation items are added/updated
      session.on('history_updated', (history) => {
        // Extract new transcript items from history
        // History is an array of RealtimeItem objects
        for (const item of history) {
          // Check if this item is already in our transcript
          const alreadyRecorded = connectionTranscript.some(t =>
            t.itemId === item.id
          );

          if (alreadyRecorded) continue;

          // Extract user messages
          if (item.role === 'user') {
            // Look for input_audio with transcript
            for (const content of item.content || []) {
              if (content.type === 'input_audio' && content.transcript) {
                console.log(`[SDK USER TRANSCRIPT] "${content.transcript}"`);
                connectionTranscript.push({
                  type: 'user_transcript',
                  timestamp: new Date().toISOString(),
                  speaker: 'user',
                  text: content.transcript,
                  itemId: item.id  // Track to prevent duplicates
                });
              }
            }
          }

          // Extract assistant messages
          if (item.role === 'assistant') {
            // Look for audio or text content
            for (const content of item.content || []) {
              if (content.type === 'audio' && content.transcript) {
                console.log(`[SDK ASSISTANT TRANSCRIPT] "${content.transcript}"`);
                connectionTranscript.push({
                  type: 'assistant_transcript',
                  timestamp: new Date().toISOString(),
                  speaker: 'assistant',
                  text: content.transcript,
                  itemId: item.id  // Track to prevent duplicates
                });
              } else if (content.type === 'text' && content.text) {
                console.log(`[SDK ASSISTANT TEXT] "${content.text}"`);
                connectionTranscript.push({
                  type: 'assistant_text',
                  timestamp: new Date().toISOString(),
                  speaker: 'assistant',
                  text: content.text,
                  itemId: item.id  // Track to prevent duplicates
                });
              }
            }
          }
        }

        if (DEBUG_MODE) {
          console.log(`[SDK] Transcript updated, total items: ${connectionTranscript.length}`);
        }
      });

      // Listen for audio_interrupted events (for logging/debugging)
      session.on('audio_interrupted', () => {
        console.log('[SDK] Audio interrupted - user speaking');
      });

      // Listen for transport events to track raw OpenAI events if needed
      session.on('transport_event', (event) => {
        // Log important events only (not audio deltas)
        if (event.type && !event.type.includes('audio.delta') && !event.type.includes('audio_transcript.delta')) {
          if (DEBUG_MODE) {
            console.log(`[SDK TRANSPORT] ${event.type}`);
          }
        }
      });

      // Connect to OpenAI Realtime API
      await session.connect({
        apiKey: OPENAI_API_KEY,
      });

      console.log(`[SDK] Connected to OpenAI for callId: ${connectionCallId}`);

      // Trigger AI to speak first (for outbound calls)
      if (context) {
        const greeting = buildInitialGreeting(context);

        // Pattern from legacy and Twilio tutorial: conversation.item.create THEN response.create
        // Using transport.sendEvent for both avoids SDK auto-trigger behavior

        // Step 1: Add conversation item (AI needs something to respond to)
        session.transport?.sendEvent({
          type: 'conversation.item.create',
          item: {
            type: 'message',
            role: 'user',
            content: [{
              type: 'input_text',
              text: greeting
            }]
          }
        });

        // Step 2: Trigger response manually
        session.transport?.sendEvent({
          type: 'response.create'
        });

        console.log(`[SDK] Sent conversation item and triggered response for callId: ${connectionCallId}`);
      }

    } catch (error) {
      console.error('[SDK] Error initializing session:', error);
      // Don't close connection yet, let Twilio handle
    }

    // Handle connection close
    connection.on('close', async () => {
      console.log('[SDK] Client disconnected from media stream');

      // Extract final token usage from session
      if (session && session.usage) {
        const usage = session.usage;

        // Map SDK usage to our token tracking format
        tokenUsage.textInput = usage.inputTokens || 0;
        tokenUsage.textOutput = usage.outputTokens || 0;
        tokenUsage.total = usage.totalTokens || 0;

        // Note: SDK doesn't break down audio vs text tokens in the same way
        // For now, treat all as audio tokens since this is voice-only
        tokenUsage.audioInput = usage.inputTokens || 0;
        tokenUsage.audioOutput = usage.outputTokens || 0;
        tokenUsage.textInput = 0;
        tokenUsage.textOutput = 0;

        if (DEBUG_MODE) {
          console.log(`[SDK TOKEN USAGE] Total: ${tokenUsage.total}, Input: ${tokenUsage.audioInput}, Output: ${tokenUsage.audioOutput}`);
        }
      }

      // Close OpenAI session if still open
      if (session) {
        try {
          await session.close();
          console.log(`[SDK] Closed OpenAI session for callId: ${connectionCallId}`);
        } catch (error) {
          console.error('[SDK] Error closing session:', error);
        }
      }

      // Send transcript back to Next.js if not already sent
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
      console.error('[SDK] WebSocket error:', error);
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

    console.log(`Twilio Bridge Service (SDK) running on port ${PORT}`);
    console.log(`Domain configured as: ${DOMAIN}`);
    console.log(`Webhook URL: ${NEXT_APP_URL}`);

  } catch (err) {
    fastify.log.error(err);
    process.exit(1);
  }
};

start();
