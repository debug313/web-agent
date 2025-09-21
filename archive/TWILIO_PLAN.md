Complete Twilio Integration Plan - Final Architecture

  After comprehensive exploration, here's the detailed implementation plan based on our actual codebase
  structure:

  ★ Insight ─────────────────────────────────────
  • Tool Placement Confirmed: Tools go to REALTIME agent in src/app/page.tsx - this gives direct access to
   conversation history for context extraction
  • Critical Context Point: Line 257 in Twilio docs shows where to inject instructions - this is our
  golden path for context passing
  • Existing Patterns: Follow supervisor.ts pattern for tools, api/responses pattern for routes, keep
  services separate from Next.js
  ─────────────────────────────────────────────────

  Detailed File Structure

  web-agent/
  ├── src/
  │   ├── app/
  │   │   ├── api/
  │   │   │   └── calls/
  │   │   │       ├── start/
  │   │   │       │   └── route.ts         # POST: Initiate call
  │   │   │       ├── [id]/
  │   │   │       │   └── route.ts         # GET: Poll status
  │   │   │       └── webhook/
  │   │   │           └── route.ts         # POST: Twilio callbacks
  │   │   ├── tools/
  │   │   │   ├── supervisor.ts            # (existing)
  │   │   │   └── phoneCall.ts             # NEW: Call tools
  │   │   └── page.tsx                     # Add phone tools here
  │   └── lib/
  │       └── calls/
  │           ├── types.ts                 # CallRecord interface
  │           ├── store.ts                 # In-memory Map storage
  │           └── contextBuilder.ts        # Dynamic instruction builder
  ├── services/
  │   └── twilio-bridge/
  │       ├── package.json
  │       ├── .env
  │       ├── index.js                     # Main bridge server
  │       ├── contextInjector.js           # Context → Instructions
  │       └── transcriptCollector.js       # Collect & format results
  └── .env.local                           # Add Twilio credentials

  Implementation Plan - Step by Step

  Phase 1: Foundation (Day 1-2)

  1.1 Create Call State Management

  File: src/lib/calls/types.ts
  export interface CallContext {
    // Browser session context
    conversationHistory: string;
    userObjective: string;
    specificQuestions: string[];

    // Business context
    businessName?: string;
    phoneNumber: string;

    // Previous findings
    webSearchResults?: any;
    previousCalls?: CallSummary[];

    // Dynamic persona
    persona?: {
      style: 'professional' | 'casual' | 'pirate';
      voice?: string;
      greeting?: string;
    };
  }

  export interface CallRecord {
    id: string;
    status: 'pending' | 'calling' | 'in-progress' | 'completed' | 'failed';
    context: CallContext;
    startTime: number;
    endTime?: number;

    // Results
    transcript?: string;
    summary?: string;
    answers?: {
      question: string;
      answer: string;
    }[];
  }

  File: src/lib/calls/store.ts
  // Simple in-memory store following Single Responsibility
  class CallStore {
    private calls = new Map<string, CallRecord>();

    create(context: CallContext): string {
      const id = `call_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      this.calls.set(id, {
        id,
        status: 'pending',
        context,
        startTime: Date.now()
      });
      return id;
    }

    update(id: string, updates: Partial<CallRecord>): void {
      const call = this.calls.get(id);
      if (call) {
        this.calls.set(id, { ...call, ...updates });
      }
    }

    get(id: string): CallRecord | undefined {
      return this.calls.get(id);
    }
  }

  export const callStore = new CallStore();

  1.2 Create Context Builder

  File: src/lib/calls/contextBuilder.ts
  export function buildDynamicInstructions(context: CallContext): string {
    // This is THE CRITICAL FUNCTION - it builds what gets injected at line 257

    let instructions = `You are making an outbound call to ${context.businessName || context.phoneNumber}.    

  CRITICAL: Always disclose you are an AI assistant at the beginning of the call.

  Your objective: ${context.userObjective}

  Specific questions to ask (in order):
  ${context.specificQuestions.map((q, i) => `${i + 1}. ${q}`).join('\n')}
  `;

    // Add previous context if available
    if (context.webSearchResults) {
      instructions += `\n\nContext from web research:\n${JSON.stringify(context.webSearchResults, null,       
  2)}`;
    }

    // Add persona if specified
    if (context.persona) {
      instructions += `\n\nConversation style: ${context.persona.style}`;
      if (context.persona.style === 'pirate') {
        instructions += '\nSpeak like a pirate throughout the call. Use pirate vocabulary and accent.';       
      }
    }

    instructions += `\n\nIMPORTANT: Keep the call brief and professional. Thank them for their time at the    
   end.`;

    return instructions;
  }

  Phase 2: API Routes (Day 2-3)

  2.1 Call Start Route

  File: src/app/api/calls/start/route.ts
  import { NextRequest, NextResponse } from 'next/server';
  import { callStore } from '@/lib/calls/store';
  import { CallContext } from '@/lib/calls/types';

  export const runtime = 'nodejs'; // For Vercel

  export async function POST(req: NextRequest) {
    try {
      const body: CallContext = await req.json();

      // Validation
      if (!body.phoneNumber || !body.userObjective) {
        return NextResponse.json(
          { error: 'Missing required fields' },
          { status: 400 }
        );
      }

      // Create call record
      const callId = callStore.create(body);

      // Send to Twilio bridge
      const bridgeUrl = process.env.TWILIO_BRIDGE_URL || 'http://localhost:6060';
      const response = await fetch(`${bridgeUrl}/start-call`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          callId,
          to: body.phoneNumber,
          context: body
        })
      });

      if (!response.ok) {
        callStore.update(callId, { status: 'failed' });
        return NextResponse.json(
          { error: 'Failed to start call' },
          { status: 500 }
        );
      }

      callStore.update(callId, { status: 'calling' });

      return NextResponse.json({
        callId,
        status: 'calling',
        message: 'Call initiated'
      });
    } catch (error) {
      console.error('Error starting call:', error);
      return NextResponse.json(
        { error: 'Internal server error' },
        { status: 500 }
      );
    }
  }

  2.2 Status Polling Route

  File: src/app/api/calls/[id]/route.ts
  import { NextRequest, NextResponse } from 'next/server';
  import { callStore } from '@/lib/calls/store';

  export async function GET(
    req: NextRequest,
    { params }: { params: { id: string } }
  ) {
    const call = callStore.get(params.id);

    if (!call) {
      return NextResponse.json(
        { error: 'Call not found' },
        { status: 404 }
      );
    }

    // Return sanitized data
    return NextResponse.json({
      id: call.id,
      status: call.status,
      duration: call.endTime ? call.endTime - call.startTime : undefined,
      transcript: call.transcript,
      summary: call.summary,
      answers: call.answers
    });
  }

  Phase 3: Phone Call Tools (Day 3-4)

  3.1 Create Tools

  File: src/app/tools/phoneCall.ts
  import { tool, backgroundResult } from '@openai/agents/realtime';
  import { z } from 'zod';
  import { RealtimeItem } from '@openai/agents/realtime';

  // Main tool for making calls
  export const makePhoneCall = tool({
    name: 'makePhoneCall',
    description: 'Make an outbound phone call to gather information',
    parameters: z.object({
      phoneNumber: z.string().describe('Phone number in E.164 format'),
      businessName: z.string().optional(),
      objective: z.string().describe('What information to gather'),
      questions: z.array(z.string()).describe('Specific questions to ask'),
      context: z.any().optional().describe('Previous research or context')
    }),
    execute: async (params, details) => {
      // Extract conversation history
      const history: RealtimeItem[] = (details?.context as any)?.history || [];

      // Summarize recent conversation for context
      const recentMessages = history
        .filter(item => item.type === 'message')
        .slice(-5)
        .map(item => {
          const content = (item as any).content;
          return `${(item as any).role}: ${JSON.stringify(content)}`;
        })
        .join('\n');

      // Build call context
      const callContext = {
        phoneNumber: params.phoneNumber,
        businessName: params.businessName,
        userObjective: params.objective,
        specificQuestions: params.questions,
        conversationHistory: recentMessages,
        webSearchResults: params.context
      };

      // Start the call
      const response = await fetch('/api/calls/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(callContext)
      });

      const result = await response.json();

      // Return immediately with backgroundResult
      return backgroundResult({
        status: 'calling',
        callId: result.callId,
        message: `Calling ${params.businessName || params.phoneNumber}. I'll check back in 30 seconds for     
  results.`
      });
    }
  });

  // Tool for checking call status
  export const checkCallStatus = tool({
    name: 'checkCallStatus',
    description: 'Check the status of an ongoing phone call',
    parameters: z.object({
      callId: z.string().describe('The call ID to check')
    }),
    execute: async ({ callId }) => {
      const response = await fetch(`/api/calls/${callId}`);
      const status = await response.json();

      if (status.status === 'completed') {
        return {
          completed: true,
          summary: status.summary,
          answers: status.answers,
          transcript: status.transcript
        };
      }

      return {
        completed: false,
        status: status.status,
        message: 'Call still in progress. Check again in 15 seconds.'
      };
    }
  });

  3.2 Wire Tools to Realtime Agent

  File: src/app/page.tsx (modifications)
  // Add imports at top
  import { makePhoneCall, checkCallStatus } from '@/app/tools/phoneCall';

  // Modify agent definition (around line 80)
  const agent = new RealtimeAgent({
    name: 'Greeter',
    instructions: `You are a helpful assistant. For complex or important queries that require careful
  consideration,
      first acknowledge the user by saying something like "Let me check that for you" or "One moment
  please",
      then call getNextResponseFromSupervisor to get expert guidance, and read the supervisor's response      
  verbatim to the user.

      For phone calls, use makePhoneCall tool and periodically check status with checkCallStatus.
      Always get user permission before making calls.`,
    tools: [
      refundBackchannel,
      secretTool,
      getNextResponseFromSupervisor,
      hostedMcpTool({
        serverLabel: 'deepwiki',
      }),
      weatherTool,
      makePhoneCall,       // NEW
      checkCallStatus,     // NEW
    ],
  });

  Phase 4: Twilio Bridge Service (Day 4-5)

  4.1 Bridge Server with Context Injection

  File: services/twilio-bridge/index.js
  // Based on outbound-calls documentation, with our context injection

  import Fastify from 'fastify';
  import WebSocket from 'ws';
  import dotenv from 'dotenv';
  import twilio from 'twilio';
  // ... other imports

  dotenv.config();

  // Store contexts by call ID
  const callContexts = new Map();
  const callTranscripts = new Map();

  // ... [Lines 1-246 from Twilio doc stay mostly the same]

  // CRITICAL MODIFICATION at line 247 - Dynamic context injection
  const sendInitialSessionUpdate = (callId) => {
    const context = callContexts.get(callId);
    const dynamicInstructions = buildInstructions(context);

    const sessionUpdate = {
      type: 'session.update',
      session: {
        type: 'realtime',
        model: "gpt-realtime",
        output_modalities: ["audio"],
        audio: {
          input: { format: { type: 'audio/pcmu' }, turn_detection: { type: "server_vad" } },
          output: { format: { type: 'audio/pcmu' }, voice: context?.persona?.voice || 'alloy' },
        },
        instructions: dynamicInstructions, // THIS IS THE KEY LINE
      },
    };

    openAiWs.send(JSON.stringify(sessionUpdate));

    // Custom greeting based on context
    const greeting = context?.persona?.greeting ||
      `Hello! I'm an AI assistant calling on behalf of a user. ${context?.userObjective || ''}`;

    const initialConversationItem = {
      type: 'conversation.item.create',
      item: {
        type: 'message',
        role: 'user',
        content: [{
          type: 'input_text',
          text: greeting
        }]
      }
    };

    openAiWs.send(JSON.stringify(initialConversationItem));
    openAiWs.send(JSON.stringify({ type: 'response.create' }));
  };

  // Add new endpoint to receive context from Next.js
  fastify.post('/start-call', async (request, reply) => {
    const { callId, to, context } = request.body;

    // Store context
    callContexts.set(callId, context);
    callTranscripts.set(callId, '');

    // Make the call
    const call = await client.calls.create({
      from: PHONE_NUMBER_FROM,
      to,
      twiml: `<?xml version="1.0" encoding="UTF-8"?>
        <Response>
          <Connect>
            <Stream url="wss://${DOMAIN}/media-stream">
              <Parameter name="callId" value="${callId}"/>
            </Stream>
          </Connect>
        </Response>`,
      statusCallback: `https://${DOMAIN}/call-status`,
      statusCallbackEvent: ['completed']
    });

    reply.send({ sid: call.sid, status: 'initiated' });
  });

  // Collect transcripts for reporting back
  openAiWs.on('message', (data) => {
    const response = JSON.parse(data);

    // Collect transcript
    if (response.type === 'conversation.item.created') {
      const callId = getCurrentCallId(); // Get from stream params
      const transcript = callTranscripts.get(callId) || '';
      callTranscripts.set(callId, transcript + '\n' + JSON.stringify(response));
    }

    // ... rest of message handling
  });

  Phase 5: Testing & Refinement (Day 5-6)

  5.1 Update .env.local

  # Existing
  OPENAI_API_KEY=sk-proj-...

  # Add Twilio
  TWILIO_ACCOUNT_SID=AC...
  TWILIO_AUTH_TOKEN=...
  PHONE_NUMBER_FROM=+1...

  # Bridge config
  TWILIO_BRIDGE_URL=http://localhost:6060

  5.2 Test Sequence

  1. Start Twilio bridge: cd services/twilio-bridge && npm start
  2. Run ngrok: ngrok http 6060
  3. Update bridge .env with DOMAIN
  4. Start Next.js: npm run dev
  5. Test with: "Call Best Buy at +1... and ask if they have PS5 in stock"

  SOLID Principles Applied

  Single Responsibility

  - CallStore: Only manages state
  - contextBuilder: Only builds instructions
  - API Routes: Only handle HTTP
  - Tools: Only orchestrate calls
  - Bridge: Only proxies audio

  Open/Closed

  - CallContext interface: Extensible without modification
  - Dynamic instructions: New personas via context, not code

  Liskov Substitution

  - Store abstraction: Can swap Map for Redis later

  Interface Segregation

  - Separate tools: makePhoneCall vs checkCallStatus
  - Separate routes: start vs status

  Dependency Inversion

  - Tools depend on types: Not concrete implementations
  - Bridge depends on context interface: Not specific fields

  Critical Success Factors

  1. Context Injection Point: Line 257 in session.update is where magic happens
  2. History Extraction: Tools have access to details.context.history
  3. Non-blocking: Always use backgroundResult()
  4. Transcript Collection: Bridge must collect and send back via webhook
  5. Error Recovery: Each layer has fallback behavior

  ★ Insight ─────────────────────────────────────
  • The Golden Path: Browser → Tool → API → Bridge → session.update(line 257) → OpenAI
  • State Lives in Next.js: Bridge is stateless except for active call contexts
  • Polling is Fine: Don't overcomplicate with WebSockets for status updates
  ─────────────────────────────────────────────────

  This architecture maintains clean separation, follows SOLID principles, and provides the flexibility        
  needed for your personal assistant use case while keeping complexity manageable.

✻ Thinking…

  Perfect! I've completed a comprehensive implementation plan that addresses all the key requirements:
  
  1. Tool Placement: Tools go to the realtime agent, not supervisor - confirmed and shown in code
  2. Context Passing: Critical injection point at line 257 in session.update
  3. State Management: Clean separation with CallStore in Next.js
  4. File Structure: Complete layout provided
  5. SOLID Principles: Applied throughout
  6. Error Handling: Multiple recovery points
