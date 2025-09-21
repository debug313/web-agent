'use client';
import {
  RealtimeItem,
  OutputGuardrailTripwireTriggered,
  TransportEvent,
} from '@openai/agents/realtime';
import { History } from '@/app/components/History';
import { Button } from '@/app/components/ui/Button';
import Events from '@/app/components/Events';
import { useEffect, useState } from 'react';

export type AppProps = {
  title?: string;
  isConnected: boolean;
  isMuted: boolean;
  toggleMute: () => void;
  connect: () => void;
  history?: RealtimeItem[];
  outputGuardrailResult?: OutputGuardrailTripwireTriggered<any> | null;
  events: TransportEvent[];
  mcpTools?: string[];
};

export function App({
  title = 'Personal Assistant',
  isConnected,
  isMuted,
  toggleMute,
  connect,
  history,
  outputGuardrailResult,
  events,
  mcpTools = [],
}: AppProps) {
  const [mounted, setMounted] = useState(false);
  const [showDebug, setShowDebug] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <div className="min-h-screen bg-[#1a1a1a] text-[#ececec]">
      <div className="max-w-4xl mx-auto px-4 py-4">
        <header className="flex justify-between items-center pb-6 border-b border-[#404040]">
          <h1 className="text-xl font-semibold">{title}</h1>
          <div className="flex gap-2">
            <Button
              onClick={() => setShowDebug(!showDebug)}
              variant="outline"
              className="text-sm text-[#ececec]"
            >
              Debug
            </Button>
            {isConnected && (
              <Button
                onClick={toggleMute}
                variant={isMuted ? 'primary' : 'outline'}
                className="text-sm text-[#ececec]"
              >
                {isMuted ? 'Unmute' : 'Mute'}
              </Button>
            )}
            <Button
              onClick={connect}
              variant={isConnected ? 'stop' : 'primary'}
              className="text-sm text-[#ececec]"
            >
              {isConnected ? 'Disconnect' : 'Connect'}
            </Button>
          </div>
        </header>
        {/* Main Chat Area */}
        <main className="py-6">
          <div className="max-w-3xl mx-auto">
            {outputGuardrailResult && (
              <div className="mb-4 p-3 border border-[#404040] rounded-lg bg-[#2f2f2f] text-sm">
                <span className="font-semibold">Guardrail:</span>{' '}
                {outputGuardrailResult?.message ||
                  JSON.stringify(outputGuardrailResult)}
              </div>
            )}

            {history ? (
              <History history={history} />
            ) : (
              <div className="flex items-center justify-center py-12 text-center text-[#a0a0a0]">
                <div>
                  <h2 className="text-lg font-medium mb-2">What can I help with?</h2>
                  <p className="text-sm">Connect to start a conversation</p>
                </div>
              </div>
            )}
          </div>
        </main>

        {/* Debug Panels - Hidden by Default */}
        {showDebug && mounted && (
          <div className="border-t border-[#404040] pt-6 mt-6">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {/* MCP Tools */}
              <div className="p-4 border border-[#404040] rounded-lg bg-[#2f2f2f]">
                <h3 className="text-sm font-semibold mb-3">MCP Tools</h3>
                {mcpTools.length === 0 ? (
                  <p className="text-xs text-[#a0a0a0]">None</p>
                ) : (
                  <ul className="space-y-1">
                    {mcpTools.map((name) => (
                      <li className="text-xs" key={name}>
                        {name}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Raw Events */}
              <div className="p-4 border border-[#404040] rounded-lg bg-[#2f2f2f]">
                <h3 className="text-sm font-semibold mb-3">Raw Events</h3>
                <div className="max-h-64 overflow-y-auto text-xs">
                  {events.slice(-10).map((event, index) => (
                    <details key={index} className="mb-2">
                      <summary className="cursor-pointer text-[#a0a0a0] hover:text-[#ececec]">
                        {event.type}
                      </summary>
                      <pre className="mt-1 p-2 bg-[#1a1a1a] rounded text-[10px] overflow-x-auto">
                        {JSON.stringify(event, null, 2)}
                      </pre>
                    </details>
                  ))}
                </div>
              </div>

              {/* Transport Events */}
              <div className="p-4 border border-[#404040] rounded-lg bg-[#2f2f2f]">
                <h3 className="text-sm font-semibold mb-3">Transport Events</h3>
                <div className="max-h-64 overflow-y-auto">
                  <Events isExpanded={false} />
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
