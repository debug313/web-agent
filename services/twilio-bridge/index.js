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
  OPENAI_API_KEY,
  BRIDGE_SECRET,
  NEXT_APP_URL,
  PORT = 6060
} = process.env;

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
    if (!bridgeSecret || bridgeSecret !== BRIDGE_SECRET) {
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
    if (!bridgeSecret || bridgeSecret !== BRIDGE_SECRET) {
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

    // Per-connection state
    let connectionCallId = null;
    let connectionTranscript = [];
    let openAiWs = null;
    let streamSid = null;
    let callStartTime = Date.now();

    // Handle incoming messages from Twilio
    connection.on('message', (message) => {
      try {
        const data = JSON.parse(message);

        switch (data.event) {
          case 'start':
            // Extract callId from custom parameters
            connectionCallId = data.start.customParameters?.callId;
            streamSid = data.start.streamSid;

            console.log(`Stream started for callId: ${connectionCallId}`);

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
            // Forward audio from Twilio to OpenAI
            if (openAiWs && openAiWs.readyState === WebSocket.OPEN) {
              const audioAppend = {
                type: 'input_audio_buffer.append',
                audio: data.media.payload
              };
              openAiWs.send(JSON.stringify(audioAppend));
            }
            break;

          case 'stop':
            console.log(`Stream stopped for callId: ${connectionCallId}`);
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
     * Initialize OpenAI WebSocket connection for this call
     */
    function initOpenAIConnection(callId, context, transcript) {
      const temperature = 0.8;
      const voice = context.persona?.voice || 'alloy';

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
                turn_detection: { type: 'server_vad' }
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

        // Get initial greeting for the AI
        const greeting = buildInitialGreeting(context);

        // Have the AI speak first
        const initialMessage = {
          type: 'conversation.item.create',
          item: {
            type: 'message',
            role: 'user',
            content: [
              {
                type: 'input_text',
                text: `Please greet the person who answered and say: "${greeting}"`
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

          // Log conversation items for transcript
          if (response.type === 'conversation.item.created' ||
              response.type === 'response.content.done') {
            transcript.push({
              type: response.type,
              timestamp: new Date().toISOString(),
              content: response
            });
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
            connection.send(JSON.stringify(audioMessage));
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

      // Send transcript back to Next.js if we have one
      if (connectionCallId && connectionTranscript.length > 0) {
        sendTranscriptToNext(connectionCallId, connectionTranscript);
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
async function sendTranscriptToNext(callId, transcript) {
  try {
    // Generate summary from transcript
    const summary = generateSummary(transcript);

    // Extract answers to specific questions
    const answers = extractAnswers(transcript, callContexts.get(callId));

    const payload = {
      status: 'completed',
      transcript: JSON.stringify(transcript),
      summary: summary,
      answers: answers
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
 * Generate a summary from the transcript (MVP version)
 */
function generateSummary(transcript) {
  if (!transcript || transcript.length === 0) {
    return 'Call completed with no transcript available.';
  }

  // For MVP, return a basic summary
  // In production, you would parse the transcript more intelligently
  return `Call completed with ${transcript.length} conversation items recorded.`;
}

/**
 * Extract answers to specific questions from transcript (MVP version)
 */
function extractAnswers(transcript, context) {
  if (!context || !context.specificQuestions || !transcript) {
    return [];
  }

  // For MVP, return placeholder answers
  // In production, you would use NLP to extract actual answers
  return context.specificQuestions.map((question, index) => ({
    question: question,
    answer: `See transcript for response to: ${question}`
  }));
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