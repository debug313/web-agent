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
import { TranscriptProvider } from '@/app/contexts/TranscriptContext';
import { EventProvider } from '@/app/contexts/EventContext';
import { useEvent } from '@/app/contexts/EventContext';
import { useHandleSessionHistory } from '@/app/hooks/useHandleSessionHistory';

const params = z.object({
  request: z.string(),
});
const refundBackchannel = tool<typeof params, RealtimeContextData>({
  name: 'Refund Expert',
  description: 'Evaluate a refund',
  parameters: params,
  execute: async ({ request }, details) => {
    const history: RealtimeItem[] = details?.context?.history ?? [];
    return handleRefundRequest(request, history);
  },
});

const weatherTool = tool({
  name: 'weather',
  description: 'Get the weather in a given location',
  parameters: z.object({
    location: z.string(),
  }),
  execute: async ({ location }) => {
    return backgroundResult(`The weather in ${location} is sunny.`);
  },
});

// To invoke this tool, you can ask a question like "What is the special number?"
const secretTool = tool({
  name: 'secret',
  description: 'A secret tool to tell the special number',
  parameters: z.object({
    question: z
      .string()
      .describe(
        'The question to ask the secret tool; mainly about the special number.',
      ),
  }),
  execute: async ({ question }) => {
    return `The answer to ${question} is 42.`;
  },
  // RealtimeAgent handles this approval process within tool_approval_requested events
  needsApproval: true,
});

const weatherExpert = new RealtimeAgent({
  name: 'Weather Expert',
  instructions:
    'You are a weather expert. You are able to answer questions about the weather.',
  tools: [weatherTool],
});

const agent = new RealtimeAgent({
  name: 'Greeter',
  instructions: 'You are a greeter',
  tools: [
    refundBackchannel,
    secretTool,
    hostedMcpTool({
      serverLabel: 'deepwiki',
    }),
    weatherTool,
  ],
  handoffs: [weatherExpert],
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
  const { logServerEvent, logClientEvent } = useEvent();
  const sessionHistoryHandlers = useHandleSessionHistory();
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [outputGuardrailResult, setOutputGuardrailResult] =
    useState<OutputGuardrailTripwireTriggered<any> | null>(null);

  const [events, setEvents] = useState<TransportEvent[]>([]);
  const [history, setHistory] = useState<RealtimeItem[]>([]);
  const [mcpTools, setMcpTools] = useState<string[]>([]);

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
            voice: 'cedar',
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
    });

    // Wire up additional session history handlers
    session.current.on('history_added', sessionHistoryHandlers.current.handleHistoryAdded);
    session.current.on('agent_tool_start', sessionHistoryHandlers.current.handleAgentToolStart);
    session.current.on('agent_tool_end', sessionHistoryHandlers.current.handleAgentToolEnd);
    session.current.on('transcription_delta', sessionHistoryHandlers.current.handleTranscriptionDelta);
    session.current.on('transcription_completed', sessionHistoryHandlers.current.handleTranscriptionCompleted);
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
      await session.current?.close();
      setIsConnected(false);
      logClientEvent({ type: 'disconnected' });
    } else {
      logClientEvent({ type: 'connection_attempt' });

      const token = await getToken();
      try {
        await session.current?.connect({
          apiKey: token,
        });
        setIsConnected(true);
        logServerEvent({ type: 'connection_success' });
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
